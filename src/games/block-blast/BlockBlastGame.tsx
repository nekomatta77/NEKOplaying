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
  Crosshair,
  Flag,
  Flame,
  Grid3X3,
  LogOut,
  RefreshCw,
  Shield,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameComponentProps } from '../../types/platform';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { FullscreenControl } from '../../components/ui/FullscreenControl';
import { getServerNow } from '../../lib/firebase';
import { getSortedPlayers } from '../../services/roomService';
import {
  BlockBlastResultsScreen,
  BlockCellVisual,
  MicroQuestBanner,
  QuestSuccessToast,
  SpectatorLiveBoard,
  ThemeBadge,
  coordsToKeySet,
} from './BlockBlastOverlays';
import {
  BLOCK_COLORS,
  applyPlacement,
  calculateApm,
  calculateOutgoingAttack,
  createEmptyGrid,
  createMicroQuest,
  evaluateMicroQuestProgress,
  findBestSnapPosition,
  generateRandomTray,
  getModeLabel,
  getThemeByIndex,
  getThemeIndexForScore,
  hasAnyValidMove,
  injectStoneCells,
  loadPersonalBest,
  pickAttackTargetUid,
  previewPlacementClears,
  resolveIncomingAttackDefense,
  savePersonalBest,
} from './engine';
import {
  isBlockBlastMuted,
  playAllClearSound,
  playAttackBlockedSound,
  playAttackIncomingSound,
  playAttackSentSound,
  playBlockClearSound,
  playBlockHoverTick,
  playBlockInvalidSound,
  playBlockPickupSound,
  playBlockPlaceSound,
  playGameOverSound,
  playQuestCompleteSound,
  playStoneBreakSound,
  playStoneLandedSound,
  playThemeUnlockSound,
  playVictorySound,
  setBlockBlastMuted,
} from './sound';
import {
  finishBlockBlastMatch,
  isBlockBlastState,
  markPlayerEliminated,
  normalizeBoardSnapshot,
  publishAttackEvent,
  pushBoardSnapshot,
  resolveIncomingAttackTransaction,
  restartBlockBlastGame,
  sendGarbageAttack,
} from './sync';
import {
  BOARD_SIZE,
  QUEST_MAX_INTERVAL_MS,
  QUEST_MIN_INTERVAL_MS,
  STONE_CELL,
  type AttackTargetStrategy,
  type BlockBlastPersonalBest,
  type BlockBlastState,
  type BlockShape,
  type BoardGrid,
  type CellCoord,
  type IncomingAttack,
  type MicroQuest,
  type PlacementPreview,
  type PlayerBoardSnapshot,
} from './types';

interface DragSession {
  trayIndex: number;
  shape: BlockShape;
  pointerId: number;
  isTouch: boolean;
  clientX: number;
  clientY: number;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FxPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

function randomQuestGapMs(): number {
  return (
    QUEST_MIN_INTERVAL_MS +
    Math.floor(Math.random() * (QUEST_MAX_INTERVAL_MS - QUEST_MIN_INTERVAL_MS))
  );
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function BlockBlastGame({
  room,
  currentUid,
  profile,
  isHost,
  onReturnToLobby,
  onLeaveRoom,
}: GameComponentProps) {
  const players = useMemo(() => getSortedPlayers(room), [room]);
  const gameState: BlockBlastState | null = isBlockBlastState(room.gameState)
    ? room.gameState
    : null;

  const [muted, setMuted] = useState<boolean>(() => isBlockBlastMuted());
  const [nowTick, setNowTick] = useState<number>(() => getServerNow());
  const [loadingSlow, setLoadingSlow] = useState(false);
  const [hostActionBusy, setHostActionBusy] = useState(false);
  const [finishingEarly, setFinishingEarly] = useState(false);

  // Локальное состояние доски и статистики игрока
  const [grid, setGrid] = useState<BoardGrid>(() => createEmptyGrid());
  const [tray, setTray] = useState<(BlockShape | null)[]>(() =>
    generateRandomTray(undefined, true)
  );
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [bestMoveScore, setBestMoveScore] = useState(0);
  const [linesCleared, setLinesCleared] = useState(0);
  const [allClears, setAllClears] = useState(0);
  const [stonesCleared, setStonesCleared] = useState(0);
  const [movesCount, setMovesCount] = useState(0);
  const [attacksSent, setAttacksSent] = useState(0);
  const [attacksBlocked, setAttacksBlocked] = useState(0);
  const [allClearStyleOffset, setAllClearStyleOffset] = useState(0);
  const [localEliminated, setLocalEliminated] = useState(false);

  // Стратегия цели атаки (актуально при 3+ игроках в Дуэли)
  const [attackStrategy, setAttackStrategy] =
    useState<AttackTargetStrategy>('leader');
  // Мгновенное скрытие уже отработанной атаки до прихода ответа от Firebase
  const [dismissedAttackId, setDismissedAttackId] = useState<string>('');

  // Анимации поля
  const [recentPlaced, setRecentPlaced] = useState<CellCoord[]>([]);
  const [recentCleared, setRecentCleared] = useState<CellCoord[]>([]);
  const [recentStones, setRecentStones] = useState<CellCoord[]>([]);
  const [boardShakeKey, setBoardShakeKey] = useState(0);
  const [allClearFlash, setAllClearFlash] = useState(false);

  // Перетаскивание и предпросмотр
  const [drag, setDrag] = useState<DragSession | null>(null);
  const [hoverSnap, setHoverSnap] = useState<CellCoord | null>(null);

  // Режим наблюдателя после выбывания
  const [spectateUid, setSpectateUid] = useState<string | null>(null);

  // Динамические микро-задания
  const [activeQuest, setActiveQuest] = useState<MicroQuest | null>(null);
  const [questSuccessBonus, setQuestSuccessBonus] = useState<number | null>(null);
  const nextQuestAtRef = useRef<number>(0);

  // Уведомление об атаках в режиме «Дуэль / Атака»
  const [attackBanner, setAttackBanner] = useState<{
    id: string;
    text: string;
    tone: 'danger' | 'success' | 'info';
  } | null>(null);

  // Личные рекорды
  const [personalBest, setPersonalBest] = useState<BlockBlastPersonalBest>(() =>
    loadPersonalBest(gameState?.mode ?? 'survival')
  );
  const [isNewRecord, setIsNewRecord] = useState(false);

  const boardBoxRef = useRef<HTMLDivElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<FxParticle[]>([]);
  const popupsRef = useRef<FxPopup[]>([]);

  const stateRef = useRef<BlockBlastState | null>(null);
  const normalizedBoardsRef = useRef<Record<string, PlayerBoardSnapshot>>({});
  const incomingAttackRef = useRef<IncomingAttack | null>(null);
  const handledAttackIdsRef = useRef<Set<string>>(new Set());
  const attackStrategyRef = useRef<AttackTargetStrategy>(attackStrategy);
  const prevThemeIndexRef = useRef<number>(0);

  const gridRef = useRef<BoardGrid>(grid);
  const trayRef = useRef<(BlockShape | null)[]>(tray);
  const scoreRef = useRef(score);
  const comboRef = useRef(combo);
  const maxComboRef = useRef(maxCombo);
  const bestMoveRef = useRef(bestMoveScore);
  const linesRef = useRef(linesCleared);
  const allClearsRef = useRef(allClears);
  const stonesRef = useRef(stonesCleared);
  const movesRef = useRef(movesCount);
  const attacksSentRef = useRef(attacksSent);
  const attacksBlockedRef = useRef(attacksBlocked);
  const styleOffsetRef = useRef(allClearStyleOffset);
  const eliminatedRef = useRef(localEliminated);
  const questRef = useRef<MicroQuest | null>(activeQuest);
  const dragRef = useRef<DragSession | null>(drag);
  const hoverSnapRef = useRef<CellCoord | null>(hoverSnap);

  const lastMatchStartRef = useRef<number>(0);
  const lastIncomingIdRef = useRef<string>('');
  const lastAttackEventIdRef = useRef<string>('');
  const lastFinishedSavedRef = useRef<number>(0);
  const finishRequestedRef = useRef<number>(0);

  const normalizedBoards = useMemo(() => {
    const out: Record<string, PlayerBoardSnapshot> = {};
    if (!gameState?.boards) return out;
    Object.values(gameState.boards).forEach((raw) => {
      if (!raw) return;
      out[raw.uid] = normalizeBoardSnapshot(raw);
    });
    return out;
  }, [gameState?.boards]);

  const boardsList = useMemo(
    () => Object.values(normalizedBoards),
    [normalizedBoards]
  );

  const myServerBoard = normalizedBoards[currentUid] ?? null;
  const serverIncomingAttack = myServerBoard?.incomingAttack ?? null;
  const activeIncomingAttack =
    serverIncomingAttack && serverIncomingAttack.id !== dismissedAttackId
      ? serverIncomingAttack
      : null;

  const livingBoards = useMemo(
    () => boardsList.filter((b) => !b.eliminated),
    [boardsList]
  );
  const livingRivals = useMemo(
    () => livingBoards.filter((b) => b.uid !== currentUid),
    [livingBoards, currentUid]
  );

  const topRivalScore = useMemo(() => {
    const rivals = boardsList.filter((b) => b.uid !== currentUid);
    if (rivals.length === 0) return 0;
    return Math.max(...rivals.map((r) => r.score));
  }, [boardsList, currentUid]);

  stateRef.current = gameState;
  normalizedBoardsRef.current = normalizedBoards;
  incomingAttackRef.current = serverIncomingAttack;
  attackStrategyRef.current = attackStrategy;
  gridRef.current = grid;
  trayRef.current = tray;
  scoreRef.current = score;
  comboRef.current = combo;
  maxComboRef.current = maxCombo;
  bestMoveRef.current = bestMoveScore;
  linesRef.current = linesCleared;
  allClearsRef.current = allClears;
  stonesRef.current = stonesCleared;
  movesRef.current = movesCount;
  attacksSentRef.current = attacksSent;
  attacksBlockedRef.current = attacksBlocked;
  styleOffsetRef.current = allClearStyleOffset;
  eliminatedRef.current = localEliminated;
  questRef.current = activeQuest;
  dragRef.current = drag;
  hoverSnapRef.current = hoverSnap;

  useEffect(() => {
    if (gameState) {
      setLoadingSlow(false);
      return;
    }
    const t = window.setTimeout(() => setLoadingSlow(true), 3500);
    return () => window.clearTimeout(t);
  }, [gameState]);

  // Сброс локального состояния при старте нового матча
  useEffect(() => {
    if (!gameState) return;
    if (lastMatchStartRef.current === gameState.startedAt) return;

    lastMatchStartRef.current = gameState.startedAt;
    lastIncomingIdRef.current = '';
    lastAttackEventIdRef.current = '';
    lastFinishedSavedRef.current = 0;
    finishRequestedRef.current = 0;
    handledAttackIdsRef.current = new Set();
    prevThemeIndexRef.current = 0;
    particlesRef.current = [];
    popupsRef.current = [];

    const existing = normalizedBoards[currentUid];
    const startGrid = existing ? existing.grid : createEmptyGrid();
    const startTray = generateRandomTray(startGrid, true);

    setGrid(startGrid);
    setTray(startTray);
    setScore(existing?.score ?? 0);
    setCombo(existing?.combo ?? 0);
    setMaxCombo(existing?.maxCombo ?? 0);
    setBestMoveScore(existing?.bestMoveScore ?? 0);
    setLinesCleared(existing?.linesCleared ?? 0);
    setAllClears(existing?.allClears ?? 0);
    setStonesCleared(existing?.stonesCleared ?? 0);
    setMovesCount(existing?.movesCount ?? 0);
    setAttacksSent(existing?.attacksSent ?? 0);
    setAttacksBlocked(existing?.attacksBlocked ?? 0);
    setAllClearStyleOffset(existing?.allClearStyleOffset ?? 0);
    setLocalEliminated(existing?.eliminated ?? false);
    setFinishingEarly(false);
    setDismissedAttackId('');
    setRecentPlaced([]);
    setRecentCleared([]);
    setRecentStones([]);
    setDrag(null);
    setHoverSnap(null);
    setSpectateUid(null);
    setActiveQuest(null);
    setQuestSuccessBonus(null);
    setAttackBanner(null);
    setPersonalBest(loadPersonalBest(gameState.mode));
    setIsNewRecord(false);

    const questEnabled =
      gameState.mode === 'timer-120' ||
      gameState.mode === 'timer-180' ||
      gameState.mode === 'attack';
    nextQuestAtRef.current = questEnabled
      ? gameState.startedAt + 14_000
      : 0;
  }, [gameState, normalizedBoards, currentUid]);

  // Реакция на новую входящую атаку (сонар + сброс скрытого id)
  useEffect(() => {
    if (!serverIncomingAttack) return;
    if (serverIncomingAttack.id === lastIncomingIdRef.current) return;
    lastIncomingIdRef.current = serverIncomingAttack.id;
    setDismissedAttackId('');
    if (!eliminatedRef.current) {
      playAttackIncomingSound(serverIncomingAttack.count);
    }
  }, [serverIncomingAttack]);

  // Баннер событий Дуэли / Атаки
  useEffect(() => {
    const ev = gameState?.lastAttackEvent;
    if (!ev || ev.id === lastAttackEventIdRef.current) return;
    lastAttackEventIdRef.current = ev.id;

    let text = '';
    let tone: 'danger' | 'success' | 'info' = 'info';

    if (ev.kind === 'sent') {
      text =
        ev.toUid === currentUid
          ? `${ev.fromName} атакует тебя (+${ev.count} камн.)`
          : ev.fromUid === currentUid
            ? `Атака на ${ev.toName} (+${ev.count} камн.)`
            : `${ev.fromName} атаковал ${ev.toName}`;
      tone = ev.toUid === currentUid ? 'danger' : 'info';
    } else if (ev.kind === 'reflected') {
      text =
        ev.toUid === currentUid
          ? `${ev.fromName} отразил атаку в тебя (+${ev.count})`
          : `${ev.fromName} отразил атаку (${ev.count} камн.)`;
      tone = ev.toUid === currentUid ? 'danger' : 'success';
    } else if (ev.kind === 'blocked') {
      text = `${ev.fromName} отбил атаку!`;
      tone = 'success';
    } else if (ev.kind === 'landed') {
      text = `${ev.toName} получил +${ev.count} камн.`;
      tone = ev.toUid === currentUid ? 'danger' : 'info';
    }

    setAttackBanner({ id: ev.id, text, tone });
    const timer = window.setTimeout(() => {
      setAttackBanner((prev) => (prev?.id === ev.id ? null : prev));
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [gameState?.lastAttackEvent, currentUid]);

  // Автовыбор цели для live-наблюдателя после выбывания
  useEffect(() => {
    if (!localEliminated || livingRivals.length === 0) return;
    if (spectateUid && livingRivals.some((b) => b.uid === spectateUid)) return;
    setSpectateUid(livingRivals[0].uid);
  }, [localEliminated, livingRivals, spectateUid]);

  // Тик таймера раунда + планировщик микро-заданий + завершение матча хостом
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing') return;

    const id = window.setInterval(() => {
      const now = getServerNow();
      setNowTick(now);

      const st = stateRef.current;
      if (!st || st.phase !== 'playing') return;

      const questEnabled =
        st.mode === 'timer-120' ||
        st.mode === 'timer-180' ||
        st.mode === 'attack';

      if (questEnabled && !eliminatedRef.current) {
        const curQ = questRef.current;
        if (curQ && now >= curQ.endsAt) {
          setActiveQuest(null);
          nextQuestAtRef.current = now + randomQuestGapMs();
        } else if (
          !curQ &&
          nextQuestAtRef.current > 0 &&
          now >= nextQuestAtRef.current
        ) {
          setActiveQuest(createMicroQuest(scoreRef.current, now));
        }
      }

      // Матч завершается по таймеру ИЛИ когда ходы закончились у всех участников
      if (isHost && finishRequestedRef.current !== st.startedAt) {
        const allBoards = Object.values(st.boards ?? {}).filter(Boolean);
        const aliveBoards = allBoards.filter((b) => !b.eliminated);
        const topByScore = [...allBoards].sort((a, b) => b.score - a.score)[0];

        if (st.endsAt !== null && now >= st.endsAt) {
          finishRequestedRef.current = st.startedAt;
          void finishBlockBlastMatch(
            room.code,
            topByScore?.uid ?? null,
            'time'
          );
          return;
        }

        if (allBoards.length > 0 && aliveBoards.length === 0) {
          finishRequestedRef.current = st.startedAt;
          void finishBlockBlastMatch(
            room.code,
            topByScore?.uid ?? null,
            'all_eliminated'
          );
          return;
        }
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [gameState?.startedAt, gameState?.phase, isHost, room.code]);

  // Сохранение личных рекордов и финальный звук при завершении матча
  useEffect(() => {
    if (!gameState || gameState.phase !== 'finished') return;
    if (lastFinishedSavedRef.current === gameState.startedAt) return;
    lastFinishedSavedRef.current = gameState.startedAt;

    const mine = normalizedBoards[currentUid];
    const finalScore = mine?.score ?? scoreRef.current;
    const finalApm =
      mine?.apm ??
      calculateApm(movesRef.current, gameState.startedAt, getServerNow());

    const saved = savePersonalBest(gameState.mode, {
      score: finalScore,
      maxCombo: mine?.maxCombo ?? maxComboRef.current,
      bestMoveScore: mine?.bestMoveScore ?? bestMoveRef.current,
      apm: finalApm,
      linesCleared: mine?.linesCleared ?? linesRef.current,
      allClears: mine?.allClears ?? allClearsRef.current,
    });

    setPersonalBest(saved.best);
    setIsNewRecord(saved.isNewScoreRecord);

    if (gameState.winnerUid === currentUid) {
      playVictorySound();
    } else {
      playGameOverSound();
    }
  }, [gameState, normalizedBoards, currentUid]);

  // =========================================================================
  // 60 FPS CANVAS СЛОЙ ЧАСТИЦ И ВСПЛЫВАЮЩИХ ОЧКОВ ПОВЕРХ ДОСКИ
  // =========================================================================
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing' || localEliminated) return;
    const canvas = fxCanvasRef.current;
    const box = boardBoxRef.current;
    if (!canvas || !box) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = box.clientWidth || 340;
    let h = box.clientHeight || 340;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      if (!box) return;
      const nw = box.clientWidth;
      const nh = box.clientHeight;
      if (nw <= 0 || nh <= 0) return;
      w = nw;
      h = nh;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(box);

    let rafId = 0;
    let prev = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      particlesRef.current = particlesRef.current.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.life -= dt;
        if (p.life <= 0) return false;
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(
          p.x - p.size / 2,
          p.y - p.size / 2,
          p.size,
          p.size,
          2
        );
        ctx.fill();
        return true;
      });

      ctx.globalAlpha = 1;
      popupsRef.current = popupsRef.current.filter((pop) => {
        pop.y -= 42 * dt;
        pop.life -= dt;
        if (pop.life <= 0) return false;
        const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.round(16 * pop.scale)}px Rubik, Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0B0E18';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
        return true;
      });

      ctx.restore();
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [gameState?.startedAt, gameState?.phase, localEliminated]);

  const spawnClearParticles = useCallback(
    (cells: readonly CellCoord[], prevGrid: BoardGrid, fallbackColor: string) => {
      const box = boardBoxRef.current;
      if (!box) return;
      const cellW = box.clientWidth / BOARD_SIZE;
      const cellH = box.clientHeight / BOARD_SIZE;

      for (const cell of cells) {
        const val = prevGrid[cell.row]?.[cell.col] ?? 0;
        const isStone = val === STONE_CELL;
        const pal = val > 0 ? BLOCK_COLORS[val] : null;
        const color = isStone ? '#94A3B8' : pal?.light ?? fallbackColor;
        const cx = (cell.col + 0.5) * cellW;
        const cy = (cell.row + 0.5) * cellH;
        const count = isStone ? 7 : cells.length > 16 ? 3 : 5;

        for (let i = 0; i < count; i += 1) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 65 + Math.random() * 155;
          particlesRef.current.push({
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 45,
            size: isStone ? 5 + Math.random() * 4 : 4 + Math.random() * 4.5,
            color,
            life: 0.55 + Math.random() * 0.25,
            maxLife: 0.8,
          });
        }
      }
    },
    []
  );

  const spawnAllClearFireworks = useCallback(() => {
    const box = boardBoxRef.current;
    if (!box) return;
    const w = box.clientWidth;
    const h = box.clientHeight;
    const colors = ['#FDE047', '#38BDF8', '#C084FC', '#34D399', '#FB7185'];
    for (let i = 0; i < 42; i += 1) {
      const ang = (Math.PI * 2 * i) / 42 + Math.random() * 0.2;
      const spd = 110 + Math.random() * 180;
      particlesRef.current.push({
        x: w / 2,
        y: h / 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 0.9,
        maxLife: 0.9,
      });
    }
  }, []);

  const spawnBoardPopup = useCallback(
    (cells: readonly CellCoord[], text: string, color: string, scale = 1) => {
      const box = boardBoxRef.current;
      if (!box) return;
      const cellW = box.clientWidth / BOARD_SIZE;
      const cellH = box.clientHeight / BOARD_SIZE;

      let cx = box.clientWidth / 2;
      let cy = box.clientHeight / 2;
      if (cells.length > 0) {
        const avgCol = cells.reduce((s, c) => s + c.col, 0) / cells.length;
        const avgRow = cells.reduce((s, c) => s + c.row, 0) / cells.length;
        cx = Math.max(54, Math.min(box.clientWidth - 54, (avgCol + 0.5) * cellW));
        cy = Math.max(36, Math.min(box.clientHeight - 28, (avgRow + 0.5) * cellH));
      }

      popupsRef.current.push({
        x: cx,
        y: cy,
        text,
        color,
        scale,
        life: 1.0,
        maxLife: 1.0,
      });
    },
    []
  );

  // Вычисление лучшей клетки под перетаскиваемой фигурой (со смещением для пальца)
  const computeSnapForPointer = useCallback(
    (
      clientX: number,
      clientY: number,
      shape: BlockShape,
      isTouch: boolean
    ): CellCoord | null => {
      const box = boardBoxRef.current;
      if (!box) return null;
      const rect = box.getBoundingClientRect();
      const pad = 10;
      const innerW = rect.width - pad * 2;
      const innerH = rect.height - pad * 2;
      const cellW = innerW / BOARD_SIZE;
      const cellH = innerH / BOARD_SIZE;

      const offsetY = isTouch ? 74 : 0;
      const visualX = clientX;
      const visualY = clientY - offsetY;

      const rows = shape.matrix.length;
      const cols = shape.matrix[0]?.length ?? 1;
      const relX = visualX - (rect.left + pad);
      const relY = visualY - (rect.top + pad);

      if (
        relX < -cellW * 1.4 ||
        relX > innerW + cellW * 1.4 ||
        relY < -cellH * 1.4 ||
        relY > innerH + cellH * 1.4
      ) {
        return null;
      }

      const rawCol = relX / cellW - cols / 2;
      const rawRow = relY / cellH - rows / 2;

      return findBestSnapPosition(gridRef.current, shape, rawRow, rawCol, 1);
    },
    []
  );

  // Выполнение хода постановки фигуры (стабильный колбэк на refs — не рвёт drag!)
  const commitPlacement = useCallback(
    async (trayIndex: number, shape: BlockShape, snap: CellCoord) => {
      const st = stateRef.current;
      if (!st || st.phase !== 'playing' || eliminatedRef.current) return;

      const now = getServerNow();
      const prevGrid = gridRef.current;
      const result = applyPlacement(
        prevGrid,
        shape,
        snap.row,
        snap.col,
        comboRef.current
      );
      if (result.placedCells.length === 0) {
        playBlockInvalidSound();
        return;
      }

      let finalGrid = result.nextGrid;
      let totalMoveScore = result.moveScore;
      let nextStyleOffset = styleOffsetRef.current;
      let nextAllClears = allClearsRef.current;
      let nextAttacksSent = attacksSentRef.current;
      let nextAttacksBlocked = attacksBlockedRef.current;
      let addedStoneCells: CellCoord[] = [];

      // Звуки, частицы, встряска, раскол камней и All Clear
      if (result.linesCleared > 0) {
        const pal = BLOCK_COLORS[shape.colorId];
        spawnClearParticles(result.clearedCells, prevGrid, pal?.light ?? '#38BDF8');

        if (result.stoneCleared > 0) {
          playStoneBreakSound(result.stoneCleared);
        }

        if (result.allClear) {
          nextAllClears += 1;
          nextStyleOffset = (nextStyleOffset + 1) % 8;
          playAllClearSound();
          spawnAllClearFireworks();
          setAllClearFlash(true);
          window.setTimeout(() => setAllClearFlash(false), 650);
          spawnBoardPopup(result.clearedCells, 'ALL CLEAR +320', '#FDE047', 1.3);
          setBoardShakeKey((k) => k + 1);
        } else {
          playBlockClearSound(result.linesCleared, result.nextCombo);
          spawnBoardPopup(
            result.clearedCells,
            `+${result.moveScore}`,
            '#6EE7B7',
            result.linesCleared >= 3 ? 1.25 : 1.05
          );
          if (result.nextCombo >= 2) {
            spawnBoardPopup(
              result.placedCells,
              `КОМБО x${result.nextCombo}`,
              '#FBBF24',
              1.12
            );
          }
          if (result.linesCleared >= 3) {
            setBoardShakeKey((k) => k + 1);
          }
        }
      } else {
        playBlockPlaceSound(result.placedCells.length);
        spawnBoardPopup(result.placedCells, `+${result.moveScore}`, '#E2E8F0', 0.9);
      }

      // Режим «Дуэль / Атака»: атомарная защита + объединённый залп без гонок
      let pendingAttackTask: Promise<boolean> | null = null;
      let pendingResolveTask: Promise<unknown> | null = null;

      if (st.mode === 'attack') {
        const boards = normalizedBoardsRef.current;
        const incoming = incomingAttackRef.current;
        let reflectedCount = 0;
        let reflectTargetUid: string | null = null;

        if (incoming && !handledAttackIdsRef.current.has(incoming.id)) {
          handledAttackIdsRef.current.add(incoming.id);
          setDismissedAttackId(incoming.id);

          const def = resolveIncomingAttackDefense(
            incoming,
            result.linesCleared,
            result.nextCombo,
            result.allClear
          );

          pendingResolveTask = resolveIncomingAttackTransaction(
            room.code,
            currentUid,
            incoming.id,
            incoming.count
          );

          if (def.blocked > 0) {
            nextAttacksBlocked += 1;
          }

          if (def.reflected > 0) {
            reflectedCount = def.reflected;
            reflectTargetUid = !boards[incoming.fromUid]?.eliminated
              ? incoming.fromUid
              : pickAttackTargetUid(boards, currentUid, attackStrategyRef.current);
            playAttackBlockedSound(true);
            spawnBoardPopup(
              result.placedCells,
              `ОТРАЖЕНО x${def.reflected}!`,
              '#34D399',
              1.18
            );
          } else if (def.blocked > 0 && def.landed === 0) {
            playAttackBlockedSound(false);
            spawnBoardPopup(result.placedCells, 'АТАКА ОТБИТА', '#34D399', 1.1);
            void publishAttackEvent(room.code, {
              id: `blk_${now}_${Math.floor(Math.random() * 999)}`,
              kind: 'blocked',
              fromUid: currentUid,
              fromName: profile.name,
              toUid: incoming.fromUid,
              toName: incoming.fromName,
              count: def.blocked,
              timestamp: now,
            });
          } else if (def.landed > 0) {
            const injected = injectStoneCells(finalGrid, def.landed);
            finalGrid = injected.nextGrid;
            addedStoneCells = injected.addedCells;
            playStoneLandedSound(injected.addedCells.length);
            setBoardShakeKey((k) => k + 1);
            spawnBoardPopup(
              injected.addedCells,
              def.blocked > 0
                ? `СМЯГЧЕНО: +${injected.addedCells.length} КАМН.`
                : `+${injected.addedCells.length} КАМН.`,
              '#FB7185',
              1.1
            );
            void publishAttackEvent(room.code, {
              id: `lnd_${now}_${Math.floor(Math.random() * 999)}`,
              kind: 'landed',
              fromUid: incoming.fromUid,
              fromName: incoming.fromName,
              toUid: currentUid,
              toName: profile.name,
              count: injected.addedCells.length,
              timestamp: now,
            });
          }
        }

        const outgoing = calculateOutgoingAttack(
          result.linesCleared,
          result.nextCombo,
          result.allClear
        );
        const totalOutgoing = Math.min(3, reflectedCount + outgoing);

        if (totalOutgoing > 0) {
          const targetUid =
            reflectTargetUid ??
            pickAttackTargetUid(boards, currentUid, attackStrategyRef.current);
          if (targetUid) {
            const targetName = boards[targetUid]?.name ?? 'Соперник';
            const isReflectShot = reflectedCount > 0;
            if (!isReflectShot) {
              playAttackSentSound(totalOutgoing);
            }
            pendingAttackTask = sendGarbageAttack(
              room.code,
              targetUid,
              currentUid,
              profile.name,
              targetName,
              totalOutgoing,
              isReflectShot ? 'reflected' : 'sent'
            ).then((ev) => Boolean(ev));
          }
        }
      }

      // Проверка динамического микро-задания
      const tentativeScore = scoreRef.current + totalMoveScore;
      const curQuest = questRef.current;
      if (curQuest) {
        const evalRes = evaluateMicroQuestProgress(
          curQuest,
          result,
          tentativeScore,
          now
        );
        if (evalRes.completed) {
          totalMoveScore += curQuest.bonusPoints;
          playQuestCompleteSound();
          setActiveQuest(null);
          setQuestSuccessBonus(curQuest.bonusPoints);
          nextQuestAtRef.current = now + randomQuestGapMs();
          window.setTimeout(() => setQuestSuccessBonus(null), 2400);
        } else if (evalRes.expired) {
          setActiveQuest(null);
          nextQuestAtRef.current = now + randomQuestGapMs();
        } else {
          setActiveQuest(evalRes.nextQuest);
        }
      }

      // Обновление лотка фигур
      const nextTray = [...trayRef.current];
      nextTray[trayIndex] = null;
      const trayEmpty = nextTray.every((s) => s === null);
      const finalTray = trayEmpty
        ? generateRandomTray(finalGrid, true)
        : nextTray;

      const nextScore = scoreRef.current + totalMoveScore;
      const nextMoves = movesRef.current + 1;
      const nextMaxCombo = Math.max(maxComboRef.current, result.nextCombo);
      const nextBestMove = Math.max(bestMoveRef.current, totalMoveScore);
      const nextLines = linesRef.current + result.linesCleared;
      const nextStones = stonesRef.current + result.stoneCleared;
      const nextApm = calculateApm(nextMoves, st.startedAt, now);
      const nextThemeIndex = getThemeIndexForScore(nextScore, result.nextCombo);
      const noMovesLeft = !hasAnyValidMove(finalGrid, finalTray);

      // Звук открытия новой прогрессивной темы
      if (nextThemeIndex > prevThemeIndexRef.current) {
        prevThemeIndexRef.current = nextThemeIndex;
        playThemeUnlockSound();
      }

      // Мгновенное обновление локального UI (нулевой инпут-лаг)
      setGrid(finalGrid);
      setTray(finalTray);
      setScore(nextScore);
      setCombo(result.nextCombo);
      setMaxCombo(nextMaxCombo);
      setBestMoveScore(nextBestMove);
      setLinesCleared(nextLines);
      setAllClears(nextAllClears);
      setStonesCleared(nextStones);
      setMovesCount(nextMoves);
      setAttacksBlocked(nextAttacksBlocked);
      setAllClearStyleOffset(nextStyleOffset);
      setRecentPlaced(result.placedCells);
      setRecentCleared(result.clearedCells);
      setRecentStones(addedStoneCells);

      window.setTimeout(() => {
        setRecentPlaced([]);
        setRecentCleared([]);
        setRecentStones([]);
      }, 460);

      // Дожидаемся транзакций атаки, чтобы засчитать attacksSent строго при успешной доставке
      if (pendingResolveTask) {
        await pendingResolveTask;
      }
      if (pendingAttackTask) {
        const delivered = await pendingAttackTask;
        if (delivered) {
          nextAttacksSent += 1;
          setAttacksSent(nextAttacksSent);
        }
      }

      const snapshotPatch: Omit<Partial<PlayerBoardSnapshot>, 'incomingAttack'> = {
        score: nextScore,
        combo: result.nextCombo,
        maxCombo: nextMaxCombo,
        bestMoveScore: nextBestMove,
        linesCleared: nextLines,
        allClears: nextAllClears,
        stonesCleared: nextStones,
        movesCount: nextMoves,
        apm: nextApm,
        attacksSent: nextAttacksSent,
        attacksBlocked: nextAttacksBlocked,
        themeIndex: nextThemeIndex,
        allClearStyleOffset: nextStyleOffset,
        grid: finalGrid,
        lastPlacedCells: result.placedCells,
        lastClearedCells: result.clearedCells,
        lastStoneCells: addedStoneCells,
        lastMoveScore: totalMoveScore,
        lastMoveAt: now,
      };

      if (noMovesLeft) {
        setLocalEliminated(true);
        setActiveQuest(null);
        playGameOverSound();
        await markPlayerEliminated(room.code, currentUid, snapshotPatch);
      } else {
        await pushBoardSnapshot(room.code, currentUid, snapshotPatch);
      }
    },
    [
      currentUid,
      profile.name,
      room.code,
      spawnAllClearFireworks,
      spawnBoardPopup,
      spawnClearParticles,
    ]
  );

  // Досрочное завершение раунда последним оставшимся игроком
  const handleFinishEarly = async () => {
    const st = stateRef.current;
    if (!st || st.phase !== 'playing' || eliminatedRef.current || finishingEarly) {
      return;
    }
    setFinishingEarly(true);
    try {
      const now = getServerNow();
      const apm = calculateApm(movesRef.current, st.startedAt, now);
      setLocalEliminated(true);
      setActiveQuest(null);
      await markPlayerEliminated(room.code, currentUid, {
        score: scoreRef.current,
        combo: comboRef.current,
        maxCombo: maxComboRef.current,
        bestMoveScore: bestMoveRef.current,
        linesCleared: linesRef.current,
        allClears: allClearsRef.current,
        stonesCleared: stonesRef.current,
        movesCount: movesRef.current,
        apm,
        attacksSent: attacksSentRef.current,
        attacksBlocked: attacksBlockedRef.current,
        themeIndex: getThemeIndexForScore(scoreRef.current, comboRef.current),
        allClearStyleOffset: styleOffsetRef.current,
        grid: gridRef.current,
      });
    } finally {
      setFinishingEarly(false);
    }
  };

  // Глобальные слушатели перетаскивания фигуры с магнитным микро-кликом
  useEffect(() => {
    if (!drag) return;

    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      const snap = computeSnapForPointer(
        e.clientX,
        e.clientY,
        cur.shape,
        cur.isTouch
      );
      const prevSnap = hoverSnapRef.current;
      if (
        snap &&
        (!prevSnap || prevSnap.row !== snap.row || prevSnap.col !== snap.col)
      ) {
        playBlockHoverTick();
      }
      setDrag({ ...cur, clientX: e.clientX, clientY: e.clientY });
      setHoverSnap(snap);
    };

    const onUp = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      const snap =
        computeSnapForPointer(e.clientX, e.clientY, cur.shape, cur.isTouch) ??
        hoverSnapRef.current;
      setDrag(null);
      setHoverSnap(null);

      if (snap) {
        void commitPlacement(cur.trayIndex, cur.shape, snap);
      } else {
        playBlockInvalidSound();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [Boolean(drag), computeSnapForPointer, commitPlacement]);

  const handleTrayPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    trayIndex: number
  ) => {
    const shape = tray[trayIndex];
    if (!shape || localEliminated || gameState?.phase !== 'playing') return;
    e.preventDefault();
    playBlockPickupSound();

    const isTouch = e.pointerType === 'touch';
    const session: DragSession = {
      trayIndex,
      shape,
      pointerId: e.pointerId,
      isTouch,
      clientX: e.clientX,
      clientY: e.clientY,
    };
    setDrag(session);
    setHoverSnap(computeSnapForPointer(e.clientX, e.clientY, shape, isTouch));
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setBlockBlastMuted(next);
  };

  const handleHostRestart = async () => {
    if (!gameState || hostActionBusy) return;
    setHostActionBusy(true);
    try {
      await restartBlockBlastGame(room.code, players, gameState.mode);
    } finally {
      setHostActionBusy(false);
    }
  };

  const placementPreview: PlacementPreview | null = useMemo(() => {
    if (!drag || !hoverSnap) return null;
    return previewPlacementClears(grid, drag.shape, hoverSnap.row, hoverSnap.col);
  }, [drag, hoverSnap, grid]);

  const previewPlacedSet = useMemo(
    () => coordsToKeySet(placementPreview?.placedCells ?? []),
    [placementPreview]
  );
  const previewClearSet = useMemo(
    () => coordsToKeySet(placementPreview?.cellsToClear ?? []),
    [placementPreview]
  );
  const recentPlacedSet = useMemo(
    () => coordsToKeySet(recentPlaced),
    [recentPlaced]
  );
  const recentClearedSet = useMemo(
    () => coordsToKeySet(recentCleared),
    [recentCleared]
  );
  const recentStoneSet = useMemo(
    () => coordsToKeySet(recentStones),
    [recentStones]
  );

  if (!gameState) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-arcade-glow px-6 text-center text-slate-300">
        <p className="text-sm font-semibold">Загрузка Block Blast...</p>
        {loadingSlow && (
          <ArcadeButton
            size="sm"
            variant="violet"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => window.location.reload()}
          >
            Обновить
          </ArcadeButton>
        )}
      </div>
    );
  }

  const themeIndex = getThemeIndexForScore(score, combo);
  const activeTheme = getThemeByIndex(themeIndex);
  const timeLeftMs =
    gameState.endsAt !== null ? Math.max(0, gameState.endsAt - nowTick) : null;
  const sortedLeaderBoards = [...boardsList].sort((a, b) => b.score - a.score);
  const isLastPlayerAlive =
    !localEliminated && boardsList.length >= 2 && livingRivals.length === 0;
  const isAheadOfAllRivals = score > topRivalScore;
  const showTargetToggle =
    gameState.mode === 'attack' &&
    !localEliminated &&
    livingRivals.length >= 2;

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden select-none transition-colors duration-700"
      style={{
        background: `radial-gradient(circle at 50% 15%, ${activeTheme.bgTo} 0%, ${activeTheme.bgFrom} 100%)`,
      }}
    >
      {/* Полноэкранная волна вспышки при All Clear */}
      <AnimatePresence>
        {allClearFlash && (
          <motion.div
            initial={{ opacity: 0.7 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65 }}
            className="pointer-events-none fixed inset-0 z-40 bg-radial from-amber-300/35 via-cyan-300/20 to-transparent"
          />
        )}
      </AnimatePresence>

      {/* Верхняя шапка */}
      <header className="relative z-10 mx-auto flex w-full max-w-4xl shrink-0 items-center justify-between gap-2 px-3 pt-2.5 sm:px-5 sm:pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-cyan-500 text-white shadow-lg">
            <Grid3X3 className="h-5 w-5" />
          </div>
          <div className="hidden min-w-0 sm:block">
            <h1 className="truncate text-base font-black text-white leading-tight">
              Block Blast
            </h1>
            <p className="text-[11px] font-semibold text-slate-400">
              {getModeLabel(gameState.mode)}
            </p>
          </div>
        </div>

        {gameState.phase === 'playing' && (
          <div className="flex items-center gap-1.5 sm:gap-2">
            {timeLeftMs !== null && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-2xl border px-2.5 py-1 font-mono text-sm font-black ${
                  timeLeftMs <= 15_000
                    ? 'border-rose-500/60 bg-rose-600/25 text-rose-200 animate-pulse'
                    : 'border-white/12 bg-[#131824] text-white'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                <span>{formatClock(timeLeftMs)}</span>
              </div>
            )}

            <ThemeBadge name={activeTheme.name} accent={activeTheme.accent} />

            {showTargetToggle && (
              <button
                type="button"
                onClick={() =>
                  setAttackStrategy((s) => (s === 'leader' ? 'random' : 'leader'))
                }
                title="Переключить цель атаки"
                className="inline-flex items-center gap-1 rounded-full border border-rose-400/45 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-black text-rose-200 transition hover:bg-rose-500/25 cursor-pointer"
              >
                {attackStrategy === 'leader' ? (
                  <>
                    <Crosshair className="h-3 w-3 text-rose-300" />
                    <span>Лидер</span>
                  </>
                ) : (
                  <>
                    <Shuffle className="h-3 w-3 text-amber-300" />
                    <span>Случайный</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          <FullscreenControl />

          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#131824] text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && gameState.phase !== 'finished' && (
            <button
              type="button"
              onClick={() => void onReturnToLobby()}
              title="В комнату"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#1E263B] px-2.5 text-xs font-bold text-slate-100 whitespace-nowrap transition hover:bg-[#27314B] cursor-pointer"
            >
              <Undo2 className="h-4 w-4" />
              <span className="hidden md:inline">В комнату</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onLeaveRoom()}
            title="Выйти"
            className="flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-2.5 text-xs font-bold text-white whitespace-nowrap transition hover:bg-rose-500 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Выйти</span>
          </button>
        </div>
      </header>

      {/* ==================== ЭКРАН ИТОГОВ И АНАЛИТИКИ ==================== */}
      {gameState.phase === 'finished' ? (
        <BlockBlastResultsScreen
          gameState={gameState}
          boardsList={boardsList}
          currentUid={currentUid}
          isHost={isHost}
          hostActionBusy={hostActionBusy}
          personalBest={personalBest}
          isNewRecord={isNewRecord}
          onRestart={() => void handleHostRestart()}
          onReturnToLobby={() => void onReturnToLobby()}
        />
      ) : (
        /* ==================== АКТИВНАЯ ИГРА / ЖИВОЙ НАБЛЮДАТЕЛЬ ==================== */
        <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col items-center gap-2 overflow-hidden px-3 py-2">
          {/* Компактная строка лидеров в мультиплеере */}
          {sortedLeaderBoards.length > 1 && (
            <div className="flex w-full max-w-md shrink-0 gap-1.5 overflow-x-auto pb-0.5">
              {sortedLeaderBoards.map((b) => {
                const isMe = b.uid === currentUid;
                return (
                  <div
                    key={b.uid}
                    className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] font-bold ${
                      b.eliminated
                        ? 'border-white/5 bg-black/30 text-slate-500 line-through'
                        : isMe
                          ? 'border-violet-400/60 bg-violet-500/20 text-white'
                          : 'border-white/10 bg-[#131824]/85 text-slate-200'
                    }`}
                  >
                    <span className="max-w-20 truncate">{b.name}</span>
                    <span className="font-mono font-black text-amber-300">
                      {b.score}
                    </span>
                    {b.combo >= 2 && !b.eliminated && (
                      <span className="font-mono text-[10px] text-rose-300">
                        x{b.combo}
                      </span>
                    )}
                    {b.incomingAttack && !b.eliminated && (
                      <span className="rounded bg-rose-500/30 px-1 font-mono text-[9px] text-rose-200">
                        +{b.incomingAttack.count}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Уведомления режима Дуэль / Атака и выполненных заданий */}
          <div className="flex min-h-6 w-full max-w-md shrink-0 items-center justify-center gap-2">
            <AnimatePresence mode="wait">
              {questSuccessBonus !== null ? (
                <QuestSuccessToast key="quest-ok" bonus={questSuccessBonus} />
              ) : attackBanner ? (
                <motion.div
                  key={attackBanner.id}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-black shadow-lg ${
                    attackBanner.tone === 'danger'
                      ? 'border-rose-400/60 bg-rose-950/90 text-rose-200'
                      : attackBanner.tone === 'success'
                        ? 'border-emerald-400/60 bg-emerald-950/90 text-emerald-200'
                        : 'border-amber-400/60 bg-amber-950/90 text-amber-200'
                  }`}
                >
                  {attackBanner.tone === 'success' ? (
                    <Shield className="h-3.5 w-3.5" />
                  ) : (
                    <Swords className="h-3.5 w-3.5" />
                  )}
                  <span>{attackBanner.text}</span>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Если ходы закончились — полноценная живая доска соперника в реальном времени */}
          {localEliminated ? (
            <SpectatorLiveBoard
              livingBoards={livingRivals}
              selectedUid={spectateUid}
              onSelectUid={setSpectateUid}
              nowMs={nowTick}
            />
          ) : (
            <div className="flex min-h-0 w-full max-w-md flex-1 flex-col items-center justify-between gap-2">
              {/* Счёт, комбо, рекорд, цель при выбывших соперниках и микро-задание */}
              <div className="w-full shrink-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#131824]/90 px-3.5 py-2 shadow-md">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Счёт
                    </p>
                    <p className="font-mono text-2xl font-black leading-none text-white">
                      {score}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {combo >= 2 && (
                      <motion.div
                        key={combo}
                        initial={{ scale: 0.75 }}
                        animate={{ scale: 1 }}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 font-mono text-xs font-black text-amber-200"
                      >
                        <Flame className="h-3.5 w-3.5 text-amber-400" />
                        <span>x{combo}</span>
                      </motion.div>
                    )}

                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400">Рекорд</p>
                      <p className="font-mono text-sm font-black text-amber-300">
                        {Math.max(score, personalBest.bestScore)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Плашка для последнего оставшегося игрока */}
                {isLastPlayerAlive && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-1.5 text-xs font-bold ${
                      isAheadOfAllRivals
                        ? 'border-emerald-400/50 bg-emerald-950/75 text-emerald-100'
                        : 'border-amber-400/45 bg-amber-950/70 text-amber-100'
                    }`}
                  >
                    <span className="truncate">
                      {isAheadOfAllRivals
                        ? 'Соперники выбыли — ты лидируешь'
                        : `Соперники выбыли — цель: ${topRivalScore + 1} очк.`}
                    </span>
                    <button
                      type="button"
                      disabled={finishingEarly}
                      onClick={() => void handleFinishEarly()}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-black transition cursor-pointer disabled:opacity-50 ${
                        isAheadOfAllRivals
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'bg-white/12 text-white hover:bg-white/20'
                      }`}
                    >
                      <Flag className="h-3 w-3" />
                      <span>Завершить</span>
                    </button>
                  </div>
                )}

                {/* Индикатор входящей атаки (1 ход на отражение/смягчение) */}
                {activeIncomingAttack && gameState.mode === 'attack' && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-rose-500/65 bg-rose-950/90 px-3 py-1.5 text-xs font-black text-rose-100 shadow-lg"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <ShieldAlert className="h-4 w-4 shrink-0 animate-bounce text-rose-400" />
                      <span className="truncate">
                        {activeIncomingAttack.fromName}: +{activeIncomingAttack.count} камн.
                      </span>
                    </span>
                    <span className="shrink-0 rounded-lg bg-rose-500/30 px-2 py-0.5 font-mono text-[10px] text-rose-200">
                      1 лин = -1 · 2+ = отразить
                    </span>
                  </motion.div>
                )}

                <AnimatePresence>
                  {activeQuest && (
                    <MicroQuestBanner quest={activeQuest} nowMs={nowTick} />
                  )}
                </AnimatePresence>
              </div>

              {/* Поле 8x8 с физической встряской и 60 FPS Canvas-частицами */}
              <motion.div
                key={boardShakeKey}
                animate={
                  boardShakeKey > 0
                    ? { x: [0, -5, 5, -3, 3, 0], y: [0, 3, -3, 2, -1, 0] }
                    : undefined
                }
                transition={{ duration: 0.28 }}
                ref={boardBoxRef}
                className="relative aspect-square w-full max-w-[380px] shrink rounded-3xl border p-2.5 shadow-2xl transition-colors duration-700"
                style={{
                  backgroundColor: activeTheme.boardBg,
                  borderColor: activeIncomingAttack
                    ? '#F43F5E'
                    : placementPreview && placementPreview.cellsToClear.length > 0
                      ? activeTheme.accent
                      : activeTheme.gridBorder,
                  boxShadow: activeIncomingAttack
                    ? '0 18px 50px rgba(244, 63, 94, 0.32)'
                    : `0 18px 50px ${activeTheme.glow}`,
                }}
              >
                <div
                  className="grid h-full w-full gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
                  }}
                >
                  {grid.map((row, r) =>
                    row.map((cell, c) => {
                      const key = `${r}_${c}`;
                      const isPreviewPlaced = previewPlacedSet.has(key);
                      const isClearPreview = previewClearSet.has(key);

                      return (
                        <BlockCellVisual
                          key={key}
                          value={cell}
                          styleOffset={allClearStyleOffset}
                          previewColorId={
                            isPreviewPlaced && drag ? drag.shape.colorId : null
                          }
                          isClearPreview={isClearPreview}
                          isJustPlaced={recentPlacedSet.has(key)}
                          isJustCleared={recentClearedSet.has(key)}
                          isJustStone={recentStoneSet.has(key)}
                          emptyBg={activeTheme.cellEmpty}
                        />
                      );
                    })
                  )}
                </div>

                {/* Canvas-оверлей для разлёта частиц и всплывающих цифр */}
                <canvas
                  ref={fxCanvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full rounded-3xl"
                />
              </motion.div>

              {/* Лоток из 3 фигур */}
              <div className="grid w-full shrink-0 grid-cols-3 gap-2 rounded-3xl border border-white/10 bg-[#131824]/90 p-2.5 shadow-xl">
                {tray.map((shape, idx) => {
                  const isDraggingThis = drag?.trayIndex === idx;
                  const canFit = shape ? hasAnyValidMove(grid, [shape]) : false;

                  return (
                    <div
                      key={shape?.id ?? `empty_${idx}`}
                      onPointerDown={(e) => handleTrayPointerDown(e, idx)}
                      className={`flex h-24 items-center justify-center rounded-2xl border border-white/5 bg-[#0B0E14]/60 p-2 touch-none transition ${
                        shape && !isDraggingThis
                          ? canFit
                            ? 'cursor-grab hover:border-white/20 hover:bg-white/5 active:cursor-grabbing'
                            : 'opacity-40 cursor-not-allowed'
                          : 'opacity-20'
                      }`}
                    >
                      {shape && !isDraggingThis && (
                        <div
                          className="grid gap-0.5"
                          style={{
                            gridTemplateColumns: `repeat(${shape.matrix[0].length}, 16px)`,
                            gridTemplateRows: `repeat(${shape.matrix.length}, 16px)`,
                          }}
                        >
                          {shape.matrix.map((mRow, mr) =>
                            mRow.map((bit, mc) => (
                              <div key={`${mr}_${mc}`} className="h-4 w-4">
                                {bit === 1 && (
                                  <BlockCellVisual
                                    value={shape.colorId}
                                    styleOffset={allClearStyleOffset}
                                    emptyBg="transparent"
                                    compact
                                  />
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      )}

      {/* Плавающая фигура под пальцем / курсором при перетаскивании */}
      {drag && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: drag.clientX,
            top: drag.clientY - (drag.isTouch ? 74 : 0),
            transform: 'translate(-50%, -50%) scale(1.06)',
          }}
        >
          <div
            className="grid gap-1 drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
            style={{
              gridTemplateColumns: `repeat(${drag.shape.matrix[0].length}, 34px)`,
              gridTemplateRows: `repeat(${drag.shape.matrix.length}, 34px)`,
            }}
          >
            {drag.shape.matrix.map((mRow, mr) =>
              mRow.map((bit, mc) => (
                <div key={`${mr}_${mc}`} className="h-[34px] w-[34px]">
                  {bit === 1 && (
                    <BlockCellVisual
                      value={drag.shape.colorId}
                      styleOffset={allClearStyleOffset}
                      emptyBg="transparent"
                    />
                  )}
                </div>
              ))
            )}
          </div>
          {placementPreview && placementPreview.cellsToClear.length > 0 && (
            <div className="mt-1.5 flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">
                <Sparkles className="h-3 w-3" />
                {placementPreview.fullRows.length + placementPreview.fullCols.length} лин.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}