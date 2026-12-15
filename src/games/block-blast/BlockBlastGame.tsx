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

function GlossyBlock({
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
        className={`${sizeClass} relative overflow-hidden rounded-md sm:rounded-lg transition-transform duration-100 ${
          preview ? 'opacity-45' : 'opacity-100'
        }`}
        style={{
          background: specialStyle.background,
          borderTop: `3px solid ${specialStyle.borderTop}`,
          borderLeft: `2px solid ${specialStyle.borderLeft}`,
          borderBottom: `4px solid ${specialStyle.borderBottom}`,
          borderRight: `2px solid ${specialStyle.borderRight}`,
          boxShadow: willClear
            ? `0 0 20px ${specialStyle.glow}, inset 0 0 12px rgba(255,255,255,0.6)`
            : preview
              ? 'none'
              : `0 4px 10px -2px rgba(0,0,0,0.45), 0 0 12px -2px ${specialStyle.glow}`,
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

function MiniBoardPreview({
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
  const [activeStyleId, setActiveStyleId] = useState<string | null>(null);
  const [allClearCount, setAllClearCount] = useState(0);

  const [drag, setDrag] = useState<DragState | null>(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [boardCellSize, setBoardCellSize] = useState(42);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [banner, setBanner] = useState<FloatingBanner | null>(null);
  const [flashWave, setFlashWave] = useState<FlashWave | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const activeSeedRef = useRef<number | null>(null);
  const victoryPlayedSeedRef = useRef<number | null>(null);
  const lastCountdownTickRef = useRef<number | null>(null);

  const activeSpecialStyle = useMemo(
    () => getAllClearStyleById(activeStyleId),
    [activeStyleId]
  );

  // Надёжный расчёт времени окончания (с резервом, если endsAt отсутствует)
  const effectiveEndsAt = useMemo(() => {
    if (!gameState || isSurvival) return null;
    if (typeof gameState.endsAt === 'number' && Number.isFinite(gameState.endsAt)) {
      return gameState.endsAt;
    }
    const duration =
      typeof gameState.durationSec === 'number' ? gameState.durationSec : 180;
    return gameState.startedAt + duration * 1000;
  }, [gameState, isSurvival]);

  const isTimeExpired =
    !isSurvival && effectiveEndsAt !== null && nowTick >= effectiveEndsAt;

  // Инициализация или полное восстановление прогресса после F5
  useEffect(() => {
    if (!gameState) return;
    if (activeSeedRef.current === gameState.seed) return;

    activeSeedRef.current = gameState.seed;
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

    setDrag(null);
    setSelectedSlotIndex(null);
    setParticles([]);
    setBanner(null);
    setFlashWave(null);
  }, [gameState, room.code, currentUid]);

  // Синхронизированный тик часов
  useEffect(() => {
    if (!gameState || gameState.phase === 'finished') return;
    setNowTick(getServerNow());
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

  // Детерминированная фаза: при окончании таймера игра завершается мгновенно на каждом устройстве
  const visualPhase = useMemo(() => {
    if (!gameState) return 'countdown' as const;
    if (gameState.phase === 'finished' || isTimeExpired) return 'finished' as const;
    if (nowTick < gameState.countdownEndsAt) return 'countdown' as const;
    return 'playing' as const;
  }, [gameState, isTimeExpired, nowTick]);

  const countdownSeconds = gameState
    ? Math.max(1, Math.ceil((gameState.countdownEndsAt - nowTick) / 1000))
    : 3;

  // Звук обратного отсчёта 3-2-1-GO
  useEffect(() => {
    if (!gameState || visualPhase === 'finished') return;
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

  // Фанфары и сброс перетаскивания при завершении матча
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

  // 1. Завершение по таймеру: хост пишет в Firebase сразу, гости — резервно через 1.2с
  useEffect(() => {
    if (!gameState || gameState.phase === 'finished' || !isTimeExpired) return;
    if (isHost) {
      void finishBlockBlastGame(room.code);
      return;
    }
    const fallback = window.setTimeout(() => {
      void finishBlockBlastGame(room.code);
    }, 1200);
    return () => window.clearTimeout(fallback);
  }, [gameState, isTimeExpired, isHost, room.code]);

  // 2. Завершение по выбыванию (не зависит от nowTick — таймер не сбрасывается!)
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

      // Если игрок очистил всё поле — переключаем на новый уникальный стиль из 30 доступных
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

      // Приятный оригинальный звук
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

      // Вспышки, частицы и надписи — СТРОГО при сносе линий (linesCount > 0)
      if (resolved.linesCount > 0) {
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

  const msLeft =
    !isSurvival && effectiveEndsAt !== null
      ? Math.max(0, effectiveEndsAt - nowTick)
      : 0;
  const msElapsed = Math.max(0, nowTick - gameState.startedAt);
  const isTimeLow = !isSurvival && visualPhase === 'playing' && msLeft <= 15_000;
  const isTimeWarn =
    !isSurvival && visualPhase === 'playing' && msLeft <= 35_000 && !isTimeLow;

  const myRank =
    leaderboard.findIndex((entry) => entry.player.uid === currentUid) + 1;
  const myEntry = leaderboard.find((entry) => entry.player.uid === currentUid);

  // Порядок пьедестала для топ-3: [2-е, 1-е, 3-е]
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
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-50" />

      {/* Компактная мобильная шапка (1 строка на телефоне, расширенная на ПК) */}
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

        {/* Центральный таймер */}
        {visualPhase !== 'finished' && (
          <div
            className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 sm:px-4 sm:py-2 font-mono text-base sm:text-lg font-black transition ${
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

        {/* Кнопки управления (компактные иконки на мобильном) */}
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

      {/* ==================== ФИНАЛЬНЫЙ ПЬЕДЕСТАЛ (MOBILE-FIRST) ==================== */}
      {visualPhase === 'finished' ? (
        <main className="relative z-10 mx-auto mt-3 sm:mt-6 flex w-full max-w-3xl flex-1 flex-col px-3 sm:px-6 pb-24 sm:pb-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-white/10 bg-[#131824]/95 p-4 sm:p-7 shadow-2xl backdrop-blur-xl"
          >
            {/* Шапка итогов */}
            <div className="mb-5 flex flex-col items-center text-center">
              <div className="mb-2 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.28)]">
                <Trophy className="h-6 w-6 sm:h-8 sm:w-8" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Итоги матча
              </h2>
              <span className="mt-1 rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-xs font-bold text-slate-300">
                {getModeBadgeText(gameMode)}
              </span>
            </div>

            {/* Настоящий визуальный 3-ступенчатый пьедестал */}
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
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: isFirst ? 0.08 : isSecond ? 0.16 : 0.22 }}
                      className="flex flex-col items-center"
                    >
                      <div className="relative mb-2 flex flex-col items-center">
                        {isFirst && (
                          <Crown className="mb-1 h-5 w-5 sm:h-6 sm:w-6 text-amber-400 fill-amber-400/30 drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]" />
                        )}
                        <Avatar
                          avatarId={entry.player.avatar}
                          size={isFirst ? 'lg' : 'md'}
                          className={
                            isFirst
                              ? 'ring-2 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.35)]'
                              : isMe
                                ? 'ring-2 ring-violet-400'
                                : ''
                          }
                        />
                        <p className="mt-1.5 max-w-22 sm:max-w-32 truncate text-xs sm:text-sm font-extrabold text-white">
                          {entry.player.name}
                        </p>
                      </div>

                      {/* Ступень пьедестала */}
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

            {/* Личная карточка статистики (супер читаемая на мобильном) */}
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

            {/* Полная таблица всех участников */}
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

            {/* Кнопки на ПК (внутри карточки) */}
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

          {/* Нижняя панель кнопок под большой палец на смартфонах */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0B0E14]/95 px-3 py-3 backdrop-blur-xl sm:hidden">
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
          {/* Мобильная живая лента соперников прямо над полем (видна без скролла!) */}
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
                        : 'border-white/10 bg-[#131824]/90'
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
            {/* Панель счёта, комбо и активного All-Clear стиля */}
            <div className="mb-2.5 sm:mb-3 flex w-full max-w-105 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131824]/95 px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xl">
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
                <motion.span
                  key={score}
                  initial={{ scale: 1.15 }}
                  animate={{ scale: 1 }}
                  className="block font-mono text-2xl sm:text-3xl font-black leading-none text-white mt-0.5"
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
                      className={`h-1.5 w-5 sm:w-6 rounded-full transition-all ${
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
              className="relative w-full max-w-105 aspect-square rounded-3xl border-2 bg-[#0D1322] p-2 sm:p-2.5 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] transition-colors duration-300"
              style={{
                borderColor: activeSpecialStyle
                  ? activeSpecialStyle.boardRing
                  : 'rgba(255, 255, 255, 0.12)',
                boxShadow: activeSpecialStyle
                  ? `0 20px 60px -15px rgba(0,0,0,0.85), 0 0 28px -8px ${activeSpecialStyle.glow}`
                  : undefined,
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
                            specialStyle={activeSpecialStyle}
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
                            backgroundColor:
                              activeSpecialStyle?.borderTop ??
                              BLOCK_COLORS[flashWave.color].topLight,
                            boxShadow: `0 0 28px ${
                              activeSpecialStyle?.glow ??
                              BLOCK_COLORS[flashWave.color].glow
                            }`,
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
                            backgroundColor:
                              activeSpecialStyle?.borderTop ??
                              BLOCK_COLORS[flashWave.color].topLight,
                            boxShadow: `0 0 28px ${
                              activeSpecialStyle?.glow ??
                              BLOCK_COLORS[flashWave.color].glow
                            }`,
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
                        background:
                          activeSpecialStyle?.background ??
                          BLOCK_COLORS[p.color].fill,
                        boxShadow: `0 0 12px ${
                          activeSpecialStyle?.glow ?? BLOCK_COLORS[p.color].glow
                        }`,
                      }}
                    />
                  ))}
                </div>

                {/* Аркадные вылетающие надписи (только при сносе линий) */}
                <AnimatePresence>
                  {banner && (
                    <motion.div
                      key={banner.id}
                      initial={{ opacity: 0, scale: 0.5, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: -14 }}
                      exit={{ opacity: 0, scale: 1.12, y: -42 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-3 text-center"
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
                        <span className="mt-1 rounded-full border border-amber-300/50 bg-black/80 px-3 py-0.5 font-display text-xs sm:text-sm font-black text-amber-300 shadow-lg">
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
            <div className="mt-3 sm:mt-4 grid w-full max-w-105 grid-cols-3 gap-2 sm:gap-2.5 rounded-3xl border border-white/10 bg-[#131824]/95 p-2.5 sm:p-3 shadow-xl">
              {tray.map((slot, idx) => {
                if (!slot) {
                  return <div key={`empty-${idx}`} className="h-22 sm:h-28" />;
                }

                const isBeingDragged = drag?.slotIndex === idx;
                const isSelected = selectedSlotIndex === idx && !drag;
                const canFit = canPlaceAnywhere(board, slot.piece);
                const maxDim = Math.max(slot.piece.width, slot.piece.height);
                const previewCellPx =
                  maxDim >= 5 ? 13 : maxDim === 4 ? 16 : maxDim === 3 ? 19 : 22;

                return (
                  <button
                    key={slot.slotKey}
                    type="button"
                    onPointerDown={(e) => handleTrayPointerDown(e, idx, slot)}
                    className={`flex h-22 sm:h-28 items-center justify-center rounded-2xl border transition touch-none ${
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

          {/* Правая колонка с живыми мини-досками (видна на ПК и планшетах внизу) */}
          <aside className="lg:col-span-5 xl:col-span-5 flex flex-col">
            <div className="rounded-3xl border border-white/10 bg-[#131824]/95 p-4 sm:p-5 shadow-xl">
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
                    <motion.div
                      key={entry.player.uid}
                      layout
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-2.5 sm:p-3 transition ${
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
                  {filled && (
                    <GlossyBlock
                      color={drag.piece.color}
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