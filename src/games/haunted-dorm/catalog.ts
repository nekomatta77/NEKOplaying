import type {
  BuildingCategory,
  BuildingType,
  ComputedHunterModifiers,
  ComputedSurvivorModifiers,
  DormEventId,
  DormRoomState,
  GhostState,
  HauntedDormMode,
  HunterUpgradeStat,
  MonsterId,
} from './types';

export interface MonsterArchetype {
  id: MonsterId;
  name: string;
  role: string;
  passiveDesc: string;
  specialName: string;
  specialDesc: string;
  specialCooldownMs: number;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  accent: string;
}

export const MONSTER_CATALOG: readonly MonsterArchetype[] = [
  {
    id: 'reaper',
    name: 'Жнец',
    role: 'Универсал',
    passiveDesc: 'Сбалансированный урон и броня',
    specialName: 'ЭМИ',
    specialDesc: 'Отключает турели вокруг на 4.5с',
    specialCooldownMs: 22_000,
    hpMult: 1.0,
    dmgMult: 1.0,
    speedMult: 1.0,
    accent: '#A855F7',
  },
  {
    id: 'vampire',
    name: 'Вампир',
    role: 'Вампиризм',
    passiveDesc: 'Лечится на 22% от урона ударов',
    specialName: 'Кровосос',
    specialDesc: 'Вытягивает HP из дверей и хилит +16%',
    specialCooldownMs: 20_000,
    hpMult: 0.96,
    dmgMult: 1.04,
    speedMult: 1.04,
    accent: '#E11D48',
  },
  {
    id: 'phantom',
    name: 'Фантом',
    role: 'Скорость',
    passiveDesc: '+18% бег и -18% урона от турелей',
    specialName: 'Фаза',
    specialDesc: '+65% бег и -45% урона на 3.5с',
    specialCooldownMs: 18_000,
    hpMult: 0.88,
    dmgMult: 0.94,
    speedMult: 1.18,
    accent: '#22D3EE',
  },
  {
    id: 'berserker',
    name: 'Берсерк',
    role: 'Разрушитель',
    passiveDesc: '+22% урон, злее при низком HP',
    specialName: 'Сотряс',
    specialDesc: 'x2.6 удар по двери и блок ремонта 6с',
    specialCooldownMs: 21_000,
    hpMult: 1.06,
    dmgMult: 1.22,
    speedMult: 0.94,
    accent: '#F97316',
  },
  {
    id: 'lich',
    name: 'Ледяной Лич',
    role: 'Танк',
    passiveDesc: '+25% макс. HP и крепкая аура',
    specialName: 'Вьюга',
    specialDesc: 'Замедляет турели на 55% (6с) и +15% HP',
    specialCooldownMs: 22_000,
    hpMult: 1.25,
    dmgMult: 0.95,
    speedMult: 0.95,
    accent: '#38BDF8',
  },
];

const MONSTER_MAP: Record<MonsterId, MonsterArchetype> = MONSTER_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MonsterId, MonsterArchetype>
);

export function getMonsterArchetype(id: MonsterId | undefined): MonsterArchetype {
  if (!id || !MONSTER_MAP[id]) return MONSTER_MAP.reaper;
  return MONSTER_MAP[id];
}

export function pickRandomMonsterId(): MonsterId {
  return MONSTER_CATALOG[Math.floor(Math.random() * MONSTER_CATALOG.length)].id;
}

