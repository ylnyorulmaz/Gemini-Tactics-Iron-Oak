
export enum UnitType {
  INFANTRY = 'INFANTRY',
  CAVALRY = 'CAVALRY',
  CROSSBOW = 'CROSSBOW',
  HEAVY_INFANTRY = 'HEAVY_INFANTRY',
  MAGE = 'MAGE',
  PIKEMAN = 'PIKEMAN',
  ARCHER = 'ARCHER'
}

export enum Player {
  HUMAN = 'HUMAN',
  AI = 'AI'
}

export enum TerrainType {
  FIELD = 'FIELD',
  FOREST = 'FOREST',
  HILL = 'HILL',
  WATER = 'WATER',
  MOUNTAIN = 'MOUNTAIN',
  VILLAGE = 'VILLAGE'
}

export interface Position {
  x: number;
  y: number;
}

export interface Unit {
  id: string;
  type: UnitType;
  owner: Player;
  hp: number;
  maxHp: number;
  morale: number; // 0-100
  position: Position;
  hasMoved: boolean;
  hasAttacked: boolean;
}

export interface Tile {
  position: Position;
  terrain: TerrainType;
}

export interface DamagePopup {
  id: string;
  position: Position;
  damage: number;
  isCrit: boolean; // e.g. kill shot
}

export interface CombatAnimation {
  active: boolean;
  attackerId: string;
  defenderId: string;
  type: UnitType; // The attacker's type
}

export interface GameState {
  units: Unit[];
  tiles: Tile[][];
  currentTurn: Player;
  turnCount: number;
  selectedUnitId: string | null;
  winner: Player | null;
  logs: string[];
  isAiThinking: boolean;
  damagePopups: DamagePopup[];
  combatAnimation: CombatAnimation | null;
}

// AI Action interfaces
export enum ActionType {
  MOVE = 'MOVE',
  ATTACK = 'ATTACK',
  MOVE_AND_ATTACK = 'MOVE_AND_ATTACK',
  WAIT = 'WAIT'
}

export interface AIAction {
  unitId: string;
  type: ActionType;
  moveTarget?: Position;
  attackTargetId?: string;
  score?: number; // For internal heuristic or AI reasoning
  description: string;
}
