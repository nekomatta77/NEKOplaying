import type { AvatarId } from '../../types/platform';

export const BOARD_SIZE = 8;
export const EMPTY_CELL = 0;
export const STONE_CELL = 9;

export const TIMER_120_MS = 120_000;
export const TIMER_180_MS = 180_000;

export const QUEST_MIN_INTERVAL_MS = 25_000;
export const QUEST_MAX_INTERVAL_MS = 30_000;
export const MAX_PENDING_GARBAGE = 5;

export type BlockBlastMode = 'survival' | 'timer-120' | 'timer-180' | 'attack';
export type BlockBlastPhase = 'playing' | 'finished';
export type AttackTargetStrategy = 'leader' | 'random';

/** 0 = пусто, 1..8 = цветные блоки, 9 = каменный блок-мусор */
export type CellValue = number;
export type BoardGrid = CellValue[][];

export interface CellCoord {
  row: number;
  col: number;
}

export interface BlockShape {
  id: string;
  matrix: number[][];
  colorId: number;
}

export interface BoardTheme {
  id: string;
  name: string;
  minScore: number;
  bgFrom: string;
  bgTo: string;
  boardBg: string;
  cellEmpty: string;
  gridBorder: string;
  accent: string;
  glow: string;
}

export interface IncomingAttack {
  id: string;
  fromUid: string;
  fromName: string;
  count: number;
  turnsLeft: number;
  createdAt: number;
}

export type AttackEventKind = 'sent' | 'blocked' | 'reflected' | 'landed';

export interface AttackEvent {
  id: string;
  kind: AttackEventKind;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  count: number;
  timestamp: number;
}

export type MicroQuestType =
  | 'clear_lines_move'
  | 'reach_combo'
  | 'streak_no_drop'
  | 'score_burst';

export interface MicroQuest {
  id: string;
  type: MicroQuestType;
  title: string;
  target: number;
  progress: number;
  startScore: number;
  bonusPoints: number;
  startedAt: number;
  endsAt: number;
}

export interface PlayerBoardSnapshot {
  uid: string;
  name: string;
  avatar: AvatarId;
  score: number;
  combo: number;
  maxCombo: number;
  bestMoveScore: number;
  linesCleared: number;
  allClears: number;
  stonesCleared: number;
  movesCount: number;
  apm: number;
  attacksSent: number;
  attacksBlocked: number;
  themeIndex: number;
  allClearStyleOffset: number;
  eliminated: boolean;
  eliminatedAt: number;
  grid: BoardGrid;
  lastPlacedCells: CellCoord[];
  lastClearedCells: CellCoord[];
  lastStoneCells: CellCoord[];
  lastMoveScore: number;
  lastMoveAt: number;
  incomingAttack: IncomingAttack | null;
  updatedAt: number;
}

export interface BlockBlastState {
  mode: BlockBlastMode;
  phase: BlockBlastPhase;
  startedAt: number;
  endsAt: number | null;
  winnerUid: string | null;
  winReason: 'time' | 'last_standing' | 'all_eliminated' | null;
  boards: Record<string, PlayerBoardSnapshot>;
  lastAttackEvent: AttackEvent | null;
}

export interface PlacementPreview {
  valid: boolean;
  placedCells: CellCoord[];
  fullRows: number[];
  fullCols: number[];
  cellsToClear: CellCoord[];
  stoneCellsInClear: CellCoord[];
}

export interface PlacementResult {
  nextGrid: BoardGrid;
  placedCells: CellCoord[];
  clearedRows: number[];
  clearedCols: number[];
  clearedCells: CellCoord[];
  linesCleared: number;
  stoneCleared: number;
  allClear: boolean;
  moveScore: number;
  nextCombo: number;
}

export interface BlockBlastPersonalBest {
  bestScore: number;
  bestCombo: number;
  bestMoveScore: number;
  bestApm: number;
  mostLines: number;
  mostAllClears: number;
}