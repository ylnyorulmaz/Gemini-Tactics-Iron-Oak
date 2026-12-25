export enum UnitType {
  INFANTRY = 'INFANTRY',
  CAVALRY = 'CAVALRY',
  CROSSBOW = 'CROSSBOW',
  HEAVY_INFANTRY = 'HEAVY_INFANTRY',
  MAGE = 'MAGE',
  PIKEMAN = 'PIKEMAN',
  ARCHER = 'ARCHER',
}

export enum Player {
  HUMAN = 'HUMAN',
  AI = 'AI',
}

export enum TerrainType {
  FIELD = 'FIELD',
  FOREST = 'FOREST',
  HILL = 'HILL',
  WATER = 'WATER',
  MOUNTAIN = 'MOUNTAIN',
  VILLAGE = 'VILLAGE',
}

export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'VICTORY' | 'DEFEAT';
export type AIDifficulty = 'easy' | 'normal' | 'hard';

export type AbilityId =
  | 'FIREBALL'      // Mage: Cross AoE blast ignoring defense
  | 'PIERCE_BOLT'   // Crossbow: Heavy armor-piercing & morale-shattering bolt
  | 'SHOCK_CHARGE'  // Cavalry: Strike + push target 1 tile back (wall/unit collision bonus)
  | 'PHALANX'       // Pikeman: +3 defense fortify for 1 turn + morale boost
  | 'RALLY'         // Heavy Infantry: Heal self + morale restore to adjacent allies
  | 'VOLLEY'        // Archer: Long-range cross-pattern arrow rain
  | 'STRIKE';       // Infantry: Heavy cleave

export type AbilityTargetMode = 'SELF' | 'ENEMY' | 'TILE_AOE';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  shortDesc: string;
  cooldown: number;
  range: number;
  targetMode: AbilityTargetMode;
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
  abilityCooldown: number; // 0 = ready
  fortifiedTurns: number;  // >0 = +3 defense bonus (Phalanx)
}

export interface Tile {
  position: Position;
  terrain: TerrainType;
}

export interface DamagePopup {
  id: string;
  position: Position;
  damage: number; // negative for heal display via isHeal
  moraleDamage?: number;
  isCrit: boolean;
  isHeal?: boolean;
  label?: string;
}

export interface ProjectileEffect {
  id: string;
  from: Position;
  to: Position;
  unitType: UnitType;
  owner: Player;
  variant?: 'NORMAL' | 'PIERCE' | 'FIREBALL' | 'VOLLEY';
}

export interface TileBurstEffect {
  id: string;
  position: Position;
  kind: 'FIRE' | 'HEAL' | 'SHIELD' | 'VOLLEY' | 'COLLISION';
}

export interface CombatAnimation {
  active: boolean;
  attackerId: string;
  defenderId: string;
  type: UnitType;
  isCounter?: boolean;
}

export type MoveActionKind =
  | 'MOVE'
  | 'ATTACK'
  | 'ABILITY'
  | 'COUNTER'
  | 'ELIMINATE'
  | 'ROUT'
  | 'TURN';

export interface MoveRecord {
  id: string;
  turn: number;
  actor: Player;
  unitType?: UnitType;
  unitName: string;
  action: MoveActionKind;
  from?: Position;
  to?: Position;
  targetName?: string;
  damage?: number;
  moraleDamage?: number;
  summary: string;
  timestamp: number;
}

export interface PlayerStats {
  wins: number;
  losses: number;
  matchesPlayed: number;
  totalTurnsPlayed: number;
  fastestWinTurns: number | null;
  winStreak: number;
  bestStreak: number;
  totalDamageDealt: number;
}

export interface AudioSettings {
  muted: boolean;
  volume: number;
}

export interface MatchSummary {
  winner: Player;
  turns: number;
  playerUnitsLeft: number;
  enemyUnitsLeft: number;
  damageDealt: number;
  difficulty: AIDifficulty;
}

export interface UndoSnapshot {
  units: Unit[];
  history: MoveRecord[];
  matchDamageDealt: number;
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

export enum ActionType {
  MOVE = 'MOVE',
  ATTACK = 'ATTACK',
  MOVE_AND_ATTACK = 'MOVE_AND_ATTACK',
  ABILITY = 'ABILITY',
  WAIT = 'WAIT',
}

export interface AIAction {
  unitId: string;
  type: ActionType;
  moveTarget?: Position;
  attackTargetId?: string;
  abilityTargetPos?: Position;
  score?: number;
  description: string;
}

export interface CombatPreview {
  attackerDamage: number;
  attackerMoraleDamage: number;
  defenderCanCounter: boolean;
  counterDamage: number;
  isBonusMatchup: boolean;
  isPenalizedMatchup: boolean;
  defenderTerrainBonus: number;
  defenderFortifyBonus: number;
  willKill: boolean;
  willRout: boolean;
}
