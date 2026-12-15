import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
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
  const availableGames = GAMES_REGISTRY.filter((g) => g.status === 'available');
  const defaultGame = availableGames[0] ?? GAMES_REGISTRY[0];

  const [selectedGameId, setSelectedGameId] = useState(defaultGame.id);
  const [selectedMode, setSelectedMode] = useState<string | undefined>(
    defaultGame.defaultMode
  );
  const [maxPlayers, setMaxPlayers] = useState(4);

  const selectedGame =
    availableGames.find((g) => g.id === selectedGameId) ?? defaultGame;

  useEffect(() => {
    if (isOpen) {
      setSelectedGameId(defaultGame.id);
      setSelectedMode(defaultGame.defaultMode);
      setMaxPlayers(Math.min(4, defaultGame.maxPlayers));
    }
  }, [isOpen, defaultGame.id, defaultGame.defaultMode, defaultGame.maxPlayers]);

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
    const target = availableGames.find((g) => g.id === gameId);
    if (!target) return;
    setSelectedGameId(target.id);
    setSelectedMode(target.defaultMode);
    setMaxPlayers((prev) =>
      Math.max(target.minPlayers, Math.min(prev, target.maxPlayers))
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    void onSubmit({
      gameId: selectedGame.id,
      gameMode: selectedGame.modes
        ? selectedMode ?? selectedGame.defaultMode
        : undefined,
      name: defaultHostName,
      isPublic: true,
      maxPlayers,
      minPlayers: selectedGame.minPlayers,
    });
  };

  const playerOptions: number[] = [];
  for (let n = selectedGame.minPlayers; n <= selectedGame.maxPlayers; n += 1) {
    playerOptions.push(n);
  }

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
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 w-full max-w-sm rounded-3xl border border-white/10 bg-[#131824] p-5 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white">Новая игра</h2>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Компактный выбор игры */}
              <div className="grid grid-cols-2 gap-2.5">
                {availableGames.map((game) => {
                  const Icon = game.icon;
                  const isSelected = selectedGame.id === game.id;

                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => handleSelectGame(game.id)}
                      className={`flex flex-col items-center gap-2.5 rounded-2xl border p-4 text-center transition cursor-pointer ${
                        isSelected
                          ? 'border-violet-400/70 bg-violet-500/14 shadow-[0_0_24px_-6px_rgba(139,92,246,0.45)]'
                          : 'border-white/8 bg-[#0B0E14]/75 hover:border-white/20'
                      }`}
                    >
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${game.gradientFrom}, ${game.gradientTo})`,
                        }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-bold text-white">
                        {game.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Режим */}
              {selectedGame.modes && selectedGame.modes.length > 0 && (
                <div>
                  <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Режим
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/8 bg-[#0B0E14]/80 p-1">
                    {selectedGame.modes.map((mode) => {
                      const active =
                        (selectedMode ?? selectedGame.defaultMode) === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setSelectedMode(mode.id)}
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
                </div>
              )}

              {/* Количество игроков */}
              <div>
                <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Игроков
                </span>
                <div className="grid grid-cols-7 gap-1.5">
                  {playerOptions.map((count) => {
                    const active = maxPlayers === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setMaxPlayers(count)}
                        className={`rounded-xl border py-2 font-mono text-sm font-black transition cursor-pointer ${
                          active
                            ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                            : 'border-white/8 bg-[#0B0E14]/70 text-slate-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {count}
                      </button>
                    );
                  })}
                </div>
              </div>

              <ArcadeButton
                type="submit"
                variant="emerald"
                size="lg"
                fullWidth
                loading={isSubmitting}
              >
                Создать комнату
              </ArcadeButton>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}