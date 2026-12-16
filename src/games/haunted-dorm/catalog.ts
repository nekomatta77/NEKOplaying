import type {
  BuildingCategory,
  BuildingType,
  DormRoomState,
  GhostState,
  HauntedDormMode,
  HunterUpgradeStat,
} from './types';

export interface LevelStat {
  level: number;
  name: string;
  goldCost: number;
  energyCost: number;
  value: number;
  /** Минимальный уровень двери, требуемый для улучшения (только для кровати, как в оригинале) */
  reqDoorLevel?: number;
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
  baseHp: number;
  levels: readonly LevelStat[];
}

/** 10 уровней кровати со сбалансированной связкой Кровать ↔ Дверь */
export const BED_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Раскладушка', goldCost: 0, energyCost: 0, value: 2 },
  { level: 2, name: 'Деревянная', goldCost: 24, energyCost: 0, value: 4 },
  { level: 3, name: 'Уютная кровать', goldCost: 52, energyCost: 0, value: 8 },
  { level: 4, name: 'Мягкая софа', goldCost: 110, energyCost: 0, value: 16, reqDoorLevel: 2 },
  { level: 5, name: 'Люкс-кровать', goldCost: 220, energyCost: 0, value: 32, reqDoorLevel: 3 },
  { level: 6, name: 'Королевское ложе', goldCost: 440, energyCost: 0, value: 64, reqDoorLevel: 4 },
  { level: 7, name: 'Золотая перина', goldCost: 860, energyCost: 16, value: 128, reqDoorLevel: 5 },
  { level: 8, name: 'Алмазная кровать', goldCost: 1700, energyCost: 36, value: 256, reqDoorLevel: 6 },
  { level: 9, name: 'Крио-капсула', goldCost: 3400, energyCost: 72, value: 512, reqDoorLevel: 7 },
  { level: 10, name: 'Неоновый трон', goldCost: 6800, energyCost: 140, value: 1024, reqDoorLevel: 8 },
];

/** 10 уровней двери (усиленный запас прочности для долгих осад) */
export const DOOR_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Деревянная', goldCost: 0, energyCost: 0, value: 180 },
  { level: 2, name: 'Дубовая', goldCost: 18, energyCost: 0, value: 380 },
  { level: 3, name: 'Железная', goldCost: 42, energyCost: 0, value: 780 },
  { level: 4, name: 'Стальная', goldCost: 95, energyCost: 0, value: 1550 },
  { level: 5, name: 'Серебряная', goldCost: 190, energyCost: 0, value: 3000 },
  { level: 6, name: 'Золотая', goldCost: 380, energyCost: 8, value: 5800 },
  { level: 7, name: 'Алмазная', goldCost: 760, energyCost: 24, value: 11200 },
  { level: 8, name: 'Обсидиан', goldCost: 1520, energyCost: 52, value: 21500 },
  { level: 9, name: 'Плазма-щит', goldCost: 3000, energyCost: 110, value: 40000 },
  { level: 10, name: 'Титан-барьер', goldCost: 6000, energyCost: 220, value: 72000 },
];

