import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, User, X } from 'lucide-react';
import type { AvatarId, PlayerProfile } from '../../types/platform';
import { AVATAR_LIST, Avatar } from '../Avatars';
import { ArcadeButton } from '../ui/ArcadeButton';

interface EditProfileModalProps {
  isOpen: boolean;
  profile: PlayerProfile;
  onClose: () => void;
  onSave: (nextProfile: PlayerProfile) => Promise<void> | void;
}

export function EditProfileModal({
  isOpen,
  profile,
  onClose,
  onSave,
}: EditProfileModalProps) {
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState<AvatarId>(profile.avatar);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(profile.name);
      setAvatar(profile.avatar);
      setError(null);
    }
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2 || cleaned.length > 16) {
      setError('Логин должен содержать от 2 до 16 символов.');
      return;
    }

    setSaving(true);
    try {
      await onSave({ name: cleaned, avatar });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !saving && onClose()}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-lg rounded-3xl border border-white/10 bg-[#131824] p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
                  <User className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-extrabold text-white">Редактировать профиль</h2>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Закрыть окно"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#0B0E14]/80 p-4">
                <Avatar avatarId={avatar} size="lg" />
                <div className="flex-1">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Ваш игровой ник
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Введите ник..."
                    className="w-full rounded-xl border border-white/10 bg-[#131824] px-3.5 py-2.5 text-sm font-semibold text-white outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25"
                  />
                  {error && <p className="mt-1.5 text-xs font-medium text-rose-400">{error}</p>}
                </div>
              </div>

              <div>
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Выберите аватар
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                  {AVATAR_LIST.map((item) => {
                    const selected = avatar === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setAvatar(item.id)}
                        className={`relative flex items-center justify-center rounded-2xl p-1 transition cursor-pointer ${
                          selected
                            ? 'bg-violet-500/25 ring-2 ring-violet-400 scale-105'
                            : 'bg-[#0B0E14]/60 hover:bg-white/5 ring-1 ring-white/5'
                        }`}
                        title={item.label}
                      >
                        <Avatar avatarId={item.id} size="md" className="w-full h-auto aspect-square" />
                        {selected && (
                          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-white shadow">
                            <Check className="h-3 w-3 stroke-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <ArcadeButton
                  type="button"
                  variant="slate"
                  onClick={onClose}
                  disabled={saving}
                  className="flex-1"
                >
                  Отмена
                </ArcadeButton>
                <ArcadeButton
                  type="submit"
                  variant="violet"
                  loading={saving}
                  className="flex-1"
                >
                  Сохранить
                </ArcadeButton>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}