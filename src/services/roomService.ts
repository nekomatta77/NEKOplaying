import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { db, getServerNow } from '../lib/firebase';
import type {
  CreateRoomInput,
  JoinRoomResult,
  PlayerProfile,
  RoomData,
  RoomPlayer,
} from '../types/platform';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACTIVE_ROOM_STORAGE_KEY = 'nekoplaying_active_room';
const EMPTY_ROOM_GRACE_MS = 15_000;

export function saveActiveRoomCode(roomCode: string): void {
  try {
    localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, roomCode.toUpperCase());
  } catch {
    // Игнорируем ограничения storage в приватных режимах
  }
}

export function getSavedRoomCode(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearActiveRoomCode(): void {
  try {
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
  } catch {
    // Игнорируем
  }
}

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

function generateRandomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
    code += CODE_ALPHABET[idx];
  }
  return code;
}

async function generateUniqueRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = generateRandomCode();
    const snap = await get(ref(db, `rooms/${code}`));
    if (!snap.exists()) {
      return code;
    }
  }
  throw new Error('Не удалось сгенерировать уникальный код комнаты. Попробуй ещё раз.');
}

function wasPlayerInActiveGame(room: RoomData, uid: string): boolean {
  const gs = room.gameState as Record<string, unknown> | null | undefined;
  if (!gs || typeof gs !== 'object') return false;

  const playersMap = gs.players as Record<string, unknown> | undefined;
  if (playersMap && typeof playersMap === 'object' && uid in playersMap) {
    return true;
  }

  const survivorsMap = gs.survivors as Record<string, unknown> | undefined;
  if (survivorsMap && typeof survivorsMap === 'object' && uid in survivorsMap) {
    return true;
  }

  if (gs.hunterUid === uid) {
    return true;
  }

  const scoresMap = gs.scores as Record<string, unknown> | undefined;
  if (scoresMap && typeof scoresMap === 'object' && uid in scoresMap) {
    return true;
  }

  return false;
}

export function getSortedPlayers(room: RoomData | null): RoomPlayer[] {
  if (!room?.players) return [];
  return Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
}

/**
 * Вешает onDisconnect() только на узел игрока внутри комнаты (1 раз при входе).
 */
export function bindRoomPresence(
  roomCode: string,
  uid: string
): () => void {
  const connectedRef = ref(db, '.info/connected');
  const playerRef = ref(db, `rooms/${roomCode}/players/${uid}`);

  const unsubscribe = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;
    void onDisconnect(playerRef).remove();
  });

  return () => {
    unsubscribe();
  };
}

/**
 * Создание новой комнаты хостом.
 */
export async function createRoom(input: CreateRoomInput): Promise<string> {
  const code = await generateUniqueRoomCode();
  const now = getServerNow();

  const hostPlayer: RoomPlayer = {
    uid: input.hostUid,
    name: input.profile.name,
    avatar: input.profile.avatar,
    isReady: true,
    joinedAt: now,
  };

  const roomData: RoomData = {
    code,
    name: input.name.trim() || `Комната ${input.profile.name}`,
    gameId: input.gameId,
    ...(input.gameMode ? { gameMode: input.gameMode } : {}),
    hostUid: input.hostUid,
    hostName: input.profile.name,
    hostAvatar: input.profile.avatar,
    status: 'waiting',
    isPublic: input.isPublic,
    maxPlayers: input.maxPlayers,
    minPlayers: input.minPlayers,
    createdAt: now,
    emptySince: null,
    players: {
      [input.hostUid]: hostPlayer,
    },
    gameState: null,
  };

  const roomRef = ref(db, `rooms/${code}`);
  await set(roomRef, roomData);
  await onDisconnect(ref(db, `rooms/${code}/players/${input.hostUid}`)).remove();

  saveActiveRoomCode(code);
  return code;
}

/**
 * Вход в существующую комнату (включая бесшовное возвращение участника после F5 во время игры).
 */