/** 12 уровней Турели (плавный скейлинг против 12 уровней Охотника) */
export const TURRET_LEVELS: readonly TurretLevelStat[] = [
  { level: 1, name: 'Мини-пушка', goldCost: 10, energyCost: 0, value: 8, range: 215, fireIntervalMs: 1020 },
  { level: 2, name: 'Пушка II', goldCost: 22, energyCost: 0, value: 16, range: 228, fireIntervalMs: 970 },
  { level: 3, name: 'Двойная пушка', goldCost: 48, energyCost: 0, value: 32, range: 242, fireIntervalMs: 920 },
  { level: 4, name: 'Бластер', goldCost: 96, energyCost: 0, value: 64, range: 256, fireIntervalMs: 870 },
  { level: 5, name: 'Тяжёлый бластер', goldCost: 192, energyCost: 0, value: 128, range: 270, fireIntervalMs: 820 },
  { level: 6, name: 'Плазмаган', goldCost: 380, energyCost: 8, value: 250, range: 288, fireIntervalMs: 770 },
  { level: 7, name: 'Лазер-турель', goldCost: 760, energyCost: 20, value: 490, range: 306, fireIntervalMs: 720 },
  { level: 8, name: 'Ионная пушка', goldCost: 1500, energyCost: 48, value: 960, range: 324, fireIntervalMs: 680 },
  { level: 9, name: 'Рельсотрон', goldCost: 3000, energyCost: 96, value: 1850, range: 344, fireIntervalMs: 630 },
  { level: 10, name: 'Аннигилятор', goldCost: 5800, energyCost: 180, value: 3500, range: 365, fireIntervalMs: 590 },
  { level: 11, name: 'Звёздный луч', goldCost: 9600, energyCost: 300, value: 6400, range: 385, fireIntervalMs: 550 },
  { level: 12, name: 'Омега-пушка', goldCost: 16000, energyCost: 480, value: 11500, range: 410, fireIntervalMs: 510 },
];

/** Игровая приставка (выработка электричества ⚡/с) */
export const CONSOLE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Приставка', goldCost: 180, energyCost: 0, value: 1 },
  { level: 2, name: 'Игровой ПК', goldCost: 380, energyCost: 0, value: 2 },
  { level: 3, name: 'Кибер-станция', goldCost: 760, energyCost: 0, value: 4 },
  { level: 4, name: 'Серверная', goldCost: 1500, energyCost: 0, value: 8 },
  { level: 5, name: 'Майнинг-ферма', goldCost: 3000, energyCost: 0, value: 16 },
  { level: 6, name: 'Квантовый ИИ', goldCost: 6000, energyCost: 0, value: 32 },
  { level: 7, name: 'Термояд-ядро', goldCost: 11000, energyCost: 0, value: 64 },
];

/** Шахта (дополнительное золото/с за энергию) */
export const MINE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Медная шахта', goldCost: 0, energyCost: 8, value: 10 },
  { level: 2, name: 'Серебряная', goldCost: 0, energyCost: 24, value: 28 },
  { level: 3, name: 'Золотая шахта', goldCost: 0, energyCost: 60, value: 75 },
  { level: 4, name: 'Алмазная', goldCost: 0, energyCost: 130, value: 180 },
  { level: 5, name: 'Неоновая жила', goldCost: 0, energyCost: 260, value: 420 },
];

/** Ремонтный стол (% от макс. HP двери/кровати в секунду) */
export const REPAIR_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Рем-стол', goldCost: 64, energyCost: 0, value: 2 },
  { level: 2, name: 'Мастерская', goldCost: 180, energyCost: 8, value: 3.5 },
  { level: 3, name: 'Робо-цех', goldCost: 420, energyCost: 24, value: 5.5 },
  { level: 4, name: 'Нано-ремонт', goldCost: 900, energyCost: 56, value: 8 },
  { level: 5, name: 'Авто-фабрика', goldCost: 1900, energyCost: 110, value: 11 },
];

/** Баррикада — внутренняя стена с огромным HP, тормозящая Охотника при прорыве комнаты! */
export const BARRICADE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Шкаф-баррикада', goldCost: 24, energyCost: 0, value: 240 },
  { level: 2, name: 'Стальной блок', goldCost: 65, energyCost: 0, value: 620 },
  { level: 3, name: 'Бетонный дот', goldCost: 160, energyCost: 6, value: 1600 },
  { level: 4, name: 'Бронестена', goldCost: 380, energyCost: 18, value: 4200 },
  { level: 5, name: 'Титан-щит', goldCost: 900, energyCost: 42, value: 10500 },
  { level: 6, name: 'Силовой куб', goldCost: 2100, energyCost: 96, value: 24000 },
];

