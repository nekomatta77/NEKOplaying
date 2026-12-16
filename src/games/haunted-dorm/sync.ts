import { ref, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { AvatarId, PlayerProfile, RoomPlayer } from '../../types/platform';
import {
  ALTAR_POS,
  DOOR_LEVELS,
  NIGHT_DURATION_SEC,
  PREP_DURATION_MS,
  ROOM_LAYOUTS,
  getMonsterStatForLevel,
  type DormRoomState,
  type HauntedDormMode,
  type HauntedDormState,
  type HunterCommand,
} from './types';

const BOT_POOL: readonly { name: string; avatar: AvatarId }[] = [
  { name: 'Бот Макс', avatar: 'astro-shiba' },
  { name: 'Бот Алиса', avatar: 'crystal-axolotl' },
  { name: 'Бот Рик', avatar: 'cyber-raccoon' },
  { name: 'Бот Мия', avatar: 'glitch-bunny' },
  { name: 'Бот Кай', avatar: 'jade-dragon' },
  { name: 'Бот Луна', avatar: 'arcane-owl' },
];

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
    Boolean(c.monster)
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

  let hunterUid: string | null = null;
  if (mode === 'hunter' && players.length >= 2) {
    const pick = players[Math.floor(Math.random() * players.length)];
    hunterUid = pick.uid;
  }

  const dormRooms: Record<string, DormRoomState> = {};
  for (const layout of ROOM_LAYOUTS) {
    dormRooms[String(layout.index)] = {
      index: layout.index,
      ownerUid: null,
      ownerName: '',
      ownerAvatar: 'cyber-cat',
      isBot: false,
      alive: true,
      bedLevel: 1,
      doorLevel: 1,
      doorHp: DOOR_LEVELS[0].value,
      doorMaxHp: DOOR_LEVELS[0].value,
      gold: 30,
      energy: 0,
      lastRepairAt: 0,
      survivedSec: 0,
      slots: {},
    };
  }

  const monsterBase = getMonsterStatForLevel(1, mode);

  const state: HauntedDormState = {
    phase: 'prep',
    mode,
    hunterUid,
    prepEndsAt,
    startedAt,
    endsAt,
    winner: null,
    winReason: null,
    dormRooms,
    monster: {
      x: ALTAR_POS.x,
      y: ALTAR_POS.y,
      facing: 'left',
      level: 1,
      xp: 0,
      hp: monsterBase.maxHp,
      maxHp: monsterBase.maxHp,
      aiState: 'patrol',
      targetRoomIndex: null,
      rageUntil: 0,
      dashUntil: 0,
      slowUntil: 0,
      slowFactor: 0,
      lastAttackAt: 0,
      lastRageAt: 0,
      lastDashAt: 0,
    },
    hunterCommand: {
      targetRoomIndex: null,
      rageRequestedAt: 0,
      dashRequestedAt: 0,
    },
  };

  return state as unknown as Record<string, unknown>;
}

/**
 * Выбор комнаты игроком во время 10-секундной подготовки.
 */
export async function claimDormRoom(
  roomCode: string,
  uid: string,
  profile: PlayerProfile,
  targetIndex: number,
  currentRooms: Record<string, DormRoomState>
): Promise<void> {
  const target = currentRooms[String(targetIndex)];
  if (!target || (target.ownerUid && target.ownerUid !== uid)) return;

  const updates: Record<string, unknown> = {};

  // Освобождаем прошлую комнату, если игрок передумал
  Object.values(currentRooms).forEach((r) => {
    if (r.ownerUid === uid && r.index !== targetIndex) {
      updates[`dormRooms/${r.index}/ownerUid`] = null;
      updates[`dormRooms/${r.index}/ownerName`] = '';
    }
  });

  updates[`dormRooms/${targetIndex}/ownerUid`] = uid;
  updates[`dormRooms/${targetIndex}/ownerName`] = profile.name;
  updates[`dormRooms/${targetIndex}/ownerAvatar`] = profile.avatar;
  updates[`dormRooms/${targetIndex}/isBot`] = false;

  await update(ref(db, `rooms/${roomCode}/gameState`), updates);
}

/**
 * Завершение фазы подготовки хостом: рассаживаем невыбравших игроков и заполняем пустые комнаты ИИ-ботами.
 */
export async function finalizePrepAndStartNight(
  roomCode: string,
  state: HauntedDormState,
  players: RoomPlayer[]
): Promise<void> {
  const updates: Record<string, unknown> = {
    phase: 'playing',
  };

  const takenIndices = new Set<number>();
  const assignedUids = new Set<string>();

  Object.values(state.dormRooms).forEach((r) => {
    if (r.ownerUid) {
      takenIndices.add(r.index);
      assignedUids.add(r.ownerUid);
    }
  });

  const freeIndices = ROOM_LAYOUTS.map((l) => l.index).filter(
    (idx) => !takenIndices.has(idx)
  );

  // Рассаживаем живых игроков-выживших, кто не успел тапнуть по комнате
  const unassignedSurvivors = players.filter(
    (p) => p.uid !== state.hunterUid && !assignedUids.has(p.uid)
  );

  unassignedSurvivors.forEach((p) => {
    const slot = freeIndices.shift();
    if (slot === undefined) return;
    updates[`dormRooms/${slot}/ownerUid`] = p.uid;
    updates[`dormRooms/${slot}/ownerName`] = p.name;
    updates[`dormRooms/${slot}/ownerAvatar`] = p.avatar;
    updates[`dormRooms/${slot}/isBot`] = false;
  });

  // Заполняем оставшиеся пустые комнаты умными ИИ-соседями
  freeIndices.forEach((slotIdx, idx) => {
    const bot = BOT_POOL[idx % BOT_POOL.length];
    updates[`dormRooms/${slotIdx}/ownerUid`] = `bot-${slotIdx}`;
    updates[`dormRooms/${slotIdx}/ownerName`] = bot.name;
    updates[`dormRooms/${slotIdx}/ownerAvatar`] = bot.avatar;
    updates[`dormRooms/${slotIdx}/isBot`] = true;
  });

  await update(ref(db, `rooms/${roomCode}/gameState`), updates);
}

export async function updateMyDormRoom(
  roomCode: string,
  roomIndex: number,
  fields: Record<string, unknown>
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState/dormRooms/${roomIndex}`), fields);
}

export async function sendHunterCommand(
  roomCode: string,
  patch: Partial<HunterCommand>
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState/hunterCommand`), patch);
}

export async function pushHostGameTick(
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