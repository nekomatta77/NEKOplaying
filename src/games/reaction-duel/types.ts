export type ReactionPhase =
  | 'countdown'
  | 'waiting_signal'
  | 'signal'
  | 'round_results'
  | 'podium';

export type AttemptStatus = 'hit' | 'false_start' | 'timeout';

export interface RoundAttempt {
  uid: string;
  status: AttemptStatus;
  reactionMs: number | null;
  submittedAt: number;
}

export interface ReactionDuelState {
  phase: ReactionPhase;
  round: number;
  totalRounds: number;
  countdownEndsAt: number;
  signalAt: number;
  roundTimeoutAt: number;
  attempts?: Record<string, RoundAttempt>;
  scores?: Record<string, number>;
  lastRoundPoints?: Record<string, number>;
}

export const TOTAL_ROUNDS = 3;
export const COUNTDOWN_MS = 3000;
export const ROUND_TIMEOUT_MS = 5000;