import { BOARD_SIZE, MORALE, TERRAIN_BONUSES, UNIT_ABILITIES, UNIT_STATS } from '../constants';
import {
  AIAction,
  ActionType,
  CombatPreview,
  GameState,
  Player,
  Position,
  TerrainType,
  Tile,
  Unit,
  UnitType,
} from '../types';

export const getDistance = (p1: Position, p2: Position): number => {
  return Math.abs(p1.x - p2.x) + Math.abs(p1.y - p2.y);
};

export const isPositionEqual = (p1: Position, p2: Position): boolean => {
  return p1.x === p2.x && p1.y === p2.y;
};

export const getUnitAt = (units: Unit[], pos: Position): Unit | undefined => {
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.position.x === pos.x && u.position.y === pos.y) return u;
  }
  return undefined;
};

export const isValidPos = (pos: Position): boolean => {
  return pos.x >= 0 && pos.x < BOARD_SIZE && pos.y >= 0 && pos.y < BOARD_SIZE;
};

const buildOccupancyGrid = (units: Unit[]): (Unit | null)[] => {
  const grid: (Unit | null)[] = new Array(BOARD_SIZE * BOARD_SIZE).fill(null);
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    grid[u.position.y * BOARD_SIZE + u.position.x] = u;
  }
  return grid;
};

// --- Map & Army Generation ---

export const generateMap = (): Tile[][] => {
  const tiles: Tile[][] = [];

  for (let y = 0; y < BOARD_SIZE; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < BOARD_SIZE; x++) {
      row.push({ position: { x, y }, terrain: TerrainType.FIELD });
    }
    tiles.push(row);
  }

  let riverY = 3 + Math.floor(Math.random() * 2);
  const riverPath: Position[] = [];

  for (let x = 0; x < BOARD_SIZE; x++) {
    if (Math.random() < 0.3) {
      riverY += Math.random() < 0.5 ? -1 : 1;
    }
    riverY = Math.max(2, Math.min(BOARD_SIZE - 3, riverY));
    tiles[riverY][x].terrain = TerrainType.WATER;
    riverPath.push({ x, y: riverY });
  }

  const bridgeXs = [2, 5];
  bridgeXs.forEach((bx) => {
    const bridge = riverPath.find((p) => p.x === bx);
    if (bridge) {
      tiles[bridge.y][bridge.x].terrain = TerrainType.FIELD;
    }
  });

  const placeTerrainCluster = (type: TerrainType, count: number, spread: number) => {
    for (let i = 0; i < count; i++) {
      const cx = Math.floor(Math.random() * BOARD_SIZE);
      const cy = 2 + Math.floor(Math.random() * (BOARD_SIZE - 4));

      if (tiles[cy][cx].terrain === TerrainType.WATER) continue;
      if (bridgeXs.includes(cx) && riverPath.some((p) => p.x === cx && p.y === cy)) continue;

      tiles[cy][cx].terrain = type;

      for (let j = 0; j < spread; j++) {
        const nx = cx + (Math.random() < 0.5 ? -1 : 1);
        const ny = cy + (Math.random() < 0.5 ? -1 : 1);
        if (
          isValidPos({ x: nx, y: ny }) &&
          ny >= 2 &&
          ny <= BOARD_SIZE - 3 &&
          tiles[ny][nx].terrain !== TerrainType.WATER &&
          !(bridgeXs.includes(nx) && riverPath.some((p) => p.x === nx && p.y === ny))
        ) {
          tiles[ny][nx].terrain = type;
        }
      }
    }
  };

  placeTerrainCluster(TerrainType.MOUNTAIN, 1, 1);
  placeTerrainCluster(TerrainType.HILL, 2, 2);
  placeTerrainCluster(TerrainType.FOREST, 3, 2);

  let villagesPlaced = 0;
  let attempts = 0;
  while (villagesPlaced < 2 && attempts < 40) {
    attempts++;
    const vx = 1 + Math.floor(Math.random() * (BOARD_SIZE - 2));
    const vy = 2 + Math.floor(Math.random() * (BOARD_SIZE - 4));
    if (tiles[vy][vx].terrain === TerrainType.FIELD) {
      tiles[vy][vx].terrain = TerrainType.VILLAGE;
      villagesPlaced++;
    }
  }

  for (const y of [0, 1, BOARD_SIZE - 2, BOARD_SIZE - 1]) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (tiles[y][x].terrain === TerrainType.WATER || tiles[y][x].terrain === TerrainType.MOUNTAIN) {
        tiles[y][x].terrain = TerrainType.FIELD;
      }
    }
  }

  return tiles;
};

export const createInitialArmies = (tiles: Tile[][]): Unit[] => {
  const units: Unit[] = [];
  let idCounter = 1;

  const addUnit = (type: UnitType, owner: Player, x: number, y: number) => {
    let spawnX = x;
    const isBlocked = (tx: number, ty: number) =>
      tiles[ty][tx].terrain === TerrainType.WATER ||
      tiles[ty][tx].terrain === TerrainType.MOUNTAIN ||
      units.some((u) => u.position.x === tx && u.position.y === ty);

    for (let offset = 0; offset < BOARD_SIZE; offset++) {
      const candidate = (x + offset) % BOARD_SIZE;
      if (!isBlocked(candidate, y)) {
        spawnX = candidate;
        break;
      }
    }

    units.push({
      id: `u${idCounter++}`,
      type,
      owner,
      hp: UNIT_STATS[type].maxHp,
      maxHp: UNIT_STATS[type].maxHp,
      morale: MORALE.MAX,
      position: { x: spawnX, y },
      hasMoved: false,
      hasAttacked: false,
      abilityCooldown: 0,
      fortifiedTurns: 0,
    });
  };

  // Player (Bottom)
  addUnit(UnitType.HEAVY_INFANTRY, Player.HUMAN, 3, 6);
  addUnit(UnitType.HEAVY_INFANTRY, Player.HUMAN, 4, 6);
  addUnit(UnitType.CROSSBOW, Player.HUMAN, 2, 6);
  addUnit(UnitType.CROSSBOW, Player.HUMAN, 5, 6);
  addUnit(UnitType.CAVALRY, Player.HUMAN, 0, 6);
  addUnit(UnitType.CAVALRY, Player.HUMAN, 7, 6);
  addUnit(UnitType.PIKEMAN, Player.HUMAN, 1, 7);
  addUnit(UnitType.PIKEMAN, Player.HUMAN, 6, 7);
  addUnit(UnitType.MAGE, Player.HUMAN, 3, 7);
  addUnit(UnitType.ARCHER, Player.HUMAN, 4, 7);

  // AI (Top)
  addUnit(UnitType.HEAVY_INFANTRY, Player.AI, 3, 1);
  addUnit(UnitType.HEAVY_INFANTRY, Player.AI, 4, 1);
  addUnit(UnitType.CROSSBOW, Player.AI, 2, 1);
  addUnit(UnitType.CROSSBOW, Player.AI, 5, 1);
  addUnit(UnitType.CAVALRY, Player.AI, 0, 1);
  addUnit(UnitType.CAVALRY, Player.AI, 7, 1);
  addUnit(UnitType.PIKEMAN, Player.AI, 1, 0);
  addUnit(UnitType.PIKEMAN, Player.AI, 6, 0);
  addUnit(UnitType.MAGE, Player.AI, 3, 0);
  addUnit(UnitType.ARCHER, Player.AI, 4, 0);

  return units;
};

// --- Fast O(1)-lookup Pathfinding ---

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export const getReachableTiles = (
  unit: Unit,
  units: Unit[],
  tiles: Tile[][],
  precomputedGrid?: (Unit | null)[]
): Position[] => {
  const maxMove = UNIT_STATS[unit.type].moveRange;
  const grid = precomputedGrid ?? buildOccupancyGrid(units);
  const costs = new Int8Array(BOARD_SIZE * BOARD_SIZE).fill(99);
  const startIdx = unit.position.y * BOARD_SIZE + unit.position.x;
  costs[startIdx] = 0;

  const queueX: number[] = [unit.position.x];
  const queueY: number[] = [unit.position.y];
  let head = 0;

  const reachable: Position[] = [];
  const added = new Uint8Array(BOARD_SIZE * BOARD_SIZE);

  while (head < queueX.length) {
    const cx = queueX[head];
    const cy = queueY[head];
    head++;

    const cIdx = cy * BOARD_SIZE + cx;
    const currentCost = costs[cIdx];

    if (cIdx !== startIdx && grid[cIdx] === null && !added[cIdx]) {
      added[cIdx] = 1;
      reachable.push({ x: cx, y: cy });
    }

    if (currentCost >= maxMove) continue;

    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS[d][0];
      const ny = cy + DIRS[d][1];
      if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE) continue;

      const nIdx = ny * BOARD_SIZE + nx;
      const occupant = grid[nIdx];
      if (occupant !== null && occupant.owner !== unit.owner) continue;

      const moveCost = TERRAIN_BONUSES[tiles[ny][nx].terrain].moveCost;
      if (moveCost >= 99) continue;

      const newCost = currentCost + moveCost;
      if (newCost <= maxMove && newCost < costs[nIdx]) {
        costs[nIdx] = newCost;
        queueX.push(nx);
        queueY.push(ny);
      }
    }
  }

  return reachable;
};

export const getPath = (
  start: Position,
  end: Position,
  units: Unit[],
  tiles: Tile[][],
  moverOwner?: Player
): Position[] => {
  if (isPositionEqual(start, end)) return [start];

  const grid = buildOccupancyGrid(units);
  const costs = new Int16Array(BOARD_SIZE * BOARD_SIZE).fill(999);
  const prevIdx = new Int16Array(BOARD_SIZE * BOARD_SIZE).fill(-1);

  const startIdx = start.y * BOARD_SIZE + start.x;
  const endIdx = end.y * BOARD_SIZE + end.x;
  costs[startIdx] = 0;

  const queue: number[] = [startIdx];

  while (queue.length > 0) {
    let bestPos = 0;
    let bestCost = costs[queue[0]];
    for (let i = 1; i < queue.length; i++) {
      const c = costs[queue[i]];
      if (c < bestCost) {
        bestCost = c;
        bestPos = i;
      }
    }

    const currIdx = queue.splice(bestPos, 1)[0];
    if (currIdx === endIdx) {
      const path: Position[] = [];
      let trace = currIdx;
      while (trace !== -1) {
        path.push({ x: trace % BOARD_SIZE, y: Math.floor(trace / BOARD_SIZE) });
        trace = prevIdx[trace];
      }
      return path.reverse();
    }

    const cx = currIdx % BOARD_SIZE;
    const cy = Math.floor(currIdx / BOARD_SIZE);

    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS[d][0];
      const ny = cy + DIRS[d][1];
      if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE) continue;

      const nIdx = ny * BOARD_SIZE + nx;
      const occupant = grid[nIdx];
      if (occupant !== null && nIdx !== endIdx && moverOwner && occupant.owner !== moverOwner) {
        continue;
      }

      const moveCost = TERRAIN_BONUSES[tiles[ny][nx].terrain].moveCost;
      if (moveCost >= 99) continue;

      const newCost = costs[currIdx] + moveCost;
      if (newCost < costs[nIdx]) {
        costs[nIdx] = newCost;
        prevIdx[nIdx] = currIdx;
        queue.push(nIdx);
      }
    }
  }

  return [];
};

// --- Abilities & Positional Knockback Helpers ---

export const getCrossAoETiles = (center: Position): Position[] => {
  const result: Position[] = [center];
  for (let d = 0; d < 4; d++) {
    const pos = { x: center.x + DIRS[d][0], y: center.y + DIRS[d][1] };
    if (isValidPos(pos)) result.push(pos);
  }
  return result;
};

export const getAbilityTargetTiles = (unit: Unit, units: Unit[]): Position[] => {
  if (unit.hasAttacked || (unit.abilityCooldown ?? 0) > 0) return [];
  const ability = UNIT_ABILITIES[unit.type];

  if (ability.targetMode === 'SELF') {
    return [unit.position];
  }

  if (ability.targetMode === 'ENEMY') {
    const targets: Position[] = [];
    for (let i = 0; i < units.length; i++) {
      const enemy = units[i];
      if (enemy.owner !== unit.owner && getDistance(unit.position, enemy.position) <= ability.range) {
        targets.push(enemy.position);
      }
    }
    return targets;
  }

  // TILE_AOE: any tile within range (distance >= 1)
  const tilesInRange: Position[] = [];
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const dist = getDistance(unit.position, { x, y });
      if (dist >= 1 && dist <= ability.range) {
        tilesInRange.push({ x, y });
      }
    }
  }
  return tilesInRange;
};

export const computeKnockback = (
  attackerPos: Position,
  defenderPos: Position,
  units: Unit[],
  tiles: Tile[][]
): { knockedPos: Position; collided: boolean; bumpedUnitId: string | null } => {
  const dx = Math.sign(defenderPos.x - attackerPos.x);
  const dy = Math.sign(defenderPos.y - attackerPos.y);
  const nextPos = { x: defenderPos.x + dx, y: defenderPos.y + dy };

  if (!isValidPos(nextPos)) {
    return { knockedPos: defenderPos, collided: true, bumpedUnitId: null };
  }

  const terrain = tiles[nextPos.y][nextPos.x].terrain;
  if (!TERRAIN_BONUSES[terrain].passable) {
    return { knockedPos: defenderPos, collided: true, bumpedUnitId: null };
  }

  const occupant = getUnitAt(units, nextPos);
  if (occupant) {
    return { knockedPos: defenderPos, collided: true, bumpedUnitId: occupant.id };
  }

  return { knockedPos: nextPos, collided: false, bumpedUnitId: null };
};

// --- Combat & Chess-Style Move+Attack Helpers ---

export const getAttackableUnits = (unit: Unit, units: Unit[]): Unit[] => {
  const range = UNIT_STATS[unit.type].attackRange;
  const targets: Unit[] = [];

  for (let i = 0; i < units.length; i++) {
    const target = units[i];
    if (target.owner === unit.owner) continue;
    if (getDistance(unit.position, target.position) <= range) {
      targets.push(target);
    }
  }
  return targets;
};

export const findBestAttackPosition = (
  unit: Unit,
  target: Unit,
  reachableTiles: Position[],
  tiles: Tile[][]
): Position | null => {
  const range = UNIT_STATS[unit.type].attackRange;
  if (getDistance(unit.position, target.position) <= range) {
    return unit.position;
  }
  if (unit.hasMoved) return null;

  let bestPos: Position | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < reachableTiles.length; i++) {
    const pos = reachableTiles[i];
    const distToTarget = getDistance(pos, target.position);
    if (distToTarget <= range) {
      const defense = TERRAIN_BONUSES[tiles[pos.y][pos.x].terrain].defense;
      const distFromStart = getDistance(unit.position, pos);
      const score =
        defense * 10 + (UNIT_STATS[unit.type].isRanged ? distToTarget * 4 : -distFromStart);
      if (score > bestScore) {
        bestScore = score;
        bestPos = pos;
      }
    }
  }

  return bestPos;
};

export const getAllThreatenableEnemies = (
  unit: Unit,
  units: Unit[],
  tiles: Tile[][],
  reachableTiles: Position[]
): Map<string, Position> => {
  const result = new Map<string, Position>();
  if (unit.hasAttacked) return result;

  for (let i = 0; i < units.length; i++) {
    const enemy = units[i];
    if (enemy.owner === unit.owner) continue;
    const attackPos = findBestAttackPosition(unit, enemy, reachableTiles, tiles);
    if (attackPos) {
      result.set(enemy.id, attackPos);
    }
  }
  return result;
};

export const calculateDamage = (attacker: Unit, defender: Unit, tiles: Tile[][]): number => {
  const attStats = UNIT_STATS[attacker.type];
  const terrain = tiles[defender.position.y][defender.position.x].terrain;
  const terrainDef = TERRAIN_BONUSES[terrain].defense;
  const fortifyDef = (defender.fortifiedTurns ?? 0) > 0 ? 3 : 0;
  const totalDefense = terrainDef + fortifyDef;

  let damage = attStats.damage - totalDefense;

  if (attacker.type === UnitType.CROSSBOW) {
    damage = attStats.damage - Math.floor(totalDefense / 2);
  }

  if (attacker.type === UnitType.MAGE) {
    damage = attStats.damage;
  }

  if (attacker.type === UnitType.PIKEMAN && defender.type === UnitType.CAVALRY) {
    damage += 5;
  }

  if (attacker.type === UnitType.CAVALRY && defender.type === UnitType.PIKEMAN) {
    damage = Math.floor(damage * 0.5);
  }

  return Math.max(1, damage);
};

export const previewCombat = (
  attacker: Unit,
  defender: Unit,
  tiles: Tile[][],
  attackerOverridePos?: Position
): CombatPreview => {
  const effectiveAttacker = attackerOverridePos
    ? { ...attacker, position: attackerOverridePos }
    : attacker;
  const terrain = tiles[defender.position.y][defender.position.x].terrain;
  const defenderTerrainBonus = TERRAIN_BONUSES[terrain].defense;
  const defenderFortifyBonus = (defender.fortifiedTurns ?? 0) > 0 ? 3 : 0;
  const attackerDamage = calculateDamage(effectiveAttacker, defender, tiles);
  const attackerMoraleDamage = attackerDamage * MORALE.DAMAGE_MULTIPLIER;

  const remainingHp = defender.hp - attackerDamage;
  const remainingMorale = defender.morale - attackerMoraleDamage;
  const willKill = remainingHp <= 0;
  const willRout = !willKill && remainingMorale <= 0;

  const dist = getDistance(effectiveAttacker.position, defender.position);
  const defenderCanCounter = !willKill && !willRout && dist <= UNIT_STATS[defender.type].attackRange;
  const counterDamage = defenderCanCounter ? calculateDamage(defender, effectiveAttacker, tiles) : 0;

  return {
    attackerDamage,
    attackerMoraleDamage,
    defenderCanCounter,
    counterDamage,
    isBonusMatchup: attacker.type === UnitType.PIKEMAN && defender.type === UnitType.CAVALRY,
    isPenalizedMatchup: attacker.type === UnitType.CAVALRY && defender.type === UnitType.PIKEMAN,
    defenderTerrainBonus,
    defenderFortifyBonus,
    willKill,
    willRout,
  };
};

// --- Fast Offline AI Simulation Logic ---

export const cloneGameState = (
  state: Pick<GameState, 'units' | 'tiles'>
): Pick<GameState, 'units' | 'tiles'> => {
  const nextUnits: Unit[] = new Array(state.units.length);
  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    nextUnits[i] = { ...u, position: { x: u.position.x, y: u.position.y } };
  }
  return {
    units: nextUnits,
    tiles: state.tiles,
  };
};

export const applyActionToState = (
  state: Pick<GameState, 'units' | 'tiles'>,
  action: AIAction
): Pick<GameState, 'units' | 'tiles'> => {
  const newState = cloneGameState(state);
  const unit = newState.units.find((u) => u.id === action.unitId);
  if (!unit) return newState;

  if (action.type === ActionType.ABILITY && action.abilityTargetPos) {
    const ability = UNIT_ABILITIES[unit.type];
    unit.hasAttacked = true;
    unit.hasMoved = true;
    unit.abilityCooldown = ability.cooldown;

    if (ability.id === 'FIREBALL' || ability.id === 'VOLLEY') {
      const blastTiles = getCrossAoETiles(action.abilityTargetPos);
      const dmg = ability.id === 'FIREBALL' ? 5 : 3;
      for (const t of blastTiles) {
        const victim = getUnitAt(newState.units, t);
        if (victim && victim.owner !== unit.owner) {
          victim.hp -= dmg;
          victim.morale -= dmg * MORALE.DAMAGE_MULTIPLIER;
        }
      }
    } else if (ability.id === 'PIERCE_BOLT') {
      const target = getUnitAt(newState.units, action.abilityTargetPos);
      if (target && target.owner !== unit.owner) {
        target.hp -= 8;
        target.morale -= 32;
      }
    } else if (ability.id === 'SHOCK_CHARGE') {
      const target = getUnitAt(newState.units, action.abilityTargetPos);
      if (target && target.owner !== unit.owner) {
        const kb = computeKnockback(unit.position, target.position, newState.units, newState.tiles);
        const dmg = calculateDamage(unit, target, newState.tiles) + 2 + (kb.collided ? 3 : 0);
        target.hp -= dmg;
        target.morale -= dmg * MORALE.DAMAGE_MULTIPLIER;
        if (!kb.collided) target.position = kb.knockedPos;
      }
    } else if (ability.id === 'PHALANX') {
      unit.fortifiedTurns = 1;
      unit.morale = Math.min(MORALE.MAX, unit.morale + 20);
    } else if (ability.id === 'RALLY') {
      unit.hp = Math.min(unit.maxHp, unit.hp + 4);
      for (const ally of newState.units) {
        if (ally.owner === unit.owner && getDistance(unit.position, ally.position) <= 1) {
          ally.morale = Math.min(MORALE.MAX, ally.morale + 25);
        }
      }
    }

    newState.units = newState.units.filter((u) => u.hp > 0 && u.morale > 0);
    return newState;
  }

  if ((action.type === ActionType.MOVE || action.type === ActionType.MOVE_AND_ATTACK) && action.moveTarget) {
    unit.position.x = action.moveTarget.x;
    unit.position.y = action.moveTarget.y;
    unit.hasMoved = true;
  }

  if ((action.type === ActionType.ATTACK || action.type === ActionType.MOVE_AND_ATTACK) && action.attackTargetId) {
    const target = newState.units.find((u) => u.id === action.attackTargetId);
    if (target) {
      const damage = calculateDamage(unit, target, newState.tiles);
      target.hp -= damage;
      target.morale -= damage * MORALE.DAMAGE_MULTIPLIER;
      unit.hasAttacked = true;
      unit.hasMoved = true;

      if (target.hp > 0 && target.morale > 0) {
        const dist = getDistance(target.position, unit.position);
        if (dist <= UNIT_STATS[target.type].attackRange) {
          const counterDamage = calculateDamage(target, unit, newState.tiles);
          unit.hp -= counterDamage;
          unit.morale -= counterDamage * MORALE.DAMAGE_MULTIPLIER;
        }
      }
    }
  }

  newState.units = newState.units.filter((u) => u.hp > 0 && u.morale > 0);
  return newState;
};

export const generateAllPossibleActions = (
  gameState: Pick<GameState, 'units' | 'tiles'>,
  player: Player,
  excludeUnitIds: Set<string> = new Set(),
  includeAbilities = true
): AIAction[] => {
  const actions: AIAction[] = [];
  const grid = buildOccupancyGrid(gameState.units);
  const enemies = gameState.units.filter((u) => u.owner !== player);

  for (let i = 0; i < gameState.units.length; i++) {
    const unit = gameState.units[i];
    if (unit.owner !== player || excludeUnitIds.has(unit.id) || (unit.hasMoved && unit.hasAttacked)) {
      continue;
    }

    // High-value signature ability candidates
    if (includeAbilities && !unit.hasAttacked && (unit.abilityCooldown ?? 0) === 0) {
      const ability = UNIT_ABILITIES[unit.type];
      if (ability.targetMode === 'ENEMY') {
        for (let e = 0; e < enemies.length; e++) {
          if (getDistance(unit.position, enemies[e].position) <= ability.range) {
            actions.push({
              unitId: unit.id,
              type: ActionType.ABILITY,
              abilityTargetPos: enemies[e].position,
              description: `${UNIT_STATS[unit.type].name}: ${ability.name}`,
            });
          }
        }
      } else if (ability.targetMode === 'TILE_AOE') {
        // Test centering AoE on each enemy in range
        for (let e = 0; e < enemies.length; e++) {
          if (getDistance(unit.position, enemies[e].position) <= ability.range) {
            actions.push({
              unitId: unit.id,
              type: ActionType.ABILITY,
              abilityTargetPos: enemies[e].position,
              description: `${UNIT_STATS[unit.type].name}: ${ability.name}`,
            });
          }
        }
      } else if (ability.targetMode === 'SELF') {
        const shouldConsiderSelf =
          (ability.id === 'RALLY' && (unit.hp <= unit.maxHp - 5 || unit.morale < 65)) ||
          (ability.id === 'PHALANX' &&
            enemies.some((en) => getDistance(unit.position, en.position) <= 3));
        if (shouldConsiderSelf) {
          actions.push({
            unitId: unit.id,
            type: ActionType.ABILITY,
            abilityTargetPos: unit.position,
            description: `${UNIT_STATS[unit.type].name}: ${ability.name}`,
          });
        }
      }
    }

    const range = UNIT_STATS[unit.type].attackRange;
    const reachable = unit.hasMoved
      ? []
      : getReachableTiles(unit, gameState.units, gameState.tiles, grid);

    if (!unit.hasAttacked) {
      for (let e = 0; e < enemies.length; e++) {
        const enemy = enemies[e];
        if (getDistance(unit.position, enemy.position) <= range) {
          actions.push({
            unitId: unit.id,
            type: ActionType.ATTACK,
            attackTargetId: enemy.id,
            description: `${UNIT_STATS[unit.type].name} -> ${UNIT_STATS[enemy.type].name}`,
          });
        }
      }
    }

    for (let r = 0; r < reachable.length; r++) {
      const pos = reachable[r];
      let foundTarget = false;

      if (!unit.hasAttacked) {
        for (let e = 0; e < enemies.length; e++) {
          const enemy = enemies[e];
          if (getDistance(pos, enemy.position) <= range) {
            foundTarget = true;
            actions.push({
              unitId: unit.id,
              type: ActionType.MOVE_AND_ATTACK,
              moveTarget: pos,
              attackTargetId: enemy.id,
              description: `${UNIT_STATS[unit.type].name} -> ${UNIT_STATS[enemy.type].name}`,
            });
          }
        }
      }

      if (!foundTarget) {
        actions.push({
          unitId: unit.id,
          type: ActionType.MOVE,
          moveTarget: pos,
          description: `${UNIT_STATS[unit.type].name} (${pos.x},${pos.y})`,
        });
      }
    }
  }

  if (actions.length === 0) {
    const fallbackUnit = gameState.units.find(
      (u) => u.owner === player && !excludeUnitIds.has(u.id)
    );
    if (fallbackUnit) {
      actions.push({
        unitId: fallbackUnit.id,
        type: ActionType.WAIT,
        description: 'Bekle',
      });
    }
  }

  return actions;
};
