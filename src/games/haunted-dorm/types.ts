import type { AvatarId } from '../../types/platform';

export type HauntedDormMode = 'coop' | 'nightmare' | 'hunter';
export type HauntedDormPhase = 'prep' | 'playing' | 'finished';

export type MonsterId = 'reaper' | 'vampire' | 'phantom' | 'berserker' | 'lich';

export type BuildingType =
  | 'turret'
  | 'console'
  | 'mine'
  | 'repair'
  | 'barricade'
  | 'atm'
  | 'thorns'
  | 'fridge'
  | 'shield'
  | 'trap'
  | 'amplifier'
  | 'overclock'
  | 'charm'
  | 'clover'
  | 'tesla';

export type BuildingCategory = 'basic' | 'special';
export type HunterUpgradeStat = 'dmg' | 'hp' | 'speed' | 'cd';

export interface TilePos {
  col: number;
  row: number;
}

export interface WorldPos {
  x: number;
  y: number;
}

export type DoorSide = 'north' | 'south' | 'east' | 'west';

export interface DormRoomDef {
  index: number;
  name: string;
  sizeTag: 'S' | 'M' | 'L' | 'XL';
  wallX: number;
  wallY: number;
  wallW: number;
  wallH: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  doorTile: TilePos;
  doorSide: DoorSide;
  outsideTile: TilePos;
  insideTile: TilePos;
  bedTile: TilePos;
  buildableTiles: readonly TilePos[];
}

export interface PlacedBuilding {
  type: BuildingType;
  level: number;
  hp: number;
  maxHp: number;
}

export interface DormRoomState {
  index: number;
  ownerUid: string | null;
  ownerName: string;
  ownerAvatar: AvatarId;
  isBot: boolean;
  locked: boolean;
  doorBroken: boolean;
  doorBrokenAt: number;
  alive: boolean;
  bedLevel: number;
  bedHp: number;
  bedMaxHp: number;
  doorLevel: number;
  doorHp: number;
  doorMaxHp: number;
  gold: number;
  energy: number;
  lastRepairAt: number;
  shieldUntil: number;
  shieldCooldownUntil: number;
  trapCooldownUntil: number;
  charmCooldownUntil: number;
  empUntil: number;
  frostSlowUntil: number;
  repairBlockedUntil: number;
  lastCloverAt: number;
  starterPerkLabel?: string | null;
  survivedSec: number;
  tiles?: Record<string, PlacedBuilding | null>;
}

export interface SurvivorActor {
  uid: string;
  name: string;
  avatar: AvatarId;
  isBot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  moving: boolean;
  state: 'running' | 'sleeping' | 'dead';
  roomIndex: number | null;
  targetRoomIndex: number | null;
  updatedAt: number;
}

export type GhostAiState =
  | 'waiting'
  | 'patrol'
  | 'hunting_runner'
  | 'chasing_door'
  | 'attacking_door'
  | 'breaching_room'
  | 'retreating'
  | 'healing';

export interface GhostState {
  monsterId: MonsterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  moving: boolean;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  souls: number;
  dmgUpgrades: number;
  hpUpgrades: number;
  speedUpgrades: number;
  cdUpgrades: number;
  aiState: GhostAiState;
  targetRoomIndex: number | null;
  targetRunnerUid: string | null;
  siegeRoomIndex: number | null;
  siegeStartedAt: number;
  rageUntil: number;
  dashUntil: number;
  phaseShiftUntil: number;
  slowUntil: number;
  slowFactor: number;
  stunUntil: number;
  lastAttackAt: number;
  lastAttackX: number;
  lastAttackY: number;
  lastAttackDmg: number;
  lastRageAt: number;
  lastSpecialAt: number;
  lastDashAt: number;
  lastSpecialFxAt: number;
  lastSpecialFxType: MonsterId | null;
  lastUpgradeProcessedAt: number;
}

export interface HunterInputState {
  selectedMonsterId?: MonsterId | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  moving: boolean;
  rageRequestedAt: number;
  specialRequestedAt: number;
  dashRequestedAt: number;
  upgradeStat?: HunterUpgradeStat | null;
  upgradeRequestedAt: number;
  updatedAt: number;
}

export interface HauntedDormState {
  phase: HauntedDormPhase;
  mode: HauntedDormMode;
  hunterUid: string | null;
  prepEndsAt: number;
  startedAt: number;
  endsAt: number;
  bloodMoonUntil: number;
  nextBloodMoonAt: number;
  goldRushUntil: number;
  nextGoldRushAt: number;
  winner: 'survivors' | 'hunter' | null;
  winReason: 'dawn' | 'monster_slain' | 'all_eliminated' | null;
  survivors: Record<string, SurvivorActor>;
  dormRooms: Record<string, DormRoomState>;
  ghost: GhostState;
  hunterInput?: HunterInputState;
}

export const TILE_SIZE = 44;
export const GRID_COLS = 30;
export const GRID_ROWS = 34;
export const WORLD_WIDTH = GRID_COLS * TILE_SIZE;
export const WORLD_HEIGHT = GRID_ROWS * TILE_SIZE;

export const PREP_DURATION_MS = 25_000;
export const NIGHT_DURATION_SEC = 300;
export const REPAIR_COOLDOWN_MS = 11_000;

export const BLOOD_MOON_INTERVAL_MS = 75_000;
export const BLOOD_MOON_DURATION_MS = 18_000;

export const GOLD_RUSH_MIN_DELAY_MS = 35_000;
export const GOLD_RUSH_MAX_DELAY_MS = 70_000;
export const GOLD_RUSH_RETRY_MIN_MS = 25_000;
export const GOLD_RUSH_RETRY_MAX_MS = 45_000;
export const GOLD_RUSH_COOLDOWN_MIN_MS = 55_000;
export const GOLD_RUSH_COOLDOWN_MAX_MS = 95_000;
export const GOLD_RUSH_DURATION_MS = 15_000;
export const GOLD_RUSH_CHANCE = 0.38;

export const GHOST_RAGE_COOLDOWN_MS = 18_000;
export const GHOST_RAGE_DURATION_MS = 6_000;
export const GHOST_SPECIAL_RADIUS = 235;
export const GHOST_DASH_COOLDOWN_MS = 12_000;
export const GHOST_DASH_DURATION_MS = 3_500;

export function tileKey(col: number, row: number): string {
  return `${col}_${row}`;
}