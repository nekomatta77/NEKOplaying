import { get, ref, runTransaction, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { AvatarId, PlayerProfile, RoomPlayer } from '../../types/platform';
import {
  BED_LEVELS,
  getBedMaxHp,
  getBuildingMaxHp,
  getDoorMaxHp,
  getGhostEffectiveMaxHp,
  pickRandomMonsterId,
} from './catalog';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  PLAYER_SPAWN_TILES,
  tileToWorldCenter,
} from './map';
import { computeSurvivorModifiers } from './perks';
import {
  EVENT_FIRST_MAX_MS,
  EVENT_FIRST_MIN_MS,
  NIGHT_DURATION_SEC,
  PREP_DURATION_MS,
  tileKey,
  type BuildingType,
  type DormRoomState,
  type GhostMatchStats,
  type GhostState,
  type HauntedDormMode,
  type HauntedDormState,
  type HunterInputState,
  type LootRewardType,
  type LootboxState,
  type PerkRarity,
  type PlacedBuilding,
  type SpectatorRequestState,
  type SurvivorActor,
  type SurvivorMatchStats,
  type TilePos,
} from './types';

const BOT_POOL: readonly { name: string; avatar: AvatarId }[] = [
  { name: 'Бот Макс', avatar: 'astro-shiba' },
  { name: 'Бот Алиса', avatar: 'crystal-axolotl' },
  { name: 'Бот Рик', avatar: 'cyber-raccoon' },
  { name: 'Бот Мия', avatar: 'glitch-bunny' },
  { name: 'Бот Кай', avatar: 'jade-dragon' },
  { name: 'Бот Луна', avatar: 'arcane-owl' },
];

const TARGET_SURVIVOR_COUNT = 6;

/** Развилки коридоров для спавна лутбоксов (строго проходимые тайлы, не пересекаются с дверями) */
export const LOOTBOX_SPAWN_TILES: readonly TilePos[] = [
  { col: 8, row: 9 },
  { col: 21, row: 9 },
  { col: 8, row: 17 },
  { col: 21, row: 17 },
  { col: 8, row: 25 },
  { col: 21, row: 25 },
  { col: 14, row: 9 },
  { col: 15, row: 25 },
  { col: 3, row: 9 },
  { col: 26, row: 9 },
  { col: 3, row: 25 },
  { col: 26, row: 25 },
];

interface StarterPerkDef {
  type: BuildingType;
  level: number;
  label: string;
}

const SMALL_ROOM_PERKS: readonly StarterPerkDef[] = [
  { type: 'console', level: 1, label: 'Бонус: Приставка' },
  { type: 'mine', level: 1, label: 'Бонус: Шахта' },
  { type: 'clover', level: 1, label: 'Бонус: Клевер' },
  { type: 'atm', level: 1, label: 'Бонус: Терминал' },
  { type: 'turret', level: 2, label: 'Бонус: Пушка У2' },
  { type: 'charm', level: 1, label: 'Бонус: Оберег' },
];

const MEDIUM_ROOM_PERKS: readonly StarterPerkDef[] = [
  { type: 'turret', level: 2, label: 'Бонус: Пушка У2' },
  { type: 'repair', level: 1, label: 'Бонус: Верстак' },
  { type: 'barricade', level: 2, label: 'Бонус: Баррикада У2' },
  { type: 'amplifier', level: 1, label: 'Бонус: Усилитель' },
  { type: 'fridge', level: 1, label: 'Бонус: Холод' },
  { type: 'clover', level: 1, label: 'Бонус: Клевер' },
];

function randomRange(min: number, max: number): number {
  return min + Math.floor(Math.random() * Math.max(1, max - min + 1));
}

function resolveMode(rawMode?: string): HauntedDormMode {
  if (rawMode === 'nightmare' || rawMode === 'hunter' || rawMode === 'coop') {
    return rawMode;
  }
  return 'coop';
}

export function createDefaultSurvivorStats(): SurvivorMatchStats {
  return {
    turretDamage: 0,
    doorDamageTaken: 0,
    goldSpent: 0,
    maxBedLevel: 1,
    maxDoorLevel: 1,
    survivedSec: 0,
    perksCount: 0,
    lootboxesOpened: 0,
    supportUsed: 0,
  };
}

