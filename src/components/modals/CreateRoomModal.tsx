import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Globe, Lock, Users, X } from 'lucide-react';
import { GAMES_REGISTRY } from '../../games/registry';
import { ArcadeButton } from '../ui/ArcadeButton';

interface CreateRoomModalProps {
  isOpen: boolean;
  defaultHostName: string;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    gameId: string;
    gameMode?: string;
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    minPlayers: number;
  }) => Promise<void> | void;
}

export function CreateRoomModal({
  isOpen,
  defaultHostName,
  isSubmitting,
  onClose,
  onSubmit,
}: CreateRoomModalProps) {
  const defaultGame =
    GAMES_REGISTRY.find((g) => g.status === 'available') ?? GAMES_REGISTRY[0];

  const [selectedGameId, setSelectedGameId] = useState(defaultGame.id);
  const [selectedMode, setSelectedMode] = useState<string | undefined>(
    defaultGame.defaultMode
  );
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(defaultGame.maxPlayers);

  const selectedGame =
    GAMES_REGISTRY.find((g) => g.id === selectedGameId) ?? defaultGame;

  useEffect(() => {
    if (isOpen) {
      setSelectedGameId(defaultGame.id);
      setSelectedMode(defaultGame.defaultMode);
      setRoomName(`Комната ${defaultHostName}`);
      setIsPublic(true);
      setMaxPlayers(defaultGame.maxPlayers);
    }
  }, [
    isOpen,
    defaultGame.id,
    defaultGame.defaultMode,
    defaultGame.maxPlayers,
    defaultHostName,
  ]);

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

  const handleSelectGame = (gameId: string) => {
    const target = GAMES_REGISTRY.find((g) => g.id === gameId);
    if (!target || target.status !== 'available') return;
    setSelectedGameId(target.id);
    setSelectedMode(target.defaultMode);
    setMaxPlayers(target.maxPlayers);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || selectedGame.status !== 'available') return;
    void onSubmit({
      gameId: selectedGame.id,
      gameMode: selectedGame.modes ? selectedMode ?? selectedGame.defaultMode : undefined,
      name: roomName.trim() || `Комната ${defaultHostName}`,
      isPublic,
      maxPlayers,
      minPlayers: selectedGame.minPlayers,
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isSubmitting && onClose()}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/10 bg-[#131824] p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-white">Создать игру</h2>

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
              {/* Выбор игры */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Игра
                </label>
                <div className="space-y-2">
                  {GAMES_REGISTRY.map((game) => {
                    const Icon = game.icon;
                    const isAvailable = game.status === 'available';
                    const isSelected = selectedGame.id === game.id;

                    return (
                      <button
                        key={game.id}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => handleSelectGame(game.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                          !isAvailable
                            ? 'border-white/5 bg-[#0B0E14]/40 opacity-50 cursor-not-allowed'
                            : isSelected
                              ? 'border-violet-500/70 bg-violet-500/12 text-white cursor-pointer'
                              : 'border-white/10 bg-[#0B0E14]/70 text-slate-300 hover:border-white/20 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                            style={{
                              backgroundImage: `linear-gradient(135deg, ${game.gradientFrom}, ${game.gradientTo})`,
                            }}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <span className="truncate text-sm font-bold text-white">
                            {game.title}
                          </span>
                        </div>

                        {!isAvailable ? (
                          <span className="shrink-0 rounded-lg bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-400">
                            Скоро
                          </span>
                        ) : isSelected ? (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-500 text-white">
                            <Check className="h-3.5 w-3.5 stroke-3" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Режим игры (если у игры несколько режимов) */}
              {selectedGame.modes && selectedGame.modes.length > 0 && (
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Режим
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {selectedGame.modes.map((mode) => {
                      const active =
                        (selectedMode ?? selectedGame.defaultMode) === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setSelectedMode(mode.id)}
                          className={`rounded-xl border px-2.5 py-2.5 text-center text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                              : 'border-white/10 bg-[#0B0E14]/70 text-slate-400 hover:border-white/20 hover:text-slate-200'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
                  className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-4 py-2.5 text-sm font-medium text-white outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              {/* Приватность */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Доступ
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold transition cursor-pointer ${
                      isPublic
                        ? 'border-emerald-500/60 bg-emerald-500/12 text-white'
                        : 'border-white/10 bg-[#0B0E14]/70 text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <Globe
                      className={`h-4 w-4 ${isPublic ? 'text-emerald-400' : 'text-slate-500'}`}
                    />
                    <span>Открытая</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold transition cursor-pointer ${
                      !isPublic
                        ? 'border-violet-500/60 bg-violet-500/12 text-white'
                        : 'border-white/10 bg-[#0B0E14]/70 text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <Lock
                      className={`h-4 w-4 ${!isPublic ? 'text-violet-400' : 'text-slate-500'}`}
                    />
                    <span>По коду</span>
                  </button>
                </div>
              </div>

              {/* Лимит игроков */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Максимум игроков
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-0.5 text-sm font-bold text-white">
                    <Users className="h-3.5 w-3.5 text-cyan-400" />
                    {maxPlayers}
                  </span>
                </div>
                <input
                  type="range"
                  min={selectedGame.minPlayers}
                  max={selectedGame.maxPlayers}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full accent-violet-500 cursor-pointer"
                />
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