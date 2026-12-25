import React from 'react';
import { AlertTriangle, Shield } from 'lucide-react';
import { Player, Position, Unit, UnitType } from '../types';
import { MORALE, UNIT_STATS, formatCoord } from '../constants';
import { UnitIcon } from './UnitIcon';

interface UnitComponentProps {
  unit: Unit;
  isSelected: boolean;
  isTarget: boolean;
  isDragTarget: boolean;
  isDraggingOrigin: boolean;
  isFloatingGhost?: boolean;
  isActiveAi: boolean;
  canDrag: boolean;
  previewDamage?: number | null;
  previewWillFinish?: boolean;
  onUnitPointerDown?: (unit: Unit, e: React.PointerEvent<HTMLDivElement>) => void;
  onUnitMouseEnter?: (unit: Unit) => void;
  onUnitMouseLeave?: (unitId: string) => void;
  isAttacking?: boolean;
  isHit?: boolean;
  opponentX?: number;
  opponentY?: number;
}

const TRIM_BY_TYPE: Record<UnitType, string> = {
  [UnitType.HEAVY_INFANTRY]: 'border-slate-200/80',
  [UnitType.CROSSBOW]: 'border-amber-300/85',
  [UnitType.ARCHER]: 'border-emerald-300/80',
  [UnitType.MAGE]: 'border-violet-300/85',
  [UnitType.PIKEMAN]: 'border-orange-300/80',
  [UnitType.CAVALRY]: 'border-sky-300/85',
  [UnitType.INFANTRY]: 'border-white/40',
};

export const UnitComponent: React.FC<UnitComponentProps> = React.memo(
  ({
    unit,
    isSelected,
    isTarget,
    isDragTarget,
    isDraggingOrigin,
    isFloatingGhost = false,
    isActiveAi,
    canDrag,
    previewDamage,
    previewWillFinish = false,
    onUnitPointerDown,
    onUnitMouseEnter,
    onUnitMouseLeave,
    isAttacking = false,
    isHit = false,
    opponentX,
    opponentY,
  }) => {
    const stats = UNIT_STATS[unit.type];
    const isHuman = unit.owner === Player.HUMAN;
    const isPanicking = unit.morale <= MORALE.PANIC_THRESHOLD;
    const isFortified = (unit.fortifiedTurns ?? 0) > 0;
    const isExhausted = isHuman && unit.hasMoved && unit.hasAttacked;
    const isReadyHuman = isHuman && !isExhausted;

    let attackTransform: string | undefined;
    if (isAttacking && opponentX !== undefined && opponentY !== undefined) {
      const dx = Math.sign(opponentX - unit.position.x);
      const dy = Math.sign(opponentY - unit.position.y);
      if (stats.isRanged) {
        attackTransform = `translate3d(${-dx * 7}px, ${-dy * 7}px, 0) scale(0.95)`;
      } else {
        const dist = unit.type === UnitType.CAVALRY ? 26 : 18;
        attackTransform = `translate3d(${dx * dist}px, ${dy * dist}px, 0) scale(1.08)`;
      }
    }

    // Flat crisp tabletop piece styling — ZERO CSS filter: drop-shadow passes!
    const factionBg = isHuman
      ? 'bg-gradient-to-b from-[#2563EB] to-[#173B99] shadow-sm'
      : 'bg-gradient-to-b from-[#DC2626] to-[#8A1616] shadow-sm';

    const ringState = isFloatingGhost
      ? 'ring-2 ring-amber-300 shadow-xl'
      : isDragTarget
        ? 'ring-2 ring-amber-300'
        : isSelected
          ? 'ring-2 ring-amber-400'
          : isTarget
            ? 'ring-2 ring-rose-400'
            : isFortified
              ? 'ring-2 ring-cyan-300'
              : isActiveAi
                ? 'ring-2 ring-amber-300'
                : '';

    const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
    const moralePct = Math.max(0, Math.min(100, unit.morale));

    return (
      <div
        role="button"
        tabIndex={isFloatingGhost ? -1 : 0}
        onPointerDown={onUnitPointerDown ? (e) => onUnitPointerDown(unit, e) : undefined}
        onMouseEnter={onUnitMouseEnter ? () => onUnitMouseEnter(unit) : undefined}
        onMouseLeave={onUnitMouseLeave ? () => onUnitMouseLeave(unit.id) : undefined}
        aria-label={`${stats.name} (${isHuman ? 'Oyuncu' : 'Rakip'}), ${formatCoord(unit.position)}, Can ${unit.hp}/${unit.maxHp}`}
        style={attackTransform ? { transform: attackTransform } : undefined}
        className={`
          relative w-full h-full rounded-lg border-[1.5px] ${TRIM_BY_TYPE[unit.type]} ${factionBg} ${ringState}
          flex flex-col items-center justify-between px-1 py-1 md:px-1.5 md:py-1
          select-none touch-none transition-transform duration-150 ease-out
          focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-400
          ${canDrag ? 'cursor-grab active:cursor-grabbing' : isTarget ? 'cursor-crosshair' : 'cursor-pointer'}
          ${isDraggingOrigin ? 'opacity-25 scale-95' : isExhausted ? 'opacity-50' : 'opacity-100'}
          ${isHit ? 'animate-hit-shake' : ''}
        `}
      >
        {isHit && (
          <div className="absolute inset-0 rounded-lg bg-white/85 pointer-events-none z-20 animate-hit-flash" />
        )}

        {previewDamage != null && (
          <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 px-1.5 py-0.5 rounded bg-[#0E131B] border border-amber-400 text-[10px] font-mono font-bold text-amber-300 whitespace-nowrap leading-none pointer-events-none">
            {previewWillFinish ? `-${previewDamage} !` : `-${previewDamage}`}
          </div>
        )}

        {/* Top row: HP numeric + fortify / panic / ready cue */}
        <div className="w-full flex items-center justify-between text-[9px] md:text-[10px] font-mono font-bold leading-none tabular-nums pointer-events-none">
          <span className="text-white">{unit.hp}</span>
          <div className="flex items-center gap-0.5">
            {isFortified && (
              <Shield size={10} className="text-cyan-200 fill-cyan-400/35" aria-label="Mızrak Duvarı aktif" />
            )}
            {isPanicking ? (
              <AlertTriangle size={10} className="text-amber-300" aria-label="Düşük moral" />
            ) : isReadyHuman && unit.hasMoved && !unit.hasAttacked ? (
              <span className="text-[8px] font-sans font-bold text-amber-200">ATK</span>
            ) : null}
          </div>
        </div>

        {/* Center unmistakable unit silhouette + short label */}
        <div className="text-white my-auto pointer-events-none flex flex-col items-center justify-center">
          <UnitIcon type={unit.type} size={26} className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7" />
          <span className="hidden sm:block text-[9px] font-semibold tracking-tight leading-none text-white/95 mt-0.5">
            {stats.shortLabel}
          </span>
        </div>

        {/* Bottom HP & Morale Bars */}
        <div className="w-full flex flex-col gap-[2px] pointer-events-none">
          <div className="w-full h-1 md:h-[5px] bg-black/60 rounded-[2px] overflow-hidden">
            <div
              className={`h-full ${
                hpPct > 45 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-rose-400'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <div className="w-full h-[3px] bg-black/55 rounded-[2px] overflow-hidden">
            <div
              className={`h-full ${isPanicking ? 'bg-amber-400' : 'bg-sky-300'}`}
              style={{ width: `${moralePct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }
);
