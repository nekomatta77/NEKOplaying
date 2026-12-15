import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  DoorOpen,
  Gamepad2,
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
  const [joiningCode, setJoiningCode] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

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
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-arcade-glow">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-50" />

      <div className="relative z-10 mx-auto flex h-full w-full max-w-3xl flex-col gap-4 px-4 py-4 sm:py-6">
        {/* Верхняя панель */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-[#131824]/95 px-4 py-3 shadow-xl">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-cyan-500 shadow-lg shadow-violet-600/30">
              <Gamepad2 className="h-5 w-5 text-white" />
            </div>
            <span className="font-display text-xl font-black tracking-tight text-white">
              NEKO
              <span className="bg-linear-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
                verse
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>{onlineCount}</span>
            </div>

            <FullscreenControl />

            <button
              type="button"
              onClick={() => setIsEditProfileOpen(true)}
              className="group flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0B0E14]/80 py-1 pl-1 pr-3 transition hover:border-violet-500/40 cursor-pointer"
              title="Профиль"
            >
              <Avatar avatarId={profile.avatar} size="sm" />
              <span className="max-w-24 sm:max-w-30 truncate text-sm font-bold text-white">
                {profile.name}
              </span>
              <Pencil className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-violet-300" />
            </button>
          </div>
        </header>

        {/* Главная кнопка */}
        <div className="shrink-0">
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

        {/* Живой список открытых комнат (прокручивается только сам список при переполнении) */}
        <section className="flex min-h-0 flex-1 flex-col rounded-3xl border border-white/10 bg-[#131824]/95 p-4 sm:p-5 shadow-xl">
          <div className="mb-3.5 flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
                Комнаты
              </h2>
            </div>
            <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-bold text-slate-400">
              {publicRooms.length}
            </span>
          </div>

          {publicRooms.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/8 bg-[#0B0E14]/45 px-5 py-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-slate-500">
                <DoorOpen className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-400">
                Активных комнат пока нет
              </p>
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-0.5">
              {publicRooms.map((room) => {
                const gameMeta = getGameById(room.gameId);
                const GameIcon = gameMeta?.icon;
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
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#0B0E14]/80 p-3.5 transition hover:border-white/15"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={
                          gameMeta
                            ? {
                                backgroundImage: `linear-gradient(135deg, ${gameMeta.gradientFrom}, ${gameMeta.gradientTo})`,
                              }
                            : undefined
                        }
                      >
                        {GameIcon && <GameIcon className="h-5 w-5" />}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-bold text-white">
                            {gameMeta?.title ?? room.gameId}
                          </p>
                          {modeLabel && (
                            <span className="shrink-0 rounded-md bg-white/6 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                              {modeLabel}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                          <span className="truncate">{room.hostName}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
                            <Users className="h-3 w-3 text-cyan-400" />
                            {playersCount}/{room.maxPlayers}
                          </span>
                        </div>
                      </div>
                    </div>

                    <ArcadeButton
                      size="sm"
                      variant={canJoin ? 'emerald' : 'slate'}
                      disabled={!canJoin || isBusy}
                      loading={joiningCode === room.code}
                      onClick={() => void handleJoinFromList(room.code)}
                      className="shrink-0"
                    >
                      {isPlaying ? 'В игре' : isFull ? 'Мест нет' : 'Войти'}
                    </ArcadeButton>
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