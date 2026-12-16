import type {
  BuildingCategory,
  BuildingType,
  DormRoomState,
  HauntedDormMode,
} from './types';

export interface LevelStat {
  level: number;
  name: string;
  goldCost: number;
  energyCost: number;
  value: number;
}

export interface TurretLevelStat extends LevelStat {
  range: number;
  fireIntervalMs: number;
}

export interface BuildingMeta {
  type: BuildingType;
  category: BuildingCategory;
  title: string;
  shortDesc: string;
  maxPerRoom: number;
  levels: readonly LevelStat[];
}

/** 10 уровней кровати (доход золота в секунду как в оригинальном Haunted Dorm) */
export const BED_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Раскладушка', goldCost: 0, energyCost: 0, value: 1 },
  { level: 2, name: 'Деревянная', goldCost: 25, energyCost: 0, value: 2 },
  { level: 3, name: 'Уютная кровать', goldCost: 50, energyCost: 0, value: 4 },
  { level: 4, name: 'Мягкая софа', goldCost: 100, energyCost: 0, value: 8 },
  { level: 5, name: 'Люкс-кровать', goldCost: 200, energyCost: 0, value: 16 },
  { level: 6, name: 'Королевское ложе', goldCost: 400, energyCost: 0, value: 32 },
  { level: 7, name: 'Золотая перина', goldCost: 800, energyCost: 16, value: 64 },
  { level: 8, name: 'Алмазная кровать', goldCost: 1600, energyCost: 32, value: 128 },
  { level: 9, name: 'Крио-капсула', goldCost: 3200, energyCost: 64, value: 256 },
  { level: 10, name: 'Неоновый трон', goldCost: 6400, energyCost: 128, value: 512 },
];

/** 10 уровней двери (от деревянной до титанового энергобарьера) */
export const DOOR_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Деревянная', goldCost: 0, energyCost: 0, value: 120 },
  { level: 2, name: 'Дубовая', goldCost: 16, energyCost: 0, value: 260 },
  { level: 3, name: 'Железная', goldCost: 35, energyCost: 0, value: 540 },
  { level: 4, name: 'Стальная', goldCost: 80, energyCost: 0, value: 1080 },
  { level: 5, name: 'Серебряная', goldCost: 160, energyCost: 0, value: 2100 },
  { level: 6, name: 'Золотая', goldCost: 320, energyCost: 8, value: 4000 },
  { level: 7, name: 'Алмазная', goldCost: 640, energyCost: 24, value: 7600 },
  { level: 8, name: 'Обсидиан', goldCost: 1280, energyCost: 56, value: 14500 },
  { level: 9, name: 'Плазма-щит', goldCost: 2560, energyCost: 112, value: 27000 },
  { level: 10, name: 'Титан-барьер', goldCost: 5120, energyCost: 224, value: 48000 },
];

/** 10 уровней Турели */
export const TURRET_LEVELS: readonly TurretLevelStat[] = [
  { level: 1, name: 'Мини-пушка', goldCost: 8, energyCost: 0, value: 7, range: 210, fireIntervalMs: 1000 },
  { level: 2, name: 'Пушка II', goldCost: 16, energyCost: 0, value: 14, range: 225, fireIntervalMs: 950 },
  { level: 3, name: 'Двойная пушка', goldCost: 32, energyCost: 0, value: 28, range: 240, fireIntervalMs: 900 },
  { level: 4, name: 'Бластер', goldCost: 64, energyCost: 0, value: 56, range: 255, fireIntervalMs: 850 },
  { level: 5, name: 'Тяжёлый бластер', goldCost: 128, energyCost: 0, value: 112, range: 270, fireIntervalMs: 800 },
  { level: 6, name: 'Плазмаган', goldCost: 256, energyCost: 8, value: 220, range: 290, fireIntervalMs: 750 },
  { level: 7, name: 'Лазер-турель', goldCost: 512, energyCost: 20, value: 440, range: 310, fireIntervalMs: 700 },
  { level: 8, name: 'Ионная пушка', goldCost: 1024, energyCost: 48, value: 880, range: 330, fireIntervalMs: 650 },
  { level: 9, name: 'Рельсотрон', goldCost: 2048, energyCost: 96, value: 1750, range: 350, fireIntervalMs: 600 },
  { level: 10, name: 'Аннигилятор', goldCost: 4096, energyCost: 192, value: 3500, range: 375, fireIntervalMs: 550 },
];