export function createDefaultGhostStats(): GhostMatchStats {
  return {
    damageDealt: 0,
    doorsBroken: 0,
    buildingsDestroyed: 0,
    playersEliminated: 0,
    soulsCollected: 0,
    finalLevel: 1,
  };
}

function pickLootRarity(isJackpot: boolean): PerkRarity {
  const roll = Math.random() * 100;
  if (isJackpot) {
    if (roll < 18) return 'legendary';
    if (roll < 60) return 'epic';
    return 'rare';
  }
  if (roll < 16) return 'epic';
  if (roll < 50) return 'rare';
  return 'common';
}

function buildLootReward(
  rarity: PerkRarity,
  isJackpot: boolean
): { rewardType: LootRewardType; rewardAmount: number; rewardLabel: string } {
  const roll = Math.random();

  if (isJackpot) {
    if (roll < 0.42) {
      const amount =
        rarity === 'legendary'
          ? randomRange(160, 220)
          : rarity === 'epic'
            ? randomRange(120, 165)
            : randomRange(90, 125);
      return {
        rewardType: 'gold',
        rewardAmount: amount,
        rewardLabel: `+${amount} золота`,
      };
    }
    if (roll < 0.72) {
      const amount =
        rarity === 'legendary'
          ? randomRange(36, 48)
          : rarity === 'epic'
            ? randomRange(26, 38)
            : randomRange(20, 28);
      return {
        rewardType: 'energy',
        rewardAmount: amount,
        rewardLabel: `+${amount} энергии`,
      };
    }
    return {
      rewardType: 'perk',
      rewardAmount: 1,
      rewardLabel: 'Случайный перк',
    };
  }

  if (roll < 0.36) {
    const amount =
      rarity === 'epic'
        ? randomRange(72, 90)
        : rarity === 'rare'
          ? randomRange(52, 72)
          : randomRange(35, 52);
    return {
      rewardType: 'gold',
      rewardAmount: amount,
      rewardLabel: `+${amount} золота`,
    };
  }
  if (roll < 0.64) {
    const amount =
      rarity === 'epic'
        ? randomRange(16, 20)
        : rarity === 'rare'
          ? randomRange(12, 16)
          : randomRange(8, 12);
    return {
      rewardType: 'energy',
      rewardAmount: amount,
      rewardLabel: `+${amount} энергии`,
    };
  }
  if (roll < 0.84) {
    return {
      rewardType: 'perk',
      rewardAmount: 1,
      rewardLabel: 'Случайный перк',
    };
  }
  return {
    rewardType: 'bed_boost',
    rewardAmount: 1,
    rewardLabel: '+1 ур. кровати',
  };
}

/**
 * Генерирует набор лутбоксов в свободных развилках коридоров.
 * Подходит как для стартовой фазы забега, так и для события «Ночной джекпот».
 */
export function createLootboxes(
  count: number,
  isJackpot: boolean,
  existingBoxes?: Record<string, LootboxState | null>,
  idPrefix = 'box'
): Record<string, LootboxState> {
  const occupiedKeys = new Set<string>();
  if (existingBoxes) {
    Object.values(existingBoxes).forEach((box) => {
      if (box && !box.opened) {
        occupiedKeys.add(tileKey(box.col, box.row));
      }
    });
  }

  const freeTiles = LOOTBOX_SPAWN_TILES.filter(
    (t) => !occupiedKeys.has(tileKey(t.col, t.row))
  ).sort(() => Math.random() - 0.5);

  const created: Record<string, LootboxState> = {};
  const take = Math.min(count, freeTiles.length);
  const stamp = getServerNow();

  for (let i = 0; i < take; i += 1) {
    const tile = freeTiles[i];
    const pos = tileToWorldCenter(tile);
    const rarity = pickLootRarity(isJackpot);
    const reward = buildLootReward(rarity, isJackpot);
    const id = `${idPrefix}_${stamp}_${i}_${Math.floor(Math.random() * 999)}`;

    created[id] = {
      id,
      col: tile.col,
      row: tile.row,
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      rarity,
      rewardType: reward.rewardType,
      rewardAmount: reward.rewardAmount,
      isJackpot,
      opened: false,
      openedBy: null,
      openedByName: null,
      openedAt: 0,
      rewardLabel: reward.rewardLabel,
    };
  }

  return created;
}