export async function joinRoom(
  rawCode: string,
  uid: string,
  profile: PlayerProfile
): Promise<JoinRoomResult> {
  const code = normalizeRoomCode(rawCode);
  if (code.length !== 4) {
    return {
      ok: false,
      errorCode: 'NOT_FOUND',
      errorMessage: 'Код комнаты должен состоять из 4 символов.',
    };
  }

  try {
    const roomRef = ref(db, `rooms/${code}`);
    const snap = await get(roomRef);

    if (!snap.exists()) {
      return {
        ok: false,
        errorCode: 'NOT_FOUND',
        errorMessage: `Комната ${code} не найдена или уже закрыта.`,
      };
    }

    const room = snap.val() as RoomData;
    const players = room.players ?? {};
    const existingPlayer = players[uid];
    const isReturningParticipant =
      Boolean(existingPlayer) || wasPlayerInActiveGame(room, uid);
    const currentCount = Object.keys(players).length;

    if (!isReturningParticipant) {
      if (room.status === 'playing') {
        return {
          ok: false,
          errorCode: 'GAME_IN_PROGRESS',
          errorMessage: 'В этой комнате уже идёт партия.',
        };
      }
      if (currentCount >= room.maxPlayers) {
        return {
          ok: false,
          errorCode: 'ROOM_FULL',
          errorMessage: 'В комнате нет свободных мест.',
        };
      }
    }

    const now = getServerNow();
    const isBecomingHost = currentCount === 0 || room.hostUid === uid;

    const playerPayload: RoomPlayer = {
      uid,
      name: profile.name,
      avatar: profile.avatar,
      isReady: existingPlayer ? existingPlayer.isReady : isBecomingHost,
      joinedAt: existingPlayer ? existingPlayer.joinedAt : now,
    };

    const updates: Record<string, unknown> = {
      [`players/${uid}`]: playerPayload,
      emptySince: null,
    };

    if (isBecomingHost) {
      updates.hostUid = uid;
      updates.hostName = profile.name;
      updates.hostAvatar = profile.avatar;
    }

    await update(roomRef, updates);
    await onDisconnect(ref(db, `rooms/${code}/players/${uid}`)).remove();

    saveActiveRoomCode(code);
    return { ok: true, roomCode: code };
  } catch (error) {
    console.error('[roomService] joinRoom error:', error);
    return {
      ok: false,
      errorCode: 'UNKNOWN',
      errorMessage: 'Не удалось подключиться к комнате. Проверь интернет и правила Firebase.',
    };
  }
}

/**
 * Бесшовное восстановление комнаты после F5 (работает и в лобби, и посреди активной партии).
 */
export async function rejoinSavedRoom(
  uid: string,
  profile: PlayerProfile
): Promise<string | null> {
  const savedCode = getSavedRoomCode();
  if (!savedCode) return null;

  const snap = await get(ref(db, `rooms/${savedCode}`));
  if (!snap.exists()) {
    clearActiveRoomCode();
    return null;
  }

  const result = await joinRoom(savedCode, uid, profile);
  if (result.ok && result.roomCode) {
    return result.roomCode;
  }

  clearActiveRoomCode();
  return null;
}

/**
 * Явный выход из комнаты по кнопке: если это был последний игрок — комната удаляется сразу.
 */
export async function leaveRoom(roomCode: string, uid: string): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  clearActiveRoomCode();

  const roomRef = ref(db, `rooms/${code}`);
  const playerRef = ref(db, `rooms/${code}/players/${uid}`);

  try {
    await onDisconnect(playerRef).cancel();
    const snap = await get(roomRef);

    if (!snap.exists()) return;

    const room = snap.val() as RoomData;
    const remaining = Object.values(room.players ?? {})
      .filter((p) => p.uid !== uid)
      .sort((a, b) => a.joinedAt - b.joinedAt);

    if (remaining.length === 0) {
      await remove(roomRef);
      return;
    }

    const updates: Record<string, unknown> = {
      [`players/${uid}`]: null,
    };

    if (room.hostUid === uid) {
      const nextHost = remaining[0];
      updates.hostUid = nextHost.uid;
      updates.hostName = nextHost.name;
      updates.hostAvatar = nextHost.avatar;
      updates[`players/${nextHost.uid}/isReady`] = true;
    }

    await update(roomRef, updates);
  } catch (error) {
    console.error('[roomService] leaveRoom error:', error);
  }
}

export async function togglePlayerReady(
  roomCode: string,
  uid: string,
  isReady: boolean
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/players/${uid}/isReady`), isReady);
}

export async function toggleRoomPrivacy(
  roomCode: string,
  isPublic: boolean
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/isPublic`), isPublic);
}

export async function updateRoomGameMode(
  roomCode: string,
  gameMode: string
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/gameMode`), gameMode);
}

export async function updatePlayerProfileInRoom(
  roomCode: string,
  uid: string,
  profile: PlayerProfile,
  isHost: boolean
): Promise<void> {
  const updates: Record<string, unknown> = {
    [`players/${uid}/name`]: profile.name,
    [`players/${uid}/avatar`]: profile.avatar,
  };
  if (isHost) {
    updates.hostName = profile.name;
    updates.hostAvatar = profile.avatar;
  }
  await update(ref(db, `rooms/${roomCode}`), updates);
}

export async function startGame(
  roomCode: string,
  initialGameState: Record<string, unknown>
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}`), {
    status: 'playing',
    gameState: initialGameState,
  });
}

export async function returnRoomToLobby(roomCode: string): Promise<void> {
  const roomRef = ref(db, `rooms/${roomCode}`);
  const snap = await get(roomRef);
  if (!snap.exists()) return;

  const room = snap.val() as RoomData;
  const updates: Record<string, unknown> = {
    status: 'waiting',
    gameState: null,
  };

  Object.values(room.players ?? {}).forEach((p) => {
    updates[`players/${p.uid}/isReady`] = p.uid === room.hostUid;
  });

  await update(roomRef, updates);
}

/**
 * Подписка на конкретную комнату + детерминированная передача прав хоста при дисконнекте.
 */
export function subscribeRoom(
  roomCode: string,
  currentUid: string,
  onUpdate: (room: RoomData | null) => void
): () => void {
  const roomRef = ref(db, `rooms/${roomCode}`);

  return onValue(roomRef, (snapshot) => {
    if (!snapshot.exists()) {
      onUpdate(null);
      return;
    }

    const room = snapshot.val() as RoomData;
    const players = getSortedPlayers(room);

    if (players.length > 0) {
      const hostStillHere = players.some((p) => p.uid === room.hostUid);
      if (!hostStillHere && players[0].uid === currentUid) {
        const nextHost = players[0];
        void update(roomRef, {
          hostUid: nextHost.uid,
          hostName: nextHost.name,
          hostAvatar: nextHost.avatar,
          [`players/${nextHost.uid}/isReady`]: true,
        });
      }

      if (room.emptySince) {
        void set(ref(db, `rooms/${roomCode}/emptySince`), null);
      }
    }

    onUpdate(room);
  });
}

/**
 * Живой список открытых комнат + фоновая очистка заброшенных пустых комнат (старше ~15 сек).
 */
export function subscribePublicRooms(
  onUpdate: (rooms: RoomData[]) => void
): () => void {
  const roomsRef = ref(db, 'rooms');

  return onValue(
    roomsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate([]);
        return;
      }

      const now = getServerNow();
      const raw = snapshot.val() as Record<string, RoomData>;
      const publicRooms: RoomData[] = [];

      Object.entries(raw).forEach(([code, room]) => {
        if (!room) return;
        const playerCount = room.players ? Object.keys(room.players).length : 0;

        if (playerCount === 0) {
          if (typeof room.emptySince === 'number') {
            if (now - room.emptySince > EMPTY_ROOM_GRACE_MS) {
              void remove(ref(db, `rooms/${code}`));
            }
          } else if (now - (room.createdAt ?? 0) > EMPTY_ROOM_GRACE_MS) {
            void set(ref(db, `rooms/${code}/emptySince`), now);
          }
          return;
        }

        if (room.isPublic) {
          publicRooms.push(room);
        }
      });

      publicRooms.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onUpdate(publicRooms);
    },
    () => {
      onUpdate([]);
    }
  );
}