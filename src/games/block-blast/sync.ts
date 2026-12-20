import { ref, runTransaction, set, update } from 'firebase/database';
import { db, getServerNow } from '../../lib/firebase';
import type { RoomPlayer } from '../../types/platform';
import { createEmptyGrid, normalizeGrid } from './engine';
import {
  MAX_PENDING_GARBAGE,
  TIMER_120_MS,
  TIMER_180_MS,
  type AttackEvent,
  type AttackEventKind,
  type BlockBlastMode,
  type BlockBlastState,
  type CellCoord,
  type IncomingAttack,
  type PlayerBoardSnapshot,
} from './types';

export function resolveBlockBlastMode(rawMode?: string): BlockBlastMode {
  if (
    rawMode === 'survival' ||
    rawMode === 'timer-120' ||
    rawMode === 'timer-180' ||
    rawMode === 'attack'
  ) {
    return rawMode;
  }
  return 'survival';
}

function normalizeCoords(raw: unknown): CellCoord[] {
  if (!raw || typeof raw !== 'object') return [];
  const items = Array.isArray(raw)
    ? raw
    : Object.values(raw as Record<string, unknown>);
  const out: CellCoord[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Partial<CellCoord>;
    if (typeof c.row === 'number' && typeof c.col === 'number') {
      out.push({ row: c.row, col: c.col });
    }
  }
  return out;
}

export function normalizeBoardSnapshot(
  raw: PlayerBoardSnapshot
): PlayerBoardSnapshot {
  return {
    ...raw,
    grid: normalizeGrid(raw.grid),
    lastPlacedCells: normalizeCoords(raw.lastPlacedCells),
    lastClearedCells: normalizeCoords(raw.lastClearedCells),
    lastStoneCells: normalizeCoords(raw.lastStoneCells),
    incomingAttack: raw.incomingAttack ?? null,
    maxCombo: raw.maxCombo ?? 0,
    bestMoveScore: raw.bestMoveScore ?? 0,
    linesCleared: raw.linesCleared ?? 0,
    allClears: raw.allClears ?? 0,
    stonesCleared: raw.stonesCleared ?? 0,
    movesCount: raw.movesCount ?? 0,
    apm: raw.apm ?? 0,
    attacksSent: raw.attacksSent ?? 0,
    attacksBlocked: raw.attacksBlocked ?? 0,
    themeIndex: raw.themeIndex ?? 0,
    allClearStyleOffset: raw.allClearStyleOffset ?? 0,
    eliminatedAt: raw.eliminatedAt ?? 0,
    lastMoveScore: raw.lastMoveScore ?? 0,
    lastMoveAt: raw.lastMoveAt ?? 0,
  };
}

export function isBlockBlastState(value: unknown): value is BlockBlastState {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<BlockBlastState>;
  return (
    typeof c.mode === 'string' &&
    typeof c.phase === 'string' &&
    typeof c.startedAt === 'number' &&
    Boolean(c.boards)
  );
}

export function createInitialBlockBlastState(
  players: RoomPlayer[],
  rawMode?: string
): Record<string, unknown> {
  const mode = resolveBlockBlastMode(rawMode);
  const now = getServerNow();
  const endsAt =
    mode === 'timer-120'
      ? now + TIMER_120_MS
      : mode === 'timer-180'
        ? now + TIMER_180_MS
        : null;

  const boards: Record<string, PlayerBoardSnapshot> = {};
  for (const player of players) {
    boards[player.uid] = {
      uid: player.uid,
      name: player.name,
      avatar: player.avatar,
      score: 0,
      combo: 0,
      maxCombo: 0,
      bestMoveScore: 0,
      linesCleared: 0,
      allClears: 0,
      stonesCleared: 0,
      movesCount: 0,
      apm: 0,
      attacksSent: 0,
      attacksBlocked: 0,
      themeIndex: 0,
      allClearStyleOffset: 0,
      eliminated: false,
      eliminatedAt: 0,
      grid: createEmptyGrid(),
      lastPlacedCells: [],
      lastClearedCells: [],
      lastStoneCells: [],
      lastMoveScore: 0,
      lastMoveAt: 0,
      incomingAttack: null,
      updatedAt: now,
    };
  }

  const state: BlockBlastState = {
    mode,
    phase: 'playing',
    startedAt: now,
    endsAt,
    winnerUid: null,
    winReason: null,
    boards,
    lastAttackEvent: null,
  };

  return state as unknown as Record<string, unknown>;
}

/**
 * Обновляет доску игрока БЕЗ поля incomingAttack — чтобы обычный ход никогда
 * не перезаписал свежую атаку, прилетевшую от соперника в ту же миллисекунду.
 */
export async function pushBoardSnapshot(
  roomCode: string,
  uid: string,
  patch: Omit<Partial<PlayerBoardSnapshot>, 'incomingAttack'>
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState/boards/${uid}`), {
    ...patch,
    updatedAt: getServerNow(),
  });
}

export async function markPlayerEliminated(
  roomCode: string,
  uid: string,
  finalPatch: Omit<Partial<PlayerBoardSnapshot>, 'incomingAttack'>
): Promise<void> {
  const now = getServerNow();
  await update(ref(db, `rooms/${roomCode}/gameState/boards/${uid}`), {
    ...finalPatch,
    eliminated: true,
    eliminatedAt: now,
    incomingAttack: null,
    updatedAt: now,
  });
}

/**
 * Атомарно закрывает ровно ту входящую атаку, которую игрок только что обработал.
 * Если за время хода успела прилететь ещё одна атака, её остаток сохраняется.
 */
export async function resolveIncomingAttackTransaction(
  roomCode: string,
  uid: string,
  handledAttackId: string,
  handledCount: number
): Promise<IncomingAttack | null> {
  const atkRef = ref(
    db,
    `rooms/${roomCode}/gameState/boards/${uid}/incomingAttack`
  );

  const result = await runTransaction(
    atkRef,
    (current: IncomingAttack | null) => {
      if (!current) return null;
      if (current.id === handledAttackId) {
        return null;
      }
      // Параллельно прилетела и склеилась ещё одна атака: вычитаем только обработанную часть
      const leftover = current.count - handledCount;
      if (leftover <= 0) return null;
      return {
        ...current,
        count: leftover,
        turnsLeft: 1,
      };
    }
  );

  if (!result.snapshot.exists()) return null;
  return result.snapshot.val() as IncomingAttack | null;
}

/**
 * Атомарно отправляет каменную атаку живому сопернику (суммируется до MAX_PENDING_GARBAGE).
 */
export async function sendGarbageAttack(
  roomCode: string,
  targetUid: string,
  fromUid: string,
  fromName: string,
  targetName: string,
  count: number,
  eventKind: AttackEventKind = 'sent'
): Promise<AttackEvent | null> {
  const safeCount = Math.max(1, Math.min(3, Math.round(count)));
  const now = getServerNow();
  const boardRef = ref(db, `rooms/${roomCode}/gameState/boards/${targetUid}`);
  const attackId = `atk_${now}_${Math.floor(Math.random() * 999)}`;

  const result = await runTransaction(
    boardRef,
    (current: PlayerBoardSnapshot | null) => {
      if (!current || current.eliminated) return;
      const prev = current.incomingAttack;
      const mergedCount = Math.min(
        MAX_PENDING_GARBAGE,
        (prev?.count ?? 0) + safeCount
      );
      const nextIncoming: IncomingAttack = {
        id: attackId,
        fromUid,
        fromName,
        count: mergedCount,
        turnsLeft: 1,
        createdAt: now,
      };
      return {
        ...current,
        incomingAttack: nextIncoming,
        updatedAt: now,
      };
    }
  );

  if (!result.committed) return null;

  const event: AttackEvent = {
    id: attackId,
    kind: eventKind,
    fromUid,
    fromName,
    toUid: targetUid,
    toName: targetName,
    count: safeCount,
    timestamp: now,
  };

  await publishAttackEvent(roomCode, event);
  return event;
}

export async function publishAttackEvent(
  roomCode: string,
  event: AttackEvent
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/gameState/lastAttackEvent`), event);
}

export async function finishBlockBlastMatch(
  roomCode: string,
  winnerUid: string | null,
  winReason: 'time' | 'last_standing' | 'all_eliminated'
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/gameState`), {
    phase: 'finished',
    winnerUid,
    winReason,
  });
}

export async function restartBlockBlastGame(
  roomCode: string,
  players: RoomPlayer[],
  mode: BlockBlastMode
): Promise<void> {
  const next = createInitialBlockBlastState(players, mode);
  await set(ref(db, `rooms/${roomCode}/gameState`), next);
}