export function isHauntedDormState(value: unknown): value is HauntedDormState {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<HauntedDormState>;
  return (
    typeof c.phase === 'string' &&
    typeof c.prepEndsAt === 'number' &&
    typeof c.endsAt === 'number' &&
    typeof c.perkWavesIssued === 'number' &&
    Boolean(c.dormRooms) &&
    Boolean(c.survivors) &&
    Boolean(c.ghost) &&
    typeof c.ghost?.monsterId === 'string' &&
    Boolean(c.ghost?.stats)
  );
}

export function createInitialHauntedDormState(
  players: RoomPlayer[],
  rawMode?: string
): Record<string, unknown> {
  const mode = resolveMode(rawMode);
  const now = getServerNow();
  const prepEndsAt = now + PREP_DURATION_MS;
  const startedAt = prepEndsAt;
  const endsAt = startedAt + NIGHT_DURATION_SEC * 1000;
  const nextEventAt =
    startedAt + randomRange(EVENT_FIRST_MIN_MS, EVENT_FIRST_MAX_MS);

  let hunterUid: string | null = null;
  if (mode === 'hunter' && players.length >= 2) {
    const pick = players[Math.floor(Math.random() * players.length)];
    hunterUid = pick.uid;
  }

  const smallPool = [...SMALL_ROOM_PERKS].sort(() => Math.random() - 0.5);
  const medPool = [...MEDIUM_ROOM_PERKS].sort(() => Math.random() - 0.5);
  const medWithPerkCount = 3;
  let medAssigned = 0;

  const initialBedHp = getBedMaxHp(1);
  const initialDoorHp = getDoorMaxHp(1);
  const dormRooms: Record<string, DormRoomState> = {};

  for (const def of DORM_ROOMS) {
    const tiles: Record<string, PlacedBuilding | null> = {};
    let starterPerkLabel: string | null = null;

    let chosenPerk: StarterPerkDef | null = null;
    if (def.sizeTag === 'S') {
      chosenPerk = smallPool.shift() ?? SMALL_ROOM_PERKS[0];
    } else if (def.sizeTag === 'M' && medAssigned < medWithPerkCount) {
      if (Math.random() < 0.8 || medAssigned < 2) {
        chosenPerk = medPool.shift() ?? MEDIUM_ROOM_PERKS[0];
        medAssigned += 1;
      }
    }

    if (chosenPerk && def.buildableTiles.length > 0) {
      const sortedTiles = [...def.buildableTiles].sort(
        (a, b) =>
          Math.hypot(b.col - def.insideTile.col, b.row - def.insideTile.row) -
          Math.hypot(a.col - def.insideTile.col, a.row - def.insideTile.row)
      );
      const spot = sortedTiles[0];
      const hp = getBuildingMaxHp(chosenPerk.type, chosenPerk.level);
      tiles[tileKey(spot.col, spot.row)] = {
        type: chosenPerk.type,
        level: chosenPerk.level,
        hp,
        maxHp: hp,
      };
      starterPerkLabel = chosenPerk.label;
    }

    dormRooms[String(def.index)] = {
      index: def.index,
      ownerUid: null,
      ownerName: '',
      ownerAvatar: 'cyber-cat',
      isBot: false,
      locked: false,
      doorBroken: false,
      doorBrokenAt: 0,
      alive: true,
      bedLevel: 1,
      bedHp: initialBedHp,
      bedMaxHp: initialBedHp,
      doorLevel: 1,
      doorHp: initialDoorHp,
      doorMaxHp: initialDoorHp,
      gold: 30,
      energy: 0,
      lastRepairAt: 0,
      shieldUntil: 0,
      shieldCooldownUntil: 0,
      trapCooldownUntil: 0,
      charmCooldownUntil: 0,
      empUntil: 0,
      frostSlowUntil: 0,
      repairBlockedUntil: 0,
      overchargeUntil: 0,
      lastOverchargeAt: 0,
      lastFlashAt: 0,
      flashRequestedAt: 0,
      lastCloverAt: startedAt,
      starterPerkLabel,
      survivedSec: 0,
      tiles,
    };
  }

  const humanSurvivors = players.filter((p) => p.uid !== hunterUid);
  const survivors: Record<string, SurvivorActor> = {};
  const survivorStats: Record<string, SurvivorMatchStats> = {};

  humanSurvivors.forEach((p, idx) => {
    const spawn = tileToWorldCenter(
      PLAYER_SPAWN_TILES[idx % PLAYER_SPAWN_TILES.length]
    );
    survivors[p.uid] = {
      uid: p.uid,
      name: p.name,
      avatar: p.avatar,
      isBot: false,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: idx % 2 === 0 ? 'left' : 'right',
      moving: false,
      state: 'running',
      roomIndex: null,
      targetRoomIndex: null,
      bonusBedLevels: 0,
      perkIds: [],
      pendingPerkChoices: null,
      pendingPerkWave: 0,
      pendingPerkDeadlineAt: 0,
      lastSpectatorActionAt: 0,
      updatedAt: now,
    };
    survivorStats[p.uid] = createDefaultSurvivorStats();
  });

  const roomIndices = DORM_ROOMS.map((r) => r.index).sort(
    () => Math.random() - 0.5
  );
  const botsNeeded = Math.max(0, TARGET_SURVIVOR_COUNT - humanSurvivors.length);

  for (let i = 0; i < botsNeeded; i += 1) {
    const bot = BOT_POOL[i % BOT_POOL.length];
    const uid = `bot_${i}`;
    const spawnIdx = (humanSurvivors.length + i) % PLAYER_SPAWN_TILES.length;
    const spawn = tileToWorldCenter(PLAYER_SPAWN_TILES[spawnIdx]);

    survivors[uid] = {
      uid,
      name: bot.name,
      avatar: bot.avatar,
      isBot: true,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: i % 2 === 0 ? 'right' : 'left',
      moving: true,
      state: 'running',
      roomIndex: null,
      targetRoomIndex: roomIndices[i % roomIndices.length],
      bonusBedLevels: 0,
      perkIds: [],
      pendingPerkChoices: null,
      pendingPerkWave: 0,
      pendingPerkDeadlineAt: 0,
      lastSpectatorActionAt: 0,
      updatedAt: now,
    };
    survivorStats[uid] = createDefaultSurvivorStats();
  }

  const startLootboxes = createLootboxes(randomRange(3, 4), false, undefined, 'start');

  const ghostSpawn = tileToWorldCenter(GHOST_SPAWN_TILE);
  const monsterId = pickRandomMonsterId();
  const initialMaxHp = getGhostEffectiveMaxHp(1, 0, mode, monsterId);

  const state: HauntedDormState = {
    phase: 'prep',
    mode,
    hunterUid,
    prepEndsAt,
    startedAt,
    endsAt,
    perkWavesIssued: 0,
    activeEvent: null,
    nextEventAt,
    lastEventId: null,
    lootboxes: startLootboxes,
    survivorStats,
    lastSpectatorRequest: null,
    winner: null,
    winReason: null,
    survivors,
    dormRooms,
    ghost: {
      monsterId,
      x: ghostSpawn.x,
      y: ghostSpawn.y,
      vx: 0,
      vy: 0,
      facing: 'left',
      moving: false,
      level: 1,
      xp: 0,
      hp: initialMaxHp,
      maxHp: initialMaxHp,
      souls: 0,
      dmgUpgrades: 0,
      hpUpgrades: 0,
      speedUpgrades: 0,
      cdUpgrades: 0,
      perkIds: [],
      pendingPerkChoices: null,
      pendingPerkWave: 0,
      pendingPerkDeadlineAt: 0,
      aiState: 'waiting',
      targetRoomIndex: null,
      targetRunnerUid: null,
      siegeRoomIndex: null,
      siegeStartedAt: 0,
      rageUntil: 0,
      dashUntil: 0,
      phaseShiftUntil: 0,
      slowUntil: 0,
      slowFactor: 0,
      stunUntil: 0,
      burnUntil: 0,
      burnDps: 0,
      revealedUntil: 0,
      lastAttackAt: 0,
      lastAttackX: ghostSpawn.x,
      lastAttackY: ghostSpawn.y,
      lastAttackDmg: 0,
      lastRageAt: 0,
      lastSpecialAt: 0,
      lastDashAt: 0,
      lastSpecialFxAt: 0,
      lastSpecialFxType: null,
      lastFlashProcessedAt: 0,
      lastFlashFxAt: 0,
      lastUpgradeProcessedAt: 0,
      stats: createDefaultGhostStats(),
    },
    hunterInput: {
      selectedMonsterId: monsterId,
      x: ghostSpawn.x,
      y: ghostSpawn.y,
      vx: 0,
      vy: 0,
      facing: 'left',
      moving: false,
      rageRequestedAt: 0,
      specialRequestedAt: 0,
      dashRequestedAt: 0,
      upgradeStat: null,
      upgradeRequestedAt: 0,
      updatedAt: now,
    },
  };

  return state as unknown as Record<string, unknown>;
}

