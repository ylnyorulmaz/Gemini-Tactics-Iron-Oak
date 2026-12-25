import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Undo2, X } from 'lucide-react';
import { Player, Position, Unit, UnitType } from '../types';
import { BOARD_SIZE, COL_LABELS, UNIT_ABILITIES } from '../constants';
import { useGameStore } from '../store/useGameStore';
import {
  computeKnockback,
  getAbilityTargetTiles,
  getAllThreatenableEnemies,
  getCrossAoETiles,
  getPath,
  getReachableTiles,
  getUnitAt,
  isPositionEqual,
  previewCombat,
} from '../services/gameEngine';
import { TerrainCanvas } from './TerrainTileArt';
import { UnitComponent } from './UnitComponent';

const posKey = (x: number, y: number) => (y << 3) | x;

interface DragSession {
  unit: Unit;
  wasAlreadySelected: boolean;
  startClientX: number;
  startClientY: number;
  boardRect: DOMRect;
  hasMovedEnough: boolean;
  lastHoverKey: number;
}

/**
 * Strictly isolated VFX layer — subscribing to transient popups, projectiles,
 * and tile bursts NEVER re-renders the board grid or unit pieces.
 */
const BoardVfxLayer: React.FC<{ gridRef: React.RefObject<HTMLDivElement | null> }> = React.memo(
  ({ gridRef }) => {
    const tileBursts = useGameStore((s) => s.tileBursts);
    const projectiles = useGameStore((s) => s.projectiles);
    const damagePopups = useGameStore((s) => s.damagePopups);

    if (tileBursts.length === 0 && projectiles.length === 0 && damagePopups.length === 0) {
      return null;
    }

    const boardSizePx = gridRef.current?.clientWidth ?? 560;
    const cell = boardSizePx / BOARD_SIZE;

    return (
      <>
        {tileBursts.length > 0 && (
          <div className="absolute inset-0 pointer-events-none z-40">
            {tileBursts.map((burst) => {
              const burstStyle =
                burst.kind === 'FIRE'
                  ? 'bg-orange-500/70 border-2 border-amber-200'
                  : burst.kind === 'HEAL'
                    ? 'bg-emerald-400/45 border-2 border-emerald-200'
                    : burst.kind === 'SHIELD'
                      ? 'bg-cyan-400/45 border-2 border-cyan-200'
                      : burst.kind === 'VOLLEY'
                        ? 'bg-amber-300/40 border border-amber-200'
                        : 'bg-rose-500/60 border-2 border-amber-200';

              return (
                <div
                  key={burst.id}
                  style={{
                    left: `${burst.position.x * 12.5}%`,
                    top: `${burst.position.y * 12.5}%`,
                  }}
                  className="absolute w-[12.5%] h-[12.5%] p-0.5"
                >
                  <div className={`w-full h-full rounded-md animate-tile-burst ${burstStyle}`} />
                </div>
              );
            })}
          </div>
        )}

        {projectiles.length > 0 && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-40">
            {projectiles.map((proj) => {
              const sx = (proj.from.x + 0.5) * cell;
              const sy = (proj.from.y + 0.5) * cell;
              const ex = (proj.to.x + 0.5) * cell;
              const ey = (proj.to.y + 0.5) * cell;
              const angle =
                (Math.atan2(proj.to.y - proj.from.y, proj.to.x - proj.from.x) * 180) / Math.PI;
              const isFireball = proj.variant === 'FIREBALL';
              const isPierce = proj.variant === 'PIERCE';
              const isMage = proj.unitType === UnitType.MAGE;

              return (
                <div
                  key={proj.id}
                  style={
                    {
                      '--sx': `${sx}px`,
                      '--sy': `${sy}px`,
                      '--ex': `${ex}px`,
                      '--ey': `${ey}px`,
                      '--ang': `${angle}deg`,
                    } as React.CSSProperties
                  }
                  className="absolute top-0 left-0 animate-projectile"
                >
                  {isFireball ? (
                    <div className="-translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-orange-500 ring-2 ring-amber-200" />
                  ) : isMage ? (
                    <div className="-translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-violet-400 ring-2 ring-white/80" />
                  ) : isPierce ? (
                    <div className="-translate-x-1/2 -translate-y-1/2 h-[4px] w-9 rounded-full bg-amber-300" />
                  ) : (
                    <div
                      className={`-translate-x-1/2 -translate-y-1/2 h-[3px] w-7 rounded-full ${
                        proj.unitType === UnitType.CROSSBOW ? 'bg-amber-300' : 'bg-emerald-300'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {damagePopups.length > 0 && (
          <div className="absolute inset-0 pointer-events-none overflow-visible z-50">
            {damagePopups.map((popup) => (
              <div
                key={popup.id}
                style={{
                  left: `${(popup.position.x + 0.5) * 12.5}%`,
                  top: `${popup.position.y * 12.5 + 2}%`,
                }}
                className="absolute flex flex-col items-center animate-dmg-float"
              >
                {popup.label && (
                  <span
                    className={`px-1 rounded bg-black/75 text-[10px] font-bold tracking-wide ${
                      popup.isHeal ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {popup.label}
                  </span>
                )}
                <span
                  className={`font-mono font-bold tabular-nums leading-none px-1 rounded bg-black/65 ${
                    popup.isHeal
                      ? 'text-xl text-emerald-300'
                      : popup.isCrit
                        ? 'text-2xl text-rose-400'
                        : 'text-xl text-white'
                  }`}
                >
                  {popup.isHeal ? `+${popup.damage}` : `-${popup.damage}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }
);

/**
 * Isolated bottom tactical quick-bar so undo/ability button state changes
 * stay decoupled from board grid rendering.
 */
const BoardQuickBar: React.FC = React.memo(() => {
  const units = useGameStore((s) => s.units);
  const selectedUnitId = useGameStore((s) => s.selectedUnitId);
  const abilityTargeting = useGameStore((s) => s.abilityTargeting);
  const currentTurn = useGameStore((s) => s.currentTurn);
  const isAiThinking = useGameStore((s) => s.isAiThinking);
  const isAnimating = useGameStore((s) => Boolean(s.combatAnimation?.active));
  const undoCount = useGameStore((s) => s.undoStack.length);
  const toggleAbilityTargeting = useGameStore((s) => s.toggleAbilityTargeting);
  const cancelAbilityTargeting = useGameStore((s) => s.cancelAbilityTargeting);
  const undoLastMove = useGameStore((s) => s.undoLastMove);

  const selectedUnit = selectedUnitId ? units.find((u) => u.id === selectedUnitId) ?? null : null;
  const activeAbility = selectedUnit ? UNIT_ABILITIES[selectedUnit.type] : null;
  const canUseAbility = Boolean(
    selectedUnit &&
      selectedUnit.owner === Player.HUMAN &&
      currentTurn === Player.HUMAN &&
      !selectedUnit.hasAttacked &&
      (selectedUnit.abilityCooldown ?? 0) === 0 &&
      !isAiThinking &&
      !isAnimating
  );

  return (
    <div className="w-full max-w-[min(92vw,660px)] lg:max-w-[min(74vh,660px)] flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
      {selectedUnit && selectedUnit.owner === Player.HUMAN && activeAbility ? (
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            disabled={!canUseAbility}
            onClick={toggleAbilityTargeting}
            className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              abilityTargeting
                ? 'bg-orange-600 border-orange-400 text-white'
                : canUseAbility
                  ? 'bg-amber-600/20 hover:bg-amber-600/35 border-amber-500/60 text-amber-200'
                  : 'bg-[#141B28] border-[#242F42] text-slate-500 cursor-not-allowed'
            }`}
          >
            <Sparkles size={14} />
            <span>[Q] {activeAbility.name}</span>
            {(selectedUnit.abilityCooldown ?? 0) > 0 && (
              <span className="font-mono text-[11px] tabular-nums">
                ({selectedUnit.abilityCooldown}t)
              </span>
            )}
          </button>

          {abilityTargeting && (
            <button
              type="button"
              onClick={cancelAbilityTargeting}
              className="px-2.5 py-1.5 rounded-lg border border-[#2C3A52] bg-[#161F2E] hover:bg-[#1E2A3E] text-slate-300 flex items-center gap-1 whitespace-nowrap"
            >
              <X size={13} />
              <span>İptal</span>
            </button>
          )}

          <span className="hidden md:inline text-slate-400 truncate">
            {abilityTargeting ? 'Hedef kareye tıkla' : activeAbility.shortDesc}
          </span>
        </div>
      ) : (
        <span className="text-slate-400">
          Taşı sürükleyip bırak veya tıkla · <span className="font-mono text-slate-300">Q</span>{' '}
          Yetenek · <span className="font-mono text-slate-300">Space</span> Tur Bitir
        </span>
      )}

      {undoCount > 0 && currentTurn === Player.HUMAN && !isAiThinking && (
        <button
          type="button"
          onClick={undoLastMove}
          className="px-2.5 py-1.5 rounded-lg border border-[#2C3A52] bg-[#161F2E] hover:bg-[#1E2A3E] text-slate-200 font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <Undo2 size={13} />
          <span>[Z] Geri Al</span>
        </button>
      )}
    </div>
  );
});

export const Board: React.FC = () => {
  const units = useGameStore((s) => s.units);
  const tiles = useGameStore((s) => s.tiles);
  const selectedUnitId = useGameStore((s) => s.selectedUnitId);
  const abilityTargeting = useGameStore((s) => s.abilityTargeting);
  const hoveredTargetId = useGameStore((s) => s.hoveredTargetId);
  const activeAiUnitId = useGameStore((s) => s.activeAiUnitId);
  const currentTurn = useGameStore((s) => s.currentTurn);
  const isAiThinking = useGameStore((s) => s.isAiThinking);
  const combatAnimation = useGameStore((s) => s.combatAnimation);

  const selectUnit = useGameStore((s) => s.selectUnit);
  const moveUnitTo = useGameStore((s) => s.moveUnitTo);
  const commandUnitAttack = useGameStore((s) => s.commandUnitAttack);
  const castUnitAbility = useGameStore((s) => s.castUnitAbility);
  const cancelAbilityTargeting = useGameStore((s) => s.cancelAbilityTargeting);
  const handleTileClick = useGameStore((s) => s.handleTileClick);
  const handleUnitClick = useGameStore((s) => s.handleUnitClick);
  const setHoveredTarget = useGameStore((s) => s.setHoveredTarget);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const floatingGhostRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const lastMouseCellKeyRef = useRef<number>(-1);

  const [draggingUnitId, setDraggingUnitId] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<Position | null>(null);

  const activeUnit = useMemo(() => {
    const id = draggingUnitId ?? selectedUnitId;
    return id ? units.find((u) => u.id === id) ?? null : null;
  }, [units, draggingUnitId, selectedUnitId]);

  const activeAbility = activeUnit ? UNIT_ABILITIES[activeUnit.type] : null;
  const canUseAbility = Boolean(
    activeUnit &&
      activeUnit.owner === Player.HUMAN &&
      currentTurn === Player.HUMAN &&
      !activeUnit.hasAttacked &&
      (activeUnit.abilityCooldown ?? 0) === 0 &&
      !isAiThinking &&
      !combatAnimation?.active
  );

  // Valid ability target tiles
  const abilityTargetList = useMemo<Position[]>(() => {
    if (!abilityTargeting || !activeUnit || !canUseAbility) return [];
    return getAbilityTargetTiles(activeUnit, units);
  }, [abilityTargeting, activeUnit, canUseAbility, units]);

  const abilityTargetSet = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < abilityTargetList.length; i++) {
      set.add(posKey(abilityTargetList[i].x, abilityTargetList[i].y));
    }
    return set;
  }, [abilityTargetList]);

  // Live AoE blast zone or Knockback pushback preview
  const abilityPreviewList = useMemo<Position[]>(() => {
    if (!abilityTargeting || !activeUnit || !activeAbility || !hoverCell) return [];
    const hKey = posKey(hoverCell.x, hoverCell.y);
    if (!abilityTargetSet.has(hKey)) return [];

    if (activeAbility.targetMode === 'TILE_AOE') {
      return getCrossAoETiles(hoverCell);
    }
    if (activeAbility.id === 'SHOCK_CHARGE') {
      const kb = computeKnockback(activeUnit.position, hoverCell, units, tiles);
      return [kb.knockedPos];
    }
    return [hoverCell];
  }, [abilityTargeting, activeUnit, activeAbility, hoverCell, abilityTargetSet, units, tiles]);

  const abilityPreviewSet = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < abilityPreviewList.length; i++) {
      set.add(posKey(abilityPreviewList[i].x, abilityPreviewList[i].y));
    }
    return set;
  }, [abilityPreviewList]);

  const reachableTiles = useMemo<Position[]>(() => {
    if (
      abilityTargeting ||
      !activeUnit ||
      activeUnit.owner !== Player.HUMAN ||
      activeUnit.hasMoved ||
      currentTurn !== Player.HUMAN ||
      isAiThinking ||
      combatAnimation?.active
    ) {
      return [];
    }
    return getReachableTiles(activeUnit, units, tiles);
  }, [
    abilityTargeting,
    activeUnit,
    units,
    tiles,
    currentTurn,
    isAiThinking,
    combatAnimation?.active,
  ]);

  const reachableSet = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < reachableTiles.length; i++) {
      set.add(posKey(reachableTiles[i].x, reachableTiles[i].y));
    }
    return set;
  }, [reachableTiles]);

  const threatMap = useMemo(() => {
    if (
      abilityTargeting ||
      !activeUnit ||
      activeUnit.owner !== Player.HUMAN ||
      activeUnit.hasAttacked ||
      currentTurn !== Player.HUMAN ||
      isAiThinking ||
      combatAnimation?.active
    ) {
      return new Map<string, Position>();
    }
    return getAllThreatenableEnemies(activeUnit, units, tiles, reachableTiles);
  }, [
    abilityTargeting,
    activeUnit,
    units,
    tiles,
    reachableTiles,
    currentTurn,
    isAiThinking,
    combatAnimation?.active,
  ]);

  const previewPath = useMemo<Position[]>(() => {
    if (abilityTargeting || !activeUnit || !hoverCell) return [];
    const hKey = posKey(hoverCell.x, hoverCell.y);
    let destination: Position | null = null;

    if (reachableSet.has(hKey)) {
      destination = hoverCell;
    } else {
      const unitAtHover = getUnitAt(units, hoverCell);
      if (unitAtHover && threatMap.has(unitAtHover.id)) {
        const attackPos = threatMap.get(unitAtHover.id)!;
        if (!isPositionEqual(attackPos, activeUnit.position)) {
          destination = attackPos;
        }
      }
    }

    if (!destination) return [];
    const path = getPath(activeUnit.position, destination, units, tiles, activeUnit.owner);
    return path.length > 1 ? path.slice(1) : [];
  }, [abilityTargeting, activeUnit, hoverCell, reachableSet, threatMap, units, tiles]);

  // Ref bag so event handlers stay 100% referentially stable (React.memo hits 100%)
  const latestRef = useRef({
    units,
    reachableSet,
    abilityTargeting,
    abilityTargetSet,
    threatMap,
    selectedUnitId,
    currentTurn,
    isAiThinking,
    isAnimating: Boolean(combatAnimation?.active),
    selectUnit,
    moveUnitTo,
    commandUnitAttack,
    castUnitAbility,
    cancelAbilityTargeting,
    handleTileClick,
    handleUnitClick,
    setHoveredTarget,
  });
  latestRef.current = {
    units,
    reachableSet,
    abilityTargeting,
    abilityTargetSet,
    threatMap,
    selectedUnitId,
    currentTurn,
    isAiThinking,
    isAnimating: Boolean(combatAnimation?.active),
    selectUnit,
    moveUnitTo,
    commandUnitAttack,
    castUnitAbility,
    cancelAbilityTargeting,
    handleTileClick,
    handleUnitClick,
    setHoveredTarget,
  };

  // Global 120Hz zero-React-render drag tracking via direct DOM transform
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const dx = e.clientX - session.startClientX;
      const dy = e.clientY - session.startClientY;

      if (!session.hasMovedEnough && dx * dx + dy * dy < 25) {
        return;
      }

      if (!session.hasMovedEnough) {
        session.hasMovedEnough = true;
        setDraggingUnitId(session.unit.id);
      }

      const rect = session.boardRect;
      const cellSize = rect.width / BOARD_SIZE;

      if (floatingGhostRef.current) {
        const px = e.clientX - rect.left - cellSize * 0.5;
        const py = e.clientY - rect.top - cellSize * 0.5;
        floatingGhostRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1.08)`;
        floatingGhostRef.current.style.opacity = '1';
      }

      const col = Math.floor((e.clientX - rect.left) / cellSize);
      const row = Math.floor((e.clientY - rect.top) / cellSize);
      const inside = col >= 0 && col < BOARD_SIZE && row >= 0 && row < BOARD_SIZE;
      const nextKey = inside ? posKey(col, row) : -1;

      if (nextKey !== session.lastHoverKey) {
        session.lastHoverKey = nextKey;
        if (inside) {
          const nextPos = { x: col, y: row };
          const cur = latestRef.current;
          const hoveredUnit = getUnitAt(cur.units, nextPos);
          const isActionable =
            cur.reachableSet.has(nextKey) ||
            (hoveredUnit !== undefined && cur.threatMap.has(hoveredUnit.id));

          setHoverCell(isActionable ? nextPos : null);
          if (hoveredUnit && cur.threatMap.has(hoveredUnit.id)) {
            cur.setHoveredTarget(hoveredUnit.id);
          } else {
            cur.setHoveredTarget(null);
          }
        } else {
          setHoverCell(null);
          latestRef.current.setHoveredTarget(null);
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      dragSessionRef.current = null;
      if (floatingGhostRef.current) {
        floatingGhostRef.current.style.opacity = '0';
      }

      const wasDrag = session.hasMovedEnough;
      setDraggingUnitId(null);
      setHoverCell(null);
      latestRef.current.setHoveredTarget(null);

      if (!wasDrag) {
        if (session.wasAlreadySelected) {
          latestRef.current.selectUnit(null);
        }
        return;
      }

      const rect = session.boardRect;
      const cellSize = rect.width / BOARD_SIZE;
      const col = Math.floor((e.clientX - rect.left) / cellSize);
      const row = Math.floor((e.clientY - rect.top) / cellSize);

      if (col < 0 || col >= BOARD_SIZE || row < 0 || row >= BOARD_SIZE) return;
      if (col === session.unit.position.x && row === session.unit.position.y) return;

      const dropPos = { x: col, y: row };
      const cur = latestRef.current;
      const unitAtDrop = getUnitAt(cur.units, dropPos);

      if (unitAtDrop && cur.threatMap.has(unitAtDrop.id)) {
        cur.commandUnitAttack(session.unit.id, unitAtDrop.id);
        return;
      }

      if (cur.reachableSet.has(posKey(col, row))) {
        cur.moveUnitTo(session.unit.id, dropPos);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  // Stable unit callbacks (zero inline closures inside units.map!)
  const handleUnitPointerDown = useCallback((unit: Unit, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const cur = latestRef.current;
    if (cur.isAnimating || cur.isAiThinking) return;

    if (cur.abilityTargeting && cur.selectedUnitId) {
      if (cur.abilityTargetSet.has(posKey(unit.position.x, unit.position.y))) {
        cur.castUnitAbility(cur.selectedUnitId, unit.position);
      } else {
        cur.cancelAbilityTargeting();
      }
      return;
    }

    const isDraggable =
      unit.owner === Player.HUMAN &&
      cur.currentTurn === Player.HUMAN &&
      !(unit.hasMoved && unit.hasAttacked);

    if (!isDraggable) {
      cur.handleUnitClick(unit);
      return;
    }

    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) {
      cur.handleUnitClick(unit);
      return;
    }

    const wasAlreadySelected = cur.selectedUnitId === unit.id;
    if (!wasAlreadySelected) {
      cur.selectUnit(unit.id);
    }

    dragSessionRef.current = {
      unit,
      wasAlreadySelected,
      startClientX: e.clientX,
      startClientY: e.clientY,
      boardRect: rect,
      hasMovedEnough: false,
      lastHoverKey: posKey(unit.position.x, unit.position.y),
    };

    if (floatingGhostRef.current) {
      const cellSize = rect.width / BOARD_SIZE;
      const px = e.clientX - rect.left - cellSize * 0.5;
      const py = e.clientY - rect.top - cellSize * 0.5;
      floatingGhostRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1.08)`;
    }
  }, []);

  const handleUnitMouseEnter = useCallback((unit: Unit) => {
    if (dragSessionRef.current) return;
    const cur = latestRef.current;
    const key = posKey(unit.position.x, unit.position.y);
    if (cur.threatMap.has(unit.id)) {
      lastMouseCellKeyRef.current = key;
      setHoverCell(unit.position);
      cur.setHoveredTarget(unit.id);
    } else if (cur.abilityTargeting && cur.abilityTargetSet.has(key)) {
      lastMouseCellKeyRef.current = key;
      setHoverCell(unit.position);
    }
  }, []);

  const handleUnitMouseLeave = useCallback((unitId: string) => {
    if (dragSessionRef.current) return;
    const cur = latestRef.current;
    if (cur.threatMap.has(unitId)) {
      cur.setHoveredTarget(null);
      setHoverCell(null);
      lastMouseCellKeyRef.current = -1;
    }
  }, []);

  // Single delegated click & mousemove handler on the entire 8x8 overlay (replaces 128 per-tile handlers!)
  const handleGridClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const cur = latestRef.current;
    if (!cur.selectedUnitId && !cur.abilityTargeting) return;
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cellSize = rect.width / BOARD_SIZE;
    const x = Math.floor((e.clientX - rect.left) / cellSize);
    const y = Math.floor((e.clientY - rect.top) / cellSize);
    if (x < 0 || x >= BOARD_SIZE || y < 0 || y >= BOARD_SIZE) return;

    const key = posKey(x, y);
    if (cur.abilityTargeting) {
      if (cur.abilityTargetSet.has(key) && cur.selectedUnitId) {
        cur.castUnitAbility(cur.selectedUnitId, { x, y });
      } else {
        cur.cancelAbilityTargeting();
      }
      return;
    }

    if (cur.reachableSet.has(key)) {
      cur.handleTileClick({ x, y });
    }
  }, []);

  const handleGridMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (dragSessionRef.current) return;
    const cur = latestRef.current;
    if (!cur.selectedUnitId && !cur.abilityTargeting) return;

    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cellSize = rect.width / BOARD_SIZE;
    const x = Math.floor((e.clientX - rect.left) / cellSize);
    const y = Math.floor((e.clientY - rect.top) / cellSize);
    const key = x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE ? posKey(x, y) : -1;

    if (key === lastMouseCellKeyRef.current) return;
    lastMouseCellKeyRef.current = key;

    if (key === -1) {
      setHoverCell(null);
      return;
    }

    const isRelevant = cur.abilityTargeting
      ? cur.abilityTargetSet.has(key)
      : cur.reachableSet.has(key);

    setHoverCell(isRelevant ? { x, y } : null);
  }, []);

  const handleGridMouseLeave = useCallback(() => {
    if (dragSessionRef.current) return;
    lastMouseCellKeyRef.current = -1;
    setHoverCell(null);
  }, []);

  const draggingUnit = draggingUnitId ? units.find((u) => u.id === draggingUnitId) ?? null : null;

  // Lookup combat participants once instead of inside units.map
  const combatAttacker = combatAnimation?.active
    ? units.find((u) => u.id === combatAnimation.attackerId)
    : undefined;
  const combatDefender = combatAnimation?.active
    ? units.find((u) => u.id === combatAnimation.defenderId)
    : undefined;

  const hoverKey = hoverCell ? posKey(hoverCell.x, hoverCell.y) : -1;

  return (
    <div className="flex flex-col items-center justify-center w-full px-3 py-2 md:px-6 md:py-3 select-none gap-2.5">
      <div className="relative flex items-center justify-center w-full max-w-[min(92vw,660px)] lg:max-w-[min(74vh,660px)]">
        {/* Rank Coordinates (8-1) */}
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-around h-full pr-2.5 text-[11px] font-mono text-amber-200/45 tabular-nums"
        >
          {Array.from({ length: BOARD_SIZE }, (_, idx) => (
            <span key={idx}>{BOARD_SIZE - idx}</span>
          ))}
        </div>

        <div className="w-full flex flex-col">
          {/* War-Table Board Frame */}
          <div className="relative aspect-square w-full bg-[#1C1712] rounded-xl border-2 border-[#4B3D2C] shadow-2xl p-1.5 md:p-2">
            <div
              ref={gridRef}
              onClick={handleGridClick}
              onMouseMove={handleGridMouseMove}
              onMouseLeave={handleGridMouseLeave}
              className="relative w-full h-full rounded-[6px] overflow-hidden board-contain"
            >
              {/* Layer 1: Single Cached 1024x1024 Canvas Bitmap (1 DOM node!) */}
              <TerrainCanvas tiles={tiles} />

              {/* Layer 2: Sparse Highlights Overlay (0 DOM nodes when idle!) */}
              {(reachableTiles.length > 0 ||
                abilityTargetList.length > 0 ||
                abilityPreviewList.length > 0 ||
                previewPath.length > 0 ||
                draggingUnit !== null) && (
                <div className="absolute inset-0 pointer-events-none">
                  {reachableTiles.map((pos) => {
                    const key = posKey(pos.x, pos.y);
                    const isHov = key === hoverKey;
                    return (
                      <div
                        key={`r-${key}`}
                        style={{ left: `${pos.x * 12.5}%`, top: `${pos.y * 12.5}%` }}
                        className="absolute w-[12.5%] h-[12.5%] p-[2px]"
                      >
                        <div
                          className={`w-full h-full rounded-[4px] border ${
                            isHov
                              ? 'bg-amber-400/30 border-amber-300'
                              : 'bg-sky-400/20 border-sky-300/65'
                          }`}
                        />
                      </div>
                    );
                  })}

                  {abilityTargetList.map((pos) => {
                    const key = posKey(pos.x, pos.y);
                    if (abilityPreviewSet.has(key)) return null;
                    return (
                      <div
                        key={`a-${key}`}
                        style={{ left: `${pos.x * 12.5}%`, top: `${pos.y * 12.5}%` }}
                        className="absolute w-[12.5%] h-[12.5%] p-[2px]"
                      >
                        <div className="w-full h-full rounded-[4px] border border-amber-400/75 bg-amber-500/15" />
                      </div>
                    );
                  })}

                  {abilityPreviewList.map((pos) => {
                    const key = posKey(pos.x, pos.y);
                    return (
                      <div
                        key={`b-${key}`}
                        style={{ left: `${pos.x * 12.5}%`, top: `${pos.y * 12.5}%` }}
                        className="absolute w-[12.5%] h-[12.5%] p-[1px]"
                      >
                        <div className="w-full h-full rounded-[4px] border-2 border-orange-300 bg-orange-500/40" />
                      </div>
                    );
                  })}

                  {draggingUnit && (
                    <div
                      style={{
                        left: `${draggingUnit.position.x * 12.5}%`,
                        top: `${draggingUnit.position.y * 12.5}%`,
                      }}
                      className="absolute w-[12.5%] h-[12.5%] p-[2px]"
                    >
                      <div className="w-full h-full rounded-[4px] border border-dashed border-amber-300/75" />
                    </div>
                  )}

                  {previewPath.map((pos) => (
                    <div
                      key={`p-${posKey(pos.x, pos.y)}`}
                      style={{ left: `${pos.x * 12.5}%`, top: `${pos.y * 12.5}%` }}
                      className="absolute w-[12.5%] h-[12.5%] flex items-center justify-center"
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-300" />
                    </div>
                  ))}
                </div>
              )}

              {/* Layer 3: Memoized Chess Pieces Layer */}
              <div className="absolute inset-0 pointer-events-none">
                {units.map((unit) => {
                  const isSelected = unit.id === selectedUnitId;
                  const isThreatTarget = threatMap.has(unit.id);
                  const isAbilityEnemyTarget =
                    abilityTargeting && abilityTargetSet.has(posKey(unit.position.x, unit.position.y));
                  const isDragHoverTarget =
                    isThreatTarget && hoverKey === posKey(unit.position.x, unit.position.y);
                  const isHoveredPreviewTarget =
                    isThreatTarget && (isDragHoverTarget || hoveredTargetId === unit.id);
                  const isDraggingOrigin = unit.id === draggingUnitId;
                  const isActiveAi = unit.id === activeAiUnitId;
                  const canDrag =
                    !abilityTargeting &&
                    unit.owner === Player.HUMAN &&
                    currentTurn === Player.HUMAN &&
                    !(unit.hasMoved && unit.hasAttacked) &&
                    !isAiThinking &&
                    !combatAnimation?.active;

                  const isAttacking = Boolean(combatAttacker && unit.id === combatAttacker.id);
                  const isHit = Boolean(combatDefender && unit.id === combatDefender.id);
                  const opponentX = isAttacking
                    ? combatDefender?.position.x
                    : isHit
                      ? combatAttacker?.position.x
                      : undefined;
                  const opponentY = isAttacking
                    ? combatDefender?.position.y
                    : isHit
                      ? combatAttacker?.position.y
                      : undefined;

                  let previewDmg: number | null = null;
                  let previewFinish = false;
                  if (isHoveredPreviewTarget && activeUnit) {
                    const attackPos = threatMap.get(unit.id);
                    const forecast = previewCombat(activeUnit, unit, tiles, attackPos);
                    previewDmg = forecast.attackerDamage;
                    previewFinish = forecast.willKill || forecast.willRout;
                  }

                  return (
                    <div
                      key={unit.id}
                      style={{
                        transform: `translate3d(${unit.position.x * 100}%, ${unit.position.y * 100}%, 0)`,
                      }}
                      className={`absolute top-0 left-0 w-[12.5%] h-[12.5%] p-[3px] md:p-1 pointer-events-auto ${
                        isDraggingOrigin ? '' : 'transition-transform duration-150 ease-out'
                      } ${
                        isAttacking || isHit
                          ? 'z-40'
                          : isSelected || isDragHoverTarget || isAbilityEnemyTarget
                            ? 'z-20'
                            : 'z-10'
                      }`}
                    >
                      <UnitComponent
                        unit={unit}
                        isSelected={isSelected}
                        isTarget={isThreatTarget || isAbilityEnemyTarget}
                        isDragTarget={isDragHoverTarget}
                        isDraggingOrigin={isDraggingOrigin}
                        isActiveAi={isActiveAi}
                        canDrag={canDrag}
                        previewDamage={previewDmg}
                        previewWillFinish={previewFinish}
                        onUnitPointerDown={handleUnitPointerDown}
                        onUnitMouseEnter={handleUnitMouseEnter}
                        onUnitMouseLeave={handleUnitMouseLeave}
                        isAttacking={isAttacking}
                        isHit={isHit}
                        opponentX={opponentX}
                        opponentY={opponentY}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Layer 4: Direct-DOM Floating Dragged Piece */}
              <div
                ref={floatingGhostRef}
                style={{ opacity: 0, transform: 'translate3d(0, 0, 0)' }}
                className="absolute top-0 left-0 w-[12.5%] h-[12.5%] p-[3px] md:p-1 pointer-events-none z-50 will-change-transform"
              >
                {draggingUnit && (
                  <UnitComponent
                    unit={draggingUnit}
                    isSelected={true}
                    isTarget={false}
                    isDragTarget={false}
                    isDraggingOrigin={false}
                    isFloatingGhost={true}
                    isActiveAi={false}
                    canDrag={false}
                  />
                )}
              </div>

              {/* Layer 5: Isolated VFX Layer */}
              <BoardVfxLayer gridRef={gridRef} />
            </div>
          </div>

          {/* File Coordinates (A-H) */}
          <div
            aria-hidden="true"
            className="hidden sm:grid grid-cols-8 pt-1.5 px-2 text-center text-[11px] font-mono text-amber-200/45"
          >
            {COL_LABELS.map((col) => (
              <span key={col}>{col}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Isolated Compact Quick-Bar */}
      <BoardQuickBar />
    </div>
  );
};
