import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Clock,
  DoorOpen,
  Gamepad2,
  Hash,
  Pencil,
  Plus,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import type { PlayerProfile, RoomData } from '../types/platform';
import { Avatar } from '../components/Avatars';
import { ArcadeButton } from '../components/ui/ArcadeButton';
import {
  CreateRoomModal,
  type CreateRoomGameOption,
} from '../components/modals/CreateRoomModal';
import { EditProfileModal } from '../components/modals/EditProfileModal';
import { GAMES_REGISTRY, getGameById } from '../games/registry';
import { normalizeRoomCode } from '../services/roomService';

interface LobbyScreenProps {
  profile: PlayerProfile;
  onlineCount: number;
  publicRooms: RoomData[];
  isBusy: boolean;
  onCreateRoom: (payload: {
    gameId: string;
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    minPlayers: number;
  }) => Promise<void>;
  onJoinRoom: (roomCode: string) => Promise<void>;
  onUpdateProfile: (nextProfile: PlayerProfile) => Promise<void> | void;
}

export function LobbyScreen({
  profile,
  onlineCount,
  publicRooms,
  isBusy,
  onCreateRoom,
  onJoinRoom,
  onUpdateProfile,
}: LobbyScreenProps) {
  const [joinCode, setJoinCode] = useState('');
  const [joiningCode, setJoiningCode] = useState<string | null>(null);
  const [selectedGameForCreate, setSelectedGameForCreate] =
    useState<CreateRoomGameOption | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCode);
    if (cleaned.length !== 4 || isBusy) return;
    setJoiningCode(cleaned);
    try {
      await onJoinRoom(cleaned);
    } finally {
      setJoiningCode(null);
    }
  };

  const handleJoinFromList = async (code: string) => {
    if (isBusy) return;
    setJoiningCode(code);
    try {
      await onJoinRoom(code);
    } finally {
      setJoiningCode(null);
    }
  };

  const handleConfirmCreate = async (payload: {
    name: string;
    isPublic: boolean;
    maxPlayers: number;
  }) => {
    if (!selectedGameForCreate) return;
    setIsCreating(true);
    try {
      await onCreateRoom({
        gameId: selectedGameForCreate.id,
        name: payload.name,
        isPublic: payload.isPublic,
        maxPlayers: payload.maxPlayers,
        minPlayers: selectedGameForCreate.minPlayers,
      });
      setSelectedGameForCreate(null);
    } finally {
      setIsCreating(false);
    }
  };

  const firstAvailableGame = GAMES_REGISTRY.find((g) => g.status === 'available');

  return (
    <div className="relative min-h-screen bg-arcade-glow pb-12">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-60" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-5">
        {/* Верхняя панель */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#131824]/90 px-5 py-3.5 shadow-xl backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-cyan-500 shadow-lg shadow-violet-600/30">
              <Gamepad2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="font-display text-xl font-black tracking-tight text-white">
                NEKO
                <span className="bg-linear-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
                  playing
                </span>
              </span>
              <p className="hidden sm:block text-xs text-slate-400">
                Игровое лобби
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Индикатор онлайна */}
            <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              <span>Онлайн: {onlineCount}</span>
            </div>

            {/* Профиль игрока */}
            <button
              type="button"
              onClick={() => setIsEditProfileOpen(true)}
              className="group flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#0B0E14]/80 py-1.5 pl-1.5 pr-3.5 transition hover:border-violet-500/40 hover:bg-[#192033] cursor-pointer"
              title="Редактировать профиль"
            >
              <Avatar avatarId={profile.avatar} size="sm" />
              <span className="max-w-30 truncate text-sm font-bold text-white">
                {profile.name}
              </span>
              <Pencil className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-violet-300" />
            </button>
          </div>
        </header>

        {/* Bento-сетка лобби */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Левая основная колонка: Каталог игр */}
          <section className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-violet-400" />
                <h2 className="text-xl font-extrabold text-white">Каталог игр</h2>
              </div>
              <span className="text-xs font-semibold text-slate-400">
                Выберите игру и создайте комнату
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {GAMES_REGISTRY.map((game, index) => {
                const Icon = game.icon;
                const isAvailable = game.status === 'available';

                return (
                  <motion.article
                    key={game.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.06 }}
                    className={`group flex flex-col overflow-hidden rounded-3xl border bg-[#131824]/95 shadow-xl transition ${
                      isAvailable
                        ? 'border-white/10 hover:border-violet-500/40'
                        : 'border-white/5 opacity-80'
                    }`}
                  >
                    {/* Градиентная обложка игры */}
                    <div
                      className="relative flex h-36 flex-col justify-between overflow-hidden p-5"
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${game.gradientFrom}, ${game.gradientTo})`,
                      }}
                    >
                      <div className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 rounded-full bg-white/10 blur-2xl" />

                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-black/25 backdrop-blur-md">
                          <Icon className="h-6 w-6 text-white" />
                        </div>

                        {isAvailable ? (
                          <span className="rounded-full border border-emerald-300/30 bg-black/35 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300 backdrop-blur-md">
                            Доступно
                          </span>
                        ) : (
                          <span className="rounded-full border border-white/20 bg-black/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-200 backdrop-blur-md">
                            Скоро
                          </span>
                        )}
                      </div>

                      <div className="relative z-10">
                        <h3 className="text-xl font-black text-white drop-shadow-sm">
                          {game.title}
                        </h3>
                        <p className="text-xs font-medium text-white/80">
                          {game.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Тело карточки */}
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <p className="mb-4 text-sm leading-relaxed text-slate-300">
                          {game.description}
                        </p>

                        <div className="mb-5 flex flex-wrap gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-300">
                            <Users className="h-3.5 w-3.5 text-cyan-400" />
                            {game.minPlayers}–{game.maxPlayers} игроков
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-300">
                            <Clock className="h-3.5 w-3.5 text-violet-400" />
                            {game.durationLabel}
                          </span>
                          {game.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-xl bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-400"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      {isAvailable ? (
                        <ArcadeButton
                          variant="violet"
                          fullWidth
                          leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" />}
                          disabled={isBusy}
                          onClick={() =>
                            setSelectedGameForCreate({
                              id: game.id,
                              title: game.title,
                              minPlayers: game.minPlayers,
                              maxPlayers: game.maxPlayers,
                            })
                          }
                        >
                          Создать комнату
                        </ArcadeButton>
                      ) : (
                        <ArcadeButton variant="slate" fullWidth disabled>
                          В разработке
                        </ArcadeButton>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>

          {/* Правая колонка: Вход по коду + Список открытых комнат */}
          <aside className="lg:col-span-5 xl:col-span-4 space-y-5">
            {/* Блок быстрого входа по коду */}
            <div className="rounded-3xl border border-white/10 bg-[#131824]/95 p-5 shadow-xl">
              <div className="mb-3 flex items-center gap-2">
                <Hash className="h-4 w-4 text-cyan-400" />
                <h2 className="text-base font-extrabold text-white">
                  Войти по коду комнаты
                </h2>
              </div>

              <form onSubmit={handleJoinByCode} className="flex gap-2.5">
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                  placeholder="ABCD"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-4 py-2.5 text-center font-mono text-lg font-black uppercase tracking-[0.28em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:text-slate-600 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                />
                <ArcadeButton
                  type="submit"
                  variant="cyan"
                  disabled={joinCode.length !== 4 || isBusy}
                  loading={joiningCode === joinCode && joinCode.length === 4}
                  className="shrink-0"
                >
                  Войти
                </ArcadeButton>
              </form>
            </div>

            {/* Живой список открытых комнат */}
            <div className="flex flex-col rounded-3xl border border-white/10 bg-[#131824]/95 p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-emerald-400" />
                  <h2 className="text-base font-extrabold text-white">
                    Открытые комнаты
                  </h2>
                </div>
                <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-bold text-slate-300">
                  {publicRooms.length}
                </span>
              </div>

              {publicRooms.length === 0 ? (
                <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 bg-[#0B0E14]/60 px-5 py-9 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-slate-400">
                    <DoorOpen className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-200">
                    Пока нет открытых комнат
                  </p>
                  <p className="mt-1 mb-4 text-xs text-slate-500">
                    Создайте первую — друзья сразу увидят её в этом списке
                  </p>
                  {firstAvailableGame && (
                    <ArcadeButton
                      size="sm"
                      variant="emerald"
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() =>
                        setSelectedGameForCreate({
                          id: firstAvailableGame.id,
                          title: firstAvailableGame.title,
                          minPlayers: firstAvailableGame.minPlayers,
                          maxPlayers: firstAvailableGame.maxPlayers,
                        })
                      }
                    >
                      Создать комнату
                    </ArcadeButton>
                  )}
                </div>
              ) : (
                <div className="space-y-3 max-h-135 overflow-y-auto pr-1">
                  {publicRooms.map((room) => {
                    const gameMeta = getGameById(room.gameId);
                    const playersCount = room.players
                      ? Object.keys(room.players).length
                      : 0;
                    const isFull = playersCount >= room.maxPlayers;
                    const isPlaying = room.status === 'playing';
                    const canJoin = !isFull && !isPlaying;

                    return (
                      <motion.div
                        key={room.code}
                        layout
                        initial={{ opacity: 0, scale: 0.97 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-3.5 transition hover:border-white/20"
                      >
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar avatarId={room.hostAvatar} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-white">
                                {room.name}
                              </p>
                              <p className="truncate text-xs text-slate-400">
                                {gameMeta?.title ?? room.gameId} • Хост:{' '}
                                <span className="text-slate-300">{room.hostName}</span>
                              </p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              isPlaying
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            }`}
                          >
                            {isPlaying ? 'В игре' : 'Ожидание'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1">
                              <Users className="h-3.5 w-3.5 text-cyan-400" />
                              {playersCount}/{room.maxPlayers}
                            </span>
                            <span className="rounded-lg bg-white/5 px-2 py-1 font-mono text-slate-400">
                              #{room.code}
                            </span>
                          </div>

                          <ArcadeButton
                            size="sm"
                            variant={canJoin ? 'emerald' : 'slate'}
                            disabled={!canJoin || isBusy}
                            loading={joiningCode === room.code}
                            onClick={() => void handleJoinFromList(room.code)}
                          >
                            {isPlaying
                              ? 'Идёт игра'
                              : isFull
                                ? 'Мест нет'
                                : 'Присоединиться'}
                          </ArcadeButton>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Модальные окна */}
      <CreateRoomModal
        isOpen={Boolean(selectedGameForCreate)}
        game={selectedGameForCreate}
        defaultHostName={profile.name}
        isSubmitting={isCreating}
        onClose={() => setSelectedGameForCreate(null)}
        onSubmit={handleConfirmCreate}
      />

      <EditProfileModal
        isOpen={isEditProfileOpen}
        profile={profile}
        onClose={() => setIsEditProfileOpen(false)}
        onSave={onUpdateProfile}
      />
    </div>
  );
}