
import { UnitType, TerrainType } from './types';

export const BOARD_SIZE = 8;

export const MORALE = {
  MAX: 100,
  PANIC_THRESHOLD: 30,
  DAMAGE_MULTIPLIER: 3, // Morale damage = HP damage * 3
  RECOVERY_PER_TURN: 10,
};

export const TERRAIN_BONUSES = {
  [TerrainType.FIELD]:    { defense: 0, moveCost: 1, label: 'Field' },
  [TerrainType.FOREST]:   { defense: 2, moveCost: 2, label: 'Forest (+2 Def)' },
  [TerrainType.HILL]:     { defense: 1, moveCost: 2, label: 'Hill (+1 Def)' },
  [TerrainType.VILLAGE]:  { defense: 3, moveCost: 1, label: 'Village (+3 Def)' },
  [TerrainType.WATER]:    { defense: 0, moveCost: 99, label: 'Water (Impassable)' },
  [TerrainType.MOUNTAIN]: { defense: 4, moveCost: 99, label: 'Mountain (Impassable)' },
};

export const UNIT_STATS = {
  [UnitType.INFANTRY]: {
    moveRange: 3,
    attackRange: 1,
    damage: 4,
    maxHp: 15,
    name: 'Infantry',
    icon: 'Sword'
  },
  [UnitType.CAVALRY]: {
    moveRange: 5,
    attackRange: 1,
    damage: 6,
    maxHp: 12,
    name: 'Cavalry',
    icon: 'Horse'
  },
  [UnitType.CROSSBOW]: {
    moveRange: 2, 
    attackRange: 2, 
    damage: 5,
    maxHp: 10,
    name: 'Crossbow',
    icon: 'Crosshair'
  },
  [UnitType.ARCHER]: {
    moveRange: 3, 
    attackRange: 3, // Long range 
    damage: 3,      // Moderate/Low damage
    maxHp: 9,       // Fragile
    name: 'Archer',
    icon: 'Target'
  },
  [UnitType.HEAVY_INFANTRY]: {
    moveRange: 2,
    attackRange: 1,
    damage: 5,
    maxHp: 22, // Tanky
    name: 'Guardian',
    icon: 'Shield'
  },
  [UnitType.MAGE]: {
    moveRange: 3,
    attackRange: 2,
    damage: 7, // High damage
    maxHp: 7,  // Extremely fragile (One shot range)
    name: 'Arcanist',
    icon: 'Zap'
  },
  [UnitType.PIKEMAN]: {
    moveRange: 3,
    attackRange: 1,
    damage: 4, 
    maxHp: 16,
    name: 'Pikeman',
    icon: 'Pickaxe'
  }
};
