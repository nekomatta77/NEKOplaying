import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  Crown,
  Flame,
  Infinity as InfinityIcon,
  LayoutGrid,
  LogOut,
  RotateCcw,
  Skull,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameComponentProps } from '../../types/platform';
import { Avatar } from '../../components/Avatars';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { getServerNow } from '../../lib/firebase';
import { getSortedPlayers } from '../../services/roomService';
import {
  BLOCK_COLORS,
  canPlaceAnywhere,
  canPlacePiece,
  createEmptyBoard,
  decodeBoard,
  encodeBoard,
  encodeUsedSlots,
  generateTrayForIndex,
  getPreviewClears,
  hasAnyValidMove,
  placePieceAndResolve,
  restoreTrayFromState,
} from './engine';
import {
  isBlockBlastMuted,
  playAllClearSound,
  playClearSound,
  playCountdownTick,
  playEliminatedSound,
  playInvalidSound,
  playPickupSound,
  playPlaceSound,
  playVictorySound,
  setBlockBlastMuted,
} from './sound';
import {
  finishBlockBlastGame,
  isBlockBlastState,
  restartBlockBlastGame,
  syncPlayerSnapshot,
} from './sync';
import {
  BOARD_SIZE,
  COMBO_WINDOW_MOVES,
  type BlockBlastMode,
  type BlockColorId,
  type BoardGrid,
  type PieceShape,
  type PlayerBoardSnapshot,
  type PlayerMatchStatus,
  type TraySlot,
} from './types';

interface DragState {
  slotIndex: number;
  piece: PieceShape;
  pointerX: number;
  pointerY: number;
  isTouch: boolean;
  hoverRow: number | null;
  hoverCol: number | null;
}

interface BurstParticle {
  id: string;
  row: number;
  col: number;
  color: BlockColorId;
  dx: number;
  dy: number;
  rotate: number;
}

interface FloatingBanner {
  id: number;
  title: string;
  subtitle?: string;
  points: number;
  accent: 'gold' | 'cyan' | 'rose' | 'emerald';
}

interface FlashWave {
  id: number;
  rows: number[];
  cols: number[];
  color: BlockColorId;
}

const TOUCH_DRAG_OFFSET_Y = 76;

function getLocalBackupKey(roomCode: string, seed: number, uid: string): string {
  return `nekoplaying_bb_${roomCode}_${seed}_${uid}`;
}

function loadLocalBackup(
  roomCode: string,
  seed: number,
  uid: string
): PlayerBoardSnapshot | null {
  try {
    const raw = localStorage.getItem(getLocalBackupKey(roomCode, seed, uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerBoardSnapshot>;
    if (typeof parsed.score !== 'number' || typeof parsed.boardCompact !== 'string') {
      return null;
    }
    return {
      uid,
      score: parsed.score,
      linesCleared: parsed.linesCleared ?? 0,
      combo: parsed.combo ?? 0,
      maxCombo: parsed.maxCombo ?? 0,
      comboFuse: parsed.comboFuse ?? 0,
      trayIndex: parsed.trayIndex ?? 0,
      usedSlots: parsed.usedSlots ?? '000',
      status: parsed.status === 'eliminated' ? 'eliminated' : 'playing',
      boardCompact: parsed.boardCompact,
      updatedAt: parsed.updatedAt ?? 0,
    };
  } catch {
    return null;
  }
}

function saveLocalBackup(
  roomCode: string,
  seed: number,
  uid: string,
  snapshot: PlayerBoardSnapshot
): void {
  try {
    localStorage.setItem(
      getLocalBackupKey(roomCode, seed, uid),
      JSON.stringify(snapshot)
    );
  } catch {
    // Игнорируем ограничения storage
  }
}

function cleanupOldRoomBackups(roomCode: string, activeSeed: number): void {
  try {
    const prefix = `nekoplaying_bb_${roomCode}_`;
    const activePrefix = `nekoplaying_bb_${roomCode}_${activeSeed}_`;
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix) && !key.startsWith(activePrefix)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Игнорируем
  }
}

function formatTimerClock(msValue: number, roundUp: boolean): string {
  const totalSec = Math.max(
    0,
    roundUp ? Math.ceil(msValue / 1000) : Math.floor(msValue / 1000)
  );
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

function getModeBadgeText(mode: BlockBlastMode): string {
  if (mode === 'survival') return 'До поражения';
  if (mode === 'timer-120') return 'Блиц 2 мин';
  return 'Таймер 3 мин';
}

function GlossyBlock({
  color,
  preview = false,
  willClear = false,
  sizeClass = 'w-full h-full',
}: {
  color: BlockColorId;
  preview?: boolean;
  willClear?: boolean;
  sizeClass?: string;
}) {
  const theme = BLOCK_COLORS[color];
  return (
    <div
      className={`${sizeClass} relative rounded-md sm:rounded-lg transition-transform duration-100 ${
        preview ? 'opacity-45' : 'opacity-100'
      }`}
      style={{
        backgroundColor: theme.fill,
        borderTop: `3px solid ${theme.topLight}`,
        borderLeft: `2px solid ${theme.topLight}`,
        borderBottom: `4px solid ${theme.bottomDark}`,
        borderRight: `2px solid ${theme.bottomDark}`,
        boxShadow: willClear
          ? `0 0 18px ${theme.glow}, inset 0 0 12px rgba(255,255,255,0.55)`
          : preview
            ? 'none'
            : `0 4px 10px -2px rgba(0,0,0,0.45), 0 0 10px -2px ${theme.glow}`,
      }}
    >
      <div className="pointer-events-none absolute inset-x-1 top-1 h-[26%] rounded-xs bg-white/30" />
    </div>
  );
}

function MiniBoardPreview({ compact }: { compact?: string }) {
  const grid = useMemo(() => decodeBoard(compact), [compact]);
  return (
    <div className="grid grid-cols-8 gap-px rounded-lg border border-white/10 bg-[#070A10] p-1 w-14 h-14 shrink-0">
      {grid.map((row, r) =>
        row.map((cell, c) => (
          <div
            key={`${r}-${c}`}
            className="rounded-[1.5px]"
            style={{
              backgroundColor: cell ? BLOCK_COLORS[cell].miniHex : '#141B2B',
            }}
          />
        ))
      )}
    </div>
  );
}

export function BlockBlastGame({
  room,
  currentUid,
  isHost,
  onReturnToLobby,
  onLeaveRoom,
}: GameComponentProps) {
  const players = useMemo(() => getSortedPlayers(room), [room]);
  const gameState = isBlockBlastState(room.gameState) ? room.gameState : null;
  const gameMode: BlockBlastMode = gameState?.mode ?? 'timer-180';
  const isSurvival = gameMode === 'survival';

  const [nowTick, setNowTick] = useState<number>(() => getServerNow());
  const [muted, setMuted] = useState<boolean>(() => isBlockBlastMuted());
  const [hostActionBusy, setHostActionBusy] = useState(false);

  const [board, setBoard] = useState<BoardGrid>(() => createEmptyBoard());
  const [trayIndex, setTrayIndex] = useState(0);
  const [tray, setTray] = useState<(TraySlot | null)[]>([null, null, null]);
  const [score, setScore] = useState(0);
  const [linesCleared, setLinesCleared] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [comboFuse, setComboFuse] = useState(0);
  const [myStatus, setMyStatus] = useState<PlayerMatchStatus>('playing');

  const [drag, setDrag] = useState<DragState | null>(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [boardCellSize, setBoardCellSize] = useState(44);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [banner, setBanner] = useState<FloatingBanner | null>(null);
  const [flashWave, setFlashWave] = useState<FlashWave | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const activeSeedRef = useRef<number | null>(null);
  const finishInFlightRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const victoryPlayedSeedRef = useRef<number | null>(null);
  const lastCountdownTickRef = useRef<number | null>(null);

  // Инициализация или полное восстановление прогресса после F5 / перезахода
  useEffect(() => {
    if (!gameState) return;
    if (activeSeedRef.current === gameState.seed) return;

    activeSeedRef.current = gameState.seed;
    finishInFlightRef.current = null;
    lastCountdownTickRef.current = null;

    cleanupOldRoomBackups(room.code, gameState.seed);

    const remote = gameState.players?.[currentUid] ?? null;
    const local = loadLocalBackup(room.code, gameState.seed, currentUid);

    let best: PlayerBoardSnapshot | null = remote;
    if (local) {
      if (
        !remote ||
        local.score > remote.score ||
        local.updatedAt > remote.updatedAt
      ) {
        best = local;
      }
    }

    if (
      best &&
      (best.score > 0 ||
        (best.trayIndex ?? 0) > 0 ||
        (best.usedSlots && best.usedSlots !== '000') ||
        best.status === 'eliminated')
    ) {
      const restoredBoard = decodeBoard(best.boardCompact);
      const restoredTrayIndex = best.trayIndex ?? 0;
      const restoredTray = restoreTrayFromState(
        gameState.seed,
        restoredTrayIndex,
        best.usedSlots
      );

      setBoard(restoredBoard);
      setTrayIndex(restoredTrayIndex);
      setTray(restoredTray);
      setScore(best.score);
      setLinesCleared(best.linesCleared ?? 0);
      setCombo(best.combo ?? 0);
      setMaxCombo(best.maxCombo ?? 0);
      setComboFuse(best.comboFuse ?? 0);
      setMyStatus(best.status === 'eliminated' ? 'eliminated' : 'playing');

      // Если локальный бэкап свежее, сразу досинхронизируем его в Firebase
      if (local && (!remote || local.score > remote.score)) {
        void syncPlayerSnapshot(room.code, currentUid, best);
      }
    } else {
      setBoard(createEmptyBoard());
      setTrayIndex(0);
      setTray(generateTrayForIndex(gameState.seed, 0));
      setScore(0);
      setLinesCleared(0);
      setCombo(0);
      setMaxCombo(0);
      setComboFuse(0);
      setMyStatus('playing');
    }

    setDrag(null);
    setSelectedSlotIndex(null);
    setParticles([]);
    setBanner(null);
    setFlashWave(null);
  }, [gameState, room.code, currentUid]);

  // Очищаем отложенный таймер финала только при размонтировании или смене матча
  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };
  }, [gameState?.seed]);

  // Синхронизированный тик часов
  useEffect(() => {
    if (!gameState || gameState.phase === 'finished') return;
    const interval = window.setInterval(() => {
      setNowTick(getServerNow());
    }, 150);
    return () => window.clearInterval(interval);
  }, [gameState]);

  // Замер клетки поля
  useEffect(() => {
    const updateCellSize = () => {
      const el = boardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setBoardCellSize(rect.width / BOARD_SIZE);
      }
    };
    updateCellSize();
    window.addEventListener('resize', updateCellSize);
    return () => window.removeEventListener('resize', updateCellSize);
  }, [gameState?.phase]);

  const visualPhase = useMemo(() => {
    if (!gameState) return 'countdown' as const;
    if (gameState.phase === 'finished') return 'finished' as const;
    if (nowTick < gameState.countdownEndsAt) return 'countdown' as const;
    return 'playing' as const;
  }, [gameState, nowTick]);

  const countdownSeconds = gameState
    ? Math.max(1, Math.ceil((gameState.countdownEndsAt - nowTick) / 1000))
    : 3;

  // Звуковые тики обратного отсчёта 3-2-1-GO!
  useEffect(() => {
    if (!gameState || gameState.phase === 'finished') return;
    if (visualPhase === 'countdown') {
      if (lastCountdownTickRef.current !== countdownSeconds) {
        lastCountdownTickRef.current = countdownSeconds;
        playCountdownTick(false);
      }
    } else if (
      visualPhase === 'playing' &&
      lastCountdownTickRef.current !== null &&
      lastCountdownTickRef.current > 0
    ) {
      lastCountdownTickRef.current = 0;
      playCountdownTick(true);
    }
  }, [gameState, visualPhase, countdownSeconds]);

  // Фанфары при завершении матча
  useEffect(() => {
    if (
      gameState &&
      visualPhase === 'finished' &&
      victoryPlayedSeedRef.current !== gameState.seed
    ) {
      victoryPlayedSeedRef.current = gameState.seed;
      playVictorySound();
      setDrag(null);
      setSelectedSlotIndex(null);
    }
  }, [gameState, visualPhase]);

  // Гарантированное завершение матча хостом (не отменяется тиками nowTick)
  useEffect(() => {
    if (!isHost || !gameState || gameState.phase === 'finished') return;
    if (finishInFlightRef.current === gameState.seed) return;

    const timeExpired =
      !isSurvival &&
      typeof gameState.endsAt === 'number' &&
      nowTick >= gameState.endsAt;

    const remotePlayers = gameState.players ?? {};
    const liveSnapshots = players.map((p) => {
      const remote = remotePlayers[p.uid];
      const isMe = p.uid === currentUid;
      return {
        uid: p.uid,
        status: isMe ? myStatus : (remote?.status ?? 'playing'),
        score: isMe ? Math.max(score, remote?.score ?? 0) : (remote?.score ?? 0),
      };
    });

    const alive = liveSnapshots.filter((p) => p.status !== 'eliminated');
    const allEliminated = liveSnapshots.length > 0 && alive.length === 0;

    // В режиме «До поражения» с 2+ игроками: если остался 1 выживший и он уже строго лидирует по очкам — досрочная победа
    const lastSurvivorWon =
      isSurvival &&
      liveSnapshots.length >= 2 &&
      alive.length === 1 &&
      liveSnapshots
        .filter((p) => p.uid !== alive[0].uid)
        .every((p) => alive[0].score > p.score);

    if (timeExpired || allEliminated || lastSurvivorWon) {
      finishInFlightRef.current = gameState.seed;
      const targetSeed = gameState.seed;
      const delayMs = timeExpired ? 0 : 850;

      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        void finishBlockBlastGame(room.code).catch(() => {
          if (finishInFlightRef.current === targetSeed) {
            finishInFlightRef.current = null;
          }
        });
      }, delayMs);
    }
  }, [
    isHost,
    gameState,
    isSurvival,
    nowTick,
    players,
    currentUid,
    myStatus,
    score,
    room.code,
  ]);

  const computeGridAnchor = useCallback(
    (
      pointerX: number,
      pointerY: number,
      piece: PieceShape,
      isTouch: boolean
    ): { row: number | null; col: number | null } => {
      const el = boardRef.current;
      if (!el) return { row: null, col: null };

      const rect = el.getBoundingClientRect();
      const cellSize = rect.width / BOARD_SIZE;
      const effectiveY = pointerY - (isTouch ? TOUCH_DRAG_OFFSET_Y : 0);

      const originX = pointerX - (piece.width * cellSize) / 2;
      const originY = effectiveY - (piece.height * cellSize) / 2;

      const col = Math.round((originX - rect.left) / cellSize);
      const row = Math.round((originY - rect.top) / cellSize);

      if (canPlacePiece(board, piece, row, col)) {
        return { row, col };
      }
      return { row: null, col: null };
    },
    [board]
  );

  const commitPlacement = useCallback(
    (slotIndex: number, row: number, col: number) => {
      if (!gameState || visualPhase !== 'playing' || myStatus !== 'playing') return;
      if (!isSurvival && gameState.endsAt !== null && getServerNow() >= gameState.endsAt) {
        return;
      }

      const slot = tray[slotIndex];
      if (!slot) return;
      if (!canPlacePiece(board, slot.piece, row, col)) {
        playInvalidSound();
        return;
      }

      const resolved = placePieceAndResolve(
        board,
        slot.piece,
        row,
        col,
        combo,
        comboFuse
      );

      const nextScore = score + resolved.pointsEarned;
      const nextLines = linesCleared + resolved.linesCount;
      const nextMaxCombo = Math.max(maxCombo, resolved.nextCombo);

      const updatedTray = tray.map((item, idx) => (idx === slotIndex ? null : item));
      const allUsed = updatedTray.every((item) => item === null);
      const nextTrayIdx = allUsed ? trayIndex + 1 : trayIndex;
      const finalTray = allUsed
        ? generateTrayForIndex(gameState.seed, nextTrayIdx)
        : updatedTray;

      const stillHasMoves = hasAnyValidMove(resolved.nextBoard, finalTray);
      const nextStatus: PlayerMatchStatus = stillHasMoves ? 'playing' : 'eliminated';

      setBoard(resolved.nextBoard);
      setTrayIndex(nextTrayIdx);
      setTray(finalTray);
      setScore(nextScore);
      setLinesCleared(nextLines);
      setCombo(resolved.nextCombo);
      setMaxCombo(nextMaxCombo);
      setComboFuse(resolved.nextComboFuse);
      setMyStatus(nextStatus);
      setSelectedSlotIndex(null);

      // Мощный звук с учётом размера фигуры и комбо
      if (resolved.isAllClear) {
        playAllClearSound();
      } else if (resolved.linesCount > 0) {
        playPlaceSound(slot.piece.cells.length);
        playClearSound(resolved.linesCount, resolved.nextCombo);
      } else {
        playPlaceSound(slot.piece.cells.length);
      }

      if (!stillHasMoves) {
        window.setTimeout(() => playEliminatedSound(), 220);
      }

      if (resolved.clearedCells.length > 0) {
        const burstId = Date.now();
        const nextParticles: BurstParticle[] = resolved.clearedCells.flatMap(
          (cell, idx) => [
            {
              id: `${burstId}-${idx}-a`,
              row: cell.row,
              col: cell.col,
              color: cell.color,
              dx: (Math.random() - 0.5) * 90,
              dy: (Math.random() - 0.7) * 95,
              rotate: (Math.random() - 0.5) * 260,
            },
            {
              id: `${burstId}-${idx}-b`,
              row: cell.row,
              col: cell.col,
              color: cell.color,
              dx: (Math.random() - 0.5) * 70,
              dy: (Math.random() - 0.3) * 80,
              rotate: (Math.random() - 0.5) * 200,
            },
          ]
        );
        setParticles(nextParticles);
        setFlashWave({
          id: burstId,
          rows: resolved.clearedRows,
          cols: resolved.clearedCols,
          color: slot.piece.color,
        });

        if (resolved.linesCount >= 2 || resolved.nextCombo >= 2 || resolved.isAllClear) {
          setShakeKey((k) => k + 1);
        }

        window.setTimeout(() => {
          setParticles((prev) =>
            prev.filter((p) => !p.id.startsWith(`${burstId}-`))
          );
          setFlashWave((prev) => (prev?.id === burstId ? null : prev));
        }, 620);
      }

      if (resolved.callout || resolved.nextCombo >= 2) {
        const bannerId = Date.now();
        const accent: FloatingBanner['accent'] = resolved.isAllClear
          ? 'emerald'
          : resolved.linesCount >= 3 || resolved.nextCombo >= 4
            ? 'rose'
            : resolved.linesCount >= 2 || resolved.nextCombo >= 2
              ? 'gold'
              : 'cyan';

        setBanner({
          id: bannerId,
          title: resolved.callout ?? `COMBO x${resolved.nextCombo}!`,
          subtitle:
            resolved.nextCombo >= 2
              ? `COMBO x${resolved.nextCombo}`
              : resolved.linesCount >= 2
                ? `${resolved.linesCount} ЛИНИИ!`
                : undefined,
          points: resolved.pointsEarned,
          accent,
        });

        window.setTimeout(() => {
          setBanner((prev) => (prev?.id === bannerId ? null : prev));
        }, 950);
      }

      const snapshot: PlayerBoardSnapshot = {
        uid: currentUid,
        score: nextScore,
        linesCleared: nextLines,
        combo: resolved.nextCombo,
        maxCombo: nextMaxCombo,
        comboFuse: resolved.nextComboFuse,
        trayIndex: nextTrayIdx,
        usedSlots: encodeUsedSlots(finalTray),
        status: nextStatus,
        boardCompact: encodeBoard(resolved.nextBoard),
        updatedAt: getServerNow(),
      };

      // Мгновенный локальный бэкап + синхронизация в Firebase RTDB
      saveLocalBackup(room.code, gameState.seed, currentUid, snapshot);
      void syncPlayerSnapshot(room.code, currentUid, snapshot);
    },
    [
      gameState,
      visualPhase,
      myStatus,
      isSurvival,
      tray,
      board,
      combo,
      comboFuse,
      score,
      linesCleared,
      maxCombo,
      trayIndex,
      room.code,
      currentUid,
    ]
  );

  useEffect(() => {
    if (!drag) return;

    const handleMove = (e: PointerEvent) => {
      const anchor = computeGridAnchor(
        e.clientX,
        e.clientY,
        drag.piece,
        drag.isTouch
      );
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              pointerX: e.clientX,
              pointerY: e.clientY,
              hoverRow: anchor.row,
              hoverCol: anchor.col,
            }
          : null
      );
    };

    const handleUp = (e: PointerEvent) => {
      const anchor = computeGridAnchor(
        e.clientX,
        e.clientY,
        drag.piece,
        drag.isTouch
      );
      const slotIdx = drag.slotIndex;
      setDrag(null);

      if (anchor.row !== null && anchor.col !== null) {
        commitPlacement(slotIdx, anchor.row, anchor.col);
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [drag, computeGridAnchor, commitPlacement]);

  const handleTrayPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    slotIndex: number,
    slot: TraySlot
  ) => {
    if (visualPhase !== 'playing' || myStatus !== 'playing') return;
    if (!canPlaceAnywhere(board, slot.piece)) {
      playInvalidSound();
      return;
    }

    e.preventDefault();
    playPickupSound();

    const isTouch = e.pointerType === 'touch';
    const anchor = computeGridAnchor(e.clientX, e.clientY, slot.piece, isTouch);

    setSelectedSlotIndex(slotIndex);
    setDrag({
      slotIndex,
      piece: slot.piece,
      pointerX: e.clientX,
      pointerY: e.clientY,
      isTouch,
      hoverRow: anchor.row,
      hoverCol: anchor.col,
    });
  };

  const handleCellClick = (row: number, col: number) => {
    if (selectedSlotIndex === null || drag) return;
    const slot = tray[selectedSlotIndex];
    if (!slot) return;

    const anchorRow = row - Math.floor(slot.piece.height / 2);
    const anchorCol = col - Math.floor(slot.piece.width / 2);

    if (canPlacePiece(board, slot.piece, anchorRow, anchorCol)) {
      commitPlacement(selectedSlotIndex, anchorRow, anchorCol);
    } else if (canPlacePiece(board, slot.piece, row, col)) {
      commitPlacement(selectedSlotIndex, row, col);
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setBlockBlastMuted(next);
  };

  const handleHostRestart = async () => {
    if (hostActionBusy) return;
    setHostActionBusy(true);
    try {
      await restartBlockBlastGame(room.code, players, gameMode);
    } finally {
      setHostActionBusy(false);
    }
  };

  const ghostCells = useMemo(() => {
    const map = new Set<string>();
    if (!drag || drag.hoverRow === null || drag.hoverCol === null) return map;
    for (const [dr, dc] of drag.piece.cells) {
      map.add(`${drag.hoverRow + dr},${drag.hoverCol + dc}`);
    }
    return map;
  }, [drag]);

  const previewClears = useMemo(() => {
    if (!drag || drag.hoverRow === null || drag.hoverCol === null) {
      return { rows: new Set<number>(), cols: new Set<number>() };
    }
    const { rows, cols } = getPreviewClears(
      board,
      drag.piece,
      drag.hoverRow,
      drag.hoverCol
    );
    return {
      rows: new Set(rows),
      cols: new Set(cols),
    };
  }, [drag, board]);

  const leaderboard = useMemo(() => {
    return players
      .map((player) => {
        const remote = gameState?.players?.[player.uid];
        const isMe = player.uid === currentUid;
        return {
          player,
          score: isMe ? Math.max(score, remote?.score ?? 0) : (remote?.score ?? 0),
          linesCleared: isMe ? linesCleared : (remote?.linesCleared ?? 0),
          combo: isMe ? combo : (remote?.combo ?? 0),
          maxCombo: isMe ? maxCombo : (remote?.maxCombo ?? 0),
          status: isMe ? myStatus : (remote?.status ?? 'playing'),
          boardCompact: isMe ? encodeBoard(board) : remote?.boardCompact,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [
    players,
    gameState?.players,
    currentUid,
    score,
    linesCleared,
    combo,
    maxCombo,
    myStatus,
    board,
  ]);

  if (!gameState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-arcade-glow text-slate-300">
        Загрузка Block Blast...
      </div>
    );
  }

  const msLeft =
    !isSurvival && gameState.endsAt !== null
      ? Math.max(0, gameState.endsAt - nowTick)
      : 0;
  const msElapsed = Math.max(0, nowTick - gameState.startedAt);
  const isTimeLow = !isSurvival && visualPhase === 'playing' && msLeft <= 15_000;
  const isTimeWarn =
    !isSurvival && visualPhase === 'playing' && msLeft <= 35_000 && !isTimeLow;

  return (
    <div className="relative flex min-h-screen flex-col bg-arcade-glow pb-10 select-none">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-50" />

      {/* Шапка матча */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-amber-400 to-rose-500 text-slate-950 shadow-lg">
            <LayoutGrid className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-white">Block Blast</h1>
              <span className="rounded-lg border border-amber-400/30 bg-amber-400/12 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                {getModeBadgeText(gameMode)}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-400">
              Комната #{room.code}
            </p>
          </div>
        </div>

        {/* Центральный таймер или секундомер для режима «До поражения» */}
        {visualPhase !== 'finished' && (
          <div
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2 font-mono text-lg font-black transition ${
              isSurvival
                ? 'border-violet-400/35 bg-violet-500/12 text-violet-200'
                : isTimeLow
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-300 animate-pulse'
                  : isTimeWarn
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                    : 'border-white/10 bg-[#131824]/95 text-white'
            }`}
          >
            {isSurvival ? (
              <InfinityIcon className="h-4 w-4 text-violet-300" />
            ) : (
              <Clock className="h-4 w-4" />
            )}
            <span>
              {isSurvival
                ? visualPhase === 'countdown'
                  ? '0:00'
                  : formatTimerClock(msElapsed, false)
                : visualPhase === 'countdown'
                  ? formatTimerClock((gameState.durationSec ?? 180) * 1000, true)
                  : formatTimerClock(msLeft, true)}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#131824] text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && visualPhase !== 'finished' && (
            <ArcadeButton
              size="sm"
              variant="slate"
              leftIcon={<Undo2 className="h-4 w-4" />}
              onClick={() => void onReturnToLobby()}
            >
              В комнату
            </ArcadeButton>
          )}
          <ArcadeButton
            size="sm"
            variant="danger"
            leftIcon={<LogOut className="h-4 w-4" />}
            onClick={() => void onLeaveRoom()}
          >
            Выйти
          </ArcadeButton>
        </div>
      </header>

      {/* ФИНАЛЬНЫЙ ПЬЕДЕСТАЛ */}
      {visualPhase === 'finished' ? (
        <main className="relative z-10 mx-auto mt-6 w-full max-w-4xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-3xl border border-white/10 bg-[#131824]/95 p-6 sm:p-8 text-center shadow-2xl"
          >
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/15 text-amber-300">
              <Trophy className="h-9 w-9" />
            </div>
            <h2 className="text-3xl font-black text-white">Итоги матча</h2>

            <div className="mt-6 mb-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {leaderboard.slice(0, 3).map((entry, idx) => {
                const style =
                  idx === 0
                    ? 'border-amber-400/50 bg-amber-400/10 text-amber-300'
                    : idx === 1
                      ? 'border-slate-300/30 bg-slate-300/10 text-slate-200'
                      : 'border-orange-500/35 bg-orange-500/10 text-orange-300';

                return (
                  <div
                    key={entry.player.uid}
                    className={`flex flex-col items-center rounded-3xl border p-5 ${style}`}
                  >
                    <div className="mb-2 flex items-center gap-1 text-xs font-black uppercase tracking-wider">
                      {idx === 0 && <Crown className="h-4 w-4" />}
                      <span>{idx + 1} место</span>
                    </div>
                    <Avatar avatarId={entry.player.avatar} size="lg" className="mb-3" />
                    <p className="max-w-full truncate text-base font-extrabold text-white">
                      {entry.player.name}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-black">
                      {entry.score}
                    </p>
                    <div className="mt-2 flex items-center gap-3 text-xs font-semibold text-slate-300/90">
                      <span>Линий: {entry.linesCleared}</span>
                      <span>Комбо: x{entry.maxCombo}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {leaderboard.length > 3 && (
              <div className="mb-7 space-y-2 text-left">
                {leaderboard.slice(3).map((entry, idx) => (
                  <div
                    key={entry.player.uid}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0B0E14]/80 px-4 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-slate-500">
                        #{idx + 4}
                      </span>
                      <Avatar avatarId={entry.player.avatar} size="xs" />
                      <span className="text-sm font-bold text-white">
                        {entry.player.name}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-200">
                      {entry.score}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              {isHost ? (
                <>
                  <ArcadeButton
                    variant="emerald"
                    size="lg"
                    loading={hostActionBusy}
                    leftIcon={<RotateCcw className="h-5 w-5" />}
                    onClick={() => void handleHostRestart()}
                  >
                    Сыграть ещё
                  </ArcadeButton>
                  <ArcadeButton
                    variant="violet"
                    size="lg"
                    leftIcon={<Undo2 className="h-5 w-5" />}
                    onClick={() => void onReturnToLobby()}
                  >
                    В комнату
                  </ArcadeButton>
                </>
              ) : (
                <p className="text-sm font-semibold text-slate-400">
                  Ждём решение хоста
                </p>
              )}
            </div>
          </motion.div>
        </main>
      ) : (
        /* ИГРОВАЯ АРЕНА + СОПЕРНИКИ */
        <main className="relative z-10 mx-auto mt-4 grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-12">
          {/* Левая/центральная зона */}
          <section className="lg:col-span-7 xl:col-span-7 flex flex-col items-center">
            {/* Панель счёта и комбо */}
            <div className="mb-3 flex w-full max-w-105 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131824]/95 px-4 py-3 shadow-xl">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Счёт
                </span>
                <motion.span
                  key={score}
                  initial={{ scale: 1.18 }}
                  animate={{ scale: 1 }}
                  className="block font-mono text-3xl font-black leading-none text-white"
                >
                  {score}
                </motion.span>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Flame
                    className={`h-4 w-4 transition ${
                      combo >= 2
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                  <span
                    className={`font-display text-sm font-black tracking-wide ${
                      combo >= 2 ? 'text-amber-300' : 'text-slate-500'
                    }`}
                  >
                    {combo >= 2 ? `COMBO x${combo}` : `Линий: ${linesCleared}`}
                  </span>
                </div>

                <div className="flex gap-1">
                  {Array.from({ length: COMBO_WINDOW_MOVES }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 w-6 rounded-full transition-all ${
                        idx < comboFuse
                          ? 'bg-linear-to-r from-amber-400 to-rose-500 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                          : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Доска 8×8 */}
            <motion.div
              key={shakeKey}
              animate={
                shakeKey > 0
                  ? { x: [0, -5, 5, -3, 3, 0], y: [0, 3, -3, 2, 0] }
                  : undefined
              }
              transition={{ duration: 0.24 }}
              className="relative w-full max-w-105 aspect-square rounded-3xl border-2 border-white/12 bg-[#0D1322] p-2.5 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)]"
            >
              <div
                ref={boardRef}
                className="relative grid h-full w-full grid-cols-8 grid-rows-8 gap-1 sm:gap-1.5 touch-none"
              >
                {board.map((rowArr, r) =>
                  rowArr.map((cellColor, c) => {
                    const key = `${r},${c}`;
                    const isGhost = ghostCells.has(key);
                    const willClear =
                      previewClears.rows.has(r) || previewClears.cols.has(c);

                    const displayColor = isGhost
                      ? drag?.piece.color ?? null
                      : cellColor;

                    return (
                      <div
                        key={key}
                        onClick={() => handleCellClick(r, c)}
                        className={`relative rounded-md sm:rounded-lg transition-colors ${
                          willClear
                            ? 'bg-amber-400/20 ring-1 ring-amber-300/60'
                            : 'bg-[#171F34]'
                        }`}
                      >
                        {displayColor && (
                          <GlossyBlock
                            color={
                              willClear && drag && !isGhost
                                ? drag.piece.color
                                : displayColor
                            }
                            preview={isGhost}
                            willClear={willClear}
                          />
                        )}
                      </div>
                    );
                  })
                )}

                {/* Вспышка при очистке линий */}
                <AnimatePresence>
                  {flashWave && (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                      {flashWave.rows.map((r) => (
                        <motion.div
                          key={`row-${flashWave.id}-${r}`}
                          initial={{ opacity: 0.95, scaleY: 1.15 }}
                          animate={{ opacity: 0, scaleY: 0.4 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.35 }}
                          className="absolute left-0 right-0 rounded-lg"
                          style={{
                            top: `${(r / BOARD_SIZE) * 100}%`,
                            height: `${100 / BOARD_SIZE}%`,
                            backgroundColor: BLOCK_COLORS[flashWave.color].topLight,
                            boxShadow: `0 0 28px ${BLOCK_COLORS[flashWave.color].glow}`,
                          }}
                        />
                      ))}
                      {flashWave.cols.map((c) => (
                        <motion.div
                          key={`col-${flashWave.id}-${c}`}
                          initial={{ opacity: 0.95, scaleX: 1.15 }}
                          animate={{ opacity: 0, scaleX: 0.4 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.35 }}
                          className="absolute top-0 bottom-0 rounded-lg"
                          style={{
                            left: `${(c / BOARD_SIZE) * 100}%`,
                            width: `${100 / BOARD_SIZE}%`,
                            backgroundColor: BLOCK_COLORS[flashWave.color].topLight,
                            boxShadow: `0 0 28px ${BLOCK_COLORS[flashWave.color].glow}`,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </AnimatePresence>

                {/* Разлетающиеся осколки блоков */}
                <div className="pointer-events-none absolute inset-0 overflow-visible">
                  {particles.map((p) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
                      animate={{
                        opacity: 0,
                        scale: 0.25,
                        x: p.dx,
                        y: p.dy,
                        rotate: p.rotate,
                      }}
                      transition={{ duration: 0.52, ease: 'easeOut' }}
                      className="absolute h-3.5 w-3.5 rounded-sm"
                      style={{
                        left: `${((p.col + 0.5) / BOARD_SIZE) * 100}%`,
                        top: `${((p.row + 0.5) / BOARD_SIZE) * 100}%`,
                        backgroundColor: BLOCK_COLORS[p.color].fill,
                        boxShadow: `0 0 12px ${BLOCK_COLORS[p.color].glow}`,
                      }}
                    />
                  ))}
                </div>

                {/* Аркадные вылетающие надписи */}
                <AnimatePresence>
                  {banner && (
                    <motion.div
                      key={banner.id}
                      initial={{ opacity: 0, scale: 0.5, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: -14 }}
                      exit={{ opacity: 0, scale: 1.12, y: -42 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center text-center"
                    >
                      <span
                        className={`font-display text-4xl sm:text-5xl font-black tracking-tight drop-shadow-[0_6px_16px_rgba(0,0,0,0.9)] ${
                          banner.accent === 'emerald'
                            ? 'bg-linear-to-b from-emerald-200 to-emerald-500 bg-clip-text text-transparent'
                            : banner.accent === 'rose'
                              ? 'bg-linear-to-b from-amber-200 via-rose-400 to-fuchsia-500 bg-clip-text text-transparent'
                              : banner.accent === 'gold'
                                ? 'bg-linear-to-b from-yellow-200 to-amber-500 bg-clip-text text-transparent'
                                : 'bg-linear-to-b from-cyan-200 to-blue-400 bg-clip-text text-transparent'
                        }`}
                      >
                        {banner.title}
                      </span>

                      {banner.subtitle && (
                        <span className="mt-0.5 rounded-full border border-amber-300/50 bg-black/75 px-3 py-0.5 font-display text-sm font-black text-amber-300 shadow-lg">
                          {banner.subtitle}
                        </span>
                      )}

                      <span className="mt-1 font-mono text-xl font-black text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]">
                        +{banner.points}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Оверлей обратного отсчёта */}
                {visualPhase === 'countdown' && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-[#0B0E14]/85 backdrop-blur-sm">
                    <motion.div
                      key={countdownSeconds}
                      initial={{ scale: 1.45, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="font-display text-8xl font-black text-white"
                    >
                      {countdownSeconds}
                    </motion.div>
                  </div>
                )}

                {/* Оверлей «Нет ходов» */}
                {visualPhase === 'playing' && myStatus === 'eliminated' && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-[#0B0E14]/85 p-6 text-center backdrop-blur-sm"
                  >
                    <Skull className="mb-2 h-12 w-12 text-rose-400" />
                    <h3 className="text-2xl font-black text-white">Нет ходов</h3>
                    <p className="mt-1 font-mono text-2xl font-black text-amber-300">
                      {score}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-slate-400">
                      Ждём завершения матча
                    </p>
                  </motion.div>
                )}
              </div>
            </motion.div>

            {/* Лоток из 3 фигур */}
            <div className="mt-4 grid w-full max-w-105 grid-cols-3 gap-2.5 rounded-3xl border border-white/10 bg-[#131824]/95 p-3 shadow-xl">
              {tray.map((slot, idx) => {
                if (!slot) {
                  return <div key={`empty-${idx}`} className="h-24 sm:h-28" />;
                }

                const isBeingDragged = drag?.slotIndex === idx;
                const isSelected = selectedSlotIndex === idx && !drag;
                const canFit = canPlaceAnywhere(board, slot.piece);
                const maxDim = Math.max(slot.piece.width, slot.piece.height);
                const previewCellPx =
                  maxDim >= 5 ? 14 : maxDim === 4 ? 17 : maxDim === 3 ? 21 : 24;

                return (
                  <button
                    key={slot.slotKey}
                    type="button"
                    onPointerDown={(e) => handleTrayPointerDown(e, idx, slot)}
                    className={`flex h-24 sm:h-28 items-center justify-center rounded-2xl border transition touch-none ${
                      isBeingDragged
                        ? 'opacity-15 border-transparent'
                        : !canFit
                          ? 'opacity-35 border-white/5 bg-[#0B0E14]/50 cursor-not-allowed'
                          : isSelected
                            ? 'border-violet-400 bg-violet-500/15 cursor-grab'
                            : 'border-white/5 bg-[#0B0E14]/65 hover:border-white/20 hover:bg-[#192238] cursor-grab active:cursor-grabbing'
                    }`}
                  >
                    <div
                      className="grid gap-0.5"
                      style={{
                        gridTemplateColumns: `repeat(${slot.piece.width}, ${previewCellPx}px)`,
                        gridTemplateRows: `repeat(${slot.piece.height}, ${previewCellPx}px)`,
                      }}
                    >
                      {Array.from({
                        length: slot.piece.height * slot.piece.width,
                      }).map((_, cellIdx) => {
                        const r = Math.floor(cellIdx / slot.piece.width);
                        const c = cellIdx % slot.piece.width;
                        const filled = slot.piece.cells.some(
                          ([pr, pc]) => pr === r && pc === c
                        );
                        return (
                          <div key={cellIdx}>
                            {filled && <GlossyBlock color={slot.piece.color} />}
                          </div>
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Правая колонка: Живой рейтинг и мини-доски */}
          <aside className="lg:col-span-5 xl:col-span-5 flex flex-col">
            <div className="rounded-3xl border border-white/10 bg-[#131824]/95 p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-white">Соперники</h2>
                <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-bold text-slate-300">
                  {leaderboard.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {leaderboard.map((entry, idx) => {
                  const isMe = entry.player.uid === currentUid;
                  const isEliminated = entry.status === 'eliminated';

                  return (
                    <motion.div
                      key={entry.player.uid}
                      layout
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                        isMe
                          ? 'border-violet-500/45 bg-violet-500/10'
                          : 'border-white/10 bg-[#0B0E14]/80'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-5 text-center font-mono text-sm font-black ${
                            idx === 0 ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {idx === 0 ? (
                            <Crown className="h-4 w-4 text-amber-400 inline" />
                          ) : (
                            `#${idx + 1}`
                          )}
                        </span>

                        <Avatar avatarId={entry.player.avatar} size="sm" />

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-white">
                              {entry.player.name}
                            </p>
                            {isMe && (
                              <span className="rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                                Вы
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 flex items-center gap-2 text-xs">
                            <span className="font-mono font-black text-cyan-300">
                              {entry.score}
                            </span>

                            {entry.combo >= 2 && !isEliminated && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                                <Flame className="h-3 w-3 fill-amber-400" />x
                                {entry.combo}
                              </span>
                            )}

                            {isEliminated && (
                              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                Нет ходов
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <MiniBoardPreview compact={entry.boardCompact} />
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* Плавающая фигура при перетаскивании */}
      {drag && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: drag.pointerX,
            top: drag.pointerY - (drag.isTouch ? TOUCH_DRAG_OFFSET_Y : 0),
            transform: 'translate(-50%, -50%) scale(1.04)',
          }}
        >
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${drag.piece.width}, ${Math.max(26, boardCellSize - 4)}px)`,
              gridTemplateRows: `repeat(${drag.piece.height}, ${Math.max(26, boardCellSize - 4)}px)`,
            }}
          >
            {Array.from({
              length: drag.piece.height * drag.piece.width,
            }).map((_, idx) => {
              const r = Math.floor(idx / drag.piece.width);
              const c = idx % drag.piece.width;
              const filled = drag.piece.cells.some(
                ([pr, pc]) => pr === r && pc === c
              );
              return (
                <div key={idx}>
                  {filled && <GlossyBlock color={drag.piece.color} />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}