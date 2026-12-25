
import React, { useState, useEffect } from 'react';
import { GameState, Player, UnitType, TerrainType, Unit, Position, ActionType } from './types';
import { BOARD_SIZE, UNIT_STATS, MORALE } from './constants';
import { Board } from './components/Board';
import { 
  getReachableTiles, 
  getAttackableUnits, 
  calculateDamage, 
  isPositionEqual,
  generateMap,
  getDistance
} from './services/gameEngine';
import { getBestMoveLocal } from './services/aiLogic';
import { Trophy, RefreshCw, BrainCircuit, History, Info, Sword, Crosshair, Shield, Zap, ArrowUp, Target, HeartPulse } from 'lucide-react';

const createInitialState = (): GameState => {
  const tiles = generateMap();
  const units: Unit[] = [];
  let idCounter = 1;

  const addUnit = (type: UnitType, owner: Player, x: number, y: number) => {
    let spawnX = x;
    const isBlocked = (tx: number, ty: number) => 
      tiles[ty][tx].terrain === TerrainType.WATER || tiles[ty][tx].terrain === TerrainType.MOUNTAIN;
    
    if (isBlocked(spawnX, y)) spawnX = (spawnX + 1) % BOARD_SIZE;
    if (isBlocked(spawnX, y)) spawnX = (spawnX - 2 + BOARD_SIZE) % BOARD_SIZE;

    units.push({
      id: `u${idCounter++}`,
      type,
      owner,
      hp: UNIT_STATS[type].maxHp,
      maxHp: UNIT_STATS[type].maxHp,
      morale: MORALE.MAX,
      position: { x: spawnX, y },
      hasMoved: false,
      hasAttacked: false
    });
  };

  // Human (Bottom)
  addUnit(UnitType.HEAVY_INFANTRY, Player.HUMAN, 3, 6);
  addUnit(UnitType.HEAVY_INFANTRY, Player.HUMAN, 4, 6);
  addUnit(UnitType.MAGE, Player.HUMAN, 3, 7);
  addUnit(UnitType.ARCHER, Player.HUMAN, 2, 7); 
  addUnit(UnitType.ARCHER, Player.HUMAN, 5, 7); 
  addUnit(UnitType.PIKEMAN, Player.HUMAN, 1, 7);
  addUnit(UnitType.PIKEMAN, Player.HUMAN, 6, 7);
  addUnit(UnitType.CAVALRY, Player.HUMAN, 0, 6);
  addUnit(UnitType.CAVALRY, Player.HUMAN, 7, 6);
  addUnit(UnitType.CROSSBOW, Player.HUMAN, 2, 6); 

  // AI (Top)
  addUnit(UnitType.HEAVY_INFANTRY, Player.AI, 3, 1);
  addUnit(UnitType.HEAVY_INFANTRY, Player.AI, 4, 1);
  addUnit(UnitType.MAGE, Player.AI, 3, 0);
  addUnit(UnitType.ARCHER, Player.AI, 2, 0); 
  addUnit(UnitType.ARCHER, Player.AI, 5, 0); 
  addUnit(UnitType.PIKEMAN, Player.AI, 1, 0);
  addUnit(UnitType.PIKEMAN, Player.AI, 6, 0);
  addUnit(UnitType.CAVALRY, Player.AI, 0, 1);
  addUnit(UnitType.CAVALRY, Player.AI, 7, 1);
  addUnit(UnitType.CROSSBOW, Player.AI, 2, 1);

  return {
    units,
    tiles,
    currentTurn: Player.HUMAN,
    turnCount: 1,
    selectedUnitId: null,
    winner: null,
    logs: ['Battle Initialized. Morale is high.'],
    isAiThinking: false,
    damagePopups: [],
    combatAnimation: null
  };
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const [turnBanner, setTurnBanner] = useState<string | null>("PLAYER TURN");
  
  const selectedUnit = gameState.units.find(u => u.id === gameState.selectedUnitId);
  
  const reachableTiles: Position[] = React.useMemo(() => {
    if (!selectedUnit || selectedUnit.owner !== Player.HUMAN || selectedUnit.hasMoved) return [];
    return getReachableTiles(selectedUnit, gameState.units, gameState.tiles);
  }, [selectedUnit, gameState.units, gameState.tiles]);

  const attackableUnits: Unit[] = React.useMemo(() => {
    if (!selectedUnit || selectedUnit.owner !== Player.HUMAN || selectedUnit.hasAttacked) return [];
    return getAttackableUnits(selectedUnit, gameState.units);
  }, [selectedUnit, gameState.units]);

  useEffect(() => {
    if (turnBanner) {
      const timer = setTimeout(() => setTurnBanner(null), 2000);
      return () => clearTimeout(timer);
    }
  }, [turnBanner]);

  useEffect(() => {
    if (gameState.damagePopups.length > 0) {
      const timer = setTimeout(() => {
        setGameState(prev => ({ ...prev, damagePopups: [] }));
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [gameState.damagePopups]);

  const triggerDamagePopup = (pos: Position, damage: number, isCrit: boolean) => {
    const id = Math.random().toString(36).substr(2, 9);
    setGameState(prev => ({
      ...prev,
      damagePopups: [...prev.damagePopups, { id, position: pos, damage, isCrit }]
    }));
  };

  const addLog = (msg: string) => {
    setGameState(prev => ({
      ...prev,
      logs: [msg, ...prev.logs].slice(0, 50)
    }));
  };

  const handleTileClick = (pos: Position) => {
    if (gameState.currentTurn !== Player.HUMAN || gameState.winner || gameState.combatAnimation?.active) return;
    if (!selectedUnit || !reachableTiles.some(p => isPositionEqual(p, pos))) return;

    setGameState(prev => {
      const nextUnits = prev.units.map(u => 
        u.id === selectedUnit.id 
          ? { ...u, position: pos, hasMoved: true } 
          : u
      );
      return { ...prev, units: nextUnits, selectedUnitId: null };
    });
  };

  const handleUnitClick = (targetUnit: Unit) => {
    if (gameState.winner || gameState.combatAnimation?.active) return;

    if (targetUnit.owner === Player.HUMAN) {
      if (gameState.currentTurn === Player.HUMAN) {
        setGameState(prev => ({ ...prev, selectedUnitId: targetUnit.id }));
      }
      return;
    }

    if (selectedUnit && selectedUnit.owner === Player.HUMAN && gameState.currentTurn === Player.HUMAN) {
      if (attackableUnits.some(u => u.id === targetUnit.id)) {
        performAttackSequence(selectedUnit, targetUnit);
      }
    }
  };

  const performAttackSequence = async (attacker: Unit, defender: Unit) => {
    const dist = getDistance(attacker.position, defender.position);
    const stats = UNIT_STATS[attacker.type];
    if (dist > stats.attackRange) return; 

    const validateAttack = (u: Unit) => gameState.units.some(existing => existing.id === u.id);
    if (!validateAttack(attacker) || !validateAttack(defender)) return;

    // --- PHASE 1: ATTACKER STRIKES ---
    setGameState(prev => ({
      ...prev,
      combatAnimation: {
        active: true,
        attackerId: attacker.id,
        defenderId: defender.id,
        type: attacker.type
      }
    }));

    await new Promise(resolve => setTimeout(resolve, 300)); 

    const damage = calculateDamage(attacker, defender, gameState.tiles);
    const moraleDamage = damage * MORALE.DAMAGE_MULTIPLIER;
    
    let newHp = defender.hp - damage;
    let newMorale = defender.morale - moraleDamage;
    let isDead = newHp <= 0;
    let isBroken = !isDead && newMorale <= 0;

    const isBonus = (attacker.type === UnitType.PIKEMAN && defender.type === UnitType.CAVALRY);
    triggerDamagePopup(defender.position, damage, isDead || isBonus);
    
    setGameState(prev => {
      let nextUnits = prev.units.map(u => u.id === defender.id ? { ...u, hp: newHp, morale: newMorale } : u);
      
      if (isDead) {
        nextUnits = nextUnits.filter(u => u.id !== defender.id);
        addLog(`${UNIT_STATS[attacker.type].name} eliminated ${UNIT_STATS[defender.type].name}!`);
      } else if (isBroken) {
        nextUnits = nextUnits.filter(u => u.id !== defender.id);
        addLog(`${UNIT_STATS[defender.type].name} panicked and fled the battle!`);
      } else {
        addLog(`${UNIT_STATS[attacker.type].name} hits ${UNIT_STATS[defender.type].name} (-${damage} HP / -${moraleDamage} Morale).`);
      }

      nextUnits = nextUnits.map(u => 
        u.id === attacker.id ? { ...u, hasAttacked: true, hasMoved: true } : u
      );

      return { ...prev, units: nextUnits, selectedUnitId: null };
    });

    await new Promise(resolve => setTimeout(resolve, 400)); 

    // --- PHASE 2: COUNTER ATTACK ---
    if (!isDead && !isBroken) {
      const counterDist = getDistance(defender.position, attacker.position);
      const counterStats = UNIT_STATS[defender.type];

      if (counterDist <= counterStats.attackRange) {
        addLog(`${UNIT_STATS[defender.type].name} counters!`);
        
        setGameState(prev => ({
          ...prev,
          combatAnimation: {
            active: true,
            attackerId: defender.id, 
            defenderId: attacker.id,
            type: defender.type
          }
        }));
        
        await new Promise(resolve => setTimeout(resolve, 300));

        const counterDamage = calculateDamage(defender, attacker, gameState.tiles);
        const counterMoraleDamage = counterDamage * MORALE.DAMAGE_MULTIPLIER;

        setGameState(prev => {
          const currentAttacker = prev.units.find(u => u.id === attacker.id);
          if (!currentAttacker) return prev; 

          const attackerNewHp = currentAttacker.hp - counterDamage;
          const attackerNewMorale = currentAttacker.morale - counterMoraleDamage;
          const attackerIsDead = attackerNewHp <= 0;
          const attackerIsBroken = !attackerIsDead && attackerNewMorale <= 0;

          triggerDamagePopup(attacker.position, counterDamage, attackerIsDead);

          let nextUnits = prev.units.map(u => u.id === attacker.id ? { ...u, hp: attackerNewHp, morale: attackerNewMorale } : u);

          if (attackerIsDead) {
            nextUnits = nextUnits.filter(u => u.id !== attacker.id);
            addLog(`${UNIT_STATS[attacker.type].name} fell to counter-attack!`);
          } else if (attackerIsBroken) {
            nextUnits = nextUnits.filter(u => u.id !== attacker.id);
            addLog(`${UNIT_STATS[attacker.type].name} fled in panic!`);
          } else {
            addLog(`${UNIT_STATS[attacker.type].name} took ${counterDamage} counter damage.`);
          }

          return { ...prev, units: nextUnits };
        });
        
        await new Promise(resolve => setTimeout(resolve, 400));
      }
    }

    setGameState(prev => ({ ...prev, combatAnimation: null }));
    checkWinCondition();
  };

  const checkWinCondition = () => {
    setGameState(prev => {
      const humans = prev.units.filter(u => u.owner === Player.HUMAN);
      const ai = prev.units.filter(u => u.owner === Player.AI);

      if (humans.length === 0) return { ...prev, winner: Player.AI };
      if (ai.length === 0) return { ...prev, winner: Player.HUMAN };
      return prev;
    });
  };

  const endTurn = () => {
    setGameState(prev => {
      // Recover morale for units that are starting their turn
      const recoveredUnits = prev.units.map(u => {
         if (u.owner === Player.AI) {
            // Start of AI Turn -> AI units recover
            const recovery = u.morale < MORALE.MAX ? MORALE.RECOVERY_PER_TURN : 0;
            return { ...u, morale: Math.min(MORALE.MAX, u.morale + recovery) };
         }
         // Reset Human movement flags for next turn
         if (u.owner === Player.HUMAN) {
            return { ...u, hasMoved: false, hasAttacked: false };
         }
         return u;
      });

      return {
        ...prev,
        units: recoveredUnits,
        currentTurn: Player.AI,
        selectedUnitId: null
      };
    });
    setTurnBanner("ENEMY TURN");
  };

  // --- AI Logic ---
  useEffect(() => {
    if (gameState.currentTurn === Player.AI && !gameState.winner && !gameState.isAiThinking && !gameState.combatAnimation?.active) {
      const runAITurn = async () => {
        setGameState(prev => ({ ...prev, isAiThinking: true }));
        await new Promise(resolve => setTimeout(resolve, 600)); 

        const action = await getBestMoveLocal(gameState);

        if (action.type === ActionType.WAIT) {
           addLog("AI waits.");
        }

        if (action.type === ActionType.MOVE || action.type === ActionType.MOVE_AND_ATTACK) {
             if (action.moveTarget) {
                setGameState(prev => {
                    const nextUnits = prev.units.map(u => 
                        u.id === action.unitId ? { ...u, position: action.moveTarget! } : u
                    );
                    return { ...prev, units: nextUnits };
                });
                await new Promise(resolve => setTimeout(resolve, 400));
             }
        }

        if (action.type === ActionType.ATTACK || action.type === ActionType.MOVE_AND_ATTACK) {
            if (action.attackTargetId) {
                const originalAttacker = gameState.units.find(u => u.id === action.unitId);
                if (originalAttacker) {
                   const attackerPos = action.moveTarget || originalAttacker.position;
                   const attacker = { ...originalAttacker, position: attackerPos };
                   const target = gameState.units.find(u => u.id === action.attackTargetId);
                   if (target) {
                       await performAttackSequence(attacker, target);
                   }
                }
            }
        }

        // End AI Turn / Start Human Turn
        setGameState(prev => {
            // Recover Human Morale
            const nextUnits = prev.units.map(u => {
                if (u.owner === Player.HUMAN) {
                    const recovery = u.morale < MORALE.MAX ? MORALE.RECOVERY_PER_TURN : 0;
                    return { ...u, morale: Math.min(MORALE.MAX, u.morale + recovery) };
                }
                return u;
            });
            return { ...prev, units: nextUnits, isAiThinking: false, currentTurn: Player.HUMAN, turnCount: prev.turnCount + 1 };
        });
        setTurnBanner("PLAYER TURN");
      };

      runAITurn();
    }
  }, [gameState.currentTurn, gameState.winner, gameState.isAiThinking]); 

  return (
    <div className="w-full h-full bg-gray-900 flex flex-col md:flex-row overflow-hidden font-sans">
      
      {turnBanner && (
        <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none bg-black/40 backdrop-blur-[2px]">
           <div className="bg-gray-900/90 border-y-4 border-yellow-500 py-8 px-12 md:px-20 shadow-2xl transform animate-bounce-up">
              <h1 className="text-4xl md:text-6xl font-black text-white tracking-widest drop-shadow-[0_4px_4px_rgba(0,0,0,1)] text-center">
                {turnBanner}
              </h1>
           </div>
        </div>
      )}

      <div className="md:hidden h-14 bg-gray-800 border-b border-gray-700 flex items-center justify-between px-4 shrink-0 z-40 shadow-md">
        <div className="flex items-center gap-2 font-bold text-gray-200">
          <Trophy className="text-yellow-500" size={18} />
          <span>Turn {gameState.turnCount}</span>
        </div>
        <div className={`px-3 py-1 rounded font-bold text-xs tracking-wide shadow-sm ${gameState.currentTurn === Player.HUMAN ? 'bg-blue-600 text-white' : 'bg-red-900 text-red-200'}`}>
          {gameState.currentTurn === Player.HUMAN ? 'YOUR TURN' : 'ENEMY TURN'}
        </div>
      </div>

      <div className="relative flex-1 flex flex-col items-center justify-center bg-[#0f131a] overflow-hidden">
        <div className="absolute inset-0 opacity-5 pointer-events-none" 
             style={{ backgroundImage: 'radial-gradient(circle at 50% 50%, #1f2937 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
        </div>

        <Board 
          gameState={gameState}
          reachableTiles={reachableTiles}
          attackableUnits={attackableUnits}
          onTileClick={handleTileClick}
          onUnitClick={handleUnitClick}
        />

        {gameState.winner && (
           <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
              <Trophy size={64} className="text-yellow-400 mb-4 animate-bounce" />
              <h2 className="text-4xl font-black text-white mb-2">{gameState.winner === Player.HUMAN ? 'VICTORY' : 'DEFEAT'}</h2>
              <p className="text-gray-300 mb-8">The battle is over.</p>
              <button 
                onClick={() => window.location.reload()}
                className="px-8 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-full shadow-lg flex items-center gap-2 transition-transform hover:scale-105"
              >
                <RefreshCw size={20} /> Play Again
              </button>
           </div>
        )}
      </div>

      <div className="
         w-full md:w-[400px] md:h-full 
         max-h-[35vh] md:max-h-full
         bg-gray-800/95 border-t md:border-t-0 md:border-l border-gray-700 
         flex flex-col shrink-0 z-30 shadow-[0_-5px_20px_rgba(0,0,0,0.5)]
      ">
        <div className="hidden md:flex p-6 border-b border-gray-700 items-center justify-between bg-gray-900">
          <div>
            <h1 className="text-xl font-bold text-white tracking-wide">IRON & OAK</h1>
            <div className="flex items-center gap-2 text-sm text-gray-400 mt-1">
              <History size={14} />
              <span>Turn {gameState.turnCount}</span>
            </div>
          </div>
          <div className={`px-4 py-2 rounded-lg font-bold text-sm border ${gameState.currentTurn === Player.HUMAN ? 'bg-blue-500/20 border-blue-500 text-blue-200' : 'bg-red-500/20 border-red-500 text-red-200'}`}>
             {gameState.currentTurn === Player.HUMAN ? 'PLAYER PHASE' : 'ENEMY PHASE'}
          </div>
        </div>

        <div className="flex-1 p-3 md:p-6 overflow-y-auto scrollbar-thin">
           {selectedUnit ? (
             <div className="bg-gray-700/50 rounded-xl p-3 md:p-4 border border-gray-600 animate-fade-in">
                <div className="flex items-start justify-between mb-2 md:mb-4">
                   <div className="flex items-center gap-3">
                      <div className={`p-2 md:p-3 rounded-lg ${selectedUnit.owner === Player.HUMAN ? 'bg-blue-600' : 'bg-red-600'}`}>
                        {selectedUnit.type === UnitType.INFANTRY && <Sword size={20} className="text-white" />}
                        {selectedUnit.type === UnitType.CAVALRY && <span className="text-lg md:text-2xl">🐎</span>}
                        {selectedUnit.type === UnitType.CROSSBOW && <Crosshair size={20} className="text-white" />}
                        {selectedUnit.type === UnitType.HEAVY_INFANTRY && <Shield size={20} className="text-white" />}
                        {selectedUnit.type === UnitType.MAGE && <Zap size={20} className="text-white" />}
                        {selectedUnit.type === UnitType.PIKEMAN && <ArrowUp size={20} className="text-white" />}
                        {selectedUnit.type === UnitType.ARCHER && <Target size={20} className="text-white" />}
                      </div>
                      <div>
                        <h3 className="text-base md:text-lg font-bold text-white leading-tight">{UNIT_STATS[selectedUnit.type].name}</h3>
                        <span className="text-[10px] md:text-xs text-gray-400 uppercase tracking-wider">{selectedUnit.owner} UNIT</span>
                      </div>
                   </div>
                   <div className="text-right">
                      <div className="text-lg md:text-2xl font-bold text-white">{selectedUnit.hp} <span className="text-xs md:text-sm text-gray-400">/ {selectedUnit.maxHp} HP</span></div>
                      <div className="text-xs font-bold text-sky-300 flex items-center justify-end gap-1">
                         <HeartPulse size={12} /> {Math.floor(selectedUnit.morale)} Morale
                      </div>
                   </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-2 md:mb-4">
                   <div className="bg-gray-800 p-1.5 md:p-2 rounded text-center">
                      <div className="text-gray-400 text-[10px] md:text-xs">ATK</div>
                      <div className="font-bold text-white text-sm md:text-base">{UNIT_STATS[selectedUnit.type].damage}</div>
                   </div>
                   <div className="bg-gray-800 p-1.5 md:p-2 rounded text-center">
                      <div className="text-gray-400 text-[10px] md:text-xs">RNG</div>
                      <div className="font-bold text-white text-sm md:text-base">{UNIT_STATS[selectedUnit.type].attackRange}</div>
                   </div>
                   <div className="bg-gray-800 p-1.5 md:p-2 rounded text-center">
                      <div className="text-gray-400 text-[10px] md:text-xs">MOV</div>
                      <div className="font-bold text-white text-sm md:text-base">{UNIT_STATS[selectedUnit.type].moveRange}</div>
                   </div>
                </div>

                <div className="text-xs md:text-sm text-gray-300 italic border-t border-gray-600 pt-2 md:pt-3">
                  {selectedUnit.type === UnitType.INFANTRY && "Balanced frontline fighter."}
                  {selectedUnit.type === UnitType.CAVALRY && "High mobility shock trooper."}
                  {selectedUnit.type === UnitType.CROSSBOW && "Armor-piercing ranged unit."}
                  {selectedUnit.type === UnitType.HEAVY_INFANTRY && "Slow, durable tank."}
                  {selectedUnit.type === UnitType.MAGE && "High damage magic. Ignores cover."}
                  {selectedUnit.type === UnitType.PIKEMAN && "Anti-Cavalry specialist."}
                  {selectedUnit.type === UnitType.ARCHER && "Long-range sniper support."}
                </div>
             </div>
           ) : (
             <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-2 opacity-60 py-4">
               <Info size={32} />
               <p className="text-sm">Select unit for details</p>
             </div>
           )}

           <div className="hidden md:block mt-6">
              <h4 className="text-xs font-bold text-gray-500 uppercase mb-2">Battle Log</h4>
              <div className="bg-black/30 rounded-lg p-3 h-40 overflow-y-auto font-mono text-xs text-gray-300 space-y-1 border border-gray-700/50">
                 {gameState.logs.map((log, i) => (
                   <div key={i} className="border-l-2 border-gray-600 pl-2">{log}</div>
                 ))}
              </div>
           </div>
        </div>

        <div className="p-3 md:p-4 bg-gray-900 border-t border-gray-700 flex gap-3">
           {gameState.currentTurn === Player.HUMAN ? (
              <button 
                onClick={endTurn}
                className="w-full py-3 md:py-4 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 text-sm md:text-base"
              >
                <History size={20} /> END TURN
              </button>
           ) : (
              <div className="w-full py-3 md:py-4 bg-gray-800 text-gray-400 font-bold rounded-lg border border-gray-700 flex items-center justify-center gap-2 cursor-not-allowed text-sm md:text-base">
                 <BrainCircuit size={20} className="animate-pulse" /> AI THINKING...
              </div>
           )}
        </div>

      </div>
    </div>
  );
}
