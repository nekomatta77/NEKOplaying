export type BlockColorId =
  | 'cyan'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'blue'
  | 'orange';

export type BoardCell = BlockColorId | null;
export type BoardGrid = BoardCell[][];

export interface PieceShape {
  id: string;
  cells: readonly (readonly [number, number])[];
  width: number;
  height: number;
  color: BlockColorId;
}

export interface TraySlot {
  slotKey: string;
  piece: PieceShape;
}

export type BlockBlastMode = 'timer-180' | 'timer-120' | 'survival';
export type BlockBlastPhase = 'countdown' | 'playing' | 'finished';
export type PlayerMatchStatus = 'playing' | 'eliminated';

export interface PlayerBoardSnapshot {
  uid: string;
  score: number;
  linesCleared: number;
  combo: number;
  maxCombo: number;
  comboFuse: number;
  trayIndex: number;
  usedSlots: string;
  status: PlayerMatchStatus;
  boardCompact: string;
  activeStyleId: string | null;
  allClearCount: number;
  updatedAt: number;
}

export interface BlockBlastState {
  phase: BlockBlastPhase;
  mode: BlockBlastMode;
  seed: number;
  countdownEndsAt: number;
  startedAt: number;
  endsAt: number | null;
  durationSec: number | null;
  players?: Record<string, PlayerBoardSnapshot>;
}

export const BOARD_SIZE = 8;
export const COUNTDOWN_MS = 3000;
export const COMBO_WINDOW_MOVES = 3;