/** Спецтехника / Чёрный рынок */
export const ATM_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Банкомат', goldCost: 120, energyCost: 14, value: 10 },
  { level: 2, name: 'Супер-Банкомат', goldCost: 360, energyCost: 44, value: 28 },
  { level: 3, name: 'Крипто-банк', goldCost: 960, energyCost: 110, value: 75 },
];

export const THORNS_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Разрядник', goldCost: 100, energyCost: 12, value: 38 },
  { level: 2, name: 'Тесла-шипы', goldCost: 320, energyCost: 36, value: 110 },
  { level: 3, name: 'Молниеотвод', goldCost: 860, energyCost: 90, value: 320 },
];

export const FRIDGE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Холодильник', goldCost: 140, energyCost: 14, value: 26 },
  { level: 2, name: 'Крио-камера', goldCost: 400, energyCost: 42, value: 40 },
  { level: 3, name: 'Абсолютный ноль', goldCost: 980, energyCost: 96, value: 52 },
];

export const SHIELD_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Энергощит', goldCost: 160, energyCost: 22, value: 3.5 },
  { level: 2, name: 'Купол-щит', goldCost: 520, energyCost: 64, value: 5.5 },
];

export const TRAP_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Капкан-сеть', goldCost: 150, energyCost: 18, value: 2.5 },
  { level: 2, name: 'Стазис-сеть', goldCost: 480, energyCost: 54, value: 4 },
];

export const AMPLIFIER_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Усилитель', goldCost: 200, energyCost: 30, value: 35 },
  { level: 2, name: 'Ядро ярости', goldCost: 680, energyCost: 84, value: 65 },
];

export const OVERCLOCK_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Ускоритель', goldCost: 190, energyCost: 28, value: 25 },
  { level: 2, name: 'Турбо-реактор', goldCost: 640, energyCost: 78, value: 45 },
];

export const CHARM_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Святой оберег', goldCost: 220, energyCost: 34, value: 3.5 },
];

