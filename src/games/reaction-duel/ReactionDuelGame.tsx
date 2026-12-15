import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  LogOut,
  RotateCcw,
  Trophy,
  Undo2,
  Zap,
} from 'lucide-react';
import type { GameComponentProps } from '../../types/platform';
import { Avatar } from '../../components/Avatars';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { FullscreenControl } from '../../components/ui/FullscreenControl';
import { getServerNow } from '../../lib/firebase';
import { getSortedPlayers } from '../../services/roomService';
import {
  advanceReactionGame,
  finalizeRound,
  isReactionDuelState,
  restartReactionGame,
  submitPlayerAttempt,
} from './sync';
import type { ReactionPhase, RoundAttempt } from './types';

export function ReactionDuelGame({
  room,
  currentUid,
  isHost,
  onReturnToLobby,
  onLeaveRoom,
}: GameComponentProps) {
  const players = useMemo(() => getSortedPlayers(room), [room]);
  const gameState = isReactionDuelState(room.gameState) ? room.gameState : null;

  const [nowTick, setNowTick] = useState<number>(() => getServerNow());
  const [submitting, setSubmitting] = useState(false);
  const [hostActionBusy, setHostActionBusy] = useState(false);

  const signalPerfStartRef = useRef<number | null>(null);
  const signalRoundRef = useRef<number>(0);
  const finalizedRoundRef = useRef<number>(0);
  const localAttemptRef = useRef<Record<number, RoundAttempt>>({});

  useEffect(() => {
    if (!gameState) return;
    if (gameState.phase === 'round_results' || gameState.phase === 'podium') {
      return;
    }

    const timer = window.setInterval(() => {
      setNowTick(getServerNow());
    }, 25);

    return () => window.clearInterval(timer);
  }, [gameState]);

  const visualPhase: ReactionPhase = useMemo(() => {
    if (!gameState) return 'countdown';
    if (gameState.phase === 'round_results' || gameState.phase === 'podium') {
      return gameState.phase;
    }
    if (nowTick < gameState.countdownEndsAt) {
      return 'countdown';
    }
    if (nowTick < gameState.signalAt) {
      return 'waiting_signal';
    }
    return 'signal';
  }, [gameState, nowTick]);

  useEffect(() => {
    if (!gameState) return;
    if (visualPhase === 'signal' && signalRoundRef.current !== gameState.round) {
      signalRoundRef.current = gameState.round;
      signalPerfStartRef.current = performance.now();
    }
    if (visualPhase === 'countdown' && signalRoundRef.current === gameState.round) {
      signalPerfStartRef.current = null;
    }
  }, [visualPhase, gameState]);

  const currentRound = gameState?.round ?? 1;
  const myAttempt: RoundAttempt | undefined =
    gameState?.attempts?.[currentUid] ?? localAttemptRef.current[currentRound];

  useEffect(() => {
    if (!isHost || !gameState) return;
    if (gameState.phase === 'round_results' || gameState.phase === 'podium') {
      return;
    }
    if (finalizedRoundRef.current === gameState.round) {
      return;
    }

    const attempts = gameState.attempts ?? {};
    const allSubmitted =
      players.length > 0 && players.every((p) => Boolean(attempts[p.uid]));
    const timedOut = nowTick >= gameState.roundTimeoutAt;

    if (allSubmitted || timedOut) {
      finalizedRoundRef.current = gameState.round;
      void finalizeRound(room.code, gameState, players);
    }
  }, [isHost, gameState, players, nowTick, room.code]);

  useEffect(() => {
    if (
      gameState?.phase === 'countdown' &&
      finalizedRoundRef.current === gameState.round
    ) {
      finalizedRoundRef.current = 0;
    }
  }, [gameState?.phase, gameState?.round]);

  const handleArenaPress = useCallback(async () => {
    if (!gameState || submitting || myAttempt) return;
    if (visualPhase !== 'waiting_signal' && visualPhase !== 'signal') return;

    setSubmitting(true);
    try {
      const serverNow = getServerNow();
      let attempt: RoundAttempt;

      if (visualPhase === 'waiting_signal') {
        attempt = {
          uid: currentUid,
          status: 'false_start',
          reactionMs: null,
          submittedAt: serverNow,
        };
      } else {
        const startedAt = signalPerfStartRef.current ?? performance.now();
        const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
        attempt = {
          uid: currentUid,
          status: 'hit',
          reactionMs: elapsedMs,
          submittedAt: serverNow,
        };
      }

      localAttemptRef.current[gameState.round] = attempt;
      await submitPlayerAttempt(room.code, currentUid, attempt);
    } finally {
      setSubmitting(false);
    }
  }, [gameState, submitting, myAttempt, visualPhase, currentUid, room.code]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        if (visualPhase === 'waiting_signal' || visualPhase === 'signal') {
          e.preventDefault();
          void handleArenaPress();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visualPhase, handleArenaPress]);

  const handleHostNext = async () => {
    if (!gameState || hostActionBusy) return;
    setHostActionBusy(true);
    try {
      await advanceReactionGame(room.code, gameState);
    } finally {
      setHostActionBusy(false);
    }
  };

  const handleHostRestart = async () => {
    if (hostActionBusy) return;
    setHostActionBusy(true);
    try {
      localAttemptRef.current = {};
      finalizedRoundRef.current = 0;
      signalRoundRef.current = 0;
      await restartReactionGame(room.code, players);
    } finally {
      setHostActionBusy(false);
    }
  };

  if (!gameState) {
    return (
      <div className="flex h-full items-center justify-center bg-arcade-glow text-slate-300">
        Загрузка...
      </div>
    );
  }

  const countdownSeconds = Math.max(
    1,
    Math.ceil((gameState.countdownEndsAt - nowTick) / 1000)
  );

  const standings = [...players].sort((a, b) => {
    const scoreA = gameState.scores?.[a.uid] ?? 0;
    const scoreB = gameState.scores?.[b.uid] ?? 0;
    return scoreB - scoreA;
  });

  const roundRows = [...players]
    .map((player) => ({
      player,
      attempt: gameState.attempts?.[player.uid],
      roundPoints: gameState.lastRoundPoints?.[player.uid] ?? 0,
      totalScore: gameState.scores?.[player.uid] ?? 0,
    }))
    .sort((a, b) => {
      const aHit = a.attempt?.status === 'hit' ? (a.attempt.reactionMs ?? 99999) : 99999;
      const bHit = b.attempt?.status === 'hit' ? (b.attempt.reactionMs ?? 99999) : 99999;
      return aHit - bHit;
    });

  const podiumOrder =
    standings.length >= 3
      ? [
          { player: standings[1], place: 2 },
          { player: standings[0], place: 1 },
          { player: standings[2], place: 3 },
        ]
      : standings.length === 2
        ? [
            { player: standings[0], place: 1 },
            { player: standings[1], place: 2 },
          ]
        : standings.length === 1
          ? [{ player: standings[0], place: 1 }]
          : [];

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-arcade-glow select-none">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-50" />

      {/* Компактная мобильная шапка (никогда не вылезает за края экрана) */}
      <header className="relative z-10 mx-auto flex w-full max-w-4xl shrink-0 items-center justify-between gap-2 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-amber-400 to-rose-500 text-slate-950 shadow-lg">
            <Zap className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm sm:text-lg font-black text-white leading-tight">
              Реакция
            </h1>
            <p className="truncate text-[11px] sm:text-xs font-semibold text-slate-400">
              Раунд {gameState.round} из {gameState.totalRounds}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <FullscreenControl />

          {isHost && visualPhase !== 'podium' && (
            <button
              type="button"
              onClick={() => void onReturnToLobby()}
              title="В комнату"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#1E263B] px-2.5 sm:px-3 text-xs font-bold text-slate-100 whitespace-nowrap transition hover:bg-[#27314B] cursor-pointer"
            >
              <Undo2 className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">В комнату</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onLeaveRoom()}
            title="Выйти"
            className="flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-2.5 sm:px-3 text-xs font-bold text-white whitespace-nowrap transition hover:bg-rose-500 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Выйти</span>
          </button>
        </div>
      </header>

      {/* Основная сцена */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-3 sm:gap-5 px-3 py-3 sm:px-6 sm:py-5 overflow-hidden">
        {/* ==================== АКТИВНЫЙ РАУНД ==================== */}
        {(visualPhase === 'countdown' ||
          visualPhase === 'waiting_signal' ||
          visualPhase === 'signal') && (
          <>
            <motion.button
              type="button"
              onMouseDown={() => void handleArenaPress()}
              onTouchStart={(e) => {
                e.preventDefault();
                void handleArenaPress();
              }}
              disabled={visualPhase === 'countdown' || Boolean(myAttempt)}
              className={`relative flex min-h-0 w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 p-6 text-center shadow-2xl transition-colors select-none cursor-pointer disabled:cursor-default ${
                myAttempt
                  ? myAttempt.status === 'false_start'
                    ? 'border-rose-500/60 bg-rose-950/75'
                    : 'border-cyan-400/60 bg-cyan-950/60'
                  : visualPhase === 'countdown'
                    ? 'border-violet-500/40 bg-[#131824]/95'
                    : visualPhase === 'waiting_signal'
                      ? 'border-rose-500/70 bg-rose-600/25 shadow-[0_0_80px_-15px_rgba(244,63,94,0.55)]'
                      : 'border-emerald-300 bg-emerald-500 shadow-[0_0_100px_-10px_rgba(16,185,129,0.85)]'
              }`}
            >
              {myAttempt ? (
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="flex flex-col items-center gap-2.5"
                >
                  {myAttempt.status === 'false_start' ? (
                    <>
                      <AlertTriangle className="h-14 w-14 text-rose-400" />
                      <h2 className="text-3xl sm:text-4xl font-black text-rose-200">
                        Фальстарт!
                      </h2>
                      <p className="text-xs sm:text-sm text-rose-300/90">
                        Слишком рано — 0 очков
                      </p>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-14 w-14 text-cyan-300" />
                      <h2 className="font-mono text-5xl sm:text-6xl font-black text-white">
                        {myAttempt.reactionMs}{' '}
                        <span className="text-2xl text-cyan-300">мс</span>
                      </h2>
                      <p className="text-xs sm:text-sm font-semibold text-cyan-200">
                        Ждём соперников...
                      </p>
                    </>
                  )}
                </motion.div>
              ) : visualPhase === 'countdown' ? (
                <div className="flex flex-col items-center gap-3">
                  <span className="rounded-full bg-violet-500/20 px-4 py-1 text-xs font-bold uppercase tracking-widest text-violet-300">
                    Приготовься
                  </span>
                  <motion.div
                    key={countdownSeconds}
                    initial={{ scale: 1.35, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="font-display text-8xl sm:text-9xl font-black text-white"
                  >
                    {countdownSeconds}
                  </motion.div>
                  <p className="text-xs sm:text-sm text-slate-400">
                    Нажми на экран, когда он станет зелёным
                  </p>
                </div>
              ) : visualPhase === 'waiting_signal' ? (
                <div className="flex flex-col items-center gap-3">
                  <Clock className="h-14 w-14 sm:h-16 sm:w-16 text-rose-400 animate-pulse" />
                  <h2 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
                    ЖДИ...
                  </h2>
                  <p className="text-xs sm:text-base font-medium text-rose-200">
                    Не нажимай раньше сигнала
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-950">
                  <Zap className="h-16 w-16 sm:h-20 sm:w-20 fill-current" />
                  <h2 className="text-5xl sm:text-7xl font-black tracking-tight">
                    ЖМИ!
                  </h2>
                </div>
              )}
            </motion.button>

            {/* Живая лента статусов соперников */}
            <div className="shrink-0 rounded-3xl border border-white/10 bg-[#131824]/95 p-3.5 sm:p-4 shadow-xl">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {players.map((player) => {
                  const attempt = gameState.attempts?.[player.uid];
                  return (
                    <div
                      key={player.uid}
                      className="flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-2"
                    >
                      <Avatar avatarId={player.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {player.name}
                        </p>
                        {!attempt ? (
                          <span className="block truncate text-[11px] text-slate-500">
                            В игре...
                          </span>
                        ) : attempt.status === 'false_start' ? (
                          <span className="block truncate text-[11px] font-bold text-rose-400">
                            Фальстарт
                          </span>
                        ) : (
                          <span className="block truncate font-mono text-[11px] font-bold text-emerald-400">
                            {attempt.reactionMs} мс
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* ==================== ИТОГИ РАУНДА ==================== */}
        {visualPhase === 'round_results' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex min-h-0 flex-1 flex-col rounded-3xl border border-white/10 bg-[#131824]/95 p-4 sm:p-6 shadow-2xl"
          >
            <div className="mb-4 flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
                  Раунд {gameState.round} завершён
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  Результаты раунда
                </h2>
              </div>

              {isHost ? (
                <ArcadeButton
                  variant="emerald"
                  size="md"
                  loading={hostActionBusy}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => void handleHostNext()}
                  className="w-full sm:w-auto"
                >
                  {gameState.round >= gameState.totalRounds
                    ? 'Итоги матча'
                    : `Раунд ${gameState.round + 1}`}
                </ArcadeButton>
              ) : (
                <span className="rounded-2xl border border-white/10 bg-[#0B0E14] px-3.5 py-2 text-center text-xs sm:text-sm font-semibold text-slate-400">
                  Ждём хоста...
                </span>
              )}
            </div>

            {/* Прокручиваемый список без налипания текста на мобильных */}
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-0.5">
              {roundRows.map((row, idx) => {
                const isMe = row.player.uid === currentUid;
                const isWinner = idx === 0 && row.attempt?.status === 'hit';

                return (
                  <div
                    key={row.player.uid}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      isWinner
                        ? 'border-amber-400/45 bg-amber-400/10'
                        : isMe
                          ? 'border-violet-500/40 bg-violet-500/10'
                          : 'border-white/10 bg-[#0B0E14]/80'
                    }`}
                  >
                    {/* Левая часть: место + аватар + полный ник + общие очки */}
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={`w-6 shrink-0 text-center font-mono text-xs sm:text-sm font-black ${
                          isWinner ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <Avatar avatarId={row.player.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {row.player.name}
                          </p>
                          {isMe && (
                            <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                              Вы
                            </span>
                          )}
                        </div>
                        <p className="whitespace-nowrap text-xs text-slate-400">
                          Всего:{' '}
                          <span className="font-mono font-bold text-slate-200">
                            {row.totalScore}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Правая часть: компактный стек на мобилке, в строку на ПК */}
                    <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                      {row.attempt?.status === 'hit' ? (
                        <span className="whitespace-nowrap rounded-xl bg-emerald-500/15 px-2.5 py-1 font-mono text-xs sm:text-sm font-black text-emerald-300">
                          {row.attempt.reactionMs} мс
                        </span>
                      ) : row.attempt?.status === 'false_start' ? (
                        <span className="whitespace-nowrap rounded-xl bg-rose-500/15 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-rose-300">
                          Фальстарт
                        </span>
                      ) : (
                        <span className="whitespace-nowrap rounded-xl bg-slate-500/15 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-slate-400">
                          Не успел
                        </span>
                      )}

                      <span className="whitespace-nowrap font-mono text-xs sm:text-sm font-black text-amber-300 sm:min-w-12 sm:text-right">
                        +{row.roundPoints}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* ==================== ФИНАЛЬНЫЙ ПЬЕДЕСТАЛ (MOBILE-FIRST) ==================== */}
        {visualPhase === 'podium' && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-20 sm:pb-0">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-white/10 bg-[#131824]/95 p-4 sm:p-7 shadow-2xl"
            >
              <div className="mb-5 flex flex-col items-center text-center">
                <div className="mb-2 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-amber-300">
                  <Trophy className="h-6 w-6 sm:h-8 sm:w-8" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  Итоги матча
                </h2>
              </div>

              {/* 3-ступенчатый пьедестал */}
              {podiumOrder.length > 0 && (
                <div
                  className={`mb-5 grid items-end gap-2 sm:gap-4 pt-2 ${
                    podiumOrder.length === 3
                      ? 'grid-cols-3'
                      : podiumOrder.length === 2
                        ? 'mx-auto max-w-md grid-cols-2'
                        : 'mx-auto max-w-xs grid-cols-1'
                  }`}
                >
                  {podiumOrder.map(({ player, place }) => {
                    const isFirst = place === 1;
                    const isSecond = place === 2;
                    const isMe = player.uid === currentUid;
                    const total = gameState.scores?.[player.uid] ?? 0;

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
                      <div key={player.uid} className="flex flex-col items-center">
                        <div className="mb-2 flex flex-col items-center">
                          {isFirst && (
                            <Crown className="mb-1 h-5 w-5 text-amber-400 fill-amber-400/30" />
                          )}
                          <Avatar
                            avatarId={player.avatar}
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
                            {player.name}
                          </p>
                        </div>

                        <div
                          className={`flex w-full flex-col items-center justify-center rounded-t-2xl rounded-b-xl border px-1.5 text-center ${pedestalHeight} ${pedestalColors}`}
                        >
                          <span className="font-mono text-base sm:text-2xl font-black leading-none text-white">
                            {total}
                          </span>
                          <span className="mt-1 text-[10px] sm:text-xs font-black uppercase tracking-wider opacity-85">
                            {place} место
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Полный список очков */}
              <div className="space-y-2">
                {standings.map((player, idx) => {
                  const isMe = player.uid === currentUid;
                  return (
                    <div
                      key={player.uid}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                        isMe
                          ? 'border-violet-500/45 bg-violet-500/10'
                          : 'border-white/8 bg-[#0B0E14]/80'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="w-6 shrink-0 text-center font-mono text-xs sm:text-sm font-black text-slate-400">
                          #{idx + 1}
                        </span>
                        <Avatar avatarId={player.avatar} size="sm" />
                        <p className="truncate text-sm font-bold text-white">
                          {player.name}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-mono text-base font-black text-white">
                        {gameState.scores?.[player.uid] ?? 0}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Кнопки на ПК */}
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

            {/* Нижняя панель кнопок на смартфонах */}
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
                <p className="py-1 text-center text-xs font-semibold text-slate-400">
                  Ждём, пока хост начнёт реванш
                </p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}