/** Игровая приставка (электричество ⚡/с — культовый предмет оригинала) */
export const CONSOLE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Приставка', goldCost: 200, energyCost: 0, value: 1 },
  { level: 2, name: 'Игровой ПК', goldCost: 400, energyCost: 0, value: 2 },
  { level: 3, name: 'Кибер-станция', goldCost: 800, energyCost: 0, value: 4 },
  { level: 4, name: 'Серверная', goldCost: 1600, energyCost: 0, value: 8 },
  { level: 5, name: 'Майнинг-ферма', goldCost: 3200, energyCost: 0, value: 16 },
  { level: 6, name: 'Квантовый ИИ', goldCost: 6400, energyCost: 0, value: 32 },
];

/** Шахта (дополнительное золото/с: медь → серебро → золото → алмаз) */
export const MINE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Медная шахта', goldCost: 0, energyCost: 8, value: 8 },
  { level: 2, name: 'Серебряная', goldCost: 0, energyCost: 24, value: 24 },
  { level: 3, name: 'Золотая шахта', goldCost: 0, energyCost: 64, value: 64 },
  { level: 4, name: 'Алмазная', goldCost: 0, energyCost: 140, value: 160 },
];

/** Ремонтный стол (% от макс. HP двери в секунду) */
export const REPAIR_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Рем-стол', goldCost: 64, energyCost: 0, value: 2 },
  { level: 2, name: 'Мастерская', goldCost: 180, energyCost: 8, value: 3.5 },
  { level: 3, name: 'Робо-цех', goldCost: 420, energyCost: 24, value: 5.5 },
  { level: 4, name: 'Нано-ремонт', goldCost: 900, energyCost: 56, value: 8 },
];

/** Спецтехника / Чёрный рынок (оригинальные артефакты Haunted Dorm) */
export const ATM_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Банкомат', goldCost: 120, energyCost: 16, value: 8 },
  { level: 2, name: 'Супер-Банкомат', goldCost: 360, energyCost: 48, value: 22 },
];

export const THORNS_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Разрядник', goldCost: 100, energyCost: 12, value: 35 },
  { level: 2, name: 'Тесла-шипы', goldCost: 320, energyCost: 36, value: 90 },
];

export const FRIDGE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Холодильник', goldCost: 140, energyCost: 16, value: 28 },
  { level: 2, name: 'Крио-камера', goldCost: 400, energyCost: 44, value: 45 },
];

export const SHIELD_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Энергощит', goldCost: 160, energyCost: 24, value: 3 },
];

export const TRAP_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Капкан-сеть', goldCost: 150, energyCost: 20, value: 2 },
];

export const AMPLIFIER_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Усилитель', goldCost: 200, energyCost: 32, value: 35 },
];

export const BUILDING_CATALOG: readonly BuildingMeta[] = [
  {
    type: 'turret',
    category: 'basic',
    title: 'Турель',
    shortDesc: 'Стреляет по Охотнику',
    maxPerRoom: 19,
    levels: TURRET_LEVELS,
  },
  {
    type: 'console',
    category: 'basic',
    title: 'Приставка',
    shortDesc: 'Даёт ⚡ энергию/с',
    maxPerRoom: 6,
    levels: CONSOLE_LEVELS,
  },
  {
    type: 'repair',
    category: 'basic',
    title: 'Рем-стол',
    shortDesc: 'Чинит дверь сам',
    maxPerRoom: 4,
    levels: REPAIR_LEVELS,
  },
  {
    type: 'mine',
    category: 'basic',
    title: 'Шахта',
    shortDesc: 'Добывает 💰 за ⚡',
    maxPerRoom: 4,
    levels: MINE_LEVELS,
  },
  {
    type: 'atm',
    category: 'special',
    title: 'Банкомат',
    shortDesc: '+💰 за выстрелы',
    maxPerRoom: 1,
    levels: ATM_LEVELS,
  },
  {
    type: 'thorns',
    category: 'special',
    title: 'Разрядник',
    shortDesc: 'Бьёт Охотника током',
    maxPerRoom: 1,
    levels: THORNS_LEVELS,
  },
  {
    type: 'fridge',
    category: 'special',
    title: 'Холодильник',
    shortDesc: 'Замедляет атаки',
    maxPerRoom: 1,
    levels: FRIDGE_LEVELS,
  },
  {
    type: 'shield',
    category: 'special',
    title: 'Энергощит',
    shortDesc: 'Неуязвимость при <30% HP',
    maxPerRoom: 1,
    levels: SHIELD_LEVELS,
  },
  {
    type: 'trap',
    category: 'special',
    title: 'Капкан',
    shortDesc: 'Ловит Охотника на 2с',
    maxPerRoom: 1,
    levels: TRAP_LEVELS,
  },
  {
    type: 'amplifier',
    category: 'special',
    title: 'Усилитель',
    shortDesc: '+35% урона турелям',
    maxPerRoom: 1,
    levels: AMPLIFIER_LEVELS,
  },
];

