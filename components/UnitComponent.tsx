
import React from 'react';
import { Unit, UnitType, Player, Position } from '../types';
import { UNIT_STATS, MORALE } from '../constants';
import { Sword, Crosshair, Shield, Zap, User, Cpu, ArrowUp, Target, Frown } from 'lucide-react';

interface UnitComponentProps {
  unit: Unit;
  isSelected: boolean;
  isTarget?: boolean;
  onClick: () => void;
  combatState?: {
    isAttacking: boolean;
    isHit: boolean;
    opponentPos?: Position; // The position of the enemy involved in combat
  };
}

export const UnitComponent: React.FC<UnitComponentProps> = ({ unit, isSelected, isTarget, onClick, combatState }) => {
  const stats = UNIT_STATS[unit.type];
  const isHuman = unit.owner === Player.HUMAN;
  const isPanicking = unit.morale <= MORALE.PANIC_THRESHOLD;
  
  // Icon selection
  const renderIcon = () => {
    const size = 20;
    switch (unit.type) {
      case UnitType.INFANTRY: return <Sword size={size} />;
      case UnitType.CAVALRY: return <span style={{fontSize: '20px'}}>🐎</span>;
      case UnitType.CROSSBOW: return <Crosshair size={size} />;
      case UnitType.ARCHER: return <Target size={size} />;
      case UnitType.HEAVY_INFANTRY: return <Shield size={size} />;
      case UnitType.MAGE: return <Zap size={size} />;
      case UnitType.PIKEMAN: return <ArrowUp size={size} strokeWidth={3} className="text-white" />; 
      default: return <Sword size={size} />;
    }
  };

  // --- Animation Logic ---
  let transformStyle = {};
  let animationClass = "transition-all duration-300 ease-out"; 

  // Calculate vector to opponent
  let dx = 0;
  let dy = 0;
  
  if (combatState?.opponentPos) {
    dx = combatState.opponentPos.x - unit.position.x;
    dy = combatState.opponentPos.y - unit.position.y;
  }

  if (combatState?.isAttacking) {
    // --- Attacker Animations ---
    let moveScale = 0.0;
    let scaleEffect = 1.0;
    
    if (unit.type === UnitType.CAVALRY) {
      moveScale = 0.7; // Heavy charge
      scaleEffect = 1.2;
    } else if (unit.type === UnitType.CROSSBOW || unit.type === UnitType.MAGE || unit.type === UnitType.ARCHER) {
      moveScale = -0.15; // Recoil backwards for ranged
      scaleEffect = 0.95;
    } else if (unit.type === UnitType.PIKEMAN) {
      moveScale = 0.4; // Sharp poke
      scaleEffect = 1.0;
    } else {
      // Infantry / Heavy
      moveScale = 0.5; 
      scaleEffect = 1.1;
    }

    const xMove = dx * 100 * moveScale; 
    const yMove = dy * 100 * moveScale;
    
    transformStyle = {
      transform: `translate(${xMove}%, ${yMove}%) scale(${scaleEffect})`,
      zIndex: 50
    };
    animationClass = "transition-transform duration-200 cubic-bezier(0.19, 1, 0.22, 1)"; 

  } else if (combatState?.isHit) {
    // --- Defender Animations (Knockback) ---
    const knockbackScale = -0.15; // Move slightly away from attacker
    const xMove = dx * 100 * knockbackScale;
    const yMove = dy * 100 * knockbackScale;

    transformStyle = {
      transform: `translate(${xMove}%, ${yMove}%) scale(0.95)`,
    };
    
    animationClass = "animate-impact z-40 transition-transform duration-100";
  } else if (isPanicking) {
    // Panic Shake
    animationClass += " animate-[shake-hit_0.5s_ease-in-out_infinite]";
  }

  // Dynamic Classes
  const baseClasses = "relative w-full h-full rounded-xl shadow-xl flex flex-col items-center justify-center cursor-pointer z-10 overflow-hidden";
  
  const colorClasses = isHuman 
    ? 'bg-gradient-to-br from-blue-500 to-blue-700 shadow-blue-900/50 border-t border-blue-400' 
    : 'bg-gradient-to-br from-red-500 to-red-700 shadow-red-900/50 border-t border-red-400';

  // Distinct borders for special classes
  let borderClass = '';
  if (unit.type === UnitType.HEAVY_INFANTRY) borderClass = 'border-4 border-stone-400';
  if (unit.type === UnitType.MAGE) borderClass = 'border-2 border-purple-300';
  if (unit.type === UnitType.PIKEMAN) borderClass = 'border-2 border-amber-600';
  if (unit.type === UnitType.ARCHER) borderClass = 'border-2 border-emerald-600';

  const ringClasses = isSelected 
    ? 'ring-4 ring-yellow-400 scale-110 z-20 shadow-yellow-500/50' 
    : isTarget 
      ? 'ring-4 ring-red-500 scale-105 animate-pulse z-20' 
      : 'hover:scale-105 hover:shadow-2xl';

  const isExhausted = (unit.hasMoved && unit.hasAttacked);
  const opacityClass = isExhausted ? 'opacity-60 grayscale-[0.5]' : 'opacity-100';

  const angle = Math.atan2(dy, dx) * (180 / Math.PI);

  const tooltipPosition = unit.position.y < 1 ? 'top-full mt-2' : 'bottom-full mb-2';

  return (
    <div 
      onClick={onClick} 
      className={`group relative w-full h-full ${animationClass}`} 
      style={transformStyle}
    >
      <div className={`${baseClasses} ${colorClasses} ${borderClass} ${ringClasses} ${opacityClass}`}>
        <div className="absolute inset-1 rounded-lg bg-black/10 pointer-events-none" />

        {/* --- ATTACKER FLOURISHES --- */}
        {combatState?.isAttacking && unit.type === UnitType.CAVALRY && (
          <div className="absolute inset-0 opacity-50 speed-lines mix-blend-overlay" style={{ transform: `rotate(${angle}deg)` }} />
        )}

        {combatState?.isAttacking && (unit.type === UnitType.CROSSBOW || unit.type === UnitType.ARCHER) && (
          <div 
            className="absolute w-6 h-6 bg-yellow-300 rounded-full blur-sm opacity-80"
            style={{ transform: `translate(${dx * 40}px, ${dy * 40}px)`, boxShadow: '0 0 15px #fcd34d' }} 
          />
        )}

        {combatState?.isAttacking && unit.type === UnitType.MAGE && (
          <div 
            className="absolute w-12 h-12 bg-purple-500 rounded-full blur-md opacity-60 animate-ping"
            style={{ transform: `translate(${dx * 30}px, ${dy * 30}px)` }} 
          />
        )}

        {combatState?.isAttacking && unit.type === UnitType.PIKEMAN && (
          <div 
            className="absolute w-1 h-16 bg-white rounded-full blur-[1px] opacity-90"
            style={{ 
              transform: `rotate(${angle + 90}deg) translateY(-30px)`,
              boxShadow: '0 0 10px white' 
            }} 
          />
        )}
        
        {combatState?.isAttacking && (unit.type === UnitType.INFANTRY || unit.type === UnitType.HEAVY_INFANTRY) && (
          <div 
             className="absolute w-[150%] h-full border-4 border-white/60 rounded-[50%] opacity-0 animate-ping"
             style={{ 
               transform: `rotate(${angle}deg) translateX(20%)`,
               borderLeftColor: 'transparent',
               borderRightColor: 'transparent',
               animationDuration: '0.3s'
             }} 
          />
        )}

        {/* --- DEFENDER IMPACT --- */}
        {combatState?.isHit && (
          <div className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none">
             <div className="w-[140%] h-1 bg-white absolute rotate-45 shadow-[0_0_15px_white]" />
             <div className="w-[140%] h-1 bg-white absolute -rotate-45 shadow-[0_0_15px_white]" />
             <div className="absolute inset-0 bg-red-500/30 mix-blend-overlay" />
          </div>
        )}
        
        {/* Panic Indicator */}
        {isPanicking && (
          <div className="absolute -top-1 -left-1 z-30 bg-purple-900 rounded-full p-0.5 animate-bounce shadow-sm shadow-black">
            <Frown size={10} className="text-purple-200" />
          </div>
        )}

        {/* Icon */}
        <div className="relative z-10 text-white drop-shadow-md mb-0.5 transition-transform">
          {renderIcon()}
        </div>
        
        {/* Health Bar */}
        <div className="relative z-10 w-4/5 h-1 bg-black/50 rounded-full overflow-hidden backdrop-blur-sm border border-white/10 mb-[2px]">
          <div 
            className={`h-full transition-all duration-500 ease-out ${isHuman ? 'bg-emerald-400' : 'bg-orange-400'}`} 
            style={{ width: `${(unit.hp / unit.maxHp) * 100}%` }}
          />
        </div>

        {/* Morale Bar */}
        <div className="relative z-10 w-3/5 h-0.5 bg-black/50 rounded-full overflow-hidden backdrop-blur-sm">
          <div 
            className={`h-full transition-all duration-500 ease-out ${isPanicking ? 'bg-purple-400 animate-pulse' : 'bg-sky-400'}`} 
            style={{ width: `${unit.morale}%` }}
          />
        </div>
      </div>

      {/* --- HOVER TOOLTIP --- */}
      {!combatState?.isAttacking && !combatState?.isHit && (
        <div className={`
          absolute ${tooltipPosition} left-1/2 -translate-x-1/2 
          z-[100] w-max
          bg-gray-900/95 text-white text-[10px] rounded-md px-2 py-1.5
          border border-gray-600 shadow-[0_4px_10px_rgba(0,0,0,0.5)] 
          opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none
          flex flex-col gap-1 scale-95 group-hover:scale-100 origin-bottom
        `}>
          <div className="flex items-center justify-between gap-3 border-b border-gray-700 pb-1 mb-0.5">
            <span className="font-bold text-yellow-400 uppercase tracking-wider">{stats.name}</span>
            <span className={`${isHuman ? 'text-blue-300' : 'text-red-300'}`}>{isHuman ? 'P1' : 'CPU'}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-gray-300 font-mono leading-tight">
            <span>HP: <span className="text-white font-bold">{unit.hp}/{unit.maxHp}</span></span>
            <span>MOR: <span className={`${isPanicking ? 'text-purple-400' : 'text-sky-400'} font-bold`}>{Math.floor(unit.morale)}</span></span>
            <span>DMG: <span className="text-white font-bold">{stats.damage}</span></span>
            <span>RNG: <span className="text-white font-bold">{stats.attackRange}</span></span>
            <span>MOV: <span className="text-white font-bold">{stats.moveRange}</span></span>
          </div>
          {isPanicking && <div className="text-purple-400 font-bold text-center border-t border-gray-700 mt-1 pt-0.5">PANICKING!</div>}
        </div>
      )}
    </div>
  );
};
