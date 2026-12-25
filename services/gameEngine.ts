
import { BOARD_SIZE, TERRAIN_BONUSES, UNIT_STATS } from '../constants';
import { AIAction, ActionType, GameState, Player, Position, Tile, Unit, UnitType, TerrainType } from '../types';

// --- Helpers ---

export const getDistance = (p1: Position, p2: Position): number => {
  return Math.abs(p1.x - p2.x) + Math.abs(p1.y - p2.y);
};

export const isPositionEqual = (p1: Position, p2: Position): boolean => {
  return p1.x === p2.x && p1.y === p2.y;
};

export const getUnitAt = (units: Unit[], pos: Position): Unit | undefined => {
  return units.find(u => isPositionEqual(u.position, pos));
};

export const isValidPos = (pos: Position): boolean => {
  return pos.x >= 0 && pos.x < BOARD_SIZE && pos.y >= 0 && pos.y < BOARD_SIZE;
};

// --- Map Generation ---

export const generateMap = (): Tile[][] => {
  const tiles: Tile[][] = [];

  // 1. Fill with Fields
  for (let y = 0; y < BOARD_SIZE; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < BOARD_SIZE; x++) {
      row.push({ position: { x, y }, terrain: TerrainType.FIELD });
    }
    tiles.push(row);
  }

  // 2. Generate River (Meandering from left to right)
  let riverY = 3 + Math.floor(Math.random() * 2); 
  const riverPath: Position[] = [];
  
  for (let x = 0; x < BOARD_SIZE; x++) {
    if (Math.random() < 0.3) {
      riverY += Math.random() < 0.5 ? -1 : 1;
    }
    riverY = Math.max(2, Math.min(BOARD_SIZE - 3, riverY));
    tiles[riverY][x].terrain = TerrainType.WATER;
    riverPath.push({x, y: riverY});
  }

  // 3. Place Bridges
  const bridge1X = 2;
  const bridge2X = 5;
  const bridge1 = riverPath.find(p => p.x === bridge1X);
  const bridge2 = riverPath.find(p => p.x === bridge2X);

  if (bridge1) tiles[bridge1.y][bridge1.x].terrain = TerrainType.FIELD;
  if (bridge2) tiles[bridge2.y][bridge2.x].terrain = TerrainType.FIELD;

  // 4. Place Mountains & Forests
  const placeTerrainCluster = (type: TerrainType, count: number, spread: number) => {
    for (let i = 0; i < count; i++) {
      let cx = Math.floor(Math.random() * BOARD_SIZE);
      let cy = Math.floor(Math.random() * BOARD_SIZE);
      
      if (tiles[cy][cx].terrain === TerrainType.WATER) continue;

      tiles[cy][cx].terrain = type;

      for (let j = 0; j < spread; j++) {
        const nx = cx + (Math.random() < 0.5 ? -1 : 1);
        const ny = cy + (Math.random() < 0.5 ? -1 : 1);
        if (isValidPos({x: nx, y: ny}) && tiles[ny][nx].terrain !== TerrainType.WATER) {
           tiles[ny][nx].terrain = type;
        }
      }
    }
  };

  placeTerrainCluster(TerrainType.MOUNTAIN, 2, 2);
  placeTerrainCluster(TerrainType.FOREST, 3, 3);
  
  // 5. Place Villages
  for (let i = 0; i < 2; i++) {
    let vx = 1 + Math.floor(Math.random() * (BOARD_SIZE - 2));
    let vy = 1 + Math.floor(Math.random() * (BOARD_SIZE - 2));
    if (tiles[vy][vx].terrain === TerrainType.FIELD) {
      tiles[vy][vx].terrain = TerrainType.VILLAGE;
    }
  }

  // 6. Clear Spawns
  for (let y of [0, 1, BOARD_SIZE-2, BOARD_SIZE-1]) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (tiles[y][x].terrain === TerrainType.WATER || tiles[y][x].terrain === TerrainType.MOUNTAIN) {
        tiles[y][x].terrain = TerrainType.FIELD;
      }
    }
  }

  return tiles;
};


// --- Pathfinding ---

