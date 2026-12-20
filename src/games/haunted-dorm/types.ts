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

export type PerkRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type PerkSide = 'survivor' | 'hunter';

export type SurvivorPerkCategory =
  | 'economy'
  | 'door'
  | 'turret'
  | 'crit_elem'
  | 'special'
  | 'repair';

export type HunterPerkCategory =
  | 'damage'
  | 'sustain'
  | 'mobility'
  | 'skills'
  | 'anti_turret'
  | 'siege';

export type PerkCategory = SurvivorPerkCategory | HunterPerkCategory;

export type PerkIconId =
  | 'coins'
  | 'shield'
  | 'crosshair'
  | 'zap'
  | 'flame'
  | 'heart'
  | 'wind'
  | 'clock'
  | 'skull'
  | 'wrench'
  | 'sparkles'
  | 'target'
  | 'clover'
  | 'snowflake'
  | 'swords'
  | 'ghost'
  | 'eye'
  | 'battery'
  | 'bomb'
  | 'crown'
  | 'hammer'
  | 'activity'
  | 'moon'
  | 'star';

export interface SurvivorPerkModifiers {
  goldMult?: number;
  energyMult?: number;
  costDiscount?: number;
  doorHpMult?: number;
  doorArmor?: number;
  bedHpMult?: number;
  buildingHpMult?: number;
  turretDmgMult?: number;
  turretRateMult?: number;
  turretRangePct?: number;
  teslaDmgMult?: number;
  teslaRangePct?: number;
  teslaStunBonusMs?: number;
  critChance?: number;
  critDmgBonus?: number;
  frostChance?: number;
  burnDpsPct?: number;
  chainLightningChance?: number;
  repairMult?: number;
  doorRegenPct?: number;
  bedRegenPct?: number;
  overchargeCdMult?: number;
  overchargeDurBonusMs?: number;
  flashCdMult?: number;
  flashStunBonusMs?: number;
  thornsReflectMult?: number;
  shieldDurBonusMs?: number;
  trapDurBonusMs?: number;
  charmStunBonusMs?: number;
  atmGoldMult?: number;
  cloverSpeedMult?: number;
  cloverValueMult?: number;
  mineGoldMult?: number;
  consoleEnergyMult?: number;
  barricadeHpMult?: number;
  sellRefundBonus?: number;
  flatGoldPerSec?: number;
  flatEnergyPerSec?: number;
  executeLowHpPct?: number;
  antiBossDmgMult?: number;
}

export interface HunterPerkModifiers {
  dmgMult?: number;
  armorPenPct?: number;
  doorDmgMult?: number;
  buildingDmgMult?: number;
  barricadeDmgMult?: number;
  bedDmgMult?: number;
  maxHpMult?: number;
  armorPct?: number;
  lifestealPct?: number;
  hpRegenPct?: number;
  altarHealMult?: number;
  killHealPct?: number;
  breakHealPct?: number;
  moveSpeedMult?: number;
  attackSpeedMult?: number;
  slowResistPct?: number;
  stunResistPct?: number;
  skillCdMult?: number;
  rageDurBonusMs?: number;
  rageDmgBonus?: number;
  dashDurBonusMs?: number;
  specialRadiusMult?: number;
  specialPowerMult?: number;
  turretDodgeChance?: number;
  turretDmgTakenMult?: number;
  teslaResistPct?: number;
  thornsResistPct?: number;
  shieldBypassChance?: number;
  repairBlockSecBonus?: number;
  soulsMult?: number;
  xpMult?: number;
  runnerHuntSpeedBonus?: number;
  flatSoulsPerSec?: number;
  flatDmg?: number;
  flatHp?: number;
  lowHpDmgBonus?: number;
}