export const BUILDING_CATALOG: readonly BuildingMeta[] = [
  {
    type: 'turret',
    category: 'basic',
    title: 'Турель',
    shortDesc: 'Стреляет по Охотнику',
    maxPerRoom: 19,
    baseHp: 90,
    levels: TURRET_LEVELS,
  },
  {
    type: 'barricade',
    category: 'basic',
    title: 'Баррикада',
    shortDesc: 'Стена внутри комнаты',
    maxPerRoom: 8,
    baseHp: 240,
    levels: BARRICADE_LEVELS,
  },
  {
    type: 'console',
    category: 'basic',
    title: 'Приставка',
    shortDesc: 'Даёт ⚡ энергию/с',
    maxPerRoom: 6,
    baseHp: 85,
    levels: CONSOLE_LEVELS,
  },
  {
    type: 'repair',
    category: 'basic',
    title: 'Рем-стол',
    shortDesc: 'Чинит дверь и кровать',
    maxPerRoom: 4,
    baseHp: 110,
    levels: REPAIR_LEVELS,
  },
  {
    type: 'mine',
    category: 'basic',
    title: 'Шахта',
    shortDesc: 'Добывает 💰 за ⚡',
    maxPerRoom: 4,
    baseHp: 120,
    levels: MINE_LEVELS,
  },
  {
    type: 'charm',
    category: 'special',
    title: 'Оберег',
    shortDesc: 'Отбросит при проломе двери',
    maxPerRoom: 1,
    baseHp: 180,
    levels: CHARM_LEVELS,
  },
  {
    type: 'atm',
    category: 'special',
    title: 'Банкомат',
    shortDesc: '+💰 за выстрелы турелей',
    maxPerRoom: 1,
    baseHp: 140,
    levels: ATM_LEVELS,
  },
  {
    type: 'thorns',
    category: 'special',
    title: 'Разрядник',
    shortDesc: 'Бьёт Охотника током',
    maxPerRoom: 1,
    baseHp: 160,
    levels: THORNS_LEVELS,
  },
  {
    type: 'fridge',
    category: 'special',
    title: 'Холодильник',
    shortDesc: 'Замедляет Охотника',
    maxPerRoom: 1,
    baseHp: 150,
    levels: FRIDGE_LEVELS,
  },
  {
    type: 'shield',
    category: 'special',
    title: 'Энергощит',
    shortDesc: 'Неуязвимость при <30% HP',
    maxPerRoom: 1,
    baseHp: 180,
    levels: SHIELD_LEVELS,
  },
  {
    type: 'trap',
    category: 'special',
    title: 'Капкан',
    shortDesc: 'Обездвиживает Охотника',
    maxPerRoom: 1,
    baseHp: 140,
    levels: TRAP_LEVELS,
  },
  {
    type: 'amplifier',
    category: 'special',
    title: 'Усилитель',
    shortDesc: '+35%/+65% урона турелей',
    maxPerRoom: 1,
    baseHp: 160,
    levels: AMPLIFIER_LEVELS,
  },
  {
    type: 'overclock',
    category: 'special',
    title: 'Ускоритель',
    shortDesc: '+25%/+45% скорострельности',
    maxPerRoom: 1,
    baseHp: 160,
    levels: OVERCLOCK_LEVELS,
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

/**
 * Прочность любой постройки внутри комнаты (Охотнику приходится ломать их на пути к кровати).
 */
export function getBuildingMaxHp(type: BuildingType, level: number): number {
  if (type === 'barricade') {
    const idx = Math.max(0, Math.min(BARRICADE_LEVELS.length - 1, level - 1));
    return BARRICADE_LEVELS[idx].value;
  }
  const meta = getBuildingMeta(type);
  return Math.round(meta.baseHp * Math.pow(1.62, Math.max(0, level - 1)));
}

/**
 * Последний рубеж — прочность самой кровати, когда Охотник уже ворвался в комнату.
 */
export function getBedMaxHp(bedLevel: number): number {
  return Math.round(90 * Math.pow(1.68, Math.max(0, bedLevel - 1)));
}

export interface GhostLevelStat {
  level: number;
  maxHp: number;
  damage: number;
  xpToNext: number;
}

/** 12 уровней Охотника: плавный старт, мощная середина и напряжённый финал */
export const GHOST_LEVELS: readonly GhostLevelStat[] = [
  { level: 1, maxHp: 320, damage: 14, xpToNext: 75 },
  { level: 2, maxHp: 620, damage: 26, xpToNext: 120 },
  { level: 3, maxHp: 1150, damage: 46, xpToNext: 185 },
  { level: 4, maxHp: 2050, damage: 82, xpToNext: 270 },
  { level: 5, maxHp: 3500, damage: 145, xpToNext: 380 },
  { level: 6, maxHp: 5800, damage: 255, xpToNext: 520 },
  { level: 7, maxHp: 9400, damage: 450, xpToNext: 700 },
  { level: 8, maxHp: 15000, damage: 780, xpToNext: 920 },
  { level: 9, maxHp: 23500, damage: 1350, xpToNext: 1200 },
  { level: 10, maxHp: 36500, damage: 2300, xpToNext: 1550 },
  { level: 11, maxHp: 55000, damage: 3900, xpToNext: 2000 },
  { level: 12, maxHp: 82000, damage: 6400, xpToNext: 999999 },
];

export function getGhostBaseStat(
  level: number,
  mode: HauntedDormMode
): GhostLevelStat {
  const clamped = Math.max(1, Math.min(GHOST_LEVELS.length, level));
  const base = GHOST_LEVELS[clamped - 1];
  if (mode === 'nightmare') {
    return {
      level: base.level,
      maxHp: Math.round(base.maxHp * 1.32),
      damage: Math.round(base.damage * 1.24),
      xpToNext: Math.round(base.xpToNext * 0.85),
    };
  }
  return base;
}

/** Эффективные характеристики Охотника с учётом купленных игроком апгрейдов и Кровавой луны */
export function getGhostEffectiveDamage(
  ghost: GhostState,
  mode: HauntedDormMode,
  isBloodMoon: boolean
): number {
  const base = getGhostBaseStat(ghost.level, mode).damage;
  const upgMult = 1 + (ghost.dmgUpgrades ?? 0) * 0.18;
  const moonMult = isBloodMoon ? 1.2 : 1;
  return Math.round(base * upgMult * moonMult);
}

export function getGhostEffectiveMaxHp(
  level: number,
  hpUpgrades: number,
  mode: HauntedDormMode
): number {
  const base = getGhostBaseStat(level, mode).maxHp;
  return Math.round(base * (1 + (hpUpgrades ?? 0) * 0.2));
}

export interface HunterUpgradeInfo {
  stat: HunterUpgradeStat;
  title: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  bonusLabel: string;
}

export const HUNTER_UPGRADES: readonly HunterUpgradeInfo[] = [
  {
    stat: 'dmg',
    title: 'Когти',
    maxLevel: 8,
    baseCost: 30,
    costStep: 25,
    bonusLabel: '+18% урон',
  },
  {
    stat: 'hp',
    title: 'Панцирь',
    maxLevel: 8,
    baseCost: 30,
    costStep: 25,
    bonusLabel: '+20% HP и хил',
  },
  {
    stat: 'speed',
    title: 'Крылья',
    maxLevel: 5,
    baseCost: 35,
    costStep: 30,
    bonusLabel: '+10% скорость',
  },
];

export function getHunterUpgradeLevel(
  ghost: GhostState,
  stat: HunterUpgradeStat
): number {
  if (stat === 'dmg') return ghost.dmgUpgrades ?? 0;
  if (stat === 'hp') return ghost.hpUpgrades ?? 0;
  return ghost.speedUpgrades ?? 0;
}

export function getHunterUpgradeCost(
  stat: HunterUpgradeStat,
  currentLevel: number
): number | null {
  const info = HUNTER_UPGRADES.find((u) => u.stat === stat);
  if (!info || currentLevel >= info.maxLevel) return null;
  return info.baseCost + currentLevel * info.costStep;
}

export function getRoomGoldPerSec(
  room: DormRoomState,
  isBloodMoon = false
): number {
  const bed =
    BED_LEVELS[Math.max(0, Math.min(BED_LEVELS.length - 1, room.bedLevel - 1))];
  let total = bed.value;

  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'mine' && b.hp > 0) {
      const m =
        MINE_LEVELS[Math.max(0, Math.min(MINE_LEVELS.length - 1, b.level - 1))];
      total += m.value;
    }
  });

  return isBloodMoon ? Math.round(total * 1.3) : total;
}

export function getRoomEnergyPerSec(room: DormRoomState): number {
  let total = 0;
  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'console' && b.hp > 0) {
      const c =
        CONSOLE_LEVELS[
          Math.max(0, Math.min(CONSOLE_LEVELS.length - 1, b.level - 1))
        ];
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
    if (b && b.type === type && b.hp > 0) count += 1;
  });
  return count;
}

export function getRoomTurretDamageMult(room: DormRoomState): number {
  let best = 0;
  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'amplifier' && b.hp > 0) {
      const st =
        AMPLIFIER_LEVELS[
          Math.max(0, Math.min(AMPLIFIER_LEVELS.length - 1, b.level - 1))
        ];
      best = Math.max(best, st.value);
    }
  });
  return 1 + best / 100;
}

export function getRoomTurretFireRateMult(room: DormRoomState): number {
  let best = 0;
  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'overclock' && b.hp > 0) {
      const st =
        OVERCLOCK_LEVELS[
          Math.max(0, Math.min(OVERCLOCK_LEVELS.length - 1, b.level - 1))
        ];
      best = Math.max(best, st.value);
    }
  });
  return 1 + best / 100;
}