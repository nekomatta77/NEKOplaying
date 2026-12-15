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

  // Частый тик (25 мс) во время активного раунда для точной смены экрана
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

  // Вычисляем локальную визуальную фазу на основе синхронизированного серверного времени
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

  // Фиксируем точный локальный performance.now() в момент появления зелёного сигнала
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

  // Хост следит за завершением раунда (все ответили или вышел таймаут 5 сек)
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

  // Сброс защиты от двойного финализирования при начале нового раунда
  useEffect(() => {
    if (gameState?.phase === 'countdown' && finalizedRoundRef.current === gameState.round) {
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

  // Поддержка клавиши Пробел для быстрой реакции на ПК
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
      <div className="flex min-h-screen items-center justify-center bg-arcade-glow text-slate-300">
        Загрузка арены...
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

  return (
    <div className="relative flex min-h-screen flex-col bg-arcade-glow pb-10">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-55" />

      {/* Верхняя панель матча */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pt-5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-amber-400 to-rose-500 text-slate-950 shadow-lg">
            <Zap className="h-5 w-5 fill-current" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Реакция: Дуэль</h1>
            <p className="text-xs font-semibold text-slate-400">
              Раунд {gameState.round} из {gameState.totalRounds} • Комната #{room.code}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isHost && visualPhase !== 'podium' && (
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

      {/* Основная сцена */}
      <main className="relative z-10 mx-auto mt-6 flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 sm:px-6">
        {/* ФАЗЫ АКТИВНОГО РАУНДА */}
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
              className={`relative flex min-h-85 sm:min-h-100 w-full flex-col items-center justify-center rounded-3xl border-2 p-8 text-center shadow-2xl transition-colors select-none cursor-pointer disabled:cursor-default ${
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
                  className="flex flex-col items-center gap-3"
                >
                  {myAttempt.status === 'false_start' ? (
                    <>
                      <AlertTriangle className="h-16 w-16 text-rose-400" />
                      <h2 className="text-3xl sm:text-4xl font-black text-rose-200">
                        Фальстарт!
                      </h2>
                      <p className="text-sm text-rose-300/90">
                        Вы нажали слишком рано — 0 очков в этом раунде. Ждём остальных игроков...
                      </p>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-16 w-16 text-cyan-300" />
                      <h2 className="font-mono text-5xl sm:text-6xl font-black text-white">
                        {myAttempt.reactionMs} <span className="text-2xl text-cyan-300">мс</span>
                      </h2>
                      <p className="text-sm font-semibold text-cyan-200">
                        Результат зафиксирован! Ждём соперников...
                      </p>
                    </>
                  )}
                </motion.div>
              ) : visualPhase === 'countdown' ? (
                <div className="flex flex-col items-center gap-3">
                  <span className="rounded-full bg-violet-500/20 px-4 py-1 text-xs font-bold uppercase tracking-widest text-violet-300">
                    Приготовьтесь
                  </span>
                  <motion.div
                    key={countdownSeconds}
                    initial={{ scale: 1.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="font-display text-8xl sm:text-9xl font-black text-white"
                  >
                    {countdownSeconds}
                  </motion.div>
                  <p className="text-sm text-slate-400">
                    Жмите на экран или клавишу <kbd className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-white">Пробел</kbd>, когда он станет зелёным
                  </p>
                </div>
              ) : visualPhase === 'waiting_signal' ? (
                <div className="flex flex-col items-center gap-3">
                  <Clock className="h-16 w-16 text-rose-400 animate-pulse" />
                  <h2 className="text-4xl sm:text-6xl font-black tracking-tight text-white">
                    ЖДИ...
                  </h2>
                  <p className="text-sm sm:text-base font-medium text-rose-200">
                    Не нажимай раньше зелёного сигнала!
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-950">
                  <Zap className="h-20 w-20 fill-current" />
                  <h2 className="text-5xl sm:text-7xl font-black tracking-tight">
                    ЖМИ!
                  </h2>
                  <p className="text-base font-bold text-slate-900/80">
                    Кликни или нажми Пробел прямо сейчас!
                  </p>
                </div>
              )}
            </motion.button>

            {/* Живая лента статусов соперников */}
            <div className="rounded-3xl border border-white/10 bg-[#131824]/95 p-4 shadow-xl">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Статус игроков в раунде
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {players.map((player) => {
                  const attempt = gameState.attempts?.[player.uid];
                  return (
                    <div
                      key={player.uid}
                      className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-2.5"
                    >
                      <Avatar avatarId={player.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {player.name}
                        </p>
                        {!attempt ? (
                          <span className="text-[11px] text-slate-500">
                            В игре...
                          </span>
                        ) : attempt.status === 'false_start' ? (
                          <span className="text-[11px] font-bold text-rose-400">
                            Фальстарт
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] font-bold text-emerald-400">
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

        {/* ИТОГИ РАУНДА */}
        {visualPhase === 'round_results' && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-white/10 bg-[#131824]/95 p-6 shadow-2xl"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
                  Раунд {gameState.round} завершён
                </span>
                <h2 className="text-2xl font-black text-white">Результаты реакции</h2>
              </div>

              {isHost ? (
                <ArcadeButton
                  variant="emerald"
                  size="lg"
                  loading={hostActionBusy}
                  rightIcon={<ArrowRight className="h-5 w-5" />}
                  onClick={() => void handleHostNext()}
                >
                  {gameState.round >= gameState.totalRounds
                    ? 'Показать пьедестал'
                    : `Раунд ${gameState.round + 1}`}
                </ArcadeButton>
              ) : (
                <span className="rounded-2xl border border-white/10 bg-[#0B0E14] px-4 py-2.5 text-sm font-semibold text-slate-400">
                  Ждём, пока хост запустит продолжение...
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {roundRows.map((row, idx) => (
                <div
                  key={row.player.uid}
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-3.5 ${
                    idx === 0 && row.attempt?.status === 'hit'
                      ? 'border-amber-400/45 bg-amber-400/10'
                      : 'border-white/10 bg-[#0B0E14]/80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono text-sm font-black text-slate-400">
                      #{idx + 1}
                    </span>
                    <Avatar avatarId={row.player.avatar} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {row.player.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        Всего очков: <span className="font-bold text-slate-200">{row.totalScore}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {row.attempt?.status === 'hit' ? (
                      <span className="rounded-xl bg-emerald-500/15 px-3 py-1 font-mono text-sm font-black text-emerald-300">
                        {row.attempt.reactionMs} мс
                      </span>
                    ) : row.attempt?.status === 'false_start' ? (
                      <span className="rounded-xl bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
                        Фальстарт
                      </span>
                    ) : (
                      <span className="rounded-xl bg-slate-500/15 px-3 py-1 text-xs font-bold text-slate-400">
                        Не успел
                      </span>
                    )}

                    <span className="min-w-14 text-right font-mono text-sm font-black text-amber-300">
                      +{row.roundPoints}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ФИНАЛЬНЫЙ ПЬЕДЕСТАЛ */}
        {visualPhase === 'podium' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-3xl border border-white/10 bg-[#131824]/95 p-6 sm:p-8 text-center shadow-2xl"
          >
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 border border-amber-400/30">
              <Trophy className="h-9 w-9" />
            </div>
            <h2 className="text-3xl font-black text-white">Пьедестал победителей</h2>
            <p className="mt-1 mb-7 text-sm text-slate-400">
              Итоговый зачёт после {gameState.totalRounds} раундов
            </p>

            {/* Топ-3 */}
            <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {standings.slice(0, 3).map((player, index) => {
                const score = gameState.scores?.[player.uid] ?? 0;
                const badgeStyles =
                  index === 0
                    ? 'border-amber-400/50 bg-amber-400/10 text-amber-300'
                    : index === 1
                      ? 'border-slate-300/30 bg-slate-300/10 text-slate-200'
                      : 'border-orange-500/35 bg-orange-500/10 text-orange-300';

                return (
                  <div
                    key={player.uid}
                    className={`flex flex-col items-center rounded-3xl border p-5 ${badgeStyles}`}
                  >
                    <div className="mb-2 flex items-center gap-1 text-xs font-black uppercase tracking-wider">
                      {index === 0 && <Crown className="h-4 w-4" />}
                      <span>{index + 1} место</span>
                    </div>
                    <Avatar avatarId={player.avatar} size="lg" className="mb-3" />
                    <p className="max-w-full truncate text-base font-extrabold text-white">
                      {player.name}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-black">
                      {score} <span className="text-xs font-sans font-semibold opacity-75">очк.</span>
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Остальные игроки (если больше 3) */}
            {standings.length > 3 && (
              <div className="mb-7 space-y-2 text-left">
                {standings.slice(3).map((player, idx) => (
                  <div
                    key={player.uid}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0B0E14]/80 px-4 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-slate-500">
                        #{idx + 4}
                      </span>
                      <Avatar avatarId={player.avatar} size="xs" />
                      <span className="text-sm font-bold text-white">{player.name}</span>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-300">
                      {gameState.scores?.[player.uid] ?? 0} очк.
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Кнопки после матча */}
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
                    В комнату ожидания
                  </ArcadeButton>
                </>
              ) : (
                <p className="text-sm font-semibold text-slate-400">
                  Хост может запустить реванш или вернуть комнату в ожидание
                </p>
              )}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}