export interface ComputedSurvivorModifiers {
  goldMult: number;
  energyMult: number;
  costDiscount: number;
  doorHpMult: number;
  doorArmor: number;
  bedHpMult: number;
  buildingHpMult: number;
  turretDmgMult: number;
  turretRateMult: number;
  turretRangePct: number;
  teslaDmgMult: number;
  teslaRangePct: number;
  teslaStunBonusMs: number;
  critChance: number;
  critDmgBonus: number;
  frostChance: number;
  burnDpsPct: number;
  chainLightningChance: number;
  repairMult: number;
  doorRegenPct: number;
  bedRegenPct: number;
  overchargeCdMult: number;
  overchargeDurBonusMs: number;
  flashCdMult: number;
  flashStunBonusMs: number;
  thornsReflectMult: number;
  shieldDurBonusMs: number;
  trapDurBonusMs: number;
  charmStunBonusMs: number;
  atmGoldMult: number;
  cloverSpeedMult: number;
  cloverValueMult: number;
  mineGoldMult: number;
  consoleEnergyMult: number;
  barricadeHpMult: number;
  sellRefundBonus: number;
  flatGoldPerSec: number;
  flatEnergyPerSec: number;
  executeLowHpPct: number;
  antiBossDmgMult: number;
}

export interface ComputedHunterModifiers {
  dmgMult: number;
  armorPenPct: number;
  doorDmgMult: number;
  buildingDmgMult: number;
  barricadeDmgMult: number;
  bedDmgMult: number;
  maxHpMult: number;
  armorPct: number;
  lifestealPct: number;
  hpRegenPct: number;
  altarHealMult: number;
  killHealPct: number;
  breakHealPct: number;
  moveSpeedMult: number;
  attackSpeedMult: number;
  slowResistPct: number;
  stunResistPct: number;
  skillCdMult: number;
  rageDurBonusMs: number;
  rageDmgBonus: number;
  dashDurBonusMs: number;
  specialRadiusMult: number;
  specialPowerMult: number;
  turretDodgeChance: number;
  turretDmgTakenMult: number;
  teslaResistPct: number;
  thornsResistPct: number;
  shieldBypassChance: number;
  repairBlockSecBonus: number;
  soulsMult: number;
  xpMult: number;
  runnerHuntSpeedBonus: number;
  flatSoulsPerSec: number;
  flatDmg: number;
  flatHp: number;
  lowHpDmgBonus: number;
}

export interface ComputedPerkModifiers {
  survivor: ComputedSurvivorModifiers;
  hunter: ComputedHunterModifiers;
}

export interface SurvivorPerkDef {
  id: string;
  side: 'survivor';
  title: string;
  desc: string;
  rarity: PerkRarity;
  category: SurvivorPerkCategory;
  icon: PerkIconId;
  mods: SurvivorPerkModifiers;
}

export interface HunterPerkDef {
  id: string;
  side: 'hunter';
  title: string;
  desc: string;
  rarity: PerkRarity;
  category: HunterPerkCategory;
  icon: PerkIconId;
  mods: HunterPerkModifiers;
}

export type DormPerkDef = SurvivorPerkDef | HunterPerkDef;

export type DormEventId =
  | 'blood_moon'
  | 'gold_rush'
  | 'blackout'
  | 'magnetic_storm'
  | 'anomaly_fog'
  | 'hunter_frenzy'
  | 'energy_crisis'
  | 'regen_surge'
  | 'thunderstorm'
  | 'night_jackpot';

export interface ActiveEventState {
  id: DormEventId;
  startedAt: number;
  endsAt: number;
  lastStrikeAt?: number;
  strikeX?: number;
  strikeY?: number;
}

export type LootRewardType = 'gold' | 'energy' | 'perk' | 'bed_boost';

export interface LootboxState {
  id: string;
  col: number;
  row: number;
  x: number;
  y: number;
  rarity: PerkRarity;
  rewardType: LootRewardType;
  rewardAmount: number;
  isJackpot?: boolean;
  opened: boolean;
  openedBy?: string | null;
  openedByName?: string | null;
  openedAt?: number;
  rewardLabel?: string | null;
}

export type SpectatorActionType = 'support_door' | 'reveal_hunter';