const CATALOG_MAP: Record<BuildingType, BuildingMeta> = BUILDING_CATALOG.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<BuildingType, BuildingMeta>
);

export function getBuildingMeta(type: BuildingType): BuildingMeta {
  return CATALOG_MAP[type];
}

export interface GhostLevelStat {
  level: number;
  maxHp: number;
  damage: number;
  xpToNext: number;
}

/** 12 уровней Охотника (как в оригинале) */
export const GHOST_LEVELS: readonly GhostLevelStat[] = [
  { level: 1, maxHp: 280, damage: 12, xpToNext: 60 },
  { level: 2, maxHp: 520, damage: 22, xpToNext: 100 },
  { level: 3, maxHp: 940, damage: 40, xpToNext: 150 },
  { level: 4, maxHp: 1650, damage: 72, xpToNext: 220 },
  { level: 5, maxHp: 2800, damage: 130, xpToNext: 310 },
  { level: 6, maxHp: 4600, damage: 230, xpToNext: 420 },
  { level: 7, maxHp: 7400, damage: 410, xpToNext: 560 },
  { level: 8, maxHp: 11800, damage: 720, xpToNext: 720 },
  { level: 9, maxHp: 18500, damage: 1250, xpToNext: 920 },
  { level: 10, maxHp: 28500, damage: 2150, xpToNext: 1150 },
  { level: 11, maxHp: 43000, damage: 3600, xpToNext: 1450 },
  { level: 12, maxHp: 64000, damage: 5800, xpToNext: 999999 },
];

export function getGhostStat(
  level: number,
  mode: HauntedDormMode
): GhostLevelStat {
  const clamped = Math.max(1, Math.min(GHOST_LEVELS.length, level));
  const base = GHOST_LEVELS[clamped - 1];
  if (mode === 'nightmare') {
    return {
      level: base.level,
      maxHp: Math.round(base.maxHp * 1.35),
      damage: Math.round(base.damage * 1.28),
      xpToNext: Math.round(base.xpToNext * 0.85),
    };
  }
  return base;
}

export function getRoomGoldPerSec(room: DormRoomState): number {
  const bed = BED_LEVELS[Math.max(0, Math.min(BED_LEVELS.length - 1, room.bedLevel - 1))];
  let total = bed.value;

  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'mine') {
      const m = MINE_LEVELS[Math.max(0, Math.min(MINE_LEVELS.length - 1, b.level - 1))];
      total += m.value;
    }
  });
  return total;
}

export function getRoomEnergyPerSec(room: DormRoomState): number {
  let total = 0;
  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'console') {
      const c =
        CONSOLE_LEVELS[Math.max(0, Math.min(CONSOLE_LEVELS.length - 1, b.level - 1))];
      total += c.value;
    }
  });
  return total;
}

export function countBuildingInRoom(
  room: DormRoomState,
  type: BuildingType
): number {
  let count = 0;
  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === type) count += 1;
  });
  return count;
}

export function hasRoomAmplifier(room: DormRoomState): boolean {
  return countBuildingInRoom(room, 'amplifier') > 0;
}