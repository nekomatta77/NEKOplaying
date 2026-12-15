import { ref, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { RoomPlayer } from '../../types/platform';
import { createEmptyBoard, encodeBoard } from './engine';
import {
  COUNTDOWN_MS,
  MATCH_DURATION_SEC,
  type BlockBlastState,
  type PlayerBoardSnapshot,
} from './types';

export function isBlockBlastState(value: unknown): value is BlockBlastState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<BlockBlastState>;
  return (
    typeof candidate.phase === 'string' &&
    typeof candidate.seed === 'number' &&
    typeof candidate.endsAt === 'number'
  );
}

export function createInitialBlockBlastState(
  players: RoomPlayer[]
): Record<string, unknown> {
  const now = getServerNow();
  const countdownEndsAt = now + COUNTDOWN_MS;
  const startedAt = countdownEndsAt;
  const endsAt = startedAt + MATCH_DURATION_SEC * 1000;
  const seed = Math.floor(Math.random() * 2_000_000_000) + 1;
  const emptyCompact = encodeBoard(createEmptyBoard());

  const playersMap: Record<string, PlayerBoardSnapshot> = {};
  players.forEach((player) => {
    playersMap[player.uid] = {
      uid: player.uid,
      score: 0,
      linesCleared: 0,
      combo: 0,
      maxCombo: 0,
      status: 'playing',
      boardCompact: emptyCompact,
      updatedAt: now,
    };
  });

  const state: BlockBlastState = {
    phase: 'countdown',
    seed,
    countdownEndsAt,
    startedAt,
    endsAt,
    durationSec: MATCH_DURATION_SEC,
    players: playersMap,
  };

  return state as unknown as Record<string, unknown>;
}

export async function syncPlayerSnapshot(
  roomCode: string,
  uid: string,
  snapshot: PlayerBoardSnapshot
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/gameState/players/${uid}`), snapshot);
}

export async function finishBlockBlastGame(roomCode: string): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState`), {
    phase: 'finished',
  });
}

export async function restartBlockBlastGame(
  roomCode: string,
  players: RoomPlayer[]
): Promise<void> {
  const nextState = createInitialBlockBlastState(players);
  await set(ref(db, `rooms/${roomCode}/gameState`), nextState);
}