export async function syncSurvivorMove(
  roomCode: string,
  uid: string,
  x: number,
  y: number,
  vx: number,
  vy: number,
  facing: 'left' | 'right',
  moving: boolean
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState/survivors/${uid}`), {
    x: Math.round(x),
    y: Math.round(y),
    vx: Math.round(vx),
    vy: Math.round(vy),
    facing,
    moving,
    updatedAt: getServerNow(),
  });
}

export async function claimBedAndSleep(
  roomCode: string,
  uid: string,
  profile: PlayerProfile,
  roomIndex: number
): Promise<boolean> {
  const actorSnap = await get(
    ref(db, `rooms/${roomCode}/gameState/survivors/${uid}`)
  );
  const actorData = actorSnap.exists()
    ? (actorSnap.val() as SurvivorActor)
    : null;
  const bonusBeds = actorData?.bonusBedLevels ?? 0;
  const mods = computeSurvivorModifiers(actorData?.perkIds);

  const roomRef = ref(db, `rooms/${roomCode}/gameState/dormRooms/${roomIndex}`);
  let appliedBedLevel = 1;

  const result = await runTransaction(
    roomRef,
    (current: DormRoomState | null) => {
      if (!current) return current;
      if (current.ownerUid && current.ownerUid !== uid) {
        return;
      }
      const nextBedLevel = Math.min(
        BED_LEVELS.length,
        Math.max(current.bedLevel, 1 + bonusBeds)
      );
      appliedBedLevel = nextBedLevel;
      const bedMaxHp = getBedMaxHp(nextBedLevel, mods);
      const doorMaxHp = getDoorMaxHp(current.doorLevel, mods);

      return {
        ...current,
        ownerUid: uid,
        ownerName: profile.name,
        ownerAvatar: profile.avatar,
        isBot: false,
        locked: true,
        doorBroken: false,
        doorBrokenAt: 0,
        alive: true,
        bedLevel: nextBedLevel,
        bedMaxHp,
        bedHp: bedMaxHp,
        doorMaxHp,
        doorHp: doorMaxHp,
      };
    }
  );

  if (!result.committed) {
    return false;
  }

  const def = DORM_ROOMS[roomIndex];
  const bedPos = tileToWorldCenter(def.bedTile);

  await update(ref(db, `rooms/${roomCode}/gameState`), {
    [`survivors/${uid}/state`]: 'sleeping',
    [`survivors/${uid}/roomIndex`]: roomIndex,
    [`survivors/${uid}/moving`]: false,
    [`survivors/${uid}/vx`]: 0,
    [`survivors/${uid}/vy`]: 0,
    [`survivors/${uid}/x`]: Math.round(bedPos.x),
    [`survivors/${uid}/y`]: Math.round(bedPos.y),
    [`survivors/${uid}/bonusBedLevels`]: 0,
    [`survivors/${uid}/updatedAt`]: getServerNow(),
    [`survivorStats/${uid}/maxBedLevel`]: appliedBedLevel,
  });

  return true;
}

/**
 * Атомарный подбор лутбокса в коридоре: гарантирует, что ящик откроет только один игрок/бот.
 */
export async function claimLootboxTransaction(
  roomCode: string,
  boxId: string,
  uid: string,
  name: string
): Promise<LootboxState | null> {
  const boxRef = ref(db, `rooms/${roomCode}/gameState/lootboxes/${boxId}`);
  const now = getServerNow();

  const result = await runTransaction(
    boxRef,
    (current: LootboxState | null) => {
      if (!current || current.opened) return;
      return {
        ...current,
        opened: true,
        openedBy: uid,
        openedByName: name,
        openedAt: now,
      };
    }
  );

  if (!result.committed || !result.snapshot.exists()) {
    return null;
  }
  return result.snapshot.val() as LootboxState;
}

export async function chooseSurvivorPerk(
  roomCode: string,
  uid: string,
  perkId: string
): Promise<string[] | null> {
  const actorRef = ref(db, `rooms/${roomCode}/gameState/survivors/${uid}`);
  let nextPerkIds: string[] | null = null;

  const result = await runTransaction(
    actorRef,
    (current: SurvivorActor | null) => {
      if (!current) return current;
      const owned = Array.isArray(current.perkIds) ? [...current.perkIds] : [];
      if (!owned.includes(perkId)) {
        owned.push(perkId);
      }
      nextPerkIds = owned;
      return {
        ...current,
        perkIds: owned,
        pendingPerkChoices: null,
        pendingPerkDeadlineAt: 0,
      };
    }
  );

  if (!result.committed || !nextPerkIds) {
    return null;
  }

  const count = (nextPerkIds as string[]).length;
  await update(ref(db, `rooms/${roomCode}/gameState/survivorStats/${uid}`), {
    perksCount: count,
  });

  return nextPerkIds;
}

export async function chooseHunterPerk(
  roomCode: string,
  perkId: string
): Promise<string[] | null> {
  const ghostRef = ref(db, `rooms/${roomCode}/gameState/ghost`);
  let nextPerkIds: string[] | null = null;

  const result = await runTransaction(
    ghostRef,
    (current: GhostState | null) => {
      if (!current) return current;
      const owned = Array.isArray(current.perkIds) ? [...current.perkIds] : [];
      if (!owned.includes(perkId)) {
        owned.push(perkId);
      }
      nextPerkIds = owned;
      return {
        ...current,
        perkIds: owned,
        pendingPerkChoices: null,
        pendingPerkDeadlineAt: 0,
      };
    }
  );

  if (!result.committed) return null;
  return nextPerkIds;
}

export async function pushSpectatorRequest(
  roomCode: string,
  request: SpectatorRequestState
): Promise<void> {
  await set(
    ref(db, `rooms/${roomCode}/gameState/lastSpectatorRequest`),
    request
  );
}

export async function updateDormRoomFields(
  roomCode: string,
  roomIndex: number,
  fields: Record<string, unknown>
): Promise<void> {
  await update(
    ref(db, `rooms/${roomCode}/gameState/dormRooms/${roomIndex}`),
    fields
  );
}

export async function pushHunterInput(
  roomCode: string,
  patch: Partial<HunterInputState>
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState/hunterInput`), {
    ...patch,
    updatedAt: getServerNow(),
  });
}

export async function pushHostTick(
  roomCode: string,
  updates: Record<string, unknown>
): Promise<void> {
  if (Object.keys(updates).length === 0) return;
  await update(ref(db, `rooms/${roomCode}/gameState`), updates);
}

export async function restartHauntedDormGame(
  roomCode: string,
  players: RoomPlayer[],
  mode: HauntedDormMode
): Promise<void> {
  const next = createInitialHauntedDormState(players, mode);
  await set(ref(db, `rooms/${roomCode}/gameState`), next);
}