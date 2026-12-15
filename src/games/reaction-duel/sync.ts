import { ref, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { RoomPlayer } from '../../types/platform';
import {
  COUNTDOWN_MS,
  ROUND_TIMEOUT_MS,
  TOTAL_ROUNDS,
  type ReactionDuelState,
  type RoundAttempt,
} from './types';

function createRoundTimestamps(now: number): {
  countdownEndsAt: number;
  signalAt: number;
  roundTimeoutAt: number;
} {
  const countdownEndsAt = now + COUNTDOWN_MS;
  const randomDelayMs = 1800 + Math.floor(Math.random() * 2700); // 1.8 – 4.5 сек
  const signalAt = countdownEndsAt + randomDelayMs;
  const roundTimeoutAt = signalAt + ROUND_TIMEOUT_MS;
  return { countdownEndsAt, signalAt, roundTimeoutAt };
}

export function isReactionDuelState(value: unknown): value is ReactionDuelState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ReactionDuelState>;
  return (
    typeof candidate.phase === 'string' &&
    typeof candidate.round === 'number' &&
    typeof candidate.totalRounds === 'number'
  );
}

/**
 * Создаёт начальное состояние игры для 1-го раунда.
 */
export function createInitialReactionState(
  players: RoomPlayer[]
): Record<string, unknown> {
  const now = getServerNow();
  const timestamps = createRoundTimestamps(now);

  const scores: Record<string, number> = {};
  players.forEach((p) => {
    scores[p.uid] = 0;
  });

  const initialState: ReactionDuelState = {
    phase: 'countdown',
    round: 1,
    totalRounds: TOTAL_ROUNDS,
    ...timestamps,
    attempts: {},
    scores,
    lastRoundPoints: {},
  };

  return initialState as unknown as Record<string, unknown>;
}

/**
 * Записывает клик или фальстарт игрока в текущий раунд.
 */
export async function submitPlayerAttempt(
  roomCode: string,
  uid: string,
  attempt: RoundAttempt
): Promise<void> {
  await set(
    ref(db, `rooms/${roomCode}/gameState/attempts/${uid}`),
    attempt
  );
}

/**
 * Подсчитывает очки за раунд и переводит игру в фазу итогов раунда (вызывает только хост).
 */
export async function finalizeRound(
  roomCode: string,
  state: ReactionDuelState,
  players: RoomPlayer[]
): Promise<void> {
  const existingAttempts = state.attempts ?? {};
  const finalAttempts: Record<string, RoundAttempt> = { ...existingAttempts };
  const now = getServerNow();

  // Для тех, кто не успел нажать за 5 секунд, фиксируем таймаут
  players.forEach((player) => {
    if (!finalAttempts[player.uid]) {
      finalAttempts[player.uid] = {
        uid: player.uid,
        status: 'timeout',
        reactionMs: null,
        submittedAt: now,
      };
    }
  });

  // Сортируем успешные попадания по скорости (мс)
  const hits = Object.values(finalAttempts)
    .filter((a): a is RoundAttempt & { reactionMs: number } => {
      return a.status === 'hit' && typeof a.reactionMs === 'number';
    })
    .sort((a, b) => a.reactionMs - b.reactionMs);

  const placementPoints = [100, 75, 55, 40, 30, 25, 20, 15];
  const lastRoundPoints: Record<string, number> = {};
  const nextScores: Record<string, number> = { ...(state.scores ?? {}) };

  players.forEach((player) => {
    if (typeof nextScores[player.uid] !== 'number') {
      nextScores[player.uid] = 0;
    }
    lastRoundPoints[player.uid] = 0;
  });

  hits.forEach((attempt, rankIndex) => {
    const base = placementPoints[rankIndex] ?? 15;
    // Небольшой бонус за молниеносную реакцию (< 450 мс)
    const speedBonus = Math.max(
      0,
      Math.min(25, Math.round((450 - attempt.reactionMs) / 10))
    );
    const earned = base + speedBonus;
    lastRoundPoints[attempt.uid] = earned;
    nextScores[attempt.uid] = (nextScores[attempt.uid] ?? 0) + earned;
  });

  await update(ref(db, `rooms/${roomCode}/gameState`), {
    phase: 'round_results',
    attempts: finalAttempts,
    scores: nextScores,
    lastRoundPoints,
  });
}

/**
 * Переход к следующему раунду или на финальный пьедестал (вызывает хост).
 */
export async function advanceReactionGame(
  roomCode: string,
  state: ReactionDuelState
): Promise<void> {
  if (state.round >= state.totalRounds) {
    await update(ref(db, `rooms/${roomCode}/gameState`), {
      phase: 'podium',
    });
    return;
  }

  const now = getServerNow();
  const timestamps = createRoundTimestamps(now);

  await update(ref(db, `rooms/${roomCode}/gameState`), {
    phase: 'countdown',
    round: state.round + 1,
    ...timestamps,
    attempts: null,
    lastRoundPoints: null,
  });
}

/**
 * Перезапуск матча на 3 новых раунда прямо с пьедестала (вызывает хост).
 */
export async function restartReactionGame(
  roomCode: string,
  players: RoomPlayer[]
): Promise<void> {
  const nextState = createInitialReactionState(players);
  await set(ref(db, `rooms/${roomCode}/gameState`), nextState);
}