export interface LevelStat {
  level: number;
  name: string;
  goldCost: number;
  energyCost: number;
  value: number;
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

export const BED_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Раскладушка', goldCost: 0, energyCost: 0, value: 2 },
  { level: 2, name: 'Простая койка', goldCost: 18, energyCost: 0, value: 3 },
  { level: 3, name: 'Деревянная', goldCost: 34, energyCost: 0, value: 5 },
  { level: 4, name: 'Уютная кровать', goldCost: 60, energyCost: 0, value: 8, reqDoorLevel: 2 },
  { level: 5, name: 'Мягкая софа', goldCost: 105, energyCost: 0, value: 13, reqDoorLevel: 3 },
  { level: 6, name: 'Орто-матрас', goldCost: 175, energyCost: 0, value: 21, reqDoorLevel: 4 },
  { level: 7, name: 'Люкс-кровать', goldCost: 290, energyCost: 0, value: 34, reqDoorLevel: 5 },
  { level: 8, name: 'Бархатное ложе', goldCost: 470, energyCost: 6, value: 54, reqDoorLevel: 6 },
  { level: 9, name: 'Королевское ложе', goldCost: 750, energyCost: 14, value: 86, reqDoorLevel: 7 },
  { level: 10, name: 'Позолота', goldCost: 1180, energyCost: 26, value: 135, reqDoorLevel: 8 },
  { level: 11, name: 'Золотая перина', goldCost: 1850, energyCost: 42, value: 210, reqDoorLevel: 9 },
  { level: 12, name: 'Алмазная кровать', goldCost: 2900, energyCost: 68, value: 330, reqDoorLevel: 10 },
  { level: 13, name: 'Крио-капсула', goldCost: 4500, energyCost: 105, value: 510, reqDoorLevel: 11 },
  { level: 14, name: 'Астрал-ложе', goldCost: 7000, energyCost: 160, value: 780, reqDoorLevel: 12 },
  { level: 15, name: 'Квантовая капсула', goldCost: 10800, energyCost: 240, value: 1180, reqDoorLevel: 13 },
  { level: 16, name: 'Неоновый трон', goldCost: 16500, energyCost: 360, value: 1750, reqDoorLevel: 14 },
];

export const DOOR_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Фанерная', goldCost: 0, energyCost: 0, value: 180 },
  { level: 2, name: 'Деревянная', goldCost: 14, energyCost: 0, value: 310 },
  { level: 3, name: 'Дубовая', goldCost: 28, energyCost: 0, value: 520 },
  { level: 4, name: 'Обитая железом', goldCost: 54, energyCost: 0, value: 860 },
  { level: 5, name: 'Железная', goldCost: 98, energyCost: 0, value: 1400 },
  { level: 6, name: 'Стальная', goldCost: 175, energyCost: 0, value: 2280 },
  { level: 7, name: 'Бронедверь', goldCost: 300, energyCost: 6, value: 3650 },
  { level: 8, name: 'Серебряная', goldCost: 510, energyCost: 14, value: 5800 },
  { level: 9, name: 'Золотая', goldCost: 850, energyCost: 26, value: 9100 },
  { level: 10, name: 'Кристальная', goldCost: 1400, energyCost: 44, value: 14200 },
  { level: 11, name: 'Алмазная', goldCost: 2250, energyCost: 72, value: 21800 },
  { level: 12, name: 'Обсидиановая', goldCost: 3600, energyCost: 115, value: 33000 },
  { level: 13, name: 'Плазма-щит', goldCost: 5700, energyCost: 175, value: 49000 },
  { level: 14, name: 'Квантовая', goldCost: 8900, energyCost: 260, value: 71000 },
  { level: 15, name: 'Титановая', goldCost: 13800, energyCost: 380, value: 102000 },
  { level: 16, name: 'Омега-барьер', goldCost: 21000, energyCost: 540, value: 145000 },
];