export interface SurvivorMatchStats {
  turretDamage: number;
  doorDamageTaken: number;
  goldSpent: number;
  maxBedLevel: number;
  maxDoorLevel: number;
  survivedSec: number;
  perksCount: number;
  lootboxesOpened: number;
  supportUsed: number;
}

export interface GhostMatchStats {
  damageDealt: number;
  doorsBroken: number;
  buildingsDestroyed: number;
  playersEliminated: number;
  soulsCollected: number;
  finalLevel: number;
}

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
  /** Активная способность выжившего «Перегрузка» (+45% скорострельности на 5 сек) */
  overchargeUntil: number;
  lastOverchargeAt: number;
  /** Активная способность выжившего «Вспышка» (отброс + оглушение 2 сек) */
  lastFlashAt: number;
  flashRequestedAt: number;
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
  bonusBedLevels: number;
  perkIds?: string[];
  pendingPerkChoices?: string[] | null;
  pendingPerkWave?: number;
  pendingPerkDeadlineAt?: number;
  lastSpectatorActionAt?: number;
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
  perkIds?: string[];
  pendingPerkChoices?: string[] | null;
  pendingPerkWave?: number;
  pendingPerkDeadlineAt?: number;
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
  burnUntil: number;
  burnDps: number;
  revealedUntil: number;
  lastAttackAt: number;
  lastAttackX: number;
  lastAttackY: number;
  lastAttackDmg: number;
  lastRageAt: number;
  lastSpecialAt: number;
  lastDashAt: number;
  lastSpecialFxAt: number;
  lastSpecialFxType: MonsterId | null;
  lastFlashProcessedAt: number;
  lastFlashFxAt: number;
  lastUpgradeProcessedAt: number;
  stats: GhostMatchStats;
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

export interface SpectatorRequestState {
  uid: string;
  action: SpectatorActionType;
  targetRoomIndex: number | null;
  requestedAt: number;
}

export interface HauntedDormState {
  phase: HauntedDormPhase;
  mode: HauntedDormMode;
  hunterUid: string | null;
  prepEndsAt: number;
  startedAt: number;
  endsAt: number;
  perkWavesIssued: number;
  activeEvent: ActiveEventState | null;
  nextEventAt: number;
  lastEventId: DormEventId | null;
  lootboxes?: Record<string, LootboxState | null>;
  survivorStats?: Record<string, SurvivorMatchStats>;
  lastSpectatorRequest?: SpectatorRequestState | null;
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

export const PERK_WAVE_OFFSETS_MS: readonly number[] = [
  75_000, // 1:15
  150_000, // 2:30
  225_000, // 3:45
];
export const PERK_PICK_TIMEOUT_MS = 12_000;

export const OVERCHARGE_COST_ENERGY = 12;
export const OVERCHARGE_COOLDOWN_MS = 20_000;
export const OVERCHARGE_DURATION_MS = 5_000;

export const FLASH_COST_ENERGY = 18;
export const FLASH_COOLDOWN_MS = 26_000;
export const FLASH_STUN_MS = 2_000;
export const FLASH_KNOCKBACK_PX = Math.round(TILE_SIZE * 1.5);

export const SPECTATOR_ACTION_COOLDOWN_MS = 20_000;
export const SPECTATOR_REVEAL_DURATION_MS = 4_000;

export const EVENT_FIRST_MIN_MS = 32_000;
export const EVENT_FIRST_MAX_MS = 52_000;
export const EVENT_GAP_MIN_MS = 28_000;
export const EVENT_GAP_MAX_MS = 46_000;

export const GHOST_RAGE_COOLDOWN_MS = 18_000;
export const GHOST_RAGE_DURATION_MS = 6_000;
export const GHOST_SPECIAL_RADIUS = 235;
export const GHOST_DASH_COOLDOWN_MS = 12_000;
export const GHOST_DASH_DURATION_MS = 3_500;

export function tileKey(col: number, row: number): string {
  return `${col}_${row}`;
}