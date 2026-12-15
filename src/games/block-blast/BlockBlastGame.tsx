import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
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
  Palette,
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
import { FullscreenControl } from '../../components/ui/FullscreenControl';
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
  getAllClearStyleById,
  getSpecialOverlayStyle,
  pickNextAllClearStyle,
  type AllClearStyle,
} from './styles';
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

interface ActiveDragInfo {
  slotIndex: number;
  piece: PieceShape;
  isTouch: boolean;
}

interface GridAnchor {
  row: number;
  col: number;
}

interface CachedBoardMetrics {
  left: number;
  top: number;
  cellSize: number;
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

type ParticleCssVars = CSSProperties & {
  '--dx': string;
  '--dy': string;
  '--rot': string;
};

const TOUCH_DRAG_OFFSET_Y = 78;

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
      activeStyleId: typeof parsed.activeStyleId === 'string' ? parsed.activeStyleId : null,
      allClearCount: parsed.allClearCount ?? 0,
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

/**
 * Изолированный таймер: обновляет только свой текст раз в ~250 мс,
 * не вызывая ни одного лишнего ре-рендера игровой доски на iPhone.
 */
const MatchTimerBadge = memo(function MatchTimerBadge({
  isSurvival,
  isCountdown,
  startedAt,
  endsAt,
  durationSec,
}: {
  isSurvival: boolean;
  isCountdown: boolean;
  startedAt: number;
  endsAt: number | null;
  durationSec: number | null;
}) {
  const [now, setNow] = useState<number>(() => getServerNow());

  useEffect(() => {
    setNow(getServerNow());
    const id = window.setInterval(() => {
      setNow(getServerNow());
    }, 250);
    return () => window.clearInterval(id);
  }, [startedAt, endsAt, isCountdown]);

  const msLeft =
    !isSurvival && endsAt !== null ? Math.max(0, endsAt - now) : 0;
  const msElapsed = Math.max(0, now - startedAt);
  const isTimeLow = !isSurvival && !isCountdown && msLeft <= 15_000;
  const isTimeWarn =
    !isSurvival && !isCountdown && msLeft <= 35_000 && !isTimeLow;

  const text = isSurvival
    ? isCountdown
      ? '0:00'
      : formatTimerClock(msElapsed, false)
    : isCountdown
      ? formatTimerClock((durationSec ?? 180) * 1000, true)
      : formatTimerClock(msLeft, true);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 sm:px-4 sm:py-2 font-mono text-base sm:text-lg font-black ${
        isSurvival
          ? 'border-violet-400/35 bg-violet-500/12 text-violet-200'
          : isTimeLow
            ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
            : isTimeWarn
              ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
              : 'border-white/10 bg-[#131824] text-white'
      }`}
    >
      {isSurvival ? (
        <InfinityIcon className="h-4 w-4 text-violet-300" />
      ) : (
        <Clock className="h-4 w-4" />
      )}
      <span>{text}</span>
    </div>
  );
});

/**
 * Изолированный оверлей обратного отсчёта 3-2-1 перед началом матча.
 */
const CountdownOverlay = memo(function CountdownOverlay({
  countdownEndsAt,
  onFinished,
}: {
  countdownEndsAt: number;
  onFinished: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(1, Math.ceil((countdownEndsAt - getServerNow()) / 1000))
  );
  const lastSoundSecRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    lastSoundSecRef.current = null;

    const tick = () => {
      const rem = countdownEndsAt - getServerNow();
      if (rem <= 0) {
        if (!finishedRef.current) {
          finishedRef.current = true;
          playCountdownTick(true);
          onFinished();
        }
        return;
      }
      const sec = Math.max(1, Math.ceil(rem / 1000));
      setSecondsLeft(sec);
      if (lastSoundSecRef.current !== sec) {
        lastSoundSecRef.current = sec;
        playCountdownTick(false);
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [countdownEndsAt, onFinished]);

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-[#0B0E14]/90">
      <div className="font-display text-8xl font-black text-white">
        {secondsLeft}
      </div>
    </div>
  );
});

/**
 * Оптимизированный глянцевый блок без тяжёлого размытия теней на 64 клетках (стабильные 60/120 FPS на iOS).
 */
const GlossyBlock = memo(function GlossyBlock({
  color,
  specialStyle,
  preview = false,
  willClear = false,
  sizeClass = 'w-full h-full',
}: {
  color: BlockColorId;
  specialStyle?: AllClearStyle | null;
  preview?: boolean;
  willClear?: boolean;
  sizeClass?: string;
}) {
  if (specialStyle) {
    const overlayStyle = getSpecialOverlayStyle(specialStyle.overlay);
    return (
      <div
        className={`${sizeClass} relative overflow-hidden rounded-md sm:rounded-lg ${
          preview ? 'opacity-45' : 'opacity-100'
        }`}
        style={{
          background: specialStyle.background,
          borderTop: `3px solid ${specialStyle.borderTop}`,
          borderLeft: `2px solid ${specialStyle.borderLeft}`,
          borderBottom: `4px solid ${specialStyle.borderBottom}`,
          borderRight: `2px solid ${specialStyle.borderRight}`,
          boxShadow: willClear
            ? `0 0 14px ${specialStyle.glow}, inset 0 0 8px rgba(255,255,255,0.5)`
            : undefined,
        }}
      >
        {overlayStyle && (
          <div
            className="pointer-events-none absolute inset-0"
            style={overlayStyle}
          />
        )}
        <div
          className="pointer-events-none absolute inset-x-1 top-1 h-[24%] rounded-xs bg-white"
          style={{ opacity: specialStyle.shineOpacity ?? 0.3 }}
        />
      </div>
    );
  }

  const theme = BLOCK_COLORS[color];
  return (
    <div
      className={`${sizeClass} relative rounded-md sm:rounded-lg ${
        preview ? 'opacity-45' : 'opacity-100'
      }`}
      style={{
        backgroundColor: theme.fill,
        borderTop: `3px solid ${theme.topLight}`,
        borderLeft: `2px solid ${theme.topLight}`,
        borderBottom: `4px solid ${theme.bottomDark}`,
        borderRight: `2px solid ${theme.bottomDark}`,
        boxShadow: willClear
          ? `0 0 14px ${theme.glow}, inset 0 0 8px rgba(255,255,255,0.5)`
          : undefined,
      }}
    >
      <div className="pointer-events-none absolute inset-x-1 top-1 h-[26%] rounded-xs bg-white/30" />
    </div>
  );
});

const MiniBoardPreview = memo(function MiniBoardPreview({
  compact,
  accentHex,
}: {
  compact?: string;
  accentHex?: string;
}) {
  const grid = useMemo(() => decodeBoard(compact), [compact]);
  return (
    <div className="grid grid-cols-8 gap-px rounded-lg border border-white/10 bg-[#070A10] p-1 w-12 h-12 sm:w-14 sm:h-14 shrink-0">
      {grid.map((row, r) =>
        row.map((cell, c) => (
          <div
            key={`${r}-${c}`}
            className="rounded-[1.5px]"
            style={{
              backgroundColor: cell
                ? accentHex ?? BLOCK_COLORS[cell].miniHex
                : '#141B2B',
            }}
          />
        ))
      )}
    </div>
  );
});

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

  const [muted, setMuted] = useState<boolean>(() => isBlockBlastMuted());
  const [hostActionBusy, setHostActionBusy] = useState(false);

  const [countdownDone, setCountdownDone] = useState<boolean>(() =>
    gameState ? getServerNow() >= gameState.countdownEndsAt : false
  );
  const [timerExpired, setTimerExpired] = useState<boolean>(false);

  const [board, setBoard] = useState<BoardGrid>(() => createEmptyBoard());
  const [trayIndex, setTrayIndex] = useState(0);
  const [tray, setTray] = useState<(TraySlot | null)[]>([null, null, null]);
  const [score, setScore] = useState(0);
  const [linesCleared, setLinesCleared] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [comboFuse, setComboFuse] = useState(0);
  const [myStatus, setMyStatus] = useState<PlayerMatchStatus>('playing');
  const [activeStyleId, setActiveStyleId] = useState<string | null>(null);
  const [allClearCount, setAllClearCount] = useState(0);

  // Лёгкое состояние перетаскивания: координаты НЕ хранятся в React state!
  const [activeDrag, setActiveDrag] = useState<ActiveDragInfo | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<GridAnchor | null>(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [boardCellSize, setBoardCellSize] = useState(42);

  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [banner, setBanner] = useState<FloatingBanner | null>(null);
  const [flashWave, setFlashWave] = useState<FlashWave | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const boardMetricsRef = useRef<CachedBoardMetrics | null>(null);
  const dragOverlayRef = useRef<HTMLDivElement | null>(null);
  const dragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverAnchorRef = useRef<GridAnchor | null>(null);

  const activeSeedRef = useRef<number | null>(null);
  const victoryPlayedSeedRef = useRef<number | null>(null);

  const activeSpecialStyle = useMemo(
    () => getAllClearStyleById(activeStyleId),
    [activeStyleId]
  );

  // Кэш проверки вместимости каждой фигуры (вместо пересчёта на каждом рендере)
  const canFitSlots = useMemo(
    () => tray.map((slot) => (slot ? canPlaceAnywhere(board, slot.piece) : false)),
    [board, tray]
  );

  const effectiveEndsAt = useMemo(() => {
    if (!gameState || isSurvival) return null;
    if (typeof gameState.endsAt === 'number' && Number.isFinite(gameState.endsAt)) {
      return gameState.endsAt;
    }
    const duration =
      typeof gameState.durationSec === 'number' ? gameState.durationSec : 180;
    return gameState.startedAt + duration * 1000;
  }, [gameState, isSurvival]);

  const visualPhase = useMemo(() => {
    if (!gameState) return 'countdown' as const;
    if (gameState.phase === 'finished' || timerExpired) return 'finished' as const;
    if (!countdownDone && getServerNow() < gameState.countdownEndsAt) {
      return 'countdown' as const;
    }
    return 'playing' as const;
  }, [gameState, timerExpired, countdownDone]);

  const handleCountdownFinished = useCallback(() => {
    setCountdownDone(true);
  }, []);

  // Инициализация или восстановление прогресса при F5
  useEffect(() => {
    if (!gameState) return;
    if (activeSeedRef.current === gameState.seed) return;

    activeSeedRef.current = gameState.seed;
    setCountdownDone(getServerNow() >= gameState.countdownEndsAt);
    setTimerExpired(false);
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
      setActiveStyleId(best.activeStyleId ?? null);
      setAllClearCount(best.allClearCount ?? 0);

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
      setActiveStyleId(null);
      setAllClearCount(0);
    }

    setActiveDrag(null);
    setHoverAnchor(null);
    hoverAnchorRef.current = null;
    setSelectedSlotIndex(null);
    setParticles([]);
    setBanner(null);
    setFlashWave(null);
  }, [gameState, room.code, currentUid]);

  // Точное завершение по таймеру без периодических ре-рендеров + защита от сворачивания Safari на iPhone
  useEffect(() => {
    if (!gameState || isSurvival || effectiveEndsAt === null) return;
    if (gameState.phase === 'finished') return;

    const triggerEnd = () => {
      setTimerExpired(true);
      if (isHost) {
        void finishBlockBlastGame(room.code);
      } else {
        window.setTimeout(() => {
          void finishBlockBlastGame(room.code);
        }, 1200);
      }
    };

    const remaining = effectiveEndsAt - getServerNow();
    if (remaining <= 0) {
      triggerEnd();
      return;
    }

    const timerId = window.setTimeout(triggerEnd, remaining + 40);

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && getServerNow() >= effectiveEndsAt) {
        triggerEnd();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gameState, isSurvival, effectiveEndsAt, isHost, room.code]);

  // Обновление кэша размеров поля при ресайзе/повороте экрана
  const refreshBoardMetrics = useCallback((): CachedBoardMetrics | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const metrics: CachedBoardMetrics = {
      left: rect.left,
      top: rect.top,
      cellSize: rect.width / BOARD_SIZE,
    };
    boardMetricsRef.current = metrics;
    setBoardCellSize(metrics.cellSize);
    return metrics;
  }, []);

  useEffect(() => {
    refreshBoardMetrics();
    window.addEventListener('resize', refreshBoardMetrics);
    return () => window.removeEventListener('resize', refreshBoardMetrics);
  }, [refreshBoardMetrics, visualPhase]);

  // Фанфары при завершении матча
  useEffect(() => {
    if (
      gameState &&
      visualPhase === 'finished' &&
      victoryPlayedSeedRef.current !== gameState.seed
    ) {
      victoryPlayedSeedRef.current = gameState.seed;
      playVictorySound();
      setActiveDrag(null);
      setHoverAnchor(null);
      hoverAnchorRef.current = null;
      setSelectedSlotIndex(null);
    }
  }, [gameState, visualPhase]);

  // Завершение по выбыванию всех игроков
  const shouldFinishByElimination = useMemo(() => {
    if (!gameState || gameState.phase === 'finished') return false;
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
    const lastSurvivorWon =
      isSurvival &&
      liveSnapshots.length >= 2 &&
      alive.length === 1 &&
      liveSnapshots
        .filter((p) => p.uid !== alive[0].uid)
        .every((p) => alive[0].score > p.score);

    return allEliminated || lastSurvivorWon;
  }, [gameState, players, currentUid, myStatus, score, isSurvival]);

  useEffect(() => {
    if (!isHost || !gameState || gameState.phase === 'finished') return;
    if (!shouldFinishByElimination) return;

    const timer = window.setTimeout(() => {
      void finishBlockBlastGame(room.code);
    }, 850);

    return () => window.clearTimeout(timer);
  }, [isHost, gameState, shouldFinishByElimination, room.code]);

  // Вычисление клетки поля по кэшированным координатам (без reflow DOM!)
  const computeGridAnchorFromCache = useCallback(
    (
      pointerX: number,
      pointerY: number,
      piece: PieceShape,
      isTouch: boolean
    ): GridAnchor | null => {
      const metrics = boardMetricsRef.current ?? refreshBoardMetrics();
      if (!metrics) return null;

      const { left, top, cellSize } = metrics;
      const effectiveY = pointerY - (isTouch ? TOUCH_DRAG_OFFSET_Y : 0);

      const originX = pointerX - (piece.width * cellSize) / 2;
      const originY = effectiveY - (piece.height * cellSize) / 2;

      const col = Math.round((originX - left) / cellSize);
      const row = Math.round((originY - top) / cellSize);

      if (canPlacePiece(board, piece, row, col)) {
        return { row, col };
      }
      return null;
    },
    [board, refreshBoardMetrics]
  );

  const commitPlacement = useCallback(
    (slotIndex: number, row: number, col: number) => {
      if (!gameState || visualPhase !== 'playing' || myStatus !== 'playing') return;
      if (!isSurvival && effectiveEndsAt !== null && getServerNow() >= effectiveEndsAt) {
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

      let nextAllClearCount = allClearCount;
      let nextStyleId = activeStyleId;
      let unlockedStyle: AllClearStyle | null = null;

      if (resolved.isAllClear) {
        nextAllClearCount = allClearCount + 1;
        unlockedStyle = pickNextAllClearStyle(gameState.seed, nextAllClearCount);
        nextStyleId = unlockedStyle.id;
      }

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
      setAllClearCount(nextAllClearCount);
      setActiveStyleId(nextStyleId);
      setSelectedSlotIndex(null);

      if (resolved.isAllClear) {
        playPlaceSound(slot.piece.cells.length);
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

      // GPU-частицы, вспышки и надписи — строго при разрушении линий
      if (resolved.linesCount > 0) {
        const burstId = Date.now();
        // Оптимизированное число осколков для iOS (1 на клетку — идеально плавно)
        const nextParticles: BurstParticle[] = resolved.clearedCells.map(
          (cell, idx) => ({
            id: `${burstId}-${idx}`,
            row: cell.row,
            col: cell.col,
            color: cell.color,
            dx: Math.round((Math.random() - 0.5) * 86),
            dy: Math.round((Math.random() - 0.65) * 90),
            rotate: Math.round((Math.random() - 0.5) * 240),
          })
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
        }, 520);

        if (resolved.callout) {
          const bannerId = Date.now();
          const accent: FloatingBanner['accent'] = resolved.isAllClear
            ? 'emerald'
            : resolved.linesCount >= 3 || resolved.nextCombo >= 4
              ? 'rose'
              : resolved.linesCount >= 2 || resolved.nextCombo >= 2
                ? 'gold'
                : 'cyan';

          const subtitle = unlockedStyle
            ? `Стиль: ${unlockedStyle.name}`
            : resolved.nextCombo >= 2
              ? `COMBO x${resolved.nextCombo}`
              : resolved.linesCount >= 2
                ? `${resolved.linesCount} ЛИНИИ!`
                : undefined;

          setBanner({
            id: bannerId,
            title: resolved.callout,
            subtitle,
            points: resolved.pointsEarned,
            accent,
          });

          window.setTimeout(() => {
            setBanner((prev) => (prev?.id === bannerId ? null : prev));
          }, unlockedStyle ? 1350 : 920);
        }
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
        activeStyleId: nextStyleId,
        allClearCount: nextAllClearCount,
        updatedAt: getServerNow(),
      };

      saveLocalBackup(room.code, gameState.seed, currentUid, snapshot);
      void syncPlayerSnapshot(room.code, currentUid, snapshot);
    },
    [
      gameState,
      visualPhase,
      myStatus,
      isSurvival,
      effectiveEndsAt,
      tray,
      board,
      combo,
      comboFuse,
      score,
      linesCleared,
      maxCombo,
      allClearCount,
      activeStyleId,
      trayIndex,
      room.code,
      currentUid,
    ]
  );

  // Прямой GPU-трекинг перетаскивания без ре-рендера React на каждый пиксель!
  useEffect(() => {
    if (!activeDrag) return;

    const applyOverlayTransform = (x: number, y: number) => {
      const el = dragOverlayRef.current;
      if (!el) return;
      const offsetY = activeDrag.isTouch ? TOUCH_DRAG_OFFSET_Y : 0;
      el.style.transform = `translate3d(${x}px, ${y - offsetY}px, 0) translate(-50%, -50%) scale(1.04)`;
    };

    // Сразу ставим на стартовую точку касания
    applyOverlayTransform(dragPosRef.current.x, dragPosRef.current.y);

    const handleMove = (e: PointerEvent) => {
      dragPosRef.current.x = e.clientX;
      dragPosRef.current.y = e.clientY;
      applyOverlayTransform(e.clientX, e.clientY);

      const nextAnchor = computeGridAnchorFromCache(
        e.clientX,
        e.clientY,
        activeDrag.piece,
        activeDrag.isTouch
      );

      const prev = hoverAnchorRef.current;
      const changed =
        prev?.row !== nextAnchor?.row || prev?.col !== nextAnchor?.col;
      if (changed) {
        hoverAnchorRef.current = nextAnchor;
        setHoverAnchor(nextAnchor);
      }
    };

    const handleUp = (e: PointerEvent) => {
      const finalAnchor = computeGridAnchorFromCache(
        e.clientX,
        e.clientY,
        activeDrag.piece,
        activeDrag.isTouch
      );
      const slotIdx = activeDrag.slotIndex;

      hoverAnchorRef.current = null;
      setHoverAnchor(null);
      setActiveDrag(null);

      if (finalAnchor) {
        commitPlacement(slotIdx, finalAnchor.row, finalAnchor.col);
      }
    };

    // Блокируем резиновый скролл iOS Safari строго на время перетаскивания блока
    const blockTouchScroll = (e: TouchEvent) => {
      e.preventDefault();
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('touchmove', blockTouchScroll, { passive: false });

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('touchmove', blockTouchScroll);
    };
  }, [activeDrag, computeGridAnchorFromCache, commitPlacement]);

  const handleTrayPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    slotIndex: number,
    slot: TraySlot
  ) => {
    if (visualPhase !== 'playing' || myStatus !== 'playing') return;
    if (!canFitSlots[slotIndex]) {
      playInvalidSound();
      return;
    }

    e.preventDefault();
    playPickupSound();

    // Кэшируем геометрию доски ровно 1 раз перед началом движения пальца
    refreshBoardMetrics();

    const isTouch = e.pointerType === 'touch';
    dragPosRef.current = { x: e.clientX, y: e.clientY };

    const initialAnchor = computeGridAnchorFromCache(
      e.clientX,
      e.clientY,
      slot.piece,
      isTouch
    );

    hoverAnchorRef.current = initialAnchor;
    setHoverAnchor(initialAnchor);
    setSelectedSlotIndex(slotIndex);
    setActiveDrag({
      slotIndex,
      piece: slot.piece,
      isTouch,
    });
  };

  const handleCellClick = (row: number, col: number) => {
    if (selectedSlotIndex === null || activeDrag) return;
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
    if (!activeDrag || !hoverAnchor) return map;
    for (const [dr, dc] of activeDrag.piece.cells) {
      map.add(`${hoverAnchor.row + dr},${hoverAnchor.col + dc}`);
    }
    return map;
  }, [activeDrag, hoverAnchor]);

  const previewClears = useMemo(() => {
    if (!activeDrag || !hoverAnchor) {
      return { rows: new Set<number>(), cols: new Set<number>() };
    }
    const { rows, cols } = getPreviewClears(
      board,
      activeDrag.piece,
      hoverAnchor.row,
      hoverAnchor.col
    );
    return {
      rows: new Set(rows),
      cols: new Set(cols),
    };
  }, [activeDrag, hoverAnchor, board]);

  const leaderboard = useMemo(() => {
    return players
      .map((player) => {
        const remote = gameState?.players?.[player.uid];
        const isMe = player.uid === currentUid;
        const styleId = isMe ? activeStyleId : (remote?.activeStyleId ?? null);
        const styleObj = getAllClearStyleById(styleId);
        return {
          player,
          score: isMe ? Math.max(score, remote?.score ?? 0) : (remote?.score ?? 0),
          linesCleared: isMe ? linesCleared : (remote?.linesCleared ?? 0),
          combo: isMe ? combo : (remote?.combo ?? 0),
          maxCombo: isMe ? maxCombo : (remote?.maxCombo ?? 0),
          status: isMe ? myStatus : (remote?.status ?? 'playing'),
          boardCompact: isMe ? encodeBoard(board) : remote?.boardCompact,
          styleBadgeColor: styleObj?.badgeColor,
          styleName: styleObj?.name,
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
    activeStyleId,
  ]);

  if (!gameState) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-arcade-glow text-slate-300">
        Загрузка Block Blast...
      </div>
    );
  }

  const myRank =
    leaderboard.findIndex((entry) => entry.player.uid === currentUid) + 1;
  const myEntry = leaderboard.find((entry) => entry.player.uid === currentUid);

  const podiumOrder =
    leaderboard.length >= 3
      ? [
          { entry: leaderboard[1], place: 2 },
          { entry: leaderboard[0], place: 1 },
          { entry: leaderboard[2], place: 3 },
        ]
      : leaderboard.length === 2
        ? [
            { entry: leaderboard[0], place: 1 },
            { entry: leaderboard[1], place: 2 },
          ]
        : leaderboard.length === 1
          ? [{ entry: leaderboard[0], place: 1 }]
          : [];

  return (
    <div className="relative flex min-h-dvh flex-col bg-arcade-glow pb-6 sm:pb-10 select-none">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-45" />

      {/* Компактная мобильная шапка */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-amber-400 to-rose-500 text-slate-950 shadow-lg">
            <LayoutGrid className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-sm sm:text-lg font-black text-white">
                Block Blast
              </h1>
              <span className="hidden sm:inline-flex rounded-lg border border-amber-400/30 bg-amber-400/12 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                {getModeBadgeText(gameMode)}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-slate-400">
              #{room.code}
            </p>
          </div>
        </div>

        {/* Изолированный таймер */}
        {visualPhase !== 'finished' && (
          <MatchTimerBadge
            isSurvival={isSurvival}
            isCountdown={visualPhase === 'countdown'}
            startedAt={gameState.startedAt}
            endsAt={effectiveEndsAt}
            durationSec={gameState.durationSec}
          />
        )}

        {/* Кнопки управления */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <FullscreenControl />

          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#131824] text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && visualPhase !== 'finished' && (
            <button
              type="button"
              onClick={() => void onReturnToLobby()}
              title="В комнату"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#1E263B] px-2.5 sm:px-3 text-xs font-bold text-slate-100 transition hover:bg-[#27314B] cursor-pointer"
            >
              <Undo2 className="h-4 w-4" />
              <span className="hidden md:inline">В комнату</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onLeaveRoom()}
            title="Выйти"
            className="flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-2.5 sm:px-3 text-xs font-bold text-white transition hover:bg-rose-500 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Выйти</span>
          </button>
        </div>
      </header>

      {/* ==================== ФИНАЛЬНЫЙ ПЬЕДЕСТАЛ ==================== */}
      {visualPhase === 'finished' ? (
        <main className="relative z-10 mx-auto mt-3 sm:mt-6 flex w-full max-w-3xl flex-1 flex-col px-3 sm:px-6 pb-24 sm:pb-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-white/10 bg-[#131824] p-4 sm:p-7 shadow-2xl"
          >
            <div className="mb-5 flex flex-col items-center text-center">
              <div className="mb-2 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-300">
                <Trophy className="h-6 w-6 sm:h-8 sm:w-8" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Итоги матча
              </h2>
              <span className="mt-1 rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-xs font-bold text-slate-300">
                {getModeBadgeText(gameMode)}
              </span>
            </div>

            {podiumOrder.length > 0 && (
              <div
                className={`mb-5 grid items-end gap-2 sm:gap-4 pt-3 ${
                  podiumOrder.length === 3
                    ? 'grid-cols-3'
                    : podiumOrder.length === 2
                      ? 'mx-auto max-w-md grid-cols-2'
                      : 'mx-auto max-w-xs grid-cols-1'
                }`}
              >
                {podiumOrder.map(({ entry, place }) => {
                  const isFirst = place === 1;
                  const isSecond = place === 2;
                  const isMe = entry.player.uid === currentUid;

                  const pedestalHeight = isFirst
                    ? 'h-24 sm:h-28'
                    : isSecond
                      ? 'h-18 sm:h-22'
                      : 'h-14 sm:h-18';

                  const pedestalColors = isFirst
                    ? 'border-amber-400/55 bg-linear-to-b from-amber-400/25 to-amber-500/5 text-amber-300'
                    : isSecond
                      ? 'border-slate-300/35 bg-linear-to-b from-slate-300/20 to-slate-400/5 text-slate-200'
                      : 'border-orange-500/40 bg-linear-to-b from-orange-500/20 to-orange-600/5 text-orange-300';

                  return (
                    <motion.div
                      key={entry.player.uid}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: isFirst ? 0.06 : isSecond ? 0.14 : 0.2 }}
                      className="flex flex-col items-center"
                    >
                      <div className="relative mb-2 flex flex-col items-center">
                        {isFirst && (
                          <Crown className="mb-1 h-5 w-5 sm:h-6 sm:w-6 text-amber-400 fill-amber-400/30" />
                        )}
                        <Avatar
                          avatarId={entry.player.avatar}
                          size={isFirst ? 'lg' : 'md'}
                          className={
                            isFirst
                              ? 'ring-2 ring-amber-400'
                              : isMe
                                ? 'ring-2 ring-violet-400'
                                : ''
                          }
                        />
                        <p className="mt-1.5 max-w-22 sm:max-w-32 truncate text-xs sm:text-sm font-extrabold text-white">
                          {entry.player.name}
                        </p>
                      </div>

                      <div
                        className={`flex w-full flex-col items-center justify-center rounded-t-2xl rounded-b-xl border px-1.5 text-center ${pedestalHeight} ${pedestalColors}`}
                      >
                        <span className="font-mono text-base sm:text-2xl font-black leading-none text-white">
                          {entry.score}
                        </span>
                        <span className="mt-1 text-[10px] sm:text-xs font-black uppercase tracking-wider opacity-85">
                          {place} место
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {myEntry && (
              <div className="mb-5 grid grid-cols-3 gap-2 rounded-2xl border border-violet-500/30 bg-violet-500/10 p-3 text-center">
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-violet-200/75">
                    Место
                  </span>
                  <span className="font-mono text-lg sm:text-xl font-black text-white">
                    #{myRank}
                  </span>
                </div>
                <div className="border-x border-white/10">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-violet-200/75">
                    Линии
                  </span>
                  <span className="font-mono text-lg sm:text-xl font-black text-cyan-300">
                    {myEntry.linesCleared}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-violet-200/75">
                    Макс. комбо
                  </span>
                  <span className="font-mono text-lg sm:text-xl font-black text-amber-300">
                    x{myEntry.maxCombo}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {leaderboard.map((entry, idx) => {
                const isMe = entry.player.uid === currentUid;
                return (
                  <div
                    key={entry.player.uid}
                    className={`flex items-center justify-between gap-2.5 rounded-2xl border p-2.5 sm:p-3 ${
                      isMe
                        ? 'border-violet-500/45 bg-violet-500/10'
                        : 'border-white/8 bg-[#0B0E14]/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 shrink-0 text-center font-mono text-xs sm:text-sm font-black ${
                          idx === 0
                            ? 'text-amber-300'
                            : idx === 1
                              ? 'text-slate-200'
                              : idx === 2
                                ? 'text-orange-300'
                                : 'text-slate-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <Avatar avatarId={entry.player.avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-white">
                            {entry.player.name}
                          </p>
                          {isMe && (
                            <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                              Вы
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-400">
                          Линий: {entry.linesCleared} · Комбо: x{entry.maxCombo}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-base sm:text-lg font-black text-white">
                        {entry.score}
                      </span>
                      <MiniBoardPreview
                        compact={entry.boardCompact}
                        accentHex={entry.styleBadgeColor}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 hidden sm:flex items-center justify-center gap-3">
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

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0B0E14]/95 px-3 py-3 sm:hidden">
            {isHost ? (
              <div className="mx-auto flex max-w-md gap-2.5">
                <ArcadeButton
                  variant="emerald"
                  size="md"
                  loading={hostActionBusy}
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={() => void handleHostRestart()}
                  className="flex-1"
                >
                  Сыграть ещё
                </ArcadeButton>
                <ArcadeButton
                  variant="violet"
                  size="md"
                  leftIcon={<Undo2 className="h-4 w-4" />}
                  onClick={() => void onReturnToLobby()}
                  className="flex-1"
                >
                  В комнату
                </ArcadeButton>
              </div>
            ) : (
              <p className="text-center text-xs font-semibold text-slate-400 py-1">
                Ждём, пока хост начнёт реванш
              </p>
            )}
          </div>
        </main>
      ) : (
        /* ==================== ИГРОВАЯ АРЕНА ==================== */
        <main className="relative z-10 mx-auto mt-2.5 sm:mt-4 grid w-full max-w-6xl flex-1 grid-cols-1 gap-4 sm:gap-6 px-3 sm:px-6 lg:grid-cols-12">
          {/* Живая строка соперников над полем на смартфонах */}
          {leaderboard.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
              {leaderboard.map((entry, idx) => {
                const isMe = entry.player.uid === currentUid;
                const isEliminated = entry.status === 'eliminated';
                return (
                  <div
                    key={entry.player.uid}
                    className={`flex shrink-0 items-center gap-2 rounded-2xl border px-2.5 py-1.5 ${
                      isMe
                        ? 'border-violet-500/50 bg-violet-500/15'
                        : 'border-white/10 bg-[#131824]'
                    }`}
                  >
                    <span className="font-mono text-xs font-black text-amber-300">
                      {idx === 0 ? '👑' : `#${idx + 1}`}
                    </span>
                    <Avatar avatarId={entry.player.avatar} size="xs" />
                    <div className="leading-tight">
                      <p className="max-w-18 truncate text-[11px] font-bold text-white">
                        {entry.player.name}
                      </p>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs font-black text-cyan-300">
                          {entry.score}
                        </span>
                        {entry.combo >= 2 && !isEliminated && (
                          <span className="font-mono text-[10px] font-black text-amber-300">
                            x{entry.combo}
                          </span>
                        )}
                        {isEliminated && (
                          <Skull className="h-3 w-3 text-rose-400" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Центральная игровая зона */}
          <section className="lg:col-span-7 xl:col-span-7 flex flex-col items-center">
            {/* Панель счёта, комбо и стиля */}
            <div className="mb-2.5 sm:mb-3 flex w-full max-w-105 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131824] px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-lg">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Счёт
                  </span>
                  {activeSpecialStyle && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold"
                      style={{ color: activeSpecialStyle.badgeColor }}
                    >
                      <Palette className="h-2.5 w-2.5" />
                      {activeSpecialStyle.name}
                    </span>
                  )}
                </div>
                <span className="block font-mono text-2xl sm:text-3xl font-black leading-none text-white mt-0.5">
                  {score}
                </span>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Flame
                    className={`h-4 w-4 ${
                      combo >= 2
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                  <span
                    className={`font-display text-xs sm:text-sm font-black tracking-wide ${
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
                      className={`h-1.5 w-5 sm:w-6 rounded-full ${
                        idx < comboFuse
                          ? 'bg-linear-to-r from-amber-400 to-rose-500'
                          : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Доска 8×8 */}
            <div
              key={shakeKey}
              className={`relative w-full max-w-105 aspect-square rounded-3xl border-2 bg-[#0D1322] p-2 sm:p-2.5 shadow-2xl ${
                shakeKey > 0 ? 'bb-board-shake' : ''
              }`}
              style={{
                borderColor: activeSpecialStyle
                  ? activeSpecialStyle.boardRing
                  : 'rgba(255, 255, 255, 0.12)',
              }}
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
                      ? activeDrag?.piece.color ?? null
                      : cellColor;

                    return (
                      <div
                        key={key}
                        onClick={() => handleCellClick(r, c)}
                        className={`bb-cell relative rounded-md sm:rounded-lg ${
                          willClear
                            ? 'bg-amber-400/20 ring-1 ring-amber-300/60'
                            : 'bg-[#171F34]'
                        }`}
                      >
                        {displayColor && (
                          <GlossyBlock
                            color={
                              willClear && activeDrag && !isGhost
                                ? activeDrag.piece.color
                                : displayColor
                            }
                            specialStyle={activeSpecialStyle}
                            preview={isGhost}
                            willClear={willClear}
                          />
                        )}
                      </div>
                    );
                  })
                )}

                {/* GPU-вспышка при очистке линий */}
                {flashWave && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                    {flashWave.rows.map((r) => (
                      <div
                        key={`row-${flashWave.id}-${r}`}
                        className="bb-flash-row absolute left-0 right-0 rounded-lg"
                        style={{
                          top: `${(r / BOARD_SIZE) * 100}%`,
                          height: `${100 / BOARD_SIZE}%`,
                          backgroundColor:
                            activeSpecialStyle?.borderTop ??
                            BLOCK_COLORS[flashWave.color].topLight,
                        }}
                      />
                    ))}
                    {flashWave.cols.map((c) => (
                      <div
                        key={`col-${flashWave.id}-${c}`}
                        className="bb-flash-col absolute top-0 bottom-0 rounded-lg"
                        style={{
                          left: `${(c / BOARD_SIZE) * 100}%`,
                          width: `${100 / BOARD_SIZE}%`,
                          backgroundColor:
                            activeSpecialStyle?.borderTop ??
                            BLOCK_COLORS[flashWave.color].topLight,
                        }}
                      />
                    ))}
                  </div>
                )}

                {/* GPU-частицы блоков (CSS compositor — 60/120 FPS на iOS) */}
                {particles.length > 0 && (
                  <div className="pointer-events-none absolute inset-0 overflow-visible">
                    {particles.map((p) => {
                      const style: ParticleCssVars = {
                        left: `${((p.col + 0.5) / BOARD_SIZE) * 100}%`,
                        top: `${((p.row + 0.5) / BOARD_SIZE) * 100}%`,
                        background:
                          activeSpecialStyle?.background ??
                          BLOCK_COLORS[p.color].fill,
                        '--dx': `${p.dx}px`,
                        '--dy': `${p.dy}px`,
                        '--rot': `${p.rotate}deg`,
                      };
                      return (
                        <div
                          key={p.id}
                          className="bb-particle absolute h-3.5 w-3.5 rounded-sm"
                          style={style}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Аркадные вылетающие надписи */}
                <AnimatePresence>
                  {banner && (
                    <motion.div
                      key={banner.id}
                      initial={{ opacity: 0, scale: 0.6, y: 16 }}
                      animate={{ opacity: 1, scale: 1, y: -12 }}
                      exit={{ opacity: 0, scale: 1.08, y: -34 }}
                      transition={{ duration: 0.22, ease: 'easeOut' }}
                      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-3 text-center"
                    >
                      <span
                        className={`font-display text-4xl sm:text-5xl font-black tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)] ${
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
                        <span className="mt-1 rounded-full border border-amber-300/50 bg-black/80 px-3 py-0.5 font-display text-xs sm:text-sm font-black text-amber-300">
                          {banner.subtitle}
                        </span>
                      )}

                      <span className="mt-1 font-mono text-xl font-black text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                        +{banner.points}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Изолированный оверлей отсчёта */}
                {visualPhase === 'countdown' && (
                  <CountdownOverlay
                    countdownEndsAt={gameState.countdownEndsAt}
                    onFinished={handleCountdownFinished}
                  />
                )}

                {/* Оверлей «Нет ходов» */}
                {visualPhase === 'playing' && myStatus === 'eliminated' && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl bg-[#0B0E14]/90 p-6 text-center">
                    <Skull className="mb-2 h-12 w-12 text-rose-400" />
                    <h3 className="text-2xl font-black text-white">Нет ходов</h3>
                    <p className="mt-1 font-mono text-2xl font-black text-amber-300">
                      {score}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-slate-400">
                      Ждём завершения матча
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Лоток из 3 фигур */}
            <div className="mt-3 sm:mt-4 grid w-full max-w-105 grid-cols-3 gap-2 sm:gap-2.5 rounded-3xl border border-white/10 bg-[#131824] p-2.5 sm:p-3 shadow-lg">
              {tray.map((slot, idx) => {
                if (!slot) {
                  return <div key={`empty-${idx}`} className="h-22 sm:h-28" />;
                }

                const isBeingDragged = activeDrag?.slotIndex === idx;
                const isSelected = selectedSlotIndex === idx && !activeDrag;
                const canFit = canFitSlots[idx];
                const maxDim = Math.max(slot.piece.width, slot.piece.height);
                const previewCellPx =
                  maxDim >= 5 ? 13 : maxDim === 4 ? 16 : maxDim === 3 ? 19 : 22;

                return (
                  <button
                    key={slot.slotKey}
                    type="button"
                    onPointerDown={(e) => handleTrayPointerDown(e, idx, slot)}
                    className={`flex h-22 sm:h-28 items-center justify-center rounded-2xl border touch-none ${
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
                            {filled && (
                              <GlossyBlock
                                color={slot.piece.color}
                                specialStyle={activeSpecialStyle}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Правая колонка с живыми мини-досками */}
          <aside className="lg:col-span-5 xl:col-span-5 flex flex-col">
            <div className="rounded-3xl border border-white/10 bg-[#131824] p-4 sm:p-5 shadow-lg">
              <div className="mb-3.5 flex items-center justify-between">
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
                    <div
                      key={entry.player.uid}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-2.5 sm:p-3 ${
                        isMe
                          ? 'border-violet-500/45 bg-violet-500/10'
                          : 'border-white/10 bg-[#0B0E14]/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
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

                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-mono font-black text-cyan-300">
                              {entry.score}
                            </span>

                            {entry.combo >= 2 && !isEliminated && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                                <Flame className="h-3 w-3 fill-amber-400" />x
                                {entry.combo}
                              </span>
                            )}

                            {entry.styleName && !isEliminated && (
                              <span
                                className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-bold"
                                style={{ color: entry.styleBadgeColor }}
                              >
                                {entry.styleName}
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

                      <MiniBoardPreview
                        compact={entry.boardCompact}
                        accentHex={entry.styleBadgeColor}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* Плавающая фигура на GPU-слое (двигается через ref без ре-рендеров) */}
      {activeDrag && (
        <div
          ref={dragOverlayRef}
          className="pointer-events-none fixed left-0 top-0 z-50 will-change-transform"
          style={{
            transform: `translate3d(${dragPosRef.current.x}px, ${
              dragPosRef.current.y - (activeDrag.isTouch ? TOUCH_DRAG_OFFSET_Y : 0)
            }px, 0) translate(-50%, -50%) scale(1.04)`,
          }}
        >
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${activeDrag.piece.width}, ${Math.max(26, boardCellSize - 4)}px)`,
              gridTemplateRows: `repeat(${activeDrag.piece.height}, ${Math.max(26, boardCellSize - 4)}px)`,
            }}
          >
            {Array.from({
              length: activeDrag.piece.height * activeDrag.piece.width,
            }).map((_, idx) => {
              const r = Math.floor(idx / activeDrag.piece.width);
              const c = idx % activeDrag.piece.width;
              const filled = activeDrag.piece.cells.some(
                ([pr, pc]) => pr === r && pc === c
              );
              return (
                <div key={idx}>
                  {filled && (
                    <GlossyBlock
                      color={activeDrag.piece.color}
                      specialStyle={activeSpecialStyle}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}