export const TURRET_LEVELS: readonly TurretLevelStat[] = [
  { level: 1, name: 'Мини-пушка', goldCost: 10, energyCost: 0, value: 12, range: 228, fireIntervalMs: 980 },
  { level: 2, name: 'Пушка II', goldCost: 18, energyCost: 0, value: 20, range: 236, fireIntervalMs: 950 },
  { level: 3, name: 'Пушка III', goldCost: 34, energyCost: 0, value: 33, range: 245, fireIntervalMs: 920 },
  { level: 4, name: 'Двойная пушка', goldCost: 62, energyCost: 0, value: 54, range: 255, fireIntervalMs: 885 },
  { level: 5, name: 'Бластер', goldCost: 110, energyCost: 0, value: 88, range: 265, fireIntervalMs: 850 },
  { level: 6, name: 'Тяжёлый бластер', goldCost: 195, energyCost: 0, value: 142, range: 276, fireIntervalMs: 815 },
  { level: 7, name: 'Импульсник', goldCost: 340, energyCost: 6, value: 230, range: 288, fireIntervalMs: 780 },
  { level: 8, name: 'Плазмаган', goldCost: 580, energyCost: 14, value: 370, range: 300, fireIntervalMs: 745 },
  { level: 9, name: 'Лазер-турель', goldCost: 980, energyCost: 28, value: 600, range: 314, fireIntervalMs: 710 },
  { level: 10, name: 'Тройной лазер', goldCost: 1650, energyCost: 50, value: 970, range: 328, fireIntervalMs: 675 },
  { level: 11, name: 'Ионная пушка', goldCost: 2750, energyCost: 84, value: 1560, range: 344, fireIntervalMs: 640 },
  { level: 12, name: 'Рельсотрон', goldCost: 4500, energyCost: 135, value: 2500, range: 360, fireIntervalMs: 605 },
  { level: 13, name: 'Аннигилятор', goldCost: 7200, energyCost: 210, value: 4000, range: 378, fireIntervalMs: 570 },
  { level: 14, name: 'Звёздный луч', goldCost: 11400, energyCost: 315, value: 6400, range: 396, fireIntervalMs: 535 },
  { level: 15, name: 'Гипер-пушка', goldCost: 17800, energyCost: 460, value: 10200, range: 416, fireIntervalMs: 500 },
  { level: 16, name: 'Омега-пушка', goldCost: 27500, energyCost: 660, value: 16500, range: 440, fireIntervalMs: 465 },
];

export const CONSOLE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Приставка', goldCost: 150, energyCost: 0, value: 1 },
  { level: 2, name: 'Консоль Pro', goldCost: 280, energyCost: 0, value: 2 },
  { level: 3, name: 'Игровой ПК', goldCost: 510, energyCost: 0, value: 3 },
  { level: 4, name: 'Стрим-станция', goldCost: 900, energyCost: 0, value: 5 },
  { level: 5, name: 'Кибер-станция', goldCost: 1550, energyCost: 0, value: 8 },
  { level: 6, name: 'Серверная', goldCost: 2650, energyCost: 0, value: 13 },
  { level: 7, name: 'Дата-центр', goldCost: 4400, energyCost: 0, value: 21 },
  { level: 8, name: 'Майнинг-ферма', goldCost: 7200, energyCost: 0, value: 34 },
  { level: 9, name: 'Квантовый ИИ', goldCost: 11800, energyCost: 0, value: 55 },
  { level: 10, name: 'Термояд-ядро', goldCost: 19000, energyCost: 0, value: 90 },
];

export const MINE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Угольная шахта', goldCost: 0, energyCost: 6, value: 8 },
  { level: 2, name: 'Медная шахта', goldCost: 0, energyCost: 14, value: 18 },
  { level: 3, name: 'Железная', goldCost: 0, energyCost: 28, value: 36 },
  { level: 4, name: 'Серебряная', goldCost: 0, energyCost: 54, value: 70 },
  { level: 5, name: 'Золотая шахта', goldCost: 0, energyCost: 100, value: 130 },
  { level: 6, name: 'Изумрудная', goldCost: 0, energyCost: 180, value: 240 },
  { level: 7, name: 'Алмазная', goldCost: 0, energyCost: 310, value: 430 },
  { level: 8, name: 'Неоновая жила', goldCost: 0, energyCost: 520, value: 760 },
];

export const REPAIR_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Верстак', goldCost: 55, energyCost: 0, value: 1.8 },
  { level: 2, name: 'Рем-стол', goldCost: 120, energyCost: 0, value: 2.8 },
  { level: 3, name: 'Мастерская', goldCost: 260, energyCost: 8, value: 4.0 },
  { level: 4, name: 'Инженер-цех', goldCost: 520, energyCost: 20, value: 5.5 },
  { level: 5, name: 'Робо-цех', goldCost: 1020, energyCost: 42, value: 7.2 },
  { level: 6, name: 'Нано-ремонт', goldCost: 1950, energyCost: 82, value: 9.2 },
  { level: 7, name: 'Авто-фабрика', goldCost: 3600, energyCost: 145, value: 11.5 },
  { level: 8, name: 'Квантовый док', goldCost: 6400, energyCost: 240, value: 14.0 },
];

