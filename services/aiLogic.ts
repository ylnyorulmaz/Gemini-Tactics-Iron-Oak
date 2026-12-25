import { AIAction, AIDifficulty, ActionType, GameState, Player, Unit, UnitType } from '../types';
import { DIFFICULTY_CONFIG, TERRAIN_BONUSES, UNIT_STATS } from '../constants';
import { applyActionToState, generateAllPossibleActions, getDistance } from './gameEngine';

const WEIGHTS = {
  HP: 1.7,
  UNIT_VALUE: 16,
  DEFENSE_BONUS: 4.5,
  THREAT_PENALTY: 16,
  MATCHUP_BONUS: 16,
  ADVANCE_BONUS: 1.5,
};

const MAX_COMPUTE_MS = 8;

const getUnitValue = (type: UnitType): number => {
  switch (type) {
    case UnitType.MAGE:
      return 25;
    case UnitType.CAVALRY:
      return 20;
    case UnitType.HEAVY_INFANTRY:
      return 19;
    case UnitType.CROSSBOW:
      return 18;
    case UnitType.PIKEMAN:
      return 16;
    case UnitType.ARCHER:
      return 15;
    default:
      return 12;
  }
};

const evaluateState = (state: Pick<GameState, 'units' | 'tiles'>, aiPlayer: Player): number => {
  let score = 0;
  let myCount = 0;
  let enemyCount = 0;
  const units = state.units;
  const tiles = state.tiles;

  for (let i = 0; i < units.length; i++) {
    if (units[i].owner === aiPlayer) myCount++;
    else enemyCount++;
  }

  if (myCount === 0) return -100000;
  if (enemyCount === 0) return 100000;

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const uVal = getUnitValue(u.type);

    if (u.owner === aiPlayer) {
      score += u.hp * WEIGHTS.HP + (u.morale / 100) * 8 + uVal * WEIGHTS.UNIT_VALUE;
      score +=
        (TERRAIN_BONUSES[tiles[u.position.y][u.position.x].terrain].defense +
          ((u.fortifiedTurns ?? 0) > 0 ? 3 : 0)) *
        WEIGHTS.DEFENSE_BONUS;

      let minEnemyDist = 99;
      let threatened = false;
      for (let j = 0; j < units.length; j++) {
        const enemy = units[j];
        if (enemy.owner === aiPlayer) continue;
        const dist = getDistance(u.position, enemy.position);
        if (dist < minEnemyDist) minEnemyDist = dist;

        const enemyReach = UNIT_STATS[enemy.type].moveRange + UNIT_STATS[enemy.type].attackRange;
        if (dist <= enemyReach) {
          threatened = true;
          if (u.type === UnitType.CAVALRY && enemy.type === UnitType.PIKEMAN) {
            score -= WEIGHTS.MATCHUP_BONUS;
          }
        }
      }

      if (minEnemyDist < 99) {
        const idealDist = UNIT_STATS[u.type].isRanged ? UNIT_STATS[u.type].attackRange : 1;
        score -= Math.abs(minEnemyDist - idealDist) * WEIGHTS.ADVANCE_BONUS;
      }

      if (threatened) {
        score -= (uVal / Math.max(1, u.hp)) * WEIGHTS.THREAT_PENALTY;
      }
    } else {
      score -= u.hp * WEIGHTS.HP + (u.morale / 100) * 6 + uVal * WEIGHTS.UNIT_VALUE;

      if (u.type === UnitType.CAVALRY) {
        for (let j = 0; j < units.length; j++) {
          const myUnit = units[j];
          if (myUnit.owner === aiPlayer && myUnit.type === UnitType.PIKEMAN) {
            const myReach =
              UNIT_STATS[myUnit.type].moveRange + UNIT_STATS[myUnit.type].attackRange;
            if (getDistance(myUnit.position, u.position) <= myReach) {
              score += WEIGHTS.MATCHUP_BONUS;
            }
          }
        }
      }
    }
  }

  return score;
};

const quickPrioritize = (
  actions: AIAction[],
  state: Pick<GameState, 'units' | 'tiles'>,
  player: Player
): AIAction[] => {
  const enemies: Unit[] = [];
  for (let i = 0; i < state.units.length; i++) {
    if (state.units[i].owner !== player) enemies.push(state.units[i]);
  }

  const scored = new Array<{ act: AIAction; priority: number }>(actions.length);
  for (let idx = 0; idx < actions.length; idx++) {
    const act = actions[idx];
    let priority = 0;
    if (act.type === ActionType.ABILITY) {
      priority = 115;
    } else if (act.type === ActionType.ATTACK || act.type === ActionType.MOVE_AND_ATTACK) {
      priority = 80;
      if (act.attackTargetId) {
        for (let e = 0; e < enemies.length; e++) {
          if (enemies[e].id === act.attackTargetId) {
            const target = enemies[e];
            if (target.hp <= 6 || target.morale <= 30) priority += 60;
            priority += getUnitValue(target.type);
            break;
          }
        }
      }
    } else if (act.type === ActionType.MOVE && act.moveTarget) {
      const defense =
        TERRAIN_BONUSES[state.tiles[act.moveTarget.y][act.moveTarget.x].terrain].defense;
      let minDist = 16;
      for (let i = 0; i < enemies.length; i++) {
        const d = getDistance(act.moveTarget, enemies[i].position);
        if (d < minDist) minDist = d;
      }
      priority = 25 - minDist * 2 + defense * 4;
    }
    scored[idx] = { act, priority };
  }

  scored.sort((a, b) => b.priority - a.priority);
  return scored.map((x) => x.act);
};

const minimax = (
  state: Pick<GameState, 'units' | 'tiles'>,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean,
  deadline: number
): number => {
  if (depth === 0 || performance.now() >= deadline) {
    return evaluateState(state, Player.AI);
  }

  let aiCount = 0;
  let humanCount = 0;
  for (let i = 0; i < state.units.length; i++) {
    if (state.units[i].owner === Player.AI) aiCount++;
    else humanCount++;
  }
  if (aiCount === 0 || humanCount === 0) {
    return evaluateState(state, Player.AI);
  }

  const currentPlayer = isMaximizing ? Player.AI : Player.HUMAN;
  const actions = quickPrioritize(
    generateAllPossibleActions(state, currentPlayer, new Set(), false),
    state,
    currentPlayer
  ).slice(0, 5);

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (let i = 0; i < actions.length; i++) {
      const nextState = applyActionToState(state, actions[i]);
      const ev = minimax(nextState, depth - 1, alpha, beta, false, deadline);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha || performance.now() >= deadline) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (let i = 0; i < actions.length; i++) {
      const nextState = applyActionToState(state, actions[i]);
      const ev = minimax(nextState, depth - 1, alpha, beta, true, deadline);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha || performance.now() >= deadline) break;
    }
    return minEval;
  }
};

export const getBestMoveLocal = async (
  gameState: Pick<GameState, 'units' | 'tiles'>,
  difficulty: AIDifficulty = 'normal',
  excludeUnitIds: Set<string> = new Set()
): Promise<AIAction> => {
  await new Promise((resolve) => setTimeout(resolve, 16));

  const allowAbilities = difficulty !== 'easy';
  const allActions = generateAllPossibleActions(
    gameState,
    Player.AI,
    excludeUnitIds,
    allowAbilities
  );
  if (allActions.length === 0) {
    return { unitId: 'none', type: ActionType.WAIT, description: 'Bekle' };
  }

  const config = DIFFICULTY_CONFIG[difficulty];
  const prioritized = quickPrioritize(allActions, gameState, Player.AI);
  const rootPool = prioritized.slice(0, difficulty === 'hard' ? 12 : 9);
  const searchDepth = difficulty === 'easy' ? 0 : 1;
  const deadline = performance.now() + MAX_COMPUTE_MS;

  const evaluated: { action: AIAction; score: number }[] = [];

  for (let i = 0; i < rootPool.length; i++) {
    const action = rootPool[i];
    const nextState = applyActionToState(gameState, action);
    const boardValue =
      searchDepth === 0 || performance.now() >= deadline
        ? evaluateState(nextState, Player.AI)
        : minimax(nextState, searchDepth, -Infinity, Infinity, false, deadline);
    evaluated.push({ action, score: boardValue });
  }

  evaluated.sort((a, b) => b.score - a.score);

  const pickRange = Math.min(config.topPickRandomness, evaluated.length);
  const chosenIdx = pickRange > 1 ? Math.floor(Math.random() * pickRange) : 0;

  return {
    ...evaluated[chosenIdx].action,
    score: evaluated[chosenIdx].score,
  };
};
