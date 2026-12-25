import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Undo2, X } from 'lucide-react';
import { Player, Position, Tile, Unit, UnitType } from '../types';
import { BOARD_SIZE, COL_LABELS, UNIT_ABILITIES, UNIT_STATS } from '../constants';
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
import { TerrainTileArt } from './TerrainTileArt';
import { UnitComponent } from './UnitComponent';

const posKey = (x: number, y: number) => `${x},${y}`;

// Memoized 64-tile procedural SVG map — rendered ONCE per match!
const StaticTerrainLayer = React.memo(({ tiles }: { tiles: Tile[][] }) => {
  return (
    <div className="grid grid-cols-8 grid-rows-8 w-full h-full pointer-events-none">
      {tiles.map((row, y) =>
        row.map((tile, x) => <TerrainTileArt key={posKey(x, y)} tile={tile} tiles={tiles} />)
      )}
    </div>
  );
});

interface DragSession {
  unit: Unit;
  wasAlreadySelected: boolean;
  startClientX: number;
  startClientY: number;
  boardRect: DOMRect;
  hasMovedEnough: boolean;
  lastHoverKey: string;
}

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
  const damagePopups = useGameStore((s) => s.damagePopups);
  const projectiles = useGameStore((s) => s.projectiles);
  const tileBursts = useGameStore((s) => s.tileBursts);
  const boardShake = useGameStore((s) => s.boardShake);
  const undoCount = useGameStore((s) => s.undoStack.length);

  const selectUnit = useGameStore((s) => s.selectUnit);
  const moveUnitTo = useGameStore((s) => s.moveUnitTo);
  const commandUnitAttack = useGameStore((s) => s.commandUnitAttack);
  const castUnitAbility = useGameStore((s) => s.castUnitAbility);
  const toggleAbilityTargeting = useGameStore((s) => s.toggleAbilityTargeting);
  const cancelAbilityTargeting = useGameStore((s) => s.cancelAbilityTargeting);
  const undoLastMove = useGameStore((s) => s.undoLastMove);
  const handleTileClick = useGameStore((s) => s.handleTileClick);
  const handleUnitClick = useGameStore((s) => s.handleUnitClick);
  const setHoveredTarget = useGameStore((s) => s.setHoveredTarget);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const floatingGhostRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);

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

  // Ability target tiles when targeting mode is active
  const abilityTargetSet = useMemo(() => {
    const set = new Set<string>();
    if (!abilityTargeting || !activeUnit || !canUseAbility) return set;
    const targets = getAbilityTargetTiles(activeUnit, units);
    for (let i = 0; i < targets.length; i++) {
      set.add(posKey(targets[i].x, targets[i].y));
    }
    return set;
  }, [abilityTargeting, activeUnit, canUseAbility, units]);

  // Live AoE blast zone or Knockback pushback preview when hovering in ability mode
  const abilityPreviewSet = useMemo(() => {
    const set = new Set<string>();
    if (!abilityTargeting || !activeUnit || !activeAbility || !hoverCell) return set;
    const hKey = posKey(hoverCell.x, hoverCell.y);
    if (!abilityTargetSet.has(hKey)) return set;

    if (activeAbility.targetMode === 'TILE_AOE') {
      const blast = getCrossAoETiles(hoverCell);
      for (const p of blast) set.add(posKey(p.x, p.y));
    } else if (activeAbility.id === 'SHOCK_CHARGE') {
      const kb = computeKnockback(activeUnit.position, hoverCell, units, tiles);
      set.add(posKey(kb.knockedPos.x, kb.knockedPos.y));
    } else {
      set.add(hKey);
    }
    return set;
  }, [abilityTargeting, activeUnit, activeAbility, hoverCell, abilityTargetSet, units, tiles]);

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
  }, [abilityTargeting, activeUnit, units, tiles, currentTurn, isAiThinking, combatAnimation?.active]);

  const reachableSet = useMemo(() => {
    const set = new Set<string>();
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

  const previewPathSet = useMemo(() => {
    const set = new Set<string>();
    if (abilityTargeting || !activeUnit || !hoverCell) return set;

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

    if (destination) {
      const path = getPath(activeUnit.position, destination, units, tiles, activeUnit.owner);
      for (let i = 1; i < path.length; i++) {
        set.add(posKey(path[i].x, path[i].y));
      }
    }
    return set;
  }, [abilityTargeting, activeUnit, hoverCell, reachableSet, threatMap, units, tiles]);

  const latestRef = useRef({
    units,
    reachableSet,
    threatMap,
    selectUnit,
    moveUnitTo,
    commandUnitAttack,
    setHoveredTarget,
  });
  latestRef.current = {
    units,
    reachableSet,
    threatMap,
    selectUnit,
    moveUnitTo,
    commandUnitAttack,
    setHoveredTarget,
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const dx = e.clientX - session.startClientX;
      const dy = e.clientY - session.startClientY;

      if (!session.hasMovedEnough && Math.hypot(dx, dy) < 5) {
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
        floatingGhostRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1.1)`;
        floatingGhostRef.current.style.opacity = '1';
      }

      const col = Math.floor((e.clientX - rect.left) / cellSize);
      const row = Math.floor((e.clientY - rect.top) / cellSize);
      const inside = col >= 0 && col < BOARD_SIZE && row >= 0 && row < BOARD_SIZE;
      const nextKey = inside ? posKey(col, row) : '';

      if (nextKey !== session.lastHoverKey) {
        session.lastHoverKey = nextKey;
        if (inside) {
          const nextPos = { x: col, y: row };
          setHoverCell(nextPos);
          const hoveredUnit = getUnitAt(latestRef.current.units, nextPos);
          if (hoveredUnit && latestRef.current.threatMap.has(hoveredUnit.id)) {
            latestRef.current.setHoveredTarget(hoveredUnit.id);
          } else {
            latestRef.current.setHoveredTarget(null);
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
      const unitAtDrop = getUnitAt(latestRef.current.units, dropPos);

      if (unitAtDrop && latestRef.current.threatMap.has(unitAtDrop.id)) {
        latestRef.current.commandUnitAttack(session.unit.id, unitAtDrop.id);
        return;
      }

      if (latestRef.current.reachableSet.has(posKey(col, row))) {
        latestRef.current.moveUnitTo(session.unit.id, dropPos);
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

  const handleUnitPointerDown = useCallback(
    (unit: Unit, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (combatAnimation?.active || isAiThinking) return;

      // If casting a targeted ability, clicking an eligible target fires it immediately!
      if (abilityTargeting && selectedUnitId) {
        if (abilityTargetSet.has(posKey(unit.position.x, unit.position.y))) {
          castUnitAbility(selectedUnitId, unit.position);
        } else {
          cancelAbilityTargeting();
        }
        return;
      }

      const isDraggable =
        unit.owner === Player.HUMAN &&
        currentTurn === Player.HUMAN &&
        !(unit.hasMoved && unit.hasAttacked);

      if (!isDraggable) {
        handleUnitClick(unit);
        return;
      }

      const rect = gridRef.current?.getBoundingClientRect();
      if (!rect) {
        handleUnitClick(unit);
        return;
      }

      const wasAlreadySelected = selectedUnitId === unit.id;
      if (!wasAlreadySelected) {
        selectUnit(unit.id);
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
        floatingGhostRef.current.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1.1)`;
      }
    },
    [
      combatAnimation?.active,
      isAiThinking,
      abilityTargeting,
      selectedUnitId,
      abilityTargetSet,
      castUnitAbility,
      cancelAbilityTargeting,
      currentTurn,
      handleUnitClick,
      selectUnit,
    ]
  );

  const draggingUnit = draggingUnitId ? units.find((u) => u.id === draggingUnitId) ?? null : null;
  const boardSizePx = gridRef.current?.clientWidth ?? 560;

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
          {/* Handcrafted War-Table Board Frame */}
          <div
            className={`relative aspect-square w-full bg-[#1C1712] rounded-xl border-2 border-[#4B3D2C] ring-1 ring-amber-500/20 shadow-[0_14px_38px_rgba(0,0,0,0.6)] p-1.5 md:p-2 ${
              boardShake ? 'animate-board-shake' : ''
            }`}
          >
            <div ref={gridRef} className="relative w-full h-full rounded-[6px] overflow-hidden">
              {/* Layer 1: Static Procedural SVG Tabletop Terrain */}
              <StaticTerrainLayer tiles={tiles} />

              {/* Layer 2: Interactive Highlights, AoE Previews & Click Layer */}
              <div
                onMouseLeave={() => {
                  if (!dragSessionRef.current) setHoverCell(null);
                }}
                className="absolute inset-0 grid grid-cols-8 grid-rows-8"
              >
                {tiles.map((row, y) =>
                  row.map((_, x) => {
                    const key = posKey(x, y);
                    const isReachable = reachableSet.has(key);
                    const isAbilityTarget = abilityTargetSet.has(key);
                    const isAbilityBlast = abilityPreviewSet.has(key);
                    const isPathStep = previewPathSet.has(key);
                    const isHovered = hoverCell !== null && hoverCell.x === x && hoverCell.y === y;
                    const isOriginOfDrag =
                      draggingUnit !== null &&
                      draggingUnit.position.x === x &&
                      draggingUnit.position.y === y;

                    return (
                      <div
                        key={key}
                        onClick={() => {
                          if (abilityTargeting) {
                            if (isAbilityTarget && selectedUnitId) {
                              castUnitAbility(selectedUnitId, { x, y });
                            } else {
                              cancelAbilityTargeting();
                            }
                            return;
                          }
                          if (isReachable) handleTileClick({ x, y });
                        }}
                        onMouseEnter={() => {
                          if (!dragSessionRef.current && (isReachable || isAbilityTarget || selectedUnitId)) {
                            setHoverCell({ x, y });
                          }
                        }}
                        className={`relative w-full h-full ${
                          isAbilityTarget
                            ? 'cursor-crosshair'
                            : isReachable
                              ? 'cursor-pointer'
                              : ''
                        }`}
                      >
                        {isReachable && (
                          <div
                            className={`absolute inset-[2px] rounded-[4px] border pointer-events-none ${
                              isHovered
                                ? 'bg-amber-400/30 border-amber-300'
                                : 'bg-sky-400/20 border-sky-300/65'
                            }`}
                          />
                        )}

                        {isAbilityTarget && !isAbilityBlast && (
                          <div className="absolute inset-[2px] rounded-[4px] border border-amber-400/70 bg-amber-500/15 pointer-events-none" />
                        )}

                        {isAbilityBlast && (
                          <div className="absolute inset-[1px] rounded-[4px] border-2 border-orange-300 bg-orange-500/40 pointer-events-none" />
                        )}

                        {isOriginOfDrag && (
                          <div className="absolute inset-[2px] rounded-[4px] border border-dashed border-amber-300/75 pointer-events-none" />
                        )}

                        {isPathStep && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.95)]" />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Layer 3: GPU-Composited Chess Pieces Layer */}
              <div className="absolute inset-0 pointer-events-none">
                {units.map((unit) => {
                  const isSelected = unit.id === selectedUnitId;
                  const isThreatTarget = threatMap.has(unit.id);
                  const isAbilityEnemyTarget =
                    abilityTargeting && abilityTargetSet.has(posKey(unit.position.x, unit.position.y));
                  const isDragHoverTarget =
                    isThreatTarget &&
                    hoverCell !== null &&
                    hoverCell.x === unit.position.x &&
                    hoverCell.y === unit.position.y;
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

                  let combatState:
                    | { isAttacking: boolean; isHit: boolean; opponentPos?: Position }
                    | undefined;
                  if (combatAnimation?.active) {
                    if (unit.id === combatAnimation.attackerId) {
                      const defender = units.find((u) => u.id === combatAnimation.defenderId);
                      combatState = {
                        isAttacking: true,
                        isHit: false,
                        opponentPos: defender?.position,
                      };
                    } else if (unit.id === combatAnimation.defenderId) {
                      const attacker = units.find((u) => u.id === combatAnimation.attackerId);
                      combatState = {
                        isAttacking: false,
                        isHit: true,
                        opponentPos: attacker?.position,
                      };
                    }
                  }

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
                      className={`absolute top-0 left-0 w-[12.5%] h-[12.5%] p-[3px] md:p-1 pointer-events-auto will-change-transform ${
                        isDraggingOrigin ? '' : 'transition-transform duration-200 ease-out'
                      } ${
                        combatState?.isAttacking || combatState?.isHit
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
                        onPointerDown={(e) => handleUnitPointerDown(unit, e)}
                        onMouseEnter={() => {
                          if (!dragSessionRef.current) {
                            setHoverCell(unit.position);
                            if (isThreatTarget) setHoveredTarget(unit.id);
                          }
                        }}
                        onMouseLeave={() => {
                          if (!dragSessionRef.current && isThreatTarget) {
                            setHoveredTarget(null);
                          }
                        }}
                        combatState={combatState}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Layer 4: Direct-DOM Floating Dragged Piece (120Hz) */}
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

              {/* Layer 5: Tile Burst Effects (Fireball, Heal, Shield, Volley, Collision) */}
              <div className="absolute inset-0 pointer-events-none z-40">
                {tileBursts.map((burst) => {
                  const burstStyle = (() => {
                    switch (burst.kind) {
                      case 'FIRE':
                        return 'bg-orange-500/65 border-2 border-amber-200 shadow-[inset_0_0_18px_rgba(251,146,60,0.95)]';
                      case 'HEAL':
                        return 'bg-emerald-400/40 border-2 border-emerald-200';
                      case 'SHIELD':
                        return 'bg-cyan-400/40 border-2 border-cyan-200';
                      case 'VOLLEY':
                        return 'bg-amber-300/35 border border-amber-200';
                      case 'COLLISION':
                        return 'bg-rose-500/55 border-2 border-amber-200';
                    }
                  })();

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

              {/* Layer 6: Pure CSS GPU Ranged Projectiles */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden z-40">
                {projectiles.map((proj) => {
                  const cell = boardSizePx / BOARD_SIZE;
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
                      className="absolute top-0 left-0 animate-projectile will-change-transform"
                    >
                      {isFireball ? (
                        <div className="-translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-gradient-to-br from-amber-200 via-orange-500 to-rose-600 ring-2 ring-amber-200 shadow-[0_0_18px_rgba(249,115,22,0.95)]" />
                      ) : isMage ? (
                        <div className="-translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-violet-400 ring-2 ring-white/80 shadow-[0_0_12px_rgba(167,139,250,0.95)]" />
                      ) : isPierce ? (
                        <div className="-translate-x-1/2 -translate-y-1/2 h-[4px] w-9 rounded-full bg-gradient-to-r from-amber-500 via-yellow-200 to-white shadow-[0_0_12px_rgba(251,191,36,0.95)]" />
                      ) : (
                        <div
                          className={`-translate-x-1/2 -translate-y-1/2 h-[3px] w-7 rounded-full ${
                            proj.unitType === UnitType.CROSSBOW
                              ? 'bg-gradient-to-r from-amber-500 via-amber-200 to-white'
                              : 'bg-gradient-to-r from-emerald-400 via-slate-100 to-white'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Layer 7: Pure CSS GPU Floating Damage / Heal Popups */}
              <div className="absolute inset-0 pointer-events-none overflow-visible z-50">
                {damagePopups.map((popup) => (
                  <div
                    key={popup.id}
                    style={{
                      left: `${(popup.position.x + 0.5) * 12.5}%`,
                      top: `${popup.position.y * 12.5 + 2}%`,
                    }}
                    className="absolute flex flex-col items-center animate-dmg-float will-change-transform"
                  >
                    {popup.label && (
                      <span
                        className={`text-[10px] font-bold tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                          popup.isHeal ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {popup.label}
                      </span>
                    )}
                    <span
                      className={`font-mono font-bold tabular-nums leading-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] ${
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

      {/* Compact Tactical Quick-Bar directly below board */}
      <div className="w-full max-w-[min(92vw,660px)] lg:max-w-[min(74vh,660px)] flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        {activeUnit && activeUnit.owner === Player.HUMAN && activeAbility ? (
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
              {(activeUnit.abilityCooldown ?? 0) > 0 && (
                <span className="font-mono text-[11px] tabular-nums">
                  ({activeUnit.abilityCooldown}t)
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
            Taşı sürükleyip bırak veya tıkla · <span className="font-mono text-slate-300">Q</span> Yetenek · <span className="font-mono text-slate-300">Space</span> Tur Bitir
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
    </div>
  );
};