export const BARRICADE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Тумба', goldCost: 20, energyCost: 0, value: 240 },
  { level: 2, name: 'Шкаф-баррикада', goldCost: 45, energyCost: 0, value: 460 },
  { level: 3, name: 'Дубовый щит', goldCost: 95, energyCost: 0, value: 880 },
  { level: 4, name: 'Стальной блок', goldCost: 190, energyCost: 4, value: 1680 },
  { level: 5, name: 'Бетонный дот', goldCost: 370, energyCost: 12, value: 3200 },
  { level: 6, name: 'Бронестена', goldCost: 700, energyCost: 26, value: 6000 },
  { level: 7, name: 'Композит-блок', goldCost: 1320, energyCost: 50, value: 11200 },
  { level: 8, name: 'Титан-щит', goldCost: 2450, energyCost: 92, value: 20500 },
  { level: 9, name: 'Силовой куб', goldCost: 4500, energyCost: 160, value: 37000 },
  { level: 10, name: 'Монолит', goldCost: 8200, energyCost: 270, value: 65000 },
];

export const ATM_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Терминал', goldCost: 100, energyCost: 10, value: 9 },
  { level: 2, name: 'Банкомат', goldCost: 240, energyCost: 24, value: 20 },
  { level: 3, name: 'Супер-Банкомат', goldCost: 560, energyCost: 54, value: 44 },
  { level: 4, name: 'Крипто-банк', goldCost: 1250, energyCost: 115, value: 92 },
  { level: 5, name: 'Нео-хранилище', goldCost: 2700, energyCost: 220, value: 185 },
];

export const THORNS_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Искровик', goldCost: 90, energyCost: 10, value: 38 },
  { level: 2, name: 'Разрядник', goldCost: 230, energyCost: 24, value: 95 },
  { level: 3, name: 'Тесла-шипы', goldCost: 560, energyCost: 56, value: 220 },
  { level: 4, name: 'Молниеотвод', goldCost: 1300, energyCost: 120, value: 500 },
  { level: 5, name: 'Шторм-контур', goldCost: 2900, energyCost: 230, value: 1100 },
];

export const FRIDGE_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Мини-холод', goldCost: 110, energyCost: 12, value: 20 },
  { level: 2, name: 'Холодильник', goldCost: 270, energyCost: 28, value: 30 },
  { level: 3, name: 'Морозильник', goldCost: 620, energyCost: 60, value: 40 },
  { level: 4, name: 'Крио-камера', goldCost: 1380, energyCost: 125, value: 48 },
  { level: 5, name: 'Абсолютный ноль', goldCost: 2900, energyCost: 240, value: 56 },
];

export const SHIELD_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Энергощит', goldCost: 150, energyCost: 18, value: 3.0 },
  { level: 2, name: 'Барьер II', goldCost: 390, energyCost: 44, value: 4.0 },
  { level: 3, name: 'Купол-щит', goldCost: 920, energyCost: 96, value: 5.2 },
  { level: 4, name: 'Эгида', goldCost: 2100, energyCost: 195, value: 6.5 },
];

export const TRAP_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Капкан', goldCost: 135, energyCost: 15, value: 2.0 },
  { level: 2, name: 'Капкан-сеть', goldCost: 340, energyCost: 38, value: 2.8 },
  { level: 3, name: 'Стазис-сеть', goldCost: 820, energyCost: 86, value: 3.7 },
  { level: 4, name: 'Ловушка времени', goldCost: 1900, energyCost: 175, value: 4.6 },
];

