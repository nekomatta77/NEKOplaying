import { ref, runTransaction, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { AvatarId, PlayerProfile, RoomPlayer } from '../../types/platform';
import { DOOR_LEVELS, getGhostStat } from './catalog';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  PLAYER_SPAWN_TILES,
  tileToWorldCenter,
} from './map';
import {
  NIGHT_DURATION_SEC,
  PREP_DURATION_MS,
  type DormRoomState,
  type HauntedDormMode,
  type HauntedDormState,
  type HunterInputState,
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
    Boolean(c.ghost)
  );
}

/**
 * Создаёт начальное состояние матча: 6 выживших (люди + ИИ-боты) спавнятся в центральном холле,
 * а 9 разноразмерных комнат по всей карте свободны — начинается 30-секундный забег!
 */
export function createInitialHauntedDormState(
  players: RoomPlayer[],
  rawMode?: string
): Record<string, unknown> {
  const mode = resolveMode(rawMode);
  const now = getServerNow();
  const prepEndsAt = now + PREP_DURATION_MS;
  const startedAt = prepEndsAt;
  const endsAt = startedAt + NIGHT_DURATION_SEC * 1000;

  let hunterUid: string | null = null;
  if (mode === 'hunter' && players.length >= 2) {
    const pick = players[Math.floor(Math.random() * players.length)];
    hunterUid = pick.uid;
  }

  // Все 9 комнат свободны на старте
  const dormRooms: Record<string, DormRoomState> = {};
  for (const def of DORM_ROOMS) {
    dormRooms[String(def.index)] = {
      index: def.index,
      ownerUid: null,
      ownerName: '',
      ownerAvatar: 'cyber-cat',
      isBot: false,
      locked: false,
      alive: true,
      bedLevel: 1,
      doorLevel: 1,
      doorHp: DOOR_LEVELS[0].value,
      doorMaxHp: DOOR_LEVELS[0].value,
      gold: 25,
      energy: 0,
      lastRepairAt: 0,
      shieldUntil: 0,
      shieldCooldownUntil: 0,
      trapCooldownUntil: 0,
      empUntil: 0,
      survivedSec: 0,
      tiles: {},
    };
  }

  // Формируем список выживших (живые игроки + добиваем ботами до 6 человек)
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
      facing: idx % 2 === 0 ? 'left' : 'right',
      moving: false,
      state: 'running',
      roomIndex: null,
      targetRoomIndex: null,
      updatedAt: now,
    };
  });

  // Выбираем случайные стартовые цели для ботов (разные комнаты, включая угловые)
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
      facing: i % 2 === 0 ? 'right' : 'left',
      moving: true,
      state: 'running',
      roomIndex: null,
      targetRoomIndex: roomIndices[i % roomIndices.length],
      updatedAt: now,
    };
  }

  const ghostSpawn = tileToWorldCenter(GHOST_SPAWN_TILE);
  const ghostBase = getGhostStat(1, mode);

  const state: HauntedDormState = {
    phase: 'prep',
    mode,
    hunterUid,
    prepEndsAt,
    startedAt,
    endsAt,
    winner: null,
    winReason: null,
    survivors,
    dormRooms,
    ghost: {
      x: ghostSpawn.x,
      y: ghostSpawn.y,
      facing: 'left',
      moving: false,
      level: 1,
      xp: 0,
      hp: ghostBase.maxHp,
      maxHp: ghostBase.maxHp,
      aiState: 'waiting',
      targetRoomIndex: null,
      targetRunnerUid: null,
      rageUntil: 0,
      dashUntil: 0,
      slowUntil: 0,
      slowFactor: 0,
      stunUntil: 0,
      lastAttackAt: 0,
      lastRageAt: 0,
      lastEmpAt: 0,
      lastDashAt: 0,
      lastEmpFxAt: 0,
    },
    hunterInput: {
      x: ghostSpawn.x,
      y: ghostSpawn.y,
      facing: 'left',
      moving: false,
      rageRequestedAt: 0,
      empRequestedAt: 0,
      dashRequestedAt: 0,
      updatedAt: now,
    },
  };

  return state as unknown as Record<string, unknown>;
}

/**
 * Синхронизация позиции бегущего игрока-выжившего (вызывается троттлингом ~110 мс).
 */
export async function syncSurvivorMove(
  roomCode: string,
  uid: string,
  x: number,
  y: number,
  facing: 'left' | 'right',
  moving: boolean
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState/survivors/${uid}`), {
    x: Math.round(x),
    y: Math.round(y),
    facing,
    moving,
    updatedAt: getServerNow(),
  });
}

/**
 * Атомарная транзакция: игрок добежал до кровати и нажал «Лечь спать».
 * Гарантирует, что два игрока не займут одну и ту же кровать одновременно!
 */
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
      return; // Отмена транзакции — комната уже занята
    }
    return {
      ...current,
      ownerUid: uid,
      ownerName: profile.name,
      ownerAvatar: profile.avatar,
      isBot: false,
      locked: true,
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