
import { AIAction, GameState, Player, Unit, UnitType } from "../types";
import { TERRAIN_BONUSES, UNIT_STATS } from "../constants";
import { applyActionToState, generateAllPossibleActions, getDistance } from "./gameEngine";

// --- Heuristic Constants ---
const WEIGHTS = {
  HP: 1.5,
  UNIT_VALUE: 15,
  KILL_BONUS: 40, // Huge bonus for reducing enemy action economy
  DEFENSE_BONUS: 4, // Value terrain significantly
  THREAT_PENALTY: 20, // Penalty for leaving units in danger
  MATCHUP_BONUS: 15, // Bonus for Pike vs Cav, etc.
};

const getUnitValue = (type: UnitType): number => {
  switch (type) {
    case UnitType.MAGE: return 25; // Protect at all costs
    case UnitType.HEAVY_INFANTRY: return 18;
    case UnitType.CAVALRY: return 20;
    case UnitType.PIKEMAN: return 16;
    case UnitType.CROSSBOW: return 16;
    default: return 10;
  }
};

// --- Advanced State Evaluation ---
const evaluateState = (state: GameState, aiPlayer: Player): number => {
  let score = 0;
  
  const myUnits = state.units.filter(u => u.owner === aiPlayer);
  const enemyUnits = state.units.filter(u => u.owner !== aiPlayer);

  // 1. End Game Condition
  if (myUnits.length === 0) return -100000;
  if (enemyUnits.length === 0) return 100000;

  // 2. Evaluate My Units
  for (const u of myUnits) {
    // Material & Health
    score += (u.hp * WEIGHTS.HP);
    score += getUnitValue(u.type) * WEIGHTS.UNIT_VALUE;
    
    // Terrain Defense
    const tile = state.tiles[u.position.y][u.position.x];
    score += TERRAIN_BONUSES[tile.terrain].defense * WEIGHTS.DEFENSE_BONUS;

    // --- Threat Analysis ---
    // Check if this unit is in danger from any enemy
    let threatened = false;
    for (const enemy of enemyUnits) {
      const dist = getDistance(u.position, enemy.position);
      const enemyRange = UNIT_STATS[enemy.type].moveRange + UNIT_STATS[enemy.type].attackRange;
      
      if (dist <= enemyRange) {
        threatened = true;
        
        // Bad Matchup Logic (e.g., My Cav near Enemy Pike)
        if (u.type === UnitType.CAVALRY && enemy.type === UnitType.PIKEMAN) {
          score -= WEIGHTS.MATCHUP_BONUS;
        }
      }
    }

    if (threatened) {
      // Penalty is higher for fragile high-value units (Mage)
      score -= (getUnitValue(u.type) / u.hp) * WEIGHTS.THREAT_PENALTY;
    }
  }

  // 3. Evaluate Enemy Units (Negative Score)
  for (const u of enemyUnits) {
    score -= (u.hp * WEIGHTS.HP);
    score -= getUnitValue(u.type) * WEIGHTS.UNIT_VALUE;

    // --- Opportunity Analysis ---
    // If enemy is threatened by ME (good for me)
    for (const myUnit of myUnits) {
      const dist = getDistance(myUnit.position, u.position);
      const myRange = UNIT_STATS[myUnit.type].moveRange + UNIT_STATS[myUnit.type].attackRange;
      
      if (dist <= myRange) {
        // Good Matchup Logic (e.g., My Pike near Enemy Cav)
        if (myUnit.type === UnitType.PIKEMAN && u.type === UnitType.CAVALRY) {
          score += WEIGHTS.MATCHUP_BONUS; 
        }
      }
    }
  }

  return score;
};

// --- Minimax ---

const minimax = (
  state: GameState, 
  depth: number, 
  alpha: number, 
  beta: number, 
  isMaximizing: boolean
): number => {
  // Terminal conditions
  const myCount = state.units.filter(u => u.owner === Player.AI).length;
  const enemyCount = state.units.filter(u => u.owner === Player.HUMAN).length;

  if (depth === 0 || myCount === 0 || enemyCount === 0) {
    return evaluateState(state, Player.AI);
  }

  const currentPlayer = isMaximizing ? Player.AI : Player.HUMAN;
  const possibleActions = generateAllPossibleActions(state, currentPlayer);

  // Action Sorting for Pruning Efficiency
  // 1. Kills (Attack low HP)
  // 2. Attacks (General)
  // 3. Moves
  possibleActions.sort((a, b) => {
     const scoreAction = (act: AIAction, s: GameState) => {
        if (act.type.includes('ATTACK')) {
          if (act.attackTargetId) {
            const target = s.units.find(u => u.id === act.attackTargetId);
            if (target && target.hp <= 5) return 100; // Prioritize executions
          }
          return 50;
        }
        return 0;
     };
     return scoreAction(b, state) - scoreAction(a, state);
  });
  
  // Limit branching factor based on depth
  const consideredActions = possibleActions.slice(0, depth === 1 ? 20 : 12);

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const action of consideredActions) {
      const nextState = applyActionToState(state, action);
      const ev = minimax(nextState, depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, ev);
      alpha = Math.max(alpha, ev);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const action of consideredActions) {
      const nextState = applyActionToState(state, action);
      const ev = minimax(nextState, depth - 1, alpha, beta, true);
      minEval = Math.min(minEval, ev);
      beta = Math.min(beta, ev);
      if (beta <= alpha) break;
    }
    return minEval;
  }
};

export const getBestMoveLocal = async (gameState: GameState): Promise<AIAction> => {
  const start = performance.now();
  const possibleActions = generateAllPossibleActions(gameState, Player.AI);

  if (possibleActions.length === 0) {
    return { unitId: 'none', type: 'WAIT' as any, description: 'Pass' };
  }

  let bestAction = possibleActions[0];
  let bestValue = -Infinity;
  
  // Pre-sort root actions
  possibleActions.sort((a, b) => {
     if (a.type.includes('ATTACK') && !b.type.includes('ATTACK')) return -1;
     return 0;
  });

  // Adaptive Depth:
  // Early game (many units) -> Depth 1 or 2 (Speed)
  // Late game (few units) -> Depth 3 (Precision)
  const totalUnits = gameState.units.length;
  let depth = 2;
  if (totalUnits <= 6) depth = 3; 
  if (totalUnits > 14) depth = 1;

  console.log(`AI Thinking... Depth: ${depth} | Units: ${totalUnits}`);

  for (const action of possibleActions) {
    const nextState = applyActionToState(gameState, action);
    const boardValue = minimax(nextState, depth, -Infinity, Infinity, false);
    
    if (boardValue > bestValue) {
      bestValue = boardValue;
      bestAction = action;
    }
  }
  
  const end = performance.now();
  console.log(`AI Choice: ${bestAction.description} | Time: ${(end - start).toFixed(2)}ms | Eval: ${bestValue}`);
  
  return bestAction;
};