export const AMPLIFIER_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Усилитель', goldCost: 170, energyCost: 22, value: 25 },
  { level: 2, name: 'Модуль урона', goldCost: 440, energyCost: 52, value: 42 },
  { level: 3, name: 'Ядро ярости', goldCost: 1050, energyCost: 112, value: 62 },
  { level: 4, name: 'Сверхновая', goldCost: 2400, energyCost: 220, value: 85 },
];

export const OVERCLOCK_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Ускоритель', goldCost: 165, energyCost: 22, value: 20 },
  { level: 2, name: 'Разгон-блок', goldCost: 420, energyCost: 50, value: 32 },
  { level: 3, name: 'Турбо-реактор', goldCost: 980, energyCost: 108, value: 46 },
  { level: 4, name: 'Тахион-привод', goldCost: 2250, energyCost: 210, value: 62 },
];

export const CHARM_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Оберег', goldCost: 190, energyCost: 28, value: 3.0 },
  { level: 2, name: 'Святой оберег', goldCost: 580, energyCost: 72, value: 4.0 },
  { level: 3, name: 'Реликвия света', goldCost: 1500, energyCost: 155, value: 5.2 },
];

export const CLOVER_LEVELS: readonly LevelStat[] = [
  { level: 1, name: 'Клевер удачи', goldCost: 100, energyCost: 10, value: 1.0 },
  { level: 2, name: 'Четырёхлистник', goldCost: 260, energyCost: 28, value: 1.6 },
  { level: 3, name: 'Золотой клевер', goldCost: 640, energyCost: 64, value: 2.4 },
  { level: 4, name: 'Талисман фортуны', goldCost: 1500, energyCost: 140, value: 3.5 },
];

export const TESLA_LEVELS: readonly TurretLevelStat[] = [
  { level: 1, name: 'Тесла-катушка', goldCost: 210, energyCost: 22, value: 135, range: 300, fireIntervalMs: 1400 },
  { level: 2, name: 'Тесла-вышка', goldCost: 480, energyCost: 48, value: 280, range: 320, fireIntervalMs: 1300 },
  { level: 3, name: 'Дуговой шпиль', goldCost: 1050, energyCost: 98, value: 580, range: 340, fireIntervalMs: 1200 },
  { level: 4, name: 'Громовержец', goldCost: 2250, energyCost: 190, value: 1200, range: 365, fireIntervalMs: 1100 },
  { level: 5, name: 'Шторм-шпиль', goldCost: 4700, energyCost: 340, value: 2450, range: 390, fireIntervalMs: 1000 },
  { level: 6, name: 'Разлом Зевса', goldCost: 9500, energyCost: 580, value: 4900, range: 420, fireIntervalMs: 900 },
];

export const BUILDING_CATALOG: readonly BuildingMeta[] = [
  { type: 'turret', category: 'basic', title: 'Турель', shortDesc: 'Стреляет по Охотнику', maxPerRoom: 19, baseHp: 125, levels: TURRET_LEVELS },
  { type: 'barricade', category: 'basic', title: 'Баррикада', shortDesc: 'Стена внутри комнаты', maxPerRoom: 8, baseHp: 240, levels: BARRICADE_LEVELS },
  { type: 'console', category: 'basic', title: 'Приставка', shortDesc: 'Даёт энергию/с', maxPerRoom: 6, baseHp: 115, levels: CONSOLE_LEVELS },
  { type: 'repair', category: 'basic', title: 'Рем-стол', shortDesc: 'Чинит дверь и кровать', maxPerRoom: 4, baseHp: 140, levels: REPAIR_LEVELS },
  { type: 'mine', category: 'basic', title: 'Шахта', shortDesc: 'Добывает золото за энергию', maxPerRoom: 4, baseHp: 150, levels: MINE_LEVELS },
  { type: 'tesla', category: 'special', title: 'Тесла', shortDesc: 'Молния и мини-стан', maxPerRoom: 2, baseHp: 230, levels: TESLA_LEVELS },
  { type: 'clover', category: 'special', title: 'Клевер', shortDesc: 'Случайный бонус раз в 10с', maxPerRoom: 1, baseHp: 165, levels: CLOVER_LEVELS },
  { type: 'charm', category: 'special', title: 'Оберег', shortDesc: 'Отбросит при проломе двери', maxPerRoom: 1, baseHp: 230, levels: CHARM_LEVELS },
  { type: 'atm', category: 'special', title: 'Банкомат', shortDesc: 'Бонус золота за выстрелы', maxPerRoom: 1, baseHp: 175, levels: ATM_LEVELS },
  { type: 'thorns', category: 'special', title: 'Разрядник', shortDesc: 'Бьёт Охотника током', maxPerRoom: 1, baseHp: 205, levels: THORNS_LEVELS },
  { type: 'fridge', category: 'special', title: 'Холодильник', shortDesc: 'Замедляет Охотника', maxPerRoom: 1, baseHp: 195, levels: FRIDGE_LEVELS },
  { type: 'shield', category: 'special', title: 'Энергощит', shortDesc: 'Неуязвимость при <30% HP', maxPerRoom: 1, baseHp: 235, levels: SHIELD_LEVELS },
  { type: 'trap', category: 'special', title: 'Капкан', shortDesc: 'Обездвиживает Охотника', maxPerRoom: 1, baseHp: 185, levels: TRAP_LEVELS },
  { type: 'amplifier', category: 'special', title: 'Усилитель', shortDesc: 'Повышает урон турелей', maxPerRoom: 1, baseHp: 215, levels: AMPLIFIER_LEVELS },
  { type: 'overclock', category: 'special', title: 'Ускоритель', shortDesc: 'Ускоряет стрельбу турелей', maxPerRoom: 1, baseHp: 215, levels: OVERCLOCK_LEVELS },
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

export function getEffectiveCost(
  baseGold: number,
  baseEnergy: number,
  activeEvent: DormEventId | null,
  costDiscount: number
): { goldCost: number; energyCost: number } {
  const crisisMult = activeEvent === 'energy_crisis' ? 0.75 : 1;
  const perkMult = Math.max(0.45, 1 - costDiscount);
  const mult = crisisMult * perkMult;
  return {
    goldCost: baseGold > 0 ? Math.max(1, Math.round(baseGold * mult)) : 0,
    energyCost: baseEnergy > 0 ? Math.max(1, Math.round(baseEnergy * mult)) : 0,
  };
}

export function getBuildingMaxHp(
  type: BuildingType,
  level: number,
  mods?: ComputedSurvivorModifiers
): number {
  let base: number;
  if (type === 'barricade') {
    const idx = Math.max(0, Math.min(BARRICADE_LEVELS.length - 1, level - 1));
    base = BARRICADE_LEVELS[idx].value;
  } else {
    const meta = getBuildingMeta(type);
    base = Math.round(meta.baseHp * Math.pow(1.46, Math.max(0, level - 1)));
  }
  if (!mods) return base;
  const mult =
    mods.buildingHpMult * (type === 'barricade' ? mods.barricadeHpMult : 1);
  return Math.round(base * mult);
}

const BED_HP_TABLE = [
  260, 400, 620, 960, 1480, 2280, 3500, 5350, 8100, 12200, 18200, 27000,
  39500, 57000, 82000, 118000,
] as const;

export function getBedMaxHp(
  bedLevel: number,
  mods?: ComputedSurvivorModifiers
): number {
  const idx = Math.max(0, Math.min(BED_HP_TABLE.length - 1, bedLevel - 1));
  return Math.round(BED_HP_TABLE[idx] * (mods?.bedHpMult ?? 1));
}

export function getDoorMaxHp(
  doorLevel: number,
  mods?: ComputedSurvivorModifiers
): number {
  const idx = Math.max(0, Math.min(DOOR_LEVELS.length - 1, doorLevel - 1));
  return Math.round(DOOR_LEVELS[idx].value * (mods?.doorHpMult ?? 1));
}

export interface GhostLevelStat {
  level: number;
  maxHp: number;
  damage: number;
  xpToNext: number;
}

export const GHOST_LEVELS: readonly GhostLevelStat[] = [
  { level: 1, maxHp: 290, damage: 10, xpToNext: 115 },
  { level: 2, maxHp: 440, damage: 15, xpToNext: 155 },
  { level: 3, maxHp: 660, damage: 22, xpToNext: 205 },
  { level: 4, maxHp: 980, damage: 32, xpToNext: 265 },
  { level: 5, maxHp: 1450, damage: 46, xpToNext: 340 },
  { level: 6, maxHp: 2120, damage: 66, xpToNext: 430 },
  { level: 7, maxHp: 3100, damage: 95, xpToNext: 540 },
  { level: 8, maxHp: 4500, damage: 136, xpToNext: 670 },
  { level: 9, maxHp: 6500, damage: 195, xpToNext: 820 },
  { level: 10, maxHp: 9300, damage: 280, xpToNext: 1000 },
  { level: 11, maxHp: 13200, damage: 400, xpToNext: 1220 },
  { level: 12, maxHp: 18600, damage: 570, xpToNext: 1480 },
  { level: 13, maxHp: 26000, damage: 810, xpToNext: 1780 },
  { level: 14, maxHp: 36000, damage: 1150, xpToNext: 2140 },
  { level: 15, maxHp: 49500, damage: 1620, xpToNext: 2560 },
  { level: 16, maxHp: 67500, damage: 2280, xpToNext: 3050 },
  { level: 17, maxHp: 91000, damage: 3200, xpToNext: 3650 },
  { level: 18, maxHp: 122000, damage: 4500, xpToNext: 999999 },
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
      maxHp: Math.round(base.maxHp * 1.25),
      damage: Math.round(base.damage * 1.18),
      xpToNext: Math.round(base.xpToNext * 0.88),
    };
  }
  return base;
}

export function getGhostEffectiveDamage(
  ghost: GhostState,
  mode: HauntedDormMode,
  activeEvent: DormEventId | null,
  hunterMods?: ComputedHunterModifiers,
  nowMs = 0
): number {
  const base = getGhostBaseStat(ghost.level, mode).damage + (hunterMods?.flatDmg ?? 0);
  const arch = getMonsterArchetype(ghost.monsterId);
  const upgMult = 1 + (ghost.dmgUpgrades ?? 0) * 0.12;
  const moonMult = activeEvent === 'blood_moon' ? 1.2 : 1;
  const perkMult = hunterMods?.dmgMult ?? 1;
  const rageBonus = nowMs > 0 && nowMs < ghost.rageUntil ? 1 + (hunterMods?.rageDmgBonus ?? 0) : 1;
  const lowHpRatio = 1 - Math.max(0, Math.min(1, ghost.hp / Math.max(1, ghost.maxHp)));
  const lowHpMult = 1 + lowHpRatio * (hunterMods?.lowHpDmgBonus ?? 0);
  return Math.round(base * arch.dmgMult * upgMult * moonMult * perkMult * rageBonus * lowHpMult);
}

export function getGhostEffectiveMaxHp(
  level: number,
  hpUpgrades: number,
  mode: HauntedDormMode,
  monsterId: MonsterId,
  hunterMods?: ComputedHunterModifiers
): number {
  const base = getGhostBaseStat(level, mode).maxHp + (hunterMods?.flatHp ?? 0);
  const arch = getMonsterArchetype(monsterId);
  return Math.round(
    base * arch.hpMult * (1 + (hpUpgrades ?? 0) * 0.14) * (hunterMods?.maxHpMult ?? 1)
  );
}

export function getGhostEffectiveCooldownMs(
  baseMs: number,
  ghost: GhostState,
  hunterMods?: ComputedHunterModifiers
): number {
  const upgReduction = Math.min(0.48, (ghost.cdUpgrades ?? 0) * 0.06);
  const perkMult = hunterMods?.skillCdMult ?? 1;
  return Math.max(3500, Math.round(baseMs * (1 - upgReduction) * perkMult));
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
  { stat: 'dmg', title: 'Когти', maxLevel: 14, baseCost: 22, costStep: 18, bonusLabel: '+12% урон' },
  { stat: 'hp', title: 'Панцирь', maxLevel: 14, baseCost: 22, costStep: 18, bonusLabel: '+14% HP и хил' },
  { stat: 'speed', title: 'Крылья', maxLevel: 10, baseCost: 26, costStep: 22, bonusLabel: '+6% бег/атака' },
  { stat: 'cd', title: 'Тьма', maxLevel: 8, baseCost: 28, costStep: 24, bonusLabel: '-6% откат' },
];

export function getHunterUpgradeLevel(
  ghost: GhostState,
  stat: HunterUpgradeStat
): number {
  if (stat === 'dmg') return ghost.dmgUpgrades ?? 0;
  if (stat === 'hp') return ghost.hpUpgrades ?? 0;
  if (stat === 'speed') return ghost.speedUpgrades ?? 0;
  return ghost.cdUpgrades ?? 0;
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
  activeEvent: DormEventId | null,
  mods?: ComputedSurvivorModifiers
): number {
  const bed =
    BED_LEVELS[Math.max(0, Math.min(BED_LEVELS.length - 1, room.bedLevel - 1))];
  let total = bed.value;

  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'mine' && b.hp > 0) {
      const m =
        MINE_LEVELS[Math.max(0, Math.min(MINE_LEVELS.length - 1, b.level - 1))];
      total += m.value * (mods?.mineGoldMult ?? 1);
    }
  });

  total += mods?.flatGoldPerSec ?? 0;
  total *= mods?.goldMult ?? 1;

  let eventMult = 1;
  if (activeEvent === 'blood_moon') eventMult += 0.3;
  if (activeEvent === 'gold_rush') eventMult += 0.5;
  return Math.round(total * eventMult);
}

export function getRoomEnergyPerSec(
  room: DormRoomState,
  activeEvent: DormEventId | null,
  mods?: ComputedSurvivorModifiers
): number {
  let total = 0;
  const tiles = room.tiles ?? {};
  Object.values(tiles).forEach((b) => {
    if (b && b.type === 'console' && b.hp > 0) {
      const c =
        CONSOLE_LEVELS[
          Math.max(0, Math.min(CONSOLE_LEVELS.length - 1, b.level - 1))
        ];
      total += c.value * (mods?.consoleEnergyMult ?? 1);
    }
  });

  total += mods?.flatEnergyPerSec ?? 0;
  total *= mods?.energyMult ?? 1;

  if (activeEvent === 'magnetic_storm') total *= 2;
  else if (activeEvent === 'gold_rush') total *= 1.5;
  return Math.round(total * 10) / 10;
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

export function getRoomTurretDamageMult(
  room: DormRoomState,
  isTesla = false,
  mods?: ComputedSurvivorModifiers
): number {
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
  const base = (1 + best / 100) * (mods?.turretDmgMult ?? 1);
  return isTesla ? base * (mods?.teslaDmgMult ?? 1) : base;
}

export function getRoomTurretRange(
  baseRange: number,
  isTesla: boolean,
  activeEvent: DormEventId | null,
  mods?: ComputedSurvivorModifiers
): number {
  const perkPct = isTesla
    ? (mods?.turretRangePct ?? 0) + (mods?.teslaRangePct ?? 0)
    : mods?.turretRangePct ?? 0;
  const stormMult = isTesla && activeEvent === 'magnetic_storm' ? 1.25 : 1;
  return Math.round(baseRange * (1 + perkPct) * stormMult);
}

export function getRoomTurretFireRateMult(
  room: DormRoomState,
  nowMs = 0,
  mods?: ComputedSurvivorModifiers
): number {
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
  let mult = (1 + best / 100) * (mods?.turretRateMult ?? 1);
  // Активная способность выжившего «Перегрузка»: +45% скорострельности на 5 сек
  if (nowMs > 0 && nowMs < (room.overchargeUntil ?? 0)) {
    mult *= 1.45;
  }
  // Замедление от Ледяной волны Лича
  if (nowMs > 0 && nowMs < (room.frostSlowUntil ?? 0)) {
    mult *= 0.45;
  }
  return mult;
}