import { ref, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { RoomPlayer } from '../../types/platform';
import { createEmptyBoard, encodeBoard } from './engine';
import {
  COUNTDOWN_MS,
  type BlockBlastMode,
  type BlockBlastState,
  type PlayerBoardSnapshot,
} from './types';

function resolveMode(rawMode?: string): BlockBlastMode {
  if (rawMode === 'timer-120' || rawMode === 'survival' || rawMode === 'timer-180') {
    return rawMode;
  }
  return 'timer-180';
}

function getDurationForMode(mode: BlockBlastMode): number | null {
  if (mode === 'survival') return null;
  if (mode === 'timer-120') return 120;
  return 180;
}

export function isBlockBlastState(value: unknown): value is BlockBlastState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<BlockBlastState>;
  return (
    typeof candidate.phase === 'string' &&
    typeof candidate.seed === 'number' &&
    typeof candidate.startedAt === 'number'
  );
}

export function createInitialBlockBlastState(
  players: RoomPlayer[],
  rawMode?: string
): Record<string, unknown> {
  const mode = resolveMode(rawMode);
  const durationSec = getDurationForMode(mode);
  const now = getServerNow();
  const countdownEndsAt = now + COUNTDOWN_MS;
  const startedAt = countdownEndsAt;
  const endsAt = durationSec !== null ? startedAt + durationSec * 1000 : null;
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
      comboFuse: 0,
      trayIndex: 0,
      usedSlots: '000',
      status: 'playing',
      boardCompact: emptyCompact,
      activeStyleId: null,
      allClearCount: 0,
      updatedAt: now,
    };
  });

  const state: BlockBlastState = {
    phase: 'countdown',
    mode,
    seed,
    countdownEndsAt,
    startedAt,
    endsAt,
    durationSec,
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
  players: RoomPlayer[],
  mode?: BlockBlastMode
): Promise<void> {
  const nextState = createInitialBlockBlastState(players, mode);
  await set(ref(db, `rooms/${roomCode}/gameState`), nextState);
}