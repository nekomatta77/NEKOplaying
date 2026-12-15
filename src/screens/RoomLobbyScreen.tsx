import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Crown,
  Globe,
  Link2,
  Lock,
  LogOut,
  Play,
  UserPlus,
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
  onTogglePrivacy: () => Promise<void>;
  onChangeGameMode: (mode: string) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

export function RoomLobbyScreen({
  room,
  currentUid,
  isHost,
  onToggleReady,
  onTogglePrivacy,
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

  const emptySlotsCount = Math.max(0, room.maxPlayers - players.length);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label, 'success');
    } catch {
      showToast('Не удалось скопировать в буфер обмена.', 'error');
    }
  };

  const handleCopyCode = () => {
    void copyToClipboard(room.code, `Код комнаты ${room.code} скопирован`);
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    void copyToClipboard(url, 'Ссылка-приглашение скопирована');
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
    setIsLeaving(true);
    try {
      await onLeaveRoom();
    } finally {
      setIsLeaving(false);
    }
  };

  let startHint = '';
  if (!enoughPlayers) {
    const need = minPlayers - players.length;
    startHint = `Нужно ещё ${need} ${need === 1 ? 'игрок' : 'игрока'}`;
  } else if (!allReady) {
    startHint = 'Ждём готовность всех игроков';
  }

  return (
    <div className="relative min-h-screen bg-arcade-glow pb-12">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-55" />

      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 pt-6">
        {/* Шапка комнаты */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 rounded-3xl border border-white/10 bg-[#131824]/95 p-5 sm:p-6 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-3 py-1 text-xs font-bold text-violet-300 border border-violet-500/30">
                  {GameIcon && <GameIcon className="h-3.5 w-3.5" />}
                  {gameMeta?.title ?? room.gameId}
                </span>

                {activeModeLabel && (
                  <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200">
                    {activeModeLabel}
                  </span>
                )}

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                    room.isPublic
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-500/15 text-slate-300 border-white/15'
                  }`}
                >
                  {room.isPublic ? (
                    <>
                      <Globe className="h-3.5 w-3.5" />
                      Открытая
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      По коду
                    </>
                  )}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-white">
                {room.name}
              </h1>

              {/* Переключатель режимов прямо в комнате (для хоста) */}
              {isHost && gameMeta?.modes && gameMeta.modes.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {gameMeta.modes.map((mode) => {
                    const active = activeModeId === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => void onChangeGameMode(mode.id)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                            : 'border-white/10 bg-[#0B0E14]/70 text-slate-400 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Код комнаты и кнопки копирования */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 rounded-2xl border border-white/10 bg-[#0B0E14]/90 p-3.5">
              <div className="px-2 text-center sm:text-left">
                <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Код
                </span>
                <span className="font-mono text-3xl font-black tracking-[0.22em] text-cyan-300">
                  {room.code}
                </span>
              </div>

              <div className="flex gap-2">
                <ArcadeButton
                  size="sm"
                  variant="slate"
                  leftIcon={<Copy className="h-4 w-4" />}
                  onClick={handleCopyCode}
                >
                  Код
                </ArcadeButton>
                <ArcadeButton
                  size="sm"
                  variant="cyan"
                  leftIcon={<Link2 className="h-4 w-4" />}
                  onClick={handleCopyLink}
                >
                  Ссылка
                </ArcadeButton>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Сетка игроков */}
        <div className="mb-6 rounded-3xl border border-white/10 bg-[#131824]/95 p-5 sm:p-6 shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-cyan-400" />
              <h2 className="text-lg font-extrabold text-white">Игроки</h2>
            </div>
            <span className="rounded-xl bg-white/5 px-3 py-1 text-xs font-bold text-slate-300">
              {players.length} / {room.maxPlayers}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {players.map((player) => {
              const playerIsHost = player.uid === room.hostUid;
              const isMe = player.uid === currentUid;
              const readyState = playerIsHost || player.isReady;

              return (
                <motion.div
                  key={player.uid}
                  layout
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`relative flex items-center gap-3 rounded-2xl border p-3.5 transition ${
                    isMe
                      ? 'border-violet-500/45 bg-violet-500/10'
                      : 'border-white/10 bg-[#0B0E14]/80'
                  }`}
                >
                  <div className="relative">
                    <Avatar avatarId={player.avatar} size="md" />
                    {playerIsHost && (
                      <span
                        title="Хост"
                        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-md"
                      >
                        <Crown className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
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

                    <div className="mt-1">
                      {playerIsHost ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                          Хост
                        </span>
                      ) : readyState ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <Check className="h-3.5 w-3.5 stroke-3" />
                          Готов
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">
                          Не готов
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}

            {Array.from({ length: emptySlotsCount }).map((_, idx) => (
              <div
                key={`slot-${idx}`}
                className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 bg-[#0B0E14]/35 p-3.5 text-slate-600 min-h-20"
              >
                <UserPlus className="h-4 w-4" />
                <span className="text-xs font-semibold">Свободно</span>
              </div>
            ))}
          </div>
        </div>

        {/* Нижняя панель управления */}
        <div className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-[#131824]/95 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <ArcadeButton
              variant="danger"
              leftIcon={<LogOut className="h-4 w-4" />}
              loading={isLeaving}
              onClick={() => void handleLeaveClick()}
            >
              Выйти
            </ArcadeButton>

            {isHost && (
              <ArcadeButton
                variant="slate"
                leftIcon={
                  room.isPublic ? (
                    <Lock className="h-4 w-4 text-violet-300" />
                  ) : (
                    <Globe className="h-4 w-4 text-emerald-300" />
                  )
                }
                onClick={() => void onTogglePrivacy()}
              >
                {room.isPublic ? 'Скрыть комнату' : 'Открыть комнату'}
              </ArcadeButton>
            )}
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-1.5">
            {isHost ? (
              <>
                <ArcadeButton
                  variant="emerald"
                  size="lg"
                  disabled={!canStart}
                  loading={isStarting}
                  leftIcon={<Play className="h-5 w-5 fill-current" />}
                  onClick={() => void handleStartClick()}
                >
                  Начать игру
                </ArcadeButton>
                {startHint && (
                  <span className="text-center sm:text-right text-xs font-medium text-amber-300/90">
                    {startHint}
                  </span>
                )}
              </>
            ) : (
              <ArcadeButton
                variant={currentPlayer?.isReady ? 'slate' : 'emerald'}
                size="lg"
                loading={isTogglingReady}
                leftIcon={<Check className="h-5 w-5" strokeWidth={2.5} />}
                onClick={() => void handleReadyClick()}
              >
                {currentPlayer?.isReady ? 'Отменить готовность' : 'Готов'}
              </ArcadeButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}