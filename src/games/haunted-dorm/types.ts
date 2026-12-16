import type { AvatarId } from '../../types/platform';

export type HauntedDormMode = 'coop' | 'nightmare' | 'hunter';
export type HauntedDormPhase = 'prep' | 'playing' | 'finished';
export type BuildingType = 'turret' | 'generator' | 'repair' | 'cryo';

export interface Vec2 {
  x: number;
  y: number;
}

export interface RoomLayoutDef {
  index: number;
  side: 'left' | 'right';
  x: number;
  y: number;
  w: number;
  h: number;
  bedPos: Vec2;
  doorPos: Vec2;
  attackPos: Vec2;
  slots: readonly [Vec2, Vec2, Vec2, Vec2];
}

export interface SlotBuilding {
  type: BuildingType;
  level: number;
}

export interface DormRoomState {
  index: number;
  ownerUid: string | null;
  ownerName: string;
  ownerAvatar: AvatarId;
  isBot: boolean;
  alive: boolean;
  bedLevel: number;
  doorLevel: number;
  doorHp: number;
  doorMaxHp: number;
  gold: number;
  energy: number;
  lastRepairAt: number;
  survivedSec: number;
  slots?: Record<string, SlotBuilding | null>;
}

export type MonsterAiState =
  | 'patrol'
  | 'chasing'
  | 'attacking'
  | 'retreating'
  | 'healing';

export interface MonsterState {
  x: number;
  y: number;
  facing: 'left' | 'right';
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  aiState: MonsterAiState;
  targetRoomIndex: number | null;
  rageUntil: number;
  dashUntil: number;
  slowUntil: number;
  slowFactor: number;
  lastAttackAt: number;
  lastRageAt: number;
  lastDashAt: number;
}

export interface HunterCommand {
  targetRoomIndex: number | null;
  rageRequestedAt: number;
  dashRequestedAt: number;
}

export interface HauntedDormState {
  phase: HauntedDormPhase;
  mode: HauntedDormMode;
  hunterUid: string | null;
  prepEndsAt: number;
  startedAt: number;
  endsAt: number;
  winner: 'survivors' | 'hunter' | null;
  winReason: 'dawn' | 'monster_slain' | 'all_eliminated' | null;
  dormRooms: Record<string, DormRoomState>;
  monster: MonsterState;
  hunterCommand?: HunterCommand;
}

// Логические размеры вертикальной карты (идеально вписывается в экран телефона)
export const MAP_WIDTH = 420;
export const MAP_HEIGHT = 620;
export const ALTAR_POS: Vec2 = { x: 210, y: 46 };

export const PREP_DURATION_MS = 10_000;
export const NIGHT_DURATION_SEC = 180;
export const REPAIR_COOLDOWN_MS = 12_000;
export const HUNTER_RAGE_COOLDOWN_MS = 18_000;
export const HUNTER_RAGE_DURATION_MS = 6_000;
export const HUNTER_DASH_COOLDOWN_MS = 12_000;
export const HUNTER_DASH_DURATION_MS = 4_000;

function makeRoomLayout(
  index: number,
  side: 'left' | 'right',
  y: number
): RoomLayoutDef {
  const w = 142;
  const h = 156;
  const x = side === 'left' ? 16 : 262;

  if (side === 'left') {
    return {
      index,
      side,
      x,
      y,
      w,
      h,
      bedPos: { x: x + 42, y: y + 40 },
      doorPos: { x: x + w, y: y + 78 },
      attackPos: { x: x + w + 24, y: y + 78 },
      slots: [
        { x: x + 102, y: y + 36 },
        { x: x + 42, y: y + 86 },
        { x: x + 42, y: y + 126 },
        { x: x + 102, y: y + 126 },
      ],
    };
  }

  return {
    index,
    side,
    x,
    y,
    w,
    h,
    bedPos: { x: x + 100, y: y + 40 },
    doorPos: { x, y: y + 78 },
    attackPos: { x: x - 24, y: y + 78 },
    slots: [
      { x: x + 40, y: y + 36 },
      { x: x + 100, y: y + 86 },
      { x: x + 100, y: y + 126 },
      { x: x + 40, y: y + 126 },
    ],
  };
}

export const ROOM_LAYOUTS: readonly RoomLayoutDef[] = [
  makeRoomLayout(0, 'left', 82),
  makeRoomLayout(1, 'right', 82),
  makeRoomLayout(2, 'left', 252),
  makeRoomLayout(3, 'right', 252),
  makeRoomLayout(4, 'left', 422),
  makeRoomLayout(5, 'right', 422),
];

export interface UpgradeStat {
  level: number;
  name: string;
  goldCost: number;
  energyCost: number;
  value: number;
}

export const BED_LEVELS: readonly UpgradeStat[] = [
  { level: 1, name: 'Раскладушка', goldCost: 0, energyCost: 0, value: 2 },
  { level: 2, name: 'Уютная кровать', goldCost: 25, energyCost: 0, value: 4 },
  { level: 3, name: 'Мягкая софа', goldCost: 55, energyCost: 0, value: 8 },
  { level: 4, name: 'Королевское ложе', goldCost: 120, energyCost: 0, value: 16 },
  { level: 5, name: 'Золотая перина', goldCost: 240, energyCost: 14, value: 32 },
  { level: 6, name: 'Кибер-капсула', goldCost: 460, energyCost: 36, value: 64 },
];

export const DOOR_LEVELS: readonly UpgradeStat[] = [
  { level: 1, name: 'Дерево', goldCost: 0, energyCost: 0, value: 130 },
  { level: 2, name: 'Дуб с ковкой', goldCost: 20, energyCost: 0, value: 280 },
  { level: 3, name: 'Железная', goldCost: 50, energyCost: 0, value: 560 },
  { level: 4, name: 'Стальной щит', goldCost: 110, energyCost: 8, value: 1050 },
  { level: 5, name: 'Титан', goldCost: 220, energyCost: 24, value: 1950 },
  { level: 6, name: 'Энергобарьер', goldCost: 420, energyCost: 50, value: 3500 },
];

export interface TurretStat extends UpgradeStat {
  fireIntervalMs: number;
  range: number;
}

export const TURRET_LEVELS: readonly TurretStat[] = [
  { level: 1, name: 'Пушка', goldCost: 15, energyCost: 0, value: 10, fireIntervalMs: 1050, range: 165 },
  { level: 2, name: 'Двойной бластер', goldCost: 35, energyCost: 0, value: 20, fireIntervalMs: 950, range: 178 },
  { level: 3, name: 'Тяжёлая пушка', goldCost: 75, energyCost: 0, value: 38, fireIntervalMs: 880, range: 192 },
  { level: 4, name: 'Плазма-турель', goldCost: 145, energyCost: 12, value: 68, fireIntervalMs: 800, range: 206 },
  { level: 5, name: 'Лазерная пушка', goldCost: 280, energyCost: 28, value: 120, fireIntervalMs: 720, range: 222 },
  { level: 6, name: 'Мега-рельсотрон', goldCost: 500, energyCost: 60, value: 210, fireIntervalMs: 650, range: 242 },
];

export const GENERATOR_LEVELS: readonly UpgradeStat[] = [
  { level: 1, name: 'Мини-динамо', goldCost: 28, energyCost: 0, value: 1 },
  { level: 2, name: 'Катушка Теслы', goldCost: 70, energyCost: 0, value: 2.5 },
  { level: 3, name: 'Энергоядро', goldCost: 160, energyCost: 0, value: 5 },
  { level: 4, name: 'Квантовый реактор', goldCost: 320, energyCost: 0, value: 10 },
];

export const REPAIR_LEVELS: readonly UpgradeStat[] = [
  { level: 1, name: 'Рем-дрон', goldCost: 36, energyCost: 0, value: 14 },
  { level: 2, name: 'Инженер-бот', goldCost: 95, energyCost: 10, value: 32 },
  { level: 3, name: 'Нано-щит', goldCost: 210, energyCost: 24, value: 68 },
];

export interface CryoStat extends UpgradeStat {
  slowFactor: number;
  range: number;
}

export const CRYO_LEVELS: readonly CryoStat[] = [
  { level: 1, name: 'Крио-кристалл', goldCost: 42, energyCost: 6, value: 7, slowFactor: 0.28, range: 175 },
  { level: 2, name: 'Ледяная башня', goldCost: 105, energyCost: 16, value: 15, slowFactor: 0.4, range: 192 },
  { level: 3, name: 'Абсолютный ноль', goldCost: 220, energyCost: 34, value: 28, slowFactor: 0.52, range: 212 },
];

export interface MonsterLevelStat {
  level: number;
  maxHp: number;
  damage: number;
  xpToNext: number;
}

export const MONSTER_LEVELS: readonly MonsterLevelStat[] = [
  { level: 1, maxHp: 380, damage: 15, xpToNext: 75 },
  { level: 2, maxHp: 640, damage: 25, xpToNext: 130 },
  { level: 3, maxHp: 1020, damage: 40, xpToNext: 200 },
  { level: 4, maxHp: 1540, damage: 62, xpToNext: 290 },
  { level: 5, maxHp: 2250, damage: 92, xpToNext: 400 },
  { level: 6, maxHp: 3200, damage: 134, xpToNext: 540 },
  { level: 7, maxHp: 4400, damage: 190, xpToNext: 720 },
  { level: 8, maxHp: 6000, damage: 265, xpToNext: 999999 },
];

export function getBuildingLevels(type: BuildingType): readonly UpgradeStat[] {
  switch (type) {
    case 'turret':
      return TURRET_LEVELS;
    case 'generator':
      return GENERATOR_LEVELS;
    case 'repair':
      return REPAIR_LEVELS;
    case 'cryo':
      return CRYO_LEVELS;
  }
}

export function getBuildingTitle(type: BuildingType): string {
  switch (type) {
    case 'turret':
      return 'Турель';
    case 'generator':
      return 'Генератор';
    case 'repair':
      return 'Рем-дрон';
    case 'cryo':
      return 'Крио';
  }
}

export function getMonsterStatForLevel(
  level: number,
  mode: HauntedDormMode
): MonsterLevelStat {
  const clamped = Math.max(1, Math.min(MONSTER_LEVELS.length, level));
  const base = MONSTER_LEVELS[clamped - 1];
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

export function getRoomGoldPerSec(room: DormRoomState): number {
  const idx = Math.max(0, Math.min(BED_LEVELS.length - 1, room.bedLevel - 1));
  return BED_LEVELS[idx].value;
}

export function getRoomEnergyPerSec(room: DormRoomState): number {
  let total = 0;
  const slots = room.slots ?? {};
  Object.values(slots).forEach((b) => {
    if (b && b.type === 'generator') {
      const idx = Math.max(0, Math.min(GENERATOR_LEVELS.length - 1, b.level - 1));
      total += GENERATOR_LEVELS[idx].value;
    }
  });
  return total;
}