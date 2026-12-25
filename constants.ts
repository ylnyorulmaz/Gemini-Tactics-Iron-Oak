import { AbilityDef, AIDifficulty, Position, TerrainType, UnitType } from './types';

export const BOARD_SIZE = 8;
export const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

export const formatCoord = (pos: Position): string => {
  const col = COL_LABELS[pos.x] ?? '?';
  const row = BOARD_SIZE - pos.y;
  return `${col}${row}`;
};

export const MORALE = {
  MAX: 100,
  PANIC_THRESHOLD: 30,
  DAMAGE_MULTIPLIER: 3,
  RECOVERY_PER_TURN: 12,
};

export const TERRAIN_BONUSES: Record<
  TerrainType,
  {
    defense: number;
    moveCost: number;
    label: string;
    shortDesc: string;
    passable: boolean;
  }
> = {
  [TerrainType.FIELD]: {
    defense: 0,
    moveCost: 1,
    label: 'Ova',
    shortDesc: 'Açık alan · Standart hareket',
    passable: true,
  },
  [TerrainType.FOREST]: {
    defense: 2,
    moveCost: 2,
    label: 'Orman',
    shortDesc: '+2 Savunma · 2 Hareket maliyeti',
    passable: true,
  },
  [TerrainType.HILL]: {
    defense: 1,
    moveCost: 2,
    label: 'Tepe',
    shortDesc: '+1 Savunma · 2 Hareket maliyeti',
    passable: true,
  },
  [TerrainType.VILLAGE]: {
    defense: 3,
    moveCost: 1,
    label: 'Köy',
    shortDesc: '+3 Savunma · Stratejik siper',
    passable: true,
  },
  [TerrainType.WATER]: {
    defense: 0,
    moveCost: 99,
    label: 'Nehir',
    shortDesc: 'Geçilmez · Köprülerden aşılır',
    passable: false,
  },
  [TerrainType.MOUNTAIN]: {
    defense: 4,
    moveCost: 99,
    label: 'Dağ',
    shortDesc: 'Geçilmez doğal engel',
    passable: false,
  },
};

export const UNIT_ABILITIES: Record<UnitType, AbilityDef> = {
  [UnitType.MAGE]: {
    id: 'FIREBALL',
    name: 'Ateş Topu',
    shortDesc: 'Hedef ve 4 komşusuna 5 zırh delen alan hasarı',
    cooldown: 3,
    range: 2,
    targetMode: 'TILE_AOE',
  },
  [UnitType.CROSSBOW]: {
    id: 'PIERCE_BOLT',
    name: 'Delici Atış',
    shortDesc: 'Savunmayı yok sayan 8 hasar + yüksek moral kırımı',
    cooldown: 2,
    range: 2,
    targetMode: 'ENEMY',
  },
  [UnitType.CAVALRY]: {
    id: 'SHOCK_CHARGE',
    name: 'Şok Hücumu',
    shortDesc: 'Düşmanı 1 kare geri iter (engele çarparsa +3 hasar)',
    cooldown: 2,
    range: 1,
    targetMode: 'ENEMY',
  },
  [UnitType.PIKEMAN]: {
    id: 'PHALANX',
    name: 'Mızrak Duvarı',
    shortDesc: '1 tur +3 savunma siperi ve +20 moral kazanır',
    cooldown: 2,
    range: 0,
    targetMode: 'SELF',
  },
  [UnitType.HEAVY_INFANTRY]: {
    id: 'RALLY',
    name: 'Savaş Narası',
    shortDesc: 'Kendine +4 Can, kendine ve komşu dostlara +25 Moral',
    cooldown: 3,
    range: 0,
    targetMode: 'SELF',
  },
  [UnitType.ARCHER]: {
    id: 'VOLLEY',
    name: 'Ok Yağmuru',
    shortDesc: '3 menzilde haç alanına karşı saldırısız 3 hasar',
    cooldown: 3,
    range: 3,
    targetMode: 'TILE_AOE',
  },
  [UnitType.INFANTRY]: {
    id: 'STRIKE',
    name: 'Ağır Darbe',
    shortDesc: 'Yakın hedefe +3 ek hasar verir',
    cooldown: 2,
    range: 1,
    targetMode: 'ENEMY',
  },
};

export const UNIT_STATS: Record<
  UnitType,
  {
    moveRange: number;
    attackRange: number;
    damage: number;
    maxHp: number;
    name: string;
    shortLabel: string;
    role: string;
    trait: string;
    isRanged: boolean;
  }
> = {
  [UnitType.INFANTRY]: {
    moveRange: 3,
    attackRange: 1,
    damage: 4,
    maxHp: 15,
    name: 'Piyade',
    shortLabel: 'Piyade',
    role: 'Dengeli ön hat askeri',
    trait: 'Güvenilir yakın dövüş hattı',
    isRanged: false,
  },
  [UnitType.CAVALRY]: {
    moveRange: 5,
    attackRange: 1,
    damage: 6,
    maxHp: 12,
    name: 'Süvari',
    shortLabel: 'Süvari',
    role: 'Yüksek hızlı kanat hücumu',
    trait: 'Mızrakçılara karşı %50 zayıf · Şok Hücumu ile iter',
    isRanged: false,
  },
  [UnitType.CROSSBOW]: {
    moveRange: 2,
    attackRange: 2,
    damage: 5,
    maxHp: 10,
    name: 'Arbaletçi',
    shortLabel: 'Arbalet',
    role: 'Zırh delen menzilli nişancı',
    trait: 'Arazi savunmasının yarısını deler · Delici Atış',
    isRanged: true,
  },
  [UnitType.ARCHER]: {
    moveRange: 3,
    attackRange: 3,
    damage: 3,
    maxHp: 9,
    name: 'Okçu',
    shortLabel: 'Okçu',
    role: 'Uzun menzilli destek atıcısı',
    trait: '3 kare menzil · Ok Yağmuru alan saldırısı',
    isRanged: true,
  },
  [UnitType.HEAVY_INFANTRY]: {
    moveRange: 2,
    attackRange: 1,
    damage: 5,
    maxHp: 22,
    name: 'Muhafız',
    shortLabel: 'Muhafız',
    role: 'Ağır zırhlı cephe kalkanı',
    trait: 'Köprüleri tutar · Savaş Narası ile dostları toparlar',
    isRanged: false,
  },
  [UnitType.MAGE]: {
    moveRange: 3,
    attackRange: 2,
    damage: 7,
    maxHp: 8,
    name: 'Büyücü',
    shortLabel: 'Büyücü',
    role: 'Yüksek hasarlı sihir uzmanı',
    trait: 'Savunmayı yok sayar · Ateş Topu alan hasarı',
    isRanged: true,
  },
  [UnitType.PIKEMAN]: {
    moveRange: 3,
    attackRange: 1,
    damage: 4,
    maxHp: 16,
    name: 'Mızrakçı',
    shortLabel: 'Mızrak',
    role: 'Anti-süvari savunma uzmanı',
    trait: 'Süvarilere +5 hasar · Mızrak Duvarı (+3 Savunma)',
    isRanged: false,
  },
};

export const DIFFICULTY_CONFIG: Record<
  AIDifficulty,
  {
    label: string;
    description: string;
    maxDepth: number;
    actionsPerTurn: number;
    topPickRandomness: number;
  }
> = {
  easy: {
    label: 'Kolay',
    description: 'Tur başına 1 hamle, rahat öğrenme temposu',
    maxDepth: 1,
    actionsPerTurn: 1,
    topPickRandomness: 3,
  },
  normal: {
    label: 'Dengeli',
    description: 'Tur başına 2 hamle, arazi ve yetenek farkındalığı',
    maxDepth: 2,
    actionsPerTurn: 2,
    topPickRandomness: 1,
  },
  hard: {
    label: 'Taktiksel',
    description: 'Tur başına 3 hamle, agresif odak ateşi ve kombolar',
    maxDepth: 2,
    actionsPerTurn: 3,
    topPickRandomness: 1,
  },
};
