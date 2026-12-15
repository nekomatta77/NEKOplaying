import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Dices,
  Gamepad2,
  Sparkles,
  Ticket,
} from 'lucide-react';
import type { AvatarId, PlayerProfile } from '../types/platform';
import {
  AVATAR_LIST,
  Avatar,
  DEFAULT_AVATAR_ID,
  getAvatarMeta,
} from '../components/Avatars';
import { ArcadeButton } from '../components/ui/ArcadeButton';

interface AuthScreenProps {
  initialProfile?: PlayerProfile | null;
  inviteRoomCode?: string | null;
  onComplete: (profile: PlayerProfile) => void;
}

export function AuthScreen({
  initialProfile,
  inviteRoomCode,
  onComplete,
}: AuthScreenProps) {
  const [name, setName] = useState(initialProfile?.name ?? '');
  const [avatar, setAvatar] = useState<AvatarId>(
    initialProfile?.avatar ?? DEFAULT_AVATAR_ID
  );
  const [error, setError] = useState<string | null>(null);

  const selectedMeta = getAvatarMeta(avatar);

  const handleRandomAvatar = () => {
    const others = AVATAR_LIST.filter((item) => item.id !== avatar);
    const next = others[Math.floor(Math.random() * others.length)];
    if (next) setAvatar(next.id);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError('Логин должен быть не короче 2 символов.');
      return;
    }
    if (cleaned.length > 16) {
      setError('Логин не должен превышать 16 символов.');
      return;
    }
    onComplete({ name: cleaned, avatar });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-arcade-glow px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-arcade-grid opacity-70" />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 w-full max-w-xl"
      >
        {/* Логотип */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/30 bg-linear-to-br from-violet-600 to-cyan-500 shadow-[0_0_32px_rgba(139,92,246,0.45)]">
            <Gamepad2 className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            NEKO<span className="bg-linear-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">playing</span>
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Быстрые мультиплеерные игры для компании — без регистраций и паролей
          </p>
        </div>

        {/* Баннер приглашения по ссылке */}
        {inviteRoomCode && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 flex items-center justify-center gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-200"
          >
            <Ticket className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              Вас пригласили в комнату{' '}
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-mono font-extrabold tracking-widest text-emerald-300">
                {inviteRoomCode}
              </span>
            </span>
          </motion.div>
        )}

        {/* Bento-карточка входа */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-white/10 bg-[#131824]/95 p-6 sm:p-7 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl"
        >
          <div className="mb-6 flex flex-col sm:flex-row items-center gap-5 rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-4 sm:p-5">
            <div className="relative">
              <motion.div
                key={avatar}
                initial={{ scale: 0.88, rotate: -4 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              >
                <Avatar avatarId={avatar} size="xl" className="ring-2 ring-violet-500/50" />
              </motion.div>
              <button
                type="button"
                onClick={handleRandomAvatar}
                title="Случайный аватар"
                className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#1A2133] text-slate-200 shadow-lg transition hover:bg-violet-600 hover:text-white cursor-pointer"
              >
                <Dices className="h-4 w-4" />
              </button>
            </div>

            <div className="w-full flex-1">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="player-login"
                  className="text-xs font-bold uppercase tracking-wider text-slate-400"
                >
                  Ваш логин
                </label>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-300">
                  <Sparkles className="h-3 w-3" />
                  {selectedMeta.label}
                </span>
              </div>

              <input
                id="player-login"
                type="text"
                autoFocus
                maxLength={16}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Например: NekoMaster"
                className="w-full rounded-xl border border-white/10 bg-[#131824] px-4 py-3 text-base font-bold text-white placeholder:font-normal placeholder:text-slate-500 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25"
              />

              <div className="mt-1.5 flex items-center justify-between text-xs">
                {error ? (
                  <span className="font-medium text-rose-400">{error}</span>
                ) : (
                  <span className="text-slate-500">От 2 до 16 символов</span>
                )}
                <span className="font-mono text-slate-500">{name.trim().length}/16</span>
              </div>
            </div>
          </div>

          {/* Сетка 12 аватаров */}
          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Выберите аватар
              </span>
              <span className="text-xs text-slate-500">12 маскотов</span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              {AVATAR_LIST.map((item) => {
                const isSelected = avatar === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAvatar(item.id)}
                    title={item.label}
                    className={`group relative rounded-2xl p-1 transition cursor-pointer ${
                      isSelected
                        ? 'bg-violet-500/25 ring-2 ring-violet-400 scale-[1.04]'
                        : 'bg-[#0B0E14]/70 ring-1 ring-white/5 hover:bg-white/5 hover:ring-white/20'
                    }`}
                  >
                    <Avatar
                      avatarId={item.id}
                      size="md"
                      className="h-auto w-full aspect-square"
                    />
                    {isSelected && (
                      <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-white shadow-md">
                        <Check className="h-3 w-3 stroke-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <ArcadeButton
            type="submit"
            variant={inviteRoomCode ? 'emerald' : 'violet'}
            size="lg"
            fullWidth
            rightIcon={<ArrowRight className="h-5 w-5" />}
          >
            {inviteRoomCode ? `Войти в комнату ${inviteRoomCode}` : 'Войти в лобби'}
          </ArcadeButton>
        </form>
      </motion.div>
    </div>
  );
}