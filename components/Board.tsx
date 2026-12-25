
import React, { useState } from 'react';
import { GameState, Position, TerrainType, Unit } from '../types';
import { UnitComponent } from './UnitComponent';
import { getUnitAt, isPositionEqual, getPath } from '../services/gameEngine';
import { Trees, Mountain, Waves, Tent } from 'lucide-react';

interface BoardProps {
  gameState: GameState;
  reachableTiles: Position[];
  attackableUnits: Unit[];
  onTileClick: (pos: Position) => void;
  onUnitClick: (unit: Unit) => void;
}

export const Board: React.FC<BoardProps> = ({ 
  gameState, 
  reachableTiles, 
  attackableUnits,
  onTileClick, 
  onUnitClick 
}) => {
  const [hoveredPath, setHoveredPath] = useState<Position[]>([]);
  const selectedUnit = gameState.units.find(u => u.id === gameState.selectedUnitId);

  const handleTileHover = (pos: Position) => {
    if (selectedUnit && reachableTiles.some(p => isPositionEqual(p, pos))) {
      // Calculate path
      const path = getPath(selectedUnit.position, pos, gameState.units, gameState.tiles);
      setHoveredPath(path);
    } else {
      setHoveredPath([]);
    }
  };
  
  const renderTerrainVisual = (type: TerrainType) => {
    switch (type) {
      case TerrainType.FOREST:
        return (
          <div className="absolute inset-0 flex items-center justify-center opacity-40 pointer-events-none">
            <Trees size="60%" className="text-emerald-300" />
          </div>
        );
      case TerrainType.HILL:
        return (
          <div className="absolute inset-0 flex items-center justify-center opacity-40 pointer-events-none">
             <Mountain size="60%" className="text-stone-400" />
          </div>
        );
      case TerrainType.WATER:
        return (
          <div className="absolute inset-0 flex items-center justify-center opacity-30 pointer-events-none">
             <Waves size="60%" className="text-cyan-200 animate-pulse" />
          </div>
        );
      case TerrainType.MOUNTAIN:
        return (
          <div className="absolute inset-0 flex items-center justify-center opacity-80 pointer-events-none">
             <Mountain size="80%" className="text-stone-300 fill-stone-700" />
          </div>
        );
      case TerrainType.VILLAGE:
        return (
          <div className="absolute inset-0 flex items-center justify-center opacity-60 pointer-events-none">
             <Tent size="60%" className="text-amber-400 fill-amber-900/50" />
          </div>
        );
      default:
        return null;
    }
  };

  const renderTile = (x: number, y: number) => {
    const pos = { x, y };
    const tile = gameState.tiles[y][x];
    
    const isReachable = reachableTiles.some(p => isPositionEqual(p, pos));
    const unitAtPos = getUnitAt(gameState.units, pos);
    const isAttackable = unitAtPos && attackableUnits.some(u => u.id === unitAtPos.id);
    const isHoveredPath = hoveredPath.some(p => isPositionEqual(p, pos));

    // Base Terrain Colors
    let bgClass = 'bg-gray-800';
    let borderClass = 'border-gray-700/40';
    
    switch (tile.terrain) {
      case TerrainType.FOREST:
        bgClass = 'bg-emerald-950/80 shadow-inner';
        break;
      case TerrainType.HILL:
        bgClass = 'bg-stone-900/80 shadow-lg';
        break;
      case TerrainType.WATER:
        bgClass = 'bg-cyan-900/50 shadow-inner';
        borderClass = 'border-cyan-800/30';
        break;
      case TerrainType.MOUNTAIN:
        bgClass = 'bg-stone-800 shadow-2xl';
        borderClass = 'border-stone-600';
        break;
      case TerrainType.VILLAGE:
        bgClass = 'bg-amber-900/40 shadow-inner';
        borderClass = 'border-amber-800/50';
        break;
      case TerrainType.FIELD:
        bgClass = 'bg-gray-800/50';
        break;
    }

    let overlayClass = '';
    if (isReachable) overlayClass = 'bg-blue-500/20 shadow-[inset_0_0_4px_rgba(59,130,246,0.5)] md:shadow-[inset_0_0_10px_rgba(59,130,246,0.5)] cursor-pointer';
    if (isAttackable) overlayClass = 'bg-red-500/20 shadow-[inset_0_0_8px_rgba(239,68,68,0.6)] md:shadow-[inset_0_0_15px_rgba(239,68,68,0.6)] cursor-crosshair animate-pulse';

    return (
      <div 
        key={`${x}-${y}`}
        onClick={() => onTileClick(pos)}
        onMouseEnter={() => handleTileHover(pos)}
        className={`
          relative w-full h-full aspect-square border ${borderClass}
          flex items-center justify-center overflow-visible
          ${bgClass} transition-all duration-200
        `}
      >
        {renderTerrainVisual(tile.terrain)}
        
        <div className={`absolute inset-0 z-0 transition-colors duration-200 ${overlayClass}`} />

        {/* Path Dot */}
        {isHoveredPath && !isPositionEqual(pos, selectedUnit?.position!) && (
          <div className="absolute w-2 h-2 md:w-3 md:h-3 bg-blue-400 rounded-full animate-pulse z-20 shadow-[0_0_5px_cyan]" />
        )}
      </div>
    );
  };

  return (
    <div className="flex items-center justify-center w-full h-full p-2 md:p-4">
      <div 
        onMouseLeave={() => setHoveredPath([])}
        className="
          relative bg-gray-900 rounded-lg md:rounded-xl shadow-2xl ring-1 ring-gray-700 
          aspect-square
          w-full
          max-h-[60vh] md:max-h-[85vh]
          max-w-[60vh] md:max-w-[85vh]
      ">
        {/* 1. Grid Layer */}
        <div className="grid grid-cols-8 gap-0.5 md:gap-1 w-full h-full p-1 md:p-2">
          {gameState.tiles.map((row, y) => (
            row.map((_, x) => renderTile(x, y))
          ))}
        </div>

        {/* 2. Units Layer */}
        <div className="absolute inset-0 w-full h-full p-1 md:p-2 pointer-events-none">
           {gameState.units.map(unit => {
              const isSelected = unit.id === gameState.selectedUnitId;
              const isAttackable = attackableUnits.some(u => u.id === unit.id);

              let combatState = undefined;
              if (gameState.combatAnimation && gameState.combatAnimation.active) {
                if (unit.id === gameState.combatAnimation.attackerId) {
                  const defender = gameState.units.find(u => u.id === gameState.combatAnimation!.defenderId);
                  combatState = {
                    isAttacking: true,
                    isHit: false,
                    opponentPos: defender?.position 
                  };
                }
                if (unit.id === gameState.combatAnimation.defenderId) {
                  const attacker = gameState.units.find(u => u.id === gameState.combatAnimation!.attackerId);
                  combatState = {
                    isAttacking: false,
                    isHit: true,
                    opponentPos: attacker?.position 
                  };
                }
              }

              const left = (unit.position.x * 12.5) + '%';
              const top = (unit.position.y * 12.5) + '%';

              return (
                <div 
                  key={unit.id}
                  className="absolute w-[12.5%] h-[12.5%] p-[2px] md:p-1 transition-all duration-500 ease-in-out pointer-events-auto z-10"
                  style={{ left, top }}
                >
                  <UnitComponent 
                    unit={unit}
                    isSelected={isSelected}
                    isTarget={isAttackable}
                    onClick={() => onUnitClick(unit)}
                    combatState={combatState}
                  />
                </div>
              );
           })}
        </div>

        {/* 3. Effects Layer */}
        <div className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
          {gameState.damagePopups.map(popup => {
             const left = (popup.position.x * 12.5) + 6.25 + '%'; 
             const top = (popup.position.y * 12.5) + '%';
             
             return (
              <div 
                key={popup.id} 
                className="absolute z-50 transform -translate-x-1/2 animate-bounce-up w-24 text-center"
                style={{ left, top }}
              >
                <span className={`
                    text-xl md:text-3xl font-black tracking-tighter drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]
                    ${popup.isCrit ? 'text-red-500 scale-125' : 'text-white'}
                    stroke-black stroke-2
                `}
                style={{ textShadow: '0 2px 4px rgba(0,0,0,1)' }}
                >
                  -{popup.damage}
                </span>
              </div>
             );
          })}
        </div>
        
        {/* Coordinates */}
        <div className="hidden md:flex absolute -bottom-6 left-0 w-full justify-around text-xs text-gray-600 font-mono">
           {['A','B','C','D','E','F','G','H'].map(c => <span key={c}>{c}</span>)}
        </div>
        <div className="hidden md:flex absolute top-0 -left-6 h-full flex-col justify-around text-xs text-gray-600 font-mono">
           {[1,2,3,4,5,6,7,8].map(c => <span key={c}>{c}</span>)}
        </div>
      </div>
    </div>
  );
};