export const getReachableTiles = (unit: Unit, units: Unit[], tiles: Tile[][]): Position[] => {
  const stats = UNIT_STATS[unit.type];
  const start = unit.position;
  const maxMove = stats.moveRange;
  
  const costs = new Map<string, number>();
  const queue: Position[] = [start];
  
  costs.set(`${start.x},${start.y}`, 0);

  const reachable: Position[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentCost = costs.get(`${current.x},${current.y}`)!;

    if (!isPositionEqual(current, start)) {
      if (!getUnitAt(units, current)) {
        reachable.push(current);
      }
    }

    if (currentCost >= maxMove) continue;

    const neighbors = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
    ];

    for (const next of neighbors) {
      if (!isValidPos(next)) continue;

      const key = `${next.x},${next.y}`;
      const unitOnTile = getUnitAt(units, next);
      if (unitOnTile && unitOnTile.owner !== unit.owner) continue; 

      const terrain = tiles[next.y][next.x].terrain;
      const moveCost = TERRAIN_BONUSES[terrain].moveCost;

      if (moveCost >= 99) continue;

      const newCost = currentCost + moveCost;

      if (costs.has(key) && costs.get(key)! <= newCost) continue;

      if (newCost <= maxMove) {
        costs.set(key, newCost);
        queue.push(next);
      }
    }
  }

  return reachable;
};

// A simple BFS/Dijkstra to reconstruct the path for visualization
export const getPath = (start: Position, end: Position, units: Unit[], tiles: Tile[][]): Position[] => {
  if (isPositionEqual(start, end)) return [start];

  const queue: Position[] = [start];
  const cameFrom = new Map<string, Position | null>();
  const costs = new Map<string, number>();
  
  const startKey = `${start.x},${start.y}`;
  cameFrom.set(startKey, null);
  costs.set(startKey, 0);

  while (queue.length > 0) {
    const current = queue.shift()!;
    
    if (isPositionEqual(current, end)) {
      // Reconstruct
      const path: Position[] = [];
      let curr: Position | null = current;
      while (curr) {
        path.push(curr);
        const key = `${curr.x},${curr.y}`;
        curr = cameFrom.get(key) || null;
      }
      return path.reverse();
    }

    const neighbors = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
    ];

    for (const next of neighbors) {
      if (!isValidPos(next)) continue;
      
      // Allow entering the 'end' tile even if occupied (logic handled elsewhere, this is just geometric pathing)
      // But standard movement rules apply
      const unitOnTile = getUnitAt(units, next);
      // Can't pass through enemies, but can pass through end node if we are just pathfinding to attack
      // For move visualization, end node is usually empty
      if (unitOnTile && !isPositionEqual(next, end)) {
         // Assuming we can pass through allies
         // For visualization simplicity, assume standard rules
      }

      const terrain = tiles[next.y][next.x].terrain;
      const moveCost = TERRAIN_BONUSES[terrain].moveCost;
      if (moveCost >= 99) continue;

      const currentCost = costs.get(`${current.x},${current.y}`)!;
      const newCost = currentCost + moveCost;
      const nextKey = `${next.x},${next.y}`;

      if (!costs.has(nextKey) || newCost < costs.get(nextKey)!) {
        costs.set(nextKey, newCost);
        cameFrom.set(nextKey, current);
        queue.push(next);
      }
    }
  }
  return [];
};

// --- Combat ---

export const getAttackableUnits = (unit: Unit, units: Unit[]): Unit[] => {
  const stats = UNIT_STATS[unit.type];
  const targets: Unit[] = [];

  for (const target of units) {
    if (target.owner === unit.owner) continue;
    
    const dist = getDistance(unit.position, target.position);
    if (dist <= stats.attackRange) {
      targets.push(target);
    }
  }
  return targets;
};

export const calculateDamage = (attacker: Unit, defender: Unit, tiles: Tile[][]): number => {
  const attStats = UNIT_STATS[attacker.type];
  const terrain = tiles[defender.position.y][defender.position.x].terrain;
  const defenseBonus = TERRAIN_BONUSES[terrain].defense;

  let damage = attStats.damage - defenseBonus;
  
  // --- Special Unit Interactions ---

  // 1. Crossbow pierces armor (half defense penalty)
  if (attacker.type === UnitType.CROSSBOW) {
     damage = attStats.damage - Math.floor(defenseBonus / 2);
  }
  
  // 2. Mage ignores defense completely
  if (attacker.type === UnitType.MAGE) {
    damage = attStats.damage; 
  }
  
  // 3. Pikeman Bonus vs Cavalry (Offensive)
  if (attacker.type === UnitType.PIKEMAN && defender.type === UnitType.CAVALRY) {
    damage += 5; // Huge bonus against Cavalry
  }

  // 4. Pikeman Bracing vs Cavalry (Defensive)
  if (attacker.type === UnitType.CAVALRY && defender.type === UnitType.PIKEMAN) {
    damage = Math.floor(damage * 0.5); // 50% damage reduction
  }

  // Ensure minimum 1 damage always
  return Math.max(1, damage);
};


// --- AI Simulation Logic ---

export const cloneGameState = (state: GameState): GameState => {
  return {
    ...state,
    units: state.units.map(u => ({ ...u, position: { ...u.position } })),
    tiles: state.tiles // Map tiles don't change, reference is fine
  };
};

export const applyActionToState = (state: GameState, action: AIAction): GameState => {
  const newState = cloneGameState(state);
  const unit = newState.units.find(u => u.id === action.unitId);

  if (!unit) return newState;

  // 1. Move
  if ((action.type === ActionType.MOVE || action.type === ActionType.MOVE_AND_ATTACK) && action.moveTarget) {
    unit.position = { ...action.moveTarget };
    unit.hasMoved = true;
  }

  // 2. Attack
  if ((action.type === ActionType.ATTACK || action.type === ActionType.MOVE_AND_ATTACK) && action.attackTargetId) {
    const target = newState.units.find(u => u.id === action.attackTargetId);
    if (target) {
      const damage = calculateDamage(unit, target, newState.tiles);
      target.hp -= damage;
      
      // Simple Morale calc for simulation
      target.morale -= damage * 3;

      unit.hasAttacked = true;

      // --- Logic: Counter Attack Simulation ---
      if (target.hp > 0 && target.morale > 0) {
        const dist = getDistance(target.position, unit.position);
        const targetStats = UNIT_STATS[target.type];
        
        if (dist <= targetStats.attackRange) {
          const counterDamage = calculateDamage(target, unit, newState.tiles);
          unit.hp -= counterDamage;
          unit.morale -= counterDamage * 3;
        }
      }
    }
  }

  // Cleanup Dead Units
  newState.units = newState.units.filter(u => u.hp > 0 && u.morale > 0);

  return newState;
};

export const generateAllPossibleActions = (gameState: GameState, player: Player): AIAction[] => {
  const actions: AIAction[] = [];
  const myUnits = gameState.units.filter(u => u.owner === player);

  for (const unit of myUnits) {
    if (unit.hasMoved && unit.hasAttacked) continue;

    const reachable = getReachableTiles(unit, gameState.units, gameState.tiles);
    
    // Add current pos as reachable for "Attack only" or "Wait"
    reachable.push(unit.position); 

    for (const pos of reachable) {
      const isCurrentPos = isPositionEqual(pos, unit.position);
      
      const simulatedUnit = { ...unit, position: pos };
      const targets = getAttackableUnits(simulatedUnit, gameState.units);

      if (targets.length > 0) {
        for (const target of targets) {
          actions.push({
            unitId: unit.id,
            type: isCurrentPos ? ActionType.ATTACK : ActionType.MOVE_AND_ATTACK,
            moveTarget: isCurrentPos ? undefined : pos,
            attackTargetId: target.id,
            description: `Attack ${target.type}`
          });
        }
      } else if (!isCurrentPos) {
         actions.push({
            unitId: unit.id,
            type: ActionType.MOVE,
            moveTarget: pos,
            description: `Move to ${pos.x},${pos.y}`
         });
      }
    }
  }

  // If no actions found, wait
  if (actions.length === 0) {
      if (myUnits.length > 0) {
          actions.push({ unitId: myUnits[0].id, type: ActionType.WAIT, description: 'Wait' });
      }
  }

  return actions;
};
