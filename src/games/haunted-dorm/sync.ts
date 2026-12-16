import { ref, runTransaction, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { AvatarId, PlayerProfile, RoomPlayer } from '../../types/platform';
import {
  DOOR_LEVELS,
  getBedMaxHp,
  getBuildingMaxHp,
  getGhostEffectiveMaxHp,
  pickRandomMonsterId,
} from './catalog';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  PLAYER_SPAWN_TILES,
  tileToWorldCenter,
} from './map';
import {
  BLOOD_MOON_INTERVAL_MS,
  GOLD_RUSH_MAX_DELAY_MS,
  GOLD_RUSH_MIN_DELAY_MS,
  NIGHT_DURATION_SEC,
  PREP_DURATION_MS,
  tileKey,
  type BuildingType,
  type DormRoomState,
  type HauntedDormMode,
  type HauntedDormState,
  type HunterInputState,
  type PlacedBuilding,
  type SurvivorActor,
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
  return min + Math.floor(Math.random() * Math.max(1, max - min));
}

function resolveMode(rawMode?: string): HauntedDormMode {
  if (rawMode === 'nightmare' || rawMode === 'hunter' || rawMode === 'coop') {
    return rawMode;
  }
  return 'coop';
}

export function isHauntedDormState(value: unknown): value is HauntedDormState {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<HauntedDormState>;
  return (
    typeof c.phase === 'string' &&
    typeof c.prepEndsAt === 'number' &&
    typeof c.endsAt === 'number' &&
    Boolean(c.dormRooms) &&
    Boolean(c.survivors) &&
    Boolean(c.ghost) &&
    typeof c.ghost?.monsterId === 'string'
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
  const nextBloodMoonAt = startedAt + BLOOD_MOON_INTERVAL_MS;
  const nextGoldRushAt =
    startedAt + randomRange(GOLD_RUSH_MIN_DELAY_MS, GOLD_RUSH_MAX_DELAY_MS);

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
      doorHp: DOOR_LEVELS[0].value,
      doorMaxHp: DOOR_LEVELS[0].value,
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
      lastCloverAt: startedAt,
      starterPerkLabel,
      survivedSec: 0,
      tiles,
    };
  }

  const humanSurvivors = players.filter((p) => p.uid !== hunterUid);
  const survivors: Record<string, SurvivorActor> = {};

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
      updatedAt: now,
    };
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
      updatedAt: now,
    };
  }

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
    bloodMoonUntil: 0,
    nextBloodMoonAt,
    goldRushUntil: 0,
    nextGoldRushAt,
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
      lastAttackAt: 0,
      lastAttackX: ghostSpawn.x,
      lastAttackY: ghostSpawn.y,
      lastAttackDmg: 0,
      lastRageAt: 0,
      lastSpecialAt: 0,
      lastDashAt: 0,
      lastSpecialFxAt: 0,
      lastSpecialFxType: null,
      lastUpgradeProcessedAt: 0,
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
  const roomRef = ref(db, `rooms/${roomCode}/gameState/dormRooms/${roomIndex}`);

  const result = await runTransaction(roomRef, (current: DormRoomState | null) => {
    if (!current) return current;
    if (current.ownerUid && current.ownerUid !== uid) {
      return;
    }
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
    };
  });

  if (!result.committed) {
    return false;
  }

  const def = DORM_ROOMS[roomIndex];
  const bedPos = tileToWorldCenter(def.bedTile);

  await update(ref(db, `rooms/${roomCode}/gameState/survivors/${uid}`), {
    state: 'sleeping',
    roomIndex,
    moving: false,
    vx: 0,
    vy: 0,
    x: Math.round(bedPos.x),
    y: Math.round(bedPos.y),
    updatedAt: getServerNow(),
  });

  return true;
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