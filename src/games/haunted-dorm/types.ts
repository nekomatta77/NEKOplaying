import type { AvatarId } from '../../types/platform';

export type HauntedDormMode = 'coop' | 'nightmare' | 'hunter';
export type HauntedDormPhase = 'prep' | 'playing' | 'finished';

export type BuildingType =
  | 'turret'
  | 'console'
  | 'mine'
  | 'repair'
  | 'atm'
  | 'thorns'
  | 'fridge'
  | 'shield'
  | 'trap'
  | 'amplifier';

export type BuildingCategory = 'basic' | 'special';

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
  /** Внешний прямоугольник комнаты (включая стены 1 тайл) */
  wallX: number;
  wallY: number;
  wallW: number;
  wallH: number;
  /** Внутренний пол комнаты */
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  doorTile: TilePos;
  doorSide: DoorSide;
  /** Клетка коридора прямо перед дверью */
  outsideTile: TilePos;
  /** Клетка внутри комнаты прямо за дверью */
  insideTile: TilePos;
  bedTile: TilePos;
  /** Все доступные для застройки клетки пола (внутри комнаты, кроме кровати) */
  buildableTiles: readonly TilePos[];
}

export interface PlacedBuilding {
  type: BuildingType;
  level: number;
}

export interface DormRoomState {
  index: number;
  ownerUid: string | null;
  ownerName: string;
  ownerAvatar: AvatarId;
  isBot: boolean;
  locked: boolean;
  alive: boolean;
  bedLevel: number;
  doorLevel: number;
  doorHp: number;
  doorMaxHp: number;
  gold: number;
  energy: number;
  lastRepairAt: number;
  shieldUntil: number;
  shieldCooldownUntil: number;
  trapCooldownUntil: number;
  empUntil: number;
  survivedSec: number;
  /** Ключ: "col_row" -> PlacedBuilding */
  tiles?: Record<string, PlacedBuilding | null>;
}

export interface SurvivorActor {
  uid: string;
  name: string;
  avatar: AvatarId;
  isBot: boolean;
  x: number;
  y: number;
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
  | 'retreating'
  | 'healing';

export interface GhostState {
  x: number;
  y: number;
  facing: 'left' | 'right';
  moving: boolean;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  aiState: GhostAiState;
  targetRoomIndex: number | null;
  targetRunnerUid: string | null;
  rageUntil: number;
  dashUntil: number;
  slowUntil: number;
  slowFactor: number;
  stunUntil: number;
  lastAttackAt: number;
  lastRageAt: number;
  lastEmpAt: number;
  lastDashAt: number;
  lastEmpFxAt: number;
}

export interface HunterInputState {
  x: number;
  y: number;
  facing: 'left' | 'right';
  moving: boolean;
  rageRequestedAt: number;
  empRequestedAt: number;
  dashRequestedAt: number;
  updatedAt: number;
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

export const PREP_DURATION_MS = 30_000;
export const NIGHT_DURATION_SEC = 210;
export const REPAIR_COOLDOWN_MS = 12_000;

export const GHOST_RAGE_COOLDOWN_MS = 18_000;
export const GHOST_RAGE_DURATION_MS = 6_000;
export const GHOST_EMP_COOLDOWN_MS = 22_000;
export const GHOST_EMP_DURATION_MS = 4_500;
export const GHOST_EMP_RADIUS = 220;
export const GHOST_DASH_COOLDOWN_MS = 12_000;
export const GHOST_DASH_DURATION_MS = 3_500;

export function tileKey(col: number, row: number): string {
  return `${col}_${row}`;
}