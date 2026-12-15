import type { CSSProperties } from 'react';

export type SpecialOverlayType =
  | 'none'
  | 'watermelon'
  | 'kiwi'
  | 'sprinkles'
  | 'matrix'
  | 'candy'
  | 'honeycomb'
  | 'stars'
  | 'gem'
  | 'pixel'
  | 'stitches'
  | 'stripes'
  | 'cracks'
  | 'chrome'
  | 'wave';

export interface AllClearStyle {
  id: string;
  name: string;
  background: string;
  borderTop: string;
  borderLeft: string;
  borderBottom: string;
  borderRight: string;
  glow: string;
  boardRing: string;
  badgeColor: string;
  shineOpacity?: number;
  overlay?: SpecialOverlayType;
}

/**
 * 30 уникальных тематических стилей блоков, открывающихся при полной очистке поля (ALL CLEAR).
 */
export const ALL_CLEAR_STYLES: readonly AllClearStyle[] = [
  {
    id: 'watermelon',
    name: 'Арбузный фреш',
    background: 'radial-gradient(circle at 45% 40%, #FF4D6D 0%, #E11D48 72%, #9F1239 100%)',
    borderTop: '#4ADE80',
    borderLeft: '#22C55E',
    borderBottom: '#15803D',
    borderRight: '#16A34A',
    glow: 'rgba(74, 222, 128, 0.55)',
    boardRing: 'rgba(74, 222, 128, 0.45)',
    badgeColor: '#4ADE80',
    overlay: 'watermelon',
  },
  {
    id: 'pure-gold',
    name: 'Золотой слиток',
    background: 'linear-gradient(135deg, #FEF08A 0%, #F59E0B 45%, #D97706 75%, #FDE047 100%)',
    borderTop: '#FEF9C3',
    borderLeft: '#FDE047',
    borderBottom: '#92400E',
    borderRight: '#B45309',
    glow: 'rgba(250, 204, 21, 0.65)',
    boardRing: 'rgba(250, 204, 21, 0.5)',
    badgeColor: '#FDE047',
    shineOpacity: 0.45,
    overlay: 'chrome',
  },
  {
    id: 'cyber-neon',
    name: 'Кибер-Неон',
    background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 55%, #083344 100%)',
    borderTop: '#22D3EE',
    borderLeft: '#E879F9',
    borderBottom: '#06B6D4',
    borderRight: '#D946EF',
    glow: 'rgba(34, 211, 238, 0.72)',
    boardRing: 'rgba(34, 211, 238, 0.55)',
    badgeColor: '#22D3EE',
    overlay: 'pixel',
  },
  {
    id: 'crystal-ice',
    name: 'Кристальный лёд',
    background: 'linear-gradient(145deg, #E0F2FE 0%, #7DD3FC 45%, #0284C7 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#BAE6FD',
    borderBottom: '#0369A1',
    borderRight: '#0284C7',
    glow: 'rgba(125, 211, 252, 0.65)',
    boardRing: 'rgba(125, 211, 252, 0.5)',
    badgeColor: '#7DD3FC',
    shineOpacity: 0.5,
    overlay: 'gem',
  },
  {
    id: 'volcanic-lava',
    name: 'Вулканическая лава',
    background: 'radial-gradient(circle at 50% 50%, #F97316 0%, #DC2626 48%, #271314 100%)',
    borderTop: '#FDBA74',
    borderLeft: '#FB923C',
    borderBottom: '#450A0A',
    borderRight: '#7F1D1D',
    glow: 'rgba(249, 115, 22, 0.68)',
    boardRing: 'rgba(249, 115, 22, 0.5)',
    badgeColor: '#FB923C',
    overlay: 'cracks',
  },
  {
    id: 'galaxy-nebula',
    name: 'Космос',
    background: 'linear-gradient(135deg, #312E81 0%, #7E22CE 52%, #0F172A 100%)',
    borderTop: '#C084FC',
    borderLeft: '#818CF8',
    borderBottom: '#1E1B4B',
    borderRight: '#4C1D95',
    glow: 'rgba(192, 132, 252, 0.65)',
    boardRing: 'rgba(168, 85, 247, 0.5)',
    badgeColor: '#C084FC',
    overlay: 'stars',
  },
  {
    id: 'emerald-gem',
    name: 'Изумрудный алмаз',
    background: 'linear-gradient(135deg, #6EE7B7 0%, #10B981 45%, #047857 100%)',
    borderTop: '#D1FAE5',
    borderLeft: '#6EE7B7',
    borderBottom: '#064E3B',
    borderRight: '#065F46',
    glow: 'rgba(16, 185, 129, 0.65)',
    boardRing: 'rgba(52, 211, 153, 0.5)',
    badgeColor: '#34D399',
    overlay: 'gem',
  },
  {
    id: 'strawberry-donut',
    name: 'Клубничный пончик',
    background: 'linear-gradient(145deg, #F9A8D4 0%, #EC4899 65%, #BE185D 100%)',
    borderTop: '#FCE7F3',
    borderLeft: '#FBCFE8',
    borderBottom: '#9D174D',
    borderRight: '#BE185D',
    glow: 'rgba(244, 114, 182, 0.6)',
    boardRing: 'rgba(244, 114, 182, 0.48)',
    badgeColor: '#F472B6',
    overlay: 'sprinkles',
  },
  {
    id: 'matrix-code',
    name: 'Матрица',
    background: 'linear-gradient(180deg, #052E16 0%, #02140A 100%)',
    borderTop: '#4ADE80',
    borderLeft: '#22C55E',
    borderBottom: '#14532D',
    borderRight: '#15803D',
    glow: 'rgba(34, 197, 94, 0.72)',
    boardRing: 'rgba(34, 197, 94, 0.55)',
    badgeColor: '#4ADE80',
    shineOpacity: 0.15,
    overlay: 'matrix',
  },
  {
    id: 'candy-cane',
    name: 'Карамельный леденец',
    background: 'repeating-linear-gradient(135deg, #FFFFFF 0px, #FFFFFF 6px, #F43F5E 6px, #F43F5E 12px)',
    borderTop: '#FFF1F2',
    borderLeft: '#FECDD3',
    borderBottom: '#9F1239',
    borderRight: '#BE123C',
    glow: 'rgba(251, 113, 133, 0.6)',
    boardRing: 'rgba(251, 113, 133, 0.45)',
    badgeColor: '#FDA4AF',
    overlay: 'candy',
  },
  {
    id: 'rainbow-prism',
    name: 'Радужная призма',
    background: 'linear-gradient(135deg, #F43F5E 0%, #F59E0B 25%, #10B981 50%, #3B82F6 75%, #A855F7 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#FDE68A',
    borderBottom: '#4C1D95',
    borderRight: '#1D4ED8',
    glow: 'rgba(168, 85, 247, 0.65)',
    boardRing: 'rgba(56, 189, 248, 0.55)',
    badgeColor: '#FDE047',
    shineOpacity: 0.4,
    overlay: 'chrome',
  },
  {
    id: 'toxic-plasma',
    name: 'Токсичная плазма',
    background: 'radial-gradient(circle at 45% 40%, #D9F99D 0%, #84CC16 55%, #365314 100%)',
    borderTop: '#ECFCCB',
    borderLeft: '#BEF264',
    borderBottom: '#1A2E05',
    borderRight: '#3F6212',
    glow: 'rgba(163, 230, 53, 0.72)',
    boardRing: 'rgba(163, 230, 53, 0.55)',
    badgeColor: '#A3E635',
    overlay: 'none',
  },
  {
    id: 'royal-marble',
    name: 'Белый мрамор',
    background: 'linear-gradient(135deg, #F8FAFC 0%, #E2E8F0 45%, #CBD5E1 72%, #F1F5F9 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#F8FAFC',
    borderBottom: '#64748B',
    borderRight: '#94A3B8',
    glow: 'rgba(226, 232, 240, 0.55)',
    boardRing: 'rgba(226, 232, 240, 0.45)',
    badgeColor: '#E2E8F0',
    overlay: 'cracks',
  },
  {
    id: 'retro-8bit',
    name: 'Ретро 8-bit',
    background: 'linear-gradient(180deg, #6366F1 0%, #4338CA 100%)',
    borderTop: '#A5B4FC',
    borderLeft: '#818CF8',
    borderBottom: '#1E1B4B',
    borderRight: '#312E81',
    glow: 'rgba(129, 140, 248, 0.65)',
    boardRing: 'rgba(129, 140, 248, 0.5)',
    badgeColor: '#818CF8',
    shineOpacity: 0.2,
    overlay: 'pixel',
  },
  {
    id: 'sakura-silk',
    name: 'Сакура',
    background: 'linear-gradient(145deg, #FCE7F3 0%, #F9A8D4 50%, #F472B6 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#FCE7F3',
    borderBottom: '#DB2777',
    borderRight: '#EC4899',
    glow: 'rgba(249, 168, 212, 0.65)',
    boardRing: 'rgba(249, 168, 212, 0.5)',
    badgeColor: '#F9A8D4',
    overlay: 'stars',
  },
  {
    id: 'honeycomb',
    name: 'Медовые соты',
    background: 'linear-gradient(145deg, #FDE68A 0%, #F59E0B 60%, #B45309 100%)',
    borderTop: '#FEF3C7',
    borderLeft: '#FCD34D',
    borderBottom: '#78350F',
    borderRight: '#92400E',
    glow: 'rgba(245, 158, 11, 0.65)',
    boardRing: 'rgba(245, 158, 11, 0.5)',
    badgeColor: '#FBBF24',
    overlay: 'honeycomb',
  },
  {
    id: 'electric-storm',
    name: 'Электрический шторм',
    background: 'radial-gradient(circle at 50% 45%, #38BDF8 0%, #1D4ED8 60%, #172554 100%)',
    borderTop: '#E0F2FE',
    borderLeft: '#7DD3FC',
    borderBottom: '#1E3A8A',
    borderRight: '#1D4ED8',
    glow: 'rgba(56, 189, 248, 0.78)',
    boardRing: 'rgba(56, 189, 248, 0.58)',
    badgeColor: '#38BDF8',
    overlay: 'cracks',
  },
  {
    id: 'ruby-heart',
    name: 'Рубин',
    background: 'linear-gradient(135deg, #FB7185 0%, #E11D48 48%, #881337 100%)',
    borderTop: '#FFE4E6',
    borderLeft: '#FDA4AF',
    borderBottom: '#4C0519',
    borderRight: '#881337',
    glow: 'rgba(225, 29, 72, 0.68)',
    boardRing: 'rgba(244, 63, 94, 0.52)',
    badgeColor: '#FB7185',
    overlay: 'gem',
  },
  {
    id: 'dark-chocolate',
    name: 'Шоколадная плитка',
    background: 'linear-gradient(145deg, #92400E 0%, #5C2B0E 55%, #3B1A08 100%)',
    borderTop: '#D97706',
    borderLeft: '#B45309',
    borderBottom: '#1F0C03',
    borderRight: '#2E1305',
    glow: 'rgba(217, 119, 6, 0.45)',
    boardRing: 'rgba(217, 119, 6, 0.45)',
    badgeColor: '#F59E0B',
    shineOpacity: 0.22,
    overlay: 'none',
  },
  {
    id: 'ocean-wave',
    name: 'Океанская волна',
    background: 'linear-gradient(160deg, #5EEAD4 0%, #0EA5E9 52%, #0369A1 100%)',
    borderTop: '#CCFBF1',
    borderLeft: '#99F6E4',
    borderBottom: '#0C4A6E',
    borderRight: '#075985',
    glow: 'rgba(20, 184, 166, 0.65)',
    boardRing: 'rgba(45, 212, 191, 0.5)',
    badgeColor: '#2DD4BF',
    overlay: 'wave',
  },
  {
    id: 'synthwave-sunset',
    name: 'Закат Майами',
    background: 'linear-gradient(180deg, #FDE047 0%, #FB7185 45%, #7C3AED 100%)',
    borderTop: '#FEF08A',
    borderLeft: '#FDBA74',
    borderBottom: '#4C1D95',
    borderRight: '#6D28D9',
    glow: 'rgba(244, 114, 182, 0.68)',
    boardRing: 'rgba(251, 113, 133, 0.52)',
    badgeColor: '#F472B6',
    overlay: 'stripes',
  },
  {
    id: 'tiger-stripe',
    name: 'Тигровый принт',
    background: 'repeating-linear-gradient(125deg, #F97316 0px, #F97316 7px, #1C1917 7px, #1C1917 11px)',
    borderTop: '#FDBA74',
    borderLeft: '#FB923C',
    borderBottom: '#7C2D12',
    borderRight: '#9A3412',
    glow: 'rgba(249, 115, 22, 0.6)',
    boardRing: 'rgba(249, 115, 22, 0.48)',
    badgeColor: '#FB923C',
    overlay: 'none',
  },
  {
    id: 'marshmallow',
    name: 'Снежный зефир',
    background: 'linear-gradient(135deg, #DDD6FE 0%, #FBCFE8 50%, #BAE6FD 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#FAF5FF',
    borderBottom: '#A78BFA',
    borderRight: '#F472B6',
    glow: 'rgba(221, 214, 254, 0.65)',
    boardRing: 'rgba(221, 214, 254, 0.5)',
    badgeColor: '#E9D5FF',
    shineOpacity: 0.4,
    overlay: 'none',
  },
  {
    id: 'liquid-chrome',
    name: 'Платиновый хром',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #94A3B8 32%, #F8FAFC 52%, #475569 78%, #E2E8F0 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#E2E8F0',
    borderBottom: '#334155',
    borderRight: '#475569',
    glow: 'rgba(203, 213, 225, 0.68)',
    boardRing: 'rgba(203, 213, 225, 0.52)',
    badgeColor: '#CBD5E1',
    shineOpacity: 0.55,
    overlay: 'chrome',
  },
  {
    id: 'kiwi-fresh',
    name: 'Киви-слайс',
    background: 'radial-gradient(circle at 50% 50%, #ECFCCB 0%, #84CC16 42%, #4D7C0F 100%)',
    borderTop: '#BEF264',
    borderLeft: '#A3E635',
    borderBottom: '#365314',
    borderRight: '#3F6212',
    glow: 'rgba(132, 204, 22, 0.6)',
    boardRing: 'rgba(132, 204, 22, 0.5)',
    badgeColor: '#A3E635',
    overlay: 'kiwi',
  },
  {
    id: 'amethyst-geode',
    name: 'Аметист',
    background: 'linear-gradient(135deg, #E9D5FF 0%, #9333EA 50%, #4C1D95 100%)',
    borderTop: '#F3E8FF',
    borderLeft: '#D8B4FE',
    borderBottom: '#3B0764',
    borderRight: '#581C87',
    glow: 'rgba(168, 85, 247, 0.72)',
    boardRing: 'rgba(168, 85, 247, 0.55)',
    badgeColor: '#C084FC',
    overlay: 'gem',
  },
  {
    id: 'autumn-maple',
    name: 'Осенний клён',
    background: 'linear-gradient(135deg, #FBBF24 0%, #EA580C 52%, #991B1B 100%)',
    borderTop: '#FDE68A',
    borderLeft: '#FDBA74',
    borderBottom: '#7F1D1D',
    borderRight: '#9A3412',
    glow: 'rgba(234, 88, 12, 0.62)',
    boardRing: 'rgba(234, 88, 12, 0.48)',
    badgeColor: '#FB923C',
    overlay: 'none',
  },
  {
    id: 'denim-stitch',
    name: 'Деним',
    background: 'linear-gradient(145deg, #3B82F6 0%, #1E40AF 65%, #172554 100%)',
    borderTop: '#93C5FD',
    borderLeft: '#60A5FA',
    borderBottom: '#172554',
    borderRight: '#1E3A8A',
    glow: 'rgba(59, 130, 246, 0.55)',
    boardRing: 'rgba(96, 165, 250, 0.48)',
    badgeColor: '#60A5FA',
    overlay: 'stitches',
  },
  {
    id: 'moonstone',
    name: 'Лунный камень',
    background: 'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #C7D2FE 40%, #6366F1 100%)',
    borderTop: '#FFFFFF',
    borderLeft: '#E0E7FF',
    borderBottom: '#3730A3',
    borderRight: '#4338CA',
    glow: 'rgba(199, 210, 254, 0.72)',
    boardRing: 'rgba(165, 180, 252, 0.55)',
    badgeColor: '#C7D2FE',
    shineOpacity: 0.45,
    overlay: 'stars',
  },
  {
    id: 'dragon-inferno',
    name: 'Инферно-Дракон',
    background: 'radial-gradient(circle at 50% 45%, #FDE047 0%, #EF4444 52%, #450A0A 100%)',
    borderTop: '#FEF08A',
    borderLeft: '#FACC15',
    borderBottom: '#B45309',
    borderRight: '#CA8A04',
    glow: 'rgba(250, 204, 21, 0.75)',
    boardRing: 'rgba(239, 68, 68, 0.58)',
    badgeColor: '#FDE047',
    overlay: 'gem',
  },
];

const STYLE_MAP: Record<string, AllClearStyle> = ALL_CLEAR_STYLES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, AllClearStyle>
);

export function getAllClearStyleById(id: string | null | undefined): AllClearStyle | null {
  if (!id) return null;
  return STYLE_MAP[id] ?? null;
}

/**
 * Детерминированно выбирает новый стиль без повторений по всем 30 стилям.
 * Шаг 7 взаимно прост с 30 (НОД(7, 30) = 1), поэтому перебираются все 30 вариантов.
 */
export function pickNextAllClearStyle(seed: number, allClearCount: number): AllClearStyle {
  const total = ALL_CLEAR_STYLES.length;
  const startOffset = Math.abs(seed) % total;
  const index = (startOffset + (allClearCount - 1) * 7) % total;
  return ALL_CLEAR_STYLES[index];
}

export function getSpecialOverlayStyle(overlay?: SpecialOverlayType): CSSProperties | null {
  switch (overlay) {
    case 'watermelon':
      return {
        backgroundImage:
          'radial-gradient(circle at 30% 34%, #1F2937 0 2px, transparent 2.4px), radial-gradient(circle at 68% 36%, #1F2937 0 2px, transparent 2.4px), radial-gradient(circle at 48% 66%, #1F2937 0 2px, transparent 2.4px)',
      };
    case 'kiwi':
      return {
        backgroundImage:
          'radial-gradient(circle at 32% 32%, #1C1917 0 1.6px, transparent 2px), radial-gradient(circle at 68% 32%, #1C1917 0 1.6px, transparent 2px), radial-gradient(circle at 32% 68%, #1C1917 0 1.6px, transparent 2px), radial-gradient(circle at 68% 68%, #1C1917 0 1.6px, transparent 2px)',
      };
    case 'sprinkles':
      return {
        backgroundImage:
          'radial-gradient(circle at 26% 32%, #FDE047 0 2px, transparent 2.5px), radial-gradient(circle at 72% 28%, #38BDF8 0 2px, transparent 2.5px), radial-gradient(circle at 52% 62%, #FFFFFF 0 2px, transparent 2.5px), radial-gradient(circle at 28% 72%, #4ADE80 0 2px, transparent 2.5px), radial-gradient(circle at 74% 70%, #C084FC 0 2px, transparent 2.5px)',
      };
    case 'stars':
      return {
        backgroundImage:
          'radial-gradient(circle at 25% 28%, rgba(255,255,255,0.95) 0 1.5px, transparent 2px), radial-gradient(circle at 74% 38%, rgba(255,255,255,0.85) 0 1.2px, transparent 1.8px), radial-gradient(circle at 42% 72%, rgba(255,255,255,0.9) 0 1.6px, transparent 2.2px)',
      };
    case 'matrix':
      return {
        backgroundImage:
          'repeating-linear-gradient(90deg, rgba(74,222,128,0.28) 0 2px, transparent 2px 6px), repeating-linear-gradient(0deg, rgba(74,222,128,0.16) 0 2px, transparent 2px 5px)',
      };
    case 'honeycomb':
      return {
        backgroundImage:
          'radial-gradient(circle at 50% 50%, transparent 0 42%, rgba(120,53,15,0.34) 44% 52%, transparent 54%)',
      };
    case 'gem':
      return {
        backgroundImage:
          'linear-gradient(135deg, rgba(255,255,255,0.45) 0 28%, transparent 28% 72%, rgba(0,0,0,0.2) 72% 100%)',
      };
    case 'pixel':
      return {
        backgroundImage:
          'linear-gradient(rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px)',
        backgroundSize: '6px 6px',
      };
    case 'stitches':
      return {
        border: '1.5px dashed rgba(254, 240, 138, 0.7)',
        inset: '3px',
        borderRadius: '4px',
      };
    case 'stripes':
      return {
        backgroundImage:
          'repeating-linear-gradient(180deg, transparent 0 5px, rgba(15,23,42,0.22) 5px 7px)',
      };
    case 'cracks':
      return {
        backgroundImage:
          'linear-gradient(52deg, transparent 44%, rgba(255,255,255,0.35) 48% 51%, transparent 55%), linear-gradient(-40deg, transparent 58%, rgba(254,240,138,0.3) 61% 63%, transparent 66%)',
      };
    case 'chrome':
      return {
        backgroundImage:
          'linear-gradient(120deg, transparent 15%, rgba(255,255,255,0.58) 38%, transparent 58%)',
      };
    case 'wave':
      return {
        backgroundImage:
          'radial-gradient(ellipse at 50% 115%, rgba(255,255,255,0.42) 0 42%, transparent 45%)',
      };
    case 'candy':
    case 'none':
    default:
      return null;
  }
}