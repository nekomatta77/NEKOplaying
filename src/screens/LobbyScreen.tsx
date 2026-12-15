import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  DoorOpen,
  Gamepad2,
  Hash,
  Pencil,
  Plus,
  Radio,
  Users,
} from 'lucide-react';
import type { PlayerProfile, RoomData } from '../types/platform';
import { Avatar } from '../components/Avatars';
import { ArcadeButton } from '../components/ui/ArcadeButton';
import { FullscreenControl } from '../components/ui/FullscreenControl';
import { CreateRoomModal } from '../components/modals/CreateRoomModal';
import { EditProfileModal } from '../components/modals/EditProfileModal';
import { getGameById, getGameModeLabel } from '../games/registry';
import { normalizeRoomCode } from '../services/roomService';

interface LobbyScreenProps {
  profile: PlayerProfile;
  onlineCount: number;
  publicRooms: RoomData[];
  isBusy: boolean;
  onCreateRoom: (payload: {
    gameId: string;
    gameMode?: string;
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
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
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
    gameId: string;
    gameMode?: string;
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    minPlayers: number;
  }) => {
    setIsCreating(true);
    try {
      await onCreateRoom(payload);
      setIsCreateModalOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-arcade-glow pb-12">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-55" />

      <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 pt-5">
        {/* Верхняя панель */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-[#131824]/90 px-4 sm:px-5 py-3.5 shadow-xl backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-cyan-500 shadow-lg shadow-violet-600/30">
              <Gamepad2 className="h-5 w-5 text-white" />
            </div>
            <span className="font-display text-xl font-black tracking-tight text-white">
              NEKO
              <span className="bg-linear-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
                playing
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              <span>Онлайн: {onlineCount}</span>
            </div>

            <FullscreenControl />

            <button
              type="button"
              onClick={() => setIsEditProfileOpen(true)}
              className="group flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0B0E14]/80 py-1.5 pl-1.5 pr-3 transition hover:border-violet-500/40 hover:bg-[#192033] cursor-pointer"
              title="Редактировать профиль"
            >
              <Avatar avatarId={profile.avatar} size="sm" />
              <span className="max-w-24 sm:max-w-30 truncate text-sm font-bold text-white">
                {profile.name}
              </span>
              <Pencil className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-violet-300" />
            </button>
          </div>
        </header>

        {/* Панель действий */}
        <section className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-6 flex items-center rounded-3xl border border-white/10 bg-[#131824]/95 p-4 shadow-xl">
            <ArcadeButton
              variant="violet"
              size="lg"
              fullWidth
              disabled={isBusy}
              leftIcon={<Plus className="h-5 w-5" strokeWidth={2.5} />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Создать игру
            </ArcadeButton>
          </div>

          <form
            onSubmit={handleJoinByCode}
            className="md:col-span-6 flex items-center gap-2.5 rounded-3xl border border-white/10 bg-[#131824]/95 p-4 shadow-xl"
          >
            <div className="relative flex-1">
              <Hash className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                maxLength={4}
                value={joinCode}
                onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                placeholder="Код комнаты"
                className="w-full rounded-xl border border-white/10 bg-[#0B0E14] py-3 pl-9 pr-3 text-center font-mono text-base font-black uppercase tracking-[0.22em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:text-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
              />
            </div>
            <ArcadeButton
              type="submit"
              variant="cyan"
              size="lg"
              disabled={joinCode.length !== 4 || isBusy}
              loading={joiningCode === joinCode && joinCode.length === 4}
              className="shrink-0"
            >
              Войти
            </ArcadeButton>
          </form>
        </section>

        {/* Живой список открытых комнат */}
        <section className="rounded-3xl border border-white/10 bg-[#131824]/95 p-5 sm:p-6 shadow-xl">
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
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 bg-[#0B0E14]/55 px-5 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-slate-400">
                <DoorOpen className="h-6 w-6" />
              </div>
              <p className="mb-4 text-sm font-bold text-slate-300">
                Пока нет открытых комнат
              </p>
              <ArcadeButton
                size="sm"
                variant="emerald"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => setIsCreateModalOpen(true)}
              >
                Создать игру
              </ArcadeButton>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {publicRooms.map((room) => {
                const gameMeta = getGameById(room.gameId);
                const modeLabel = getGameModeLabel(room.gameId, room.gameMode);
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
                    className="rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-4 transition hover:border-white/20"
                  >
                    <div className="mb-3.5 flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar avatarId={room.hostAvatar} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {room.name}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {gameMeta?.title ?? room.gameId}
                            {modeLabel ? ` · ${modeLabel}` : ''}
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
                        {isPlaying ? 'Идёт игра' : isFull ? 'Мест нет' : 'Войти'}
                      </ArcadeButton>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <CreateRoomModal
        isOpen={isCreateModalOpen}
        defaultHostName={profile.name}
        isSubmitting={isCreating}
        onClose={() => setIsCreateModalOpen(false)}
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