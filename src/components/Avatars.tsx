import { useId } from 'react';
import type { AvatarId } from '../types/platform';

export interface AvatarMeta {
  id: AvatarId;
  label: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
}

export const AVATAR_LIST: AvatarMeta[] = [
  {
    id: 'cyber-cat',
    label: 'Кибер-Кот',
    bgFrom: '#4C1D95',
    bgTo: '#1E1B4B',
    accent: '#22D3EE',
  },
  {
    id: 'fire-kitsune',
    label: 'Огненный Кицунэ',
    bgFrom: '#9A3412',
    bgTo: '#450A0A',
    accent: '#FBBF24',
  },
  {
    id: 'astro-shiba',
    label: 'Космо-Сиба',
    bgFrom: '#1D4ED8',
    bgTo: '#0F172A',
    accent: '#F59E0B',
  },
  {
    id: 'neon-panda',
    label: 'Неоновая Панда',
    bgFrom: '#065F46',
    bgTo: '#022C22',
    accent: '#34D399',
  },
  {
    id: 'glitch-bunny',
    label: 'Глитч-Кролик',
    bgFrom: '#9D174D',
    bgTo: '#3B0764',
    accent: '#F472B6',
  },
  {
    id: 'jade-dragon',
    label: 'Нефритовый Дракон',
    bgFrom: '#0F766E',
    bgTo: '#042F2E',
    accent: '#A3E635',
  },
  {
    id: 'arcane-owl',
    label: 'Аркан-Сова',
    bgFrom: '#4338CA',
    bgTo: '#1E1B4B',
    accent: '#FDE047',
  },
  {
    id: 'cyber-raccoon',
    label: 'Кибер-Енот',
    bgFrom: '#334155',
    bgTo: '#0F172A',
    accent: '#38BDF8',
  },
  {
    id: 'crystal-axolotl',
    label: 'Кристальный Аксолотль',
    bgFrom: '#BE185D',
    bgTo: '#4C0519',
    accent: '#FDA4AF',
  },
  {
    id: 'arctic-wolf',
    label: 'Северный Волк',
    bgFrom: '#0369A1',
    bgTo: '#082F49',
    accent: '#7DD3FC',
  },
  {
    id: 'arcade-frog',
    label: 'Аркадный Лягушонок',
    bgFrom: '#15803D',
    bgTo: '#052E16',
    accent: '#4ADE80',
  },
  {
    id: 'neon-phantom',
    label: 'Неоновый Фантом',
    bgFrom: '#6D28D9',
    bgTo: '#1E103C',
    accent: '#C084FC',
  },
];

export const DEFAULT_AVATAR_ID: AvatarId = 'cyber-cat';

const AVATAR_MAP: Record<AvatarId, AvatarMeta> = AVATAR_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AvatarId, AvatarMeta>
);

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && value in AVATAR_MAP;
}

export function getAvatarMeta(id: AvatarId): AvatarMeta {
  return AVATAR_MAP[id] ?? AVATAR_MAP[DEFAULT_AVATAR_ID];
}

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-24 h-24',
};

interface AvatarProps {
  avatarId: AvatarId;
  size?: AvatarSize;
  className?: string;
}

function renderMascotArt(id: AvatarId) {
  switch (id) {
    case 'cyber-cat':
      return (
        <g>
          {/* Уши */}
          <polygon points="22,42 26,16 44,30" fill="#1E293B" stroke="#A78BFA" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="74,42 70,16 52,30" fill="#1E293B" stroke="#A78BFA" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="27,36 29,23 39,31" fill="#22D3EE" opacity="0.85" />
          <polygon points="69,36 67,23 57,31" fill="#22D3EE" opacity="0.85" />
          {/* Голова */}
          <rect x="20" y="28" width="56" height="48" rx="22" fill="#1E293B" stroke="#A78BFA" strokeWidth="2.5" />
          {/* Неоновый визор */}
          <rect x="26" y="42" width="44" height="16" rx="8" fill="#0F172A" stroke="#22D3EE" strokeWidth="2" />
          <circle cx="38" cy="50" r="4" fill="#22D3EE" />
          <circle cx="58" cy="50" r="4" fill="#22D3EE" />
          {/* Нос и улыбка */}
          <polygon points="48,60 44,64 52,64" fill="#F472B6" />
          <path d="M41 67 Q48 72 55 67" fill="none" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'fire-kitsune':
      return (
        <g>
          {/* Большие лисьи уши */}
          <polygon points="20,44 18,14 44,28" fill="#F97316" />
          <polygon points="76,44 78,14 52,28" fill="#F97316" />
          <polygon points="24,38 23,21 38,30" fill="#FEF3C7" />
          <polygon points="72,38 73,21 58,30" fill="#FEF3C7" />
          {/* Голова */}
          <path d="M20 44 C20 26 76 26 76 44 C76 64 58 78 48 78 C38 78 20 64 20 44 Z" fill="#FB923C" />
          {/* Белые щёчки */}
          <path d="M22 52 Q36 52 48 76 Q30 74 22 52 Z" fill="#FFFBEB" />
          <path d="M74 52 Q60 52 48 76 Q66 74 74 52 Z" fill="#FFFBEB" />
          {/* Метка на лбу */}
          <path d="M48 30 L52 38 L48 42 L44 38 Z" fill="#EF4444" />
          {/* Глаза */}
          <path d="M31 48 Q37 43 43 48" fill="none" stroke="#451A03" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M53 48 Q59 43 65 48" fill="none" stroke="#451A03" strokeWidth="3.2" strokeLinecap="round" />
          {/* Нос */}
          <circle cx="48" cy="61" r="3.5" fill="#451A03" />
        </g>
      );

    case 'astro-shiba':
      return (
        <g>
          {/* Шлем космонавта */}
          <circle cx="48" cy="50" r="34" fill="#38BDF8" opacity="0.2" stroke="#93C5FD" strokeWidth="2.5" />
          {/* Уши сибы */}
          <polygon points="26,38 30,22 41,31" fill="#F59E0B" />
          <polygon points="70,38 66,22 55,31" fill="#F59E0B" />
          {/* Мордочка */}
          <circle cx="48" cy="52" r="23" fill="#F59E0B" />
          <ellipse cx="48" cy="59" rx="18" ry="14" fill="#FEF3C7" />
          {/* Бровки и глаза */}
          <circle cx="38" cy="44" r="2.2" fill="#FEF3C7" />
          <circle cx="58" cy="44" r="2.2" fill="#FEF3C7" />
          <circle cx="38" cy="51" r="3.5" fill="#1E293B" />
          <circle cx="58" cy="51" r="3.5" fill="#1E293B" />
          <circle cx="39" cy="50" r="1.2" fill="#FFFFFF" />
          <circle cx="59" cy="50" r="1.2" fill="#FFFFFF" />
          {/* Нос и рот */}
          <ellipse cx="48" cy="58" rx="4" ry="2.8" fill="#1E293B" />
          <path d="M43 63 Q48 67 53 63" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
          {/* Блик на шлеме */}
          <path d="M26 32 A26 26 0 0 1 42 20" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        </g>
      );

    case 'neon-panda':
      return (
        <g>
          {/* Уши */}
          <circle cx="27" cy="27" r="11" fill="#0F172A" stroke="#34D399" strokeWidth="2" />
          <circle cx="69" cy="27" r="11" fill="#0F172A" stroke="#34D399" strokeWidth="2" />
          {/* Голова */}
          <rect x="20" y="25" width="56" height="52" rx="26" fill="#F8FAFC" />
          {/* Пятна вокруг глаз */}
          <ellipse cx="36" cy="49" rx="9" ry="11" transform="rotate(-15 36 49)" fill="#0F172A" />
          <ellipse cx="60" cy="49" rx="9" ry="11" transform="rotate(15 60 49)" fill="#0F172A" />
          {/* Неоновые глаза */}
          <circle cx="37" cy="48" r="3.5" fill="#34D399" />
          <circle cx="59" cy="48" r="3.5" fill="#34D399" />
          {/* Нос и улыбка */}
          <ellipse cx="48" cy="60" rx="5" ry="3.2" fill="#0F172A" />
          <path d="M42 66 Q48 70 54 66" fill="none" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'glitch-bunny':
      return (
        <g>
          {/* Длинные уши */}
          <rect x="28" y="10" width="13" height="34" rx="6.5" fill="#FCE7F3" stroke="#F472B6" strokeWidth="2" />
          <rect x="55" y="10" width="13" height="34" rx="6.5" fill="#FCE7F3" stroke="#22D3EE" strokeWidth="2" />
          <rect x="32" y="16" width="5" height="22" rx="2.5" fill="#F472B6" />
          <rect x="59" y="16" width="5" height="22" rx="2.5" fill="#22D3EE" />
          {/* Голова */}
          <circle cx="48" cy="56" r="24" fill="#FDF2F8" />
          {/* Очки-глитч */}
          <rect x="29" y="47" width="16" height="11" rx="3" fill="#EC4899" />
          <rect x="51" y="47" width="16" height="11" rx="3" fill="#06B6D4" />
          <line x1="45" y1="52" x2="51" y2="52" stroke="#1E293B" strokeWidth="2.5" />
          {/* Носик и щёчки */}
          <polygon points="48,62 45,66 51,66" fill="#EC4899" />
          <path d="M43 69 Q48 73 53 69" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'jade-dragon':
      return (
        <g>
          {/* Рога */}
          <path d="M32 30 Q22 14 34 14 Q36 22 40 28 Z" fill="#FDE047" />
          <path d="M64 30 Q74 14 62 14 Q60 22 56 28 Z" fill="#FDE047" />
          {/* Ушки-плавники */}
          <polygon points="20,46 12,38 24,36" fill="#34D399" />
          <polygon points="76,46 84,38 72,36" fill="#34D399" />
          {/* Голова */}
          <rect x="22" y="26" width="52" height="50" rx="20" fill="#10B981" />
          {/* Чешуя-морда */}
          <rect x="28" y="54" width="40" height="20" rx="10" fill="#A7F3D0" />
          {/* Глаза */}
          <circle cx="36" cy="44" r="5" fill="#FEF08A" />
          <circle cx="60" cy="44" r="5" fill="#FEF08A" />
          <rect x="35" y="40" width="2.4" height="8" rx="1.2" fill="#064E3B" />
          <rect x="59" y="40" width="2.4" height="8" rx="1.2" fill="#064E3B" />
          {/* Ноздри и клыки */}
          <circle cx="42" cy="60" r="2" fill="#065F46" />
          <circle cx="54" cy="60" r="2" fill="#065F46" />
          <polygon points="36,68 40,68 38,73" fill="#FFFFFF" />
          <polygon points="56,68 60,68 58,73" fill="#FFFFFF" />
        </g>
      );

    case 'arcane-owl':
      return (
        <g>
          {/* Перья-ушки */}
          <polygon points="22,34 18,16 38,26" fill="#818CF8" />
          <polygon points="74,34 78,16 58,26" fill="#818CF8" />
          {/* Тело/Голова */}
          <circle cx="48" cy="51" r="27" fill="#6366F1" />
          {/* Большие совиные глаза */}
          <circle cx="36" cy="48" r="12" fill="#EEF2FF" stroke="#312E81" strokeWidth="2.5" />
          <circle cx="60" cy="48" r="12" fill="#EEF2FF" stroke="#312E81" strokeWidth="2.5" />
          <circle cx="37" cy="48" r="6" fill="#FACC15" />
          <circle cx="59" cy="48" r="6" fill="#FACC15" />
          <circle cx="37" cy="48" r="3" fill="#1E1B4B" />
          <circle cx="59" cy="48" r="3" fill="#1E1B4B" />
          {/* Клюв */}
          <polygon points="48,53 42,61 48,68 54,61" fill="#F59E0B" />
        </g>
      );

    case 'cyber-raccoon':
      return (
        <g>
          {/* Уши */}
          <circle cx="26" cy="29" r="10" fill="#64748B" />
          <circle cx="70" cy="29" r="10" fill="#64748B" />
          <circle cx="26" cy="29" r="5" fill="#CBD5E1" />
          <circle cx="70" cy="29" r="5" fill="#CBD5E1" />
          {/* Голова */}
          <ellipse cx="48" cy="52" rx="28" ry="24" fill="#94A3B8" />
          {/* Тёмная маска енота */}
          <path d="M21 48 Q35 37 48 47 Q61 37 75 48 Q66 60 48 55 Q30 60 21 48 Z" fill="#0F172A" />
          {/* Неоновые глаза */}
          <circle cx="36" cy="49" r="3.8" fill="#38BDF8" />
          <circle cx="60" cy="49" r="3.8" fill="#38BDF8" />
          {/* Светлая мордочка */}
          <ellipse cx="48" cy="63" rx="12" ry="9" fill="#E2E8F0" />
          <ellipse cx="48" cy="60" rx="4.5" ry="3" fill="#0F172A" />
          <path d="M43 66 Q48 70 53 66" fill="none" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'crystal-axolotl':
      return (
        <g>
          {/* Жабры по бокам */}
          <line x1="16" y1="36" x2="28" y2="42" stroke="#FB7185" strokeWidth="5" strokeLinecap="round" />
          <line x1="12" y1="50" x2="26" y2="50" stroke="#F43F5E" strokeWidth="5" strokeLinecap="round" />
          <line x1="16" y1="64" x2="28" y2="58" stroke="#FB7185" strokeWidth="5" strokeLinecap="round" />
          <line x1="80" y1="36" x2="68" y2="42" stroke="#FB7185" strokeWidth="5" strokeLinecap="round" />
          <line x1="84" y1="50" x2="70" y2="50" stroke="#F43F5E" strokeWidth="5" strokeLinecap="round" />
          <line x1="80" y1="64" x2="68" y2="58" stroke="#FB7185" strokeWidth="5" strokeLinecap="round" />
          {/* Голова */}
          <ellipse cx="48" cy="52" rx="25" ry="23" fill="#FECDD3" />
          {/* Кристалл на лбу */}
          <polygon points="48,31 53,39 48,44 43,39" fill="#38BDF8" />
          {/* Милые глаза */}
          <circle cx="37" cy="50" r="4" fill="#1E293B" />
          <circle cx="59" cy="50" r="4" fill="#1E293B" />
          <circle cx="38.5" cy="48.5" r="1.4" fill="#FFFFFF" />
          <circle cx="60.5" cy="48.5" r="1.4" fill="#FFFFFF" />
          {/* Улыбка */}
          <path d="M39 60 Q48 67 57 60" fill="none" stroke="#9F1239" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );

    case 'arctic-wolf':
      return (
        <g>
          {/* Острые уши */}
          <polygon points="22,42 24,14 43,28" fill="#E2E8F0" />
          <polygon points="74,42 72,14 53,28" fill="#E2E8F0" />
          <polygon points="26,36 27,21 38,30" fill="#38BDF8" />
          <polygon points="70,36 69,21 58,30" fill="#38BDF8" />
          {/* Голова */}
          <polygon points="20,44 30,26 66,26 76,44 64,74 48,80 32,74" fill="#F1F5F9" />
          {/* Серая шерсть сверху */}
          <polygon points="20,44 30,26 66,26 76,44 60,40 48,48 36,40" fill="#94A3B8" />
          {/* Глаза */}
          <polygon points="31,47 42,50 34,53" fill="#0EA5E9" />
          <polygon points="65,47 54,50 62,53" fill="#0EA5E9" />
          {/* Нос */}
          <polygon points="48,62 43,67 48,71 53,67" fill="#0F172A" />
        </g>
      );

    case 'arcade-frog':
      return (
        <g>
          {/* Большие глаза сверху */}
          <circle cx="32" cy="34" r="12" fill="#22C55E" />
          <circle cx="64" cy="34" r="12" fill="#22C55E" />
          <circle cx="32" cy="34" r="7.5" fill="#FFFFFF" />
          <circle cx="64" cy="34" r="7.5" fill="#FFFFFF" />
          <circle cx="33" cy="34" r="4" fill="#0F172A" />
          <circle cx="63" cy="34" r="4" fill="#0F172A" />
          {/* Голова */}
          <ellipse cx="48" cy="56" rx="30" ry="21" fill="#22C55E" />
          {/* Румянец */}
          <ellipse cx="29" cy="58" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.65" />
          <ellipse cx="67" cy="58" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.65" />
          {/* Широкая улыбка */}
          <path d="M32 58 Q48 70 64 58" fill="none" stroke="#052E16" strokeWidth="3" strokeLinecap="round" />
        </g>
      );

    case 'neon-phantom':
      return (
        <g>
          {/* Силуэт призрака */}
          <path
            d="M22 50 C22 24 74 24 74 50 L74 76 L64 68 L56 76 L48 68 L40 76 L32 68 L22 76 Z"
            fill="#EDE9FE"
            stroke="#C084FC"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Неоновые глаза */}
          <ellipse cx="38" cy="48" rx="5" ry="7" fill="#4C1D95" />
          <ellipse cx="58" cy="48" rx="5" ry="7" fill="#4C1D95" />
          <circle cx="39" cy="46" r="2" fill="#22D3EE" />
          <circle cx="59" cy="46" r="2" fill="#22D3EE" />
          {/* Весёлый рот */}
          <ellipse cx="48" cy="60" rx="5" ry="3.5" fill="#7C3AED" />
        </g>
      );
  }
}

export function Avatar({ avatarId, size = 'md', className = '' }: AvatarProps) {
  const meta = getAvatarMeta(avatarId);
  const gradId = useId();

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-white/15 shadow-lg ${SIZE_CLASSES[size]} ${className}`}
      title={meta.label}
    >
      <svg
        viewBox="0 0 96 96"
        className="h-full w-full block"
        role="img"
        aria-label={meta.label}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={meta.bgFrom} />
            <stop offset="100%" stopColor={meta.bgTo} />
          </linearGradient>
        </defs>
        <rect width="96" height="96" fill={`url(#${gradId})`} />
        <circle cx="80" cy="18" r="22" fill={meta.accent} opacity="0.14" />
        {renderMascotArt(meta.id)}
      </svg>
    </div>
  );
}