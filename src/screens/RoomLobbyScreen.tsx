import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Crown,
  Link2,
  Play,
  Users,
} from 'lucide-react';
import type { RoomData } from '../types/platform';
import { Avatar } from '../components/Avatars';
import { ArcadeButton } from '../components/ui/ArcadeButton';
import { useToast } from '../components/ui/ToastProvider';
import { getGameById, getGameModeLabel } from '../games/registry';
import { getSortedPlayers } from '../services/roomService';

interface RoomLobbyScreenProps {
  room: RoomData;
  currentUid: string;
  isHost: boolean;
  onToggleReady: () => Promise<void>;
  onTogglePrivacy?: () => Promise<void>;
  onChangeGameMode: (mode: string) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

export function RoomLobbyScreen({
  room,
  currentUid,
  isHost,
  onToggleReady,
  onChangeGameMode,
  onStartGame,
  onLeaveRoom,
}: RoomLobbyScreenProps) {
  const { showToast } = useToast();
  const [isStarting, setIsStarting] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isTogglingReady, setIsTogglingReady] = useState(false);

  const gameMeta = getGameById(room.gameId);
  const GameIcon = gameMeta?.icon;
  const activeModeId = room.gameMode ?? gameMeta?.defaultMode;
  const activeModeLabel = getGameModeLabel(room.gameId, room.gameMode);

  const players = getSortedPlayers(room);
  const currentPlayer = players.find((p) => p.uid === currentUid);

  const minPlayers = room.minPlayers ?? gameMeta?.minPlayers ?? 2;
  const enoughPlayers = players.length >= minPlayers;
  const allReady = players.every((p) => p.uid === room.hostUid || p.isReady);
  const canStart = isHost && enoughPlayers && allReady;

  const handleCopyInviteLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Ссылка-приглашение скопирована', 'success');
    } catch {
      showToast('Не удалось скопировать ссылку', 'error');
    }
  };

  const handleReadyClick = async () => {
    setIsTogglingReady(true);
    try {
      await onToggleReady();
    } finally {
      setIsTogglingReady(false);
    }
  };

  const handleStartClick = async () => {
    if (!canStart) return;
    setIsStarting(true);
    try {
      await onStartGame();
    } finally {
      setIsStarting(false);
    }
  };

  const handleLeaveClick = async () => {
    if (isLeaving) return;
    setIsLeaving(true);
    try {
      await onLeaveRoom();
    } finally {
      setIsLeaving(false);
    }
  };

  let statusHint = '';
  if (!enoughPlayers) {
    const need = minPlayers - players.length;
    statusHint = `Ждём ещё ${need} ${need === 1 ? 'игрока' : 'игроков'}`;
  } else if (!allReady) {
    statusHint = 'Ждём готовность всех игроков';
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-arcade-glow">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-50" />

      <div className="relative z-10 mx-auto flex h-full w-full max-w-lg flex-col gap-4 px-4 py-4 sm:py-6">
        {/* Чистая верхняя шапка комнаты */}
        <header className="flex shrink-0 items-center justify-between gap-3 rounded-3xl border border-white/10 bg-[#131824]/95 px-3.5 py-3 shadow-xl">
          <button
            type="button"
            disabled={isLeaving}
            onClick={() => void handleLeaveClick()}
            title="Выйти в лобби"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#0B0E14]/80 text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
              style={
                gameMeta
                  ? {
                      backgroundImage: `linear-gradient(135deg, ${gameMeta.gradientFrom}, ${gameMeta.gradientTo})`,
                    }
                  : undefined
              }
            >
              {GameIcon && <GameIcon className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base sm:text-lg font-black text-white leading-tight">
                {gameMeta?.title ?? room.gameId}
              </h1>
              {!isHost && activeModeLabel && (
                <p className="text-[11px] font-semibold text-slate-400">
                  {activeModeLabel}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            title="Скопировать ссылку-приглашение"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl border border-cyan-400/30 bg-cyan-500/12 px-3.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/20 cursor-pointer"
          >
            <Link2 className="h-4 w-4" />
            <span className="hidden sm:inline">Пригласить</span>
          </button>
        </header>

        {/* Компактный переключатель режимов для хоста */}
        {isHost && gameMeta?.modes && gameMeta.modes.length > 0 && (
          <div className="grid shrink-0 grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-[#131824]/95 p-1.5 shadow-lg">
            {gameMeta.modes.map((mode) => {
              const active = activeModeId === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => void onChangeGameMode(mode.id)}
                  className={`rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-violet-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Карточка игроков */}
        <section className="flex min-h-0 flex-1 flex-col rounded-3xl border border-white/10 bg-[#131824]/95 p-4 sm:p-5 shadow-xl">
          <div className="mb-3.5 flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
                Игроки
              </h2>
            </div>
            <span className="rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-300">
              {players.length}/{room.maxPlayers}
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-0.5">
            {players.map((player) => {
              const playerIsHost = player.uid === room.hostUid;
              const isMe = player.uid === currentUid;
              const readyState = playerIsHost || player.isReady;

              return (
                <motion.div
                  key={player.uid}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                    isMe
                      ? 'border-violet-500/45 bg-violet-500/12'
                      : 'border-white/8 bg-[#0B0E14]/80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative">
                      <Avatar avatarId={player.avatar} size="md" />
                      {playerIsHost && (
                        <span
                          title="Хост"
                          className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow"
                        >
                          <Crown className="h-3 w-3" strokeWidth={2.5} />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">
                          {player.name}
                        </p>
                        {isMe && (
                          <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                            Вы
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-slate-400">
                        {playerIsHost ? 'Хост' : 'Игрок'}
                      </span>
                    </div>
                  </div>

                  {playerIsHost ? (
                    <span className="shrink-0 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                      Готов
                    </span>
                  ) : readyState ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                      <Check className="h-3 w-3 stroke-3" />
                      Готов
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      Ожидает
                    </span>
                  )}
                </motion.div>
              );
            })}

            {!enoughPlayers && (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 bg-[#0B0E14]/35 py-4 text-xs font-semibold text-slate-400">
                <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                <span>{statusHint}</span>
              </div>
            )}
          </div>
        </section>

        {/* Нижняя кнопка действия */}
        <footer className="shrink-0 space-y-2">
          {isHost ? (
            <>
              <ArcadeButton
                variant="emerald"
                size="lg"
                fullWidth
                disabled={!canStart}
                loading={isStarting}
                leftIcon={<Play className="h-5 w-5 fill-current" />}
                onClick={() => void handleStartClick()}
              >
                Начать игру
              </ArcadeButton>
              {statusHint && (
                <p className="text-center text-xs font-semibold text-slate-400">
                  {statusHint}
                </p>
              )}
            </>
          ) : (
            <ArcadeButton
              variant={currentPlayer?.isReady ? 'slate' : 'emerald'}
              size="lg"
              fullWidth
              loading={isTogglingReady}
              leftIcon={<Check className="h-5 w-5" strokeWidth={2.5} />}
              onClick={() => void handleReadyClick()}
            >
              {currentPlayer?.isReady ? 'Отменить готовность' : 'Готов'}
            </ArcadeButton>
          )}
        </footer>
      </div>
    </div>
  );
}