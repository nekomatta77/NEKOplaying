import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Globe, Lock, Sparkles, Users, X } from 'lucide-react';
import { ArcadeButton } from '../ui/ArcadeButton';

export interface CreateRoomGameOption {
  id: string;
  title: string;
  minPlayers: number;
  maxPlayers: number;
}

interface CreateRoomModalProps {
  isOpen: boolean;
  game: CreateRoomGameOption | null;
  defaultHostName: string;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    isPublic: boolean;
    maxPlayers: number;
  }) => Promise<void> | void;
}

export function CreateRoomModal({
  isOpen,
  game,
  defaultHostName,
  isSubmitting,
  onClose,
  onSubmit,
}: CreateRoomModalProps) {
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(8);

  useEffect(() => {
    if (isOpen && game) {
      setRoomName(`Комната ${defaultHostName}`);
      setIsPublic(true);
      setMaxPlayers(game.maxPlayers);
    }
  }, [isOpen, game, defaultHostName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!game || isSubmitting) return;
    void onSubmit({
      name: roomName.trim() || `Комната ${defaultHostName}`,
      isPublic,
      maxPlayers,
    });
  };

  return (
    <AnimatePresence>
      {isOpen && game && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isSubmitting && onClose()}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-[#131824] p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{game.title}</span>
                </div>
                <h2 className="text-xl font-extrabold text-white">Создать комнату</h2>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Закрыть окно"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Название комнаты */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Название комнаты
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={`Комната ${defaultHostName}`}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-4 py-3 text-sm font-medium text-white outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              {/* Приватность */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Доступ в комнату
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      isPublic
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                        : 'border-white/10 bg-[#0B0E14]/70 text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <Globe
                      className={`h-5 w-5 ${isPublic ? 'text-emerald-400' : 'text-slate-500'}`}
                    />
                    <span className="text-sm font-bold">Открытая</span>
                    <span className="text-xs text-slate-400">Видна всем в лобби</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      !isPublic
                        ? 'border-violet-500/60 bg-violet-500/10 text-white'
                        : 'border-white/10 bg-[#0B0E14]/70 text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <Lock
                      className={`h-5 w-5 ${!isPublic ? 'text-violet-400' : 'text-slate-500'}`}
                    />
                    <span className="text-sm font-bold">По коду</span>
                    <span className="text-xs text-slate-400">Только для друзей</span>
                  </button>
                </div>
              </div>

              {/* Лимит игроков */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Максимум игроков
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-sm font-bold text-white">
                    <Users className="h-3.5 w-3.5 text-cyan-400" />
                    {maxPlayers}
                  </span>
                </div>
                <input
                  type="range"
                  min={game.minPlayers}
                  max={game.maxPlayers}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full accent-violet-500 cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-xs text-slate-500">
                  <span>Мин: {game.minPlayers}</span>
                  <span>Макс: {game.maxPlayers}</span>
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <ArcadeButton
                  type="button"
                  variant="slate"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  Отмена
                </ArcadeButton>
                <ArcadeButton
                  type="submit"
                  variant="emerald"
                  loading={isSubmitting}
                  className="flex-1"
                >
                  Создать
                </ArcadeButton>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}