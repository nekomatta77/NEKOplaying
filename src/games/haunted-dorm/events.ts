import type { DormEventId, HauntedDormState } from './types';

export interface DormEventMeta {
  id: DormEventId;
  title: string;
  shortDesc: string;
  durationMs: number;
  weight: number;
  accent: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  vignetteRgba: string;
}

export const DORM_EVENTS: readonly DormEventMeta[] = [
  {
    id: 'blood_moon',
    title: 'КРОВАВАЯ ЛУНА',
    shortDesc: 'Охотник сильнее (+20% урон, +12% бег), доход золота +30%',
    durationMs: 18_000,
    weight: 14,
    accent: '#FB7185',
    bgClass: 'bg-rose-950/90',
    borderClass: 'border-rose-400/60',
    textClass: 'text-rose-200',
    vignetteRgba: 'rgba(225, 29, 72, 0.25)',
  },
  {
    id: 'gold_rush',
    title: 'ЗОЛОТОЙ ДОЖДЬ',
    shortDesc: '+50% ко всем доходам золота и энергии',
    durationMs: 15_000,
    weight: 12,
    accent: '#FACC15',
    bgClass: 'bg-amber-950/90',
    borderClass: 'border-amber-400/60',
    textClass: 'text-amber-200',
    vignetteRgba: 'rgba(250, 204, 21, 0.16)',
  },
  {
    id: 'blackout',
    title: 'БЛЭКАУТ',
    shortDesc: 'Коридоры в темноте, виден только свет комнат и аура Охотника',
    durationMs: 15_000,
    weight: 10,
    accent: '#94A3B8',
    bgClass: 'bg-slate-950/95',
    borderClass: 'border-slate-500/60',
    textClass: 'text-slate-200',
    vignetteRgba: 'rgba(2, 6, 23, 0.55)',
  },
  {
    id: 'magnetic_storm',
    title: 'МАГНИТНАЯ БУРЯ',
    shortDesc: 'Энергия приставок x2, дальность Тесла-вышек +25%',
    durationMs: 16_000,
    weight: 11,
    accent: '#22D3EE',
    bgClass: 'bg-cyan-950/90',
    borderClass: 'border-cyan-400/60',
    textClass: 'text-cyan-200',
    vignetteRgba: 'rgba(34, 211, 238, 0.18)',
  },
  {
    id: 'anomaly_fog',
    title: 'АНОМАЛЬНЫЙ ТУМАН',
    shortDesc: 'Охотник: +15% уклонение от снарядов, но -12% скорость',
    durationMs: 18_000,
    weight: 10,
    accent: '#A78BFA',
    bgClass: 'bg-indigo-950/90',
    borderClass: 'border-indigo-400/60',
    textClass: 'text-indigo-200',
    vignetteRgba: 'rgba(139, 92, 246, 0.22)',
  },
  {
    id: 'hunter_frenzy',
    title: 'ОХОТНИЧИЙ АЗАРТ',
    shortDesc: 'Охотник: +35% скорость, +20% душ, но +15% урона от турелей',
    durationMs: 15_000,
    weight: 10,
    accent: '#F97316',
    bgClass: 'bg-orange-950/90',
    borderClass: 'border-orange-400/60',
    textClass: 'text-orange-200',
    vignetteRgba: 'rgba(249, 115, 22, 0.2)',
  },
  {
    id: 'energy_crisis',
    title: 'ЭНЕРГОКРИЗИС',
    shortDesc: 'Скидка 25% на все постройки и улучшения',
    durationMs: 14_000,
    weight: 9,
    accent: '#34D399',
    bgClass: 'bg-emerald-950/90',
    borderClass: 'border-emerald-400/60',
    textClass: 'text-emerald-200',
    vignetteRgba: 'rgba(16, 185, 129, 0.15)',
  },
  {
    id: 'regen_surge',
    title: 'ПРИЛИВ РЕГЕНЕРАЦИИ',
    shortDesc: 'Двери и кровати чинятся на +3% HP/с, Рем-столы x1.5',
    durationMs: 15_000,
    weight: 10,
    accent: '#4ADE80',
    bgClass: 'bg-teal-950/90',
    borderClass: 'border-teal-400/60',
    textClass: 'text-teal-200',
    vignetteRgba: 'rgba(45, 212, 191, 0.16)',
  },
  {
    id: 'thunderstorm',
    title: 'ГРОЗОВОЙ ФРОНТ',
    shortDesc: 'Каждые 3с молния бьёт по карте или Охотнику и раскрывает его',
    durationMs: 16_000,
    weight: 8,
    accent: '#38BDF8',
    bgClass: 'bg-sky-950/90',
    borderClass: 'border-sky-400/60',
    textClass: 'text-sky-200',
    vignetteRgba: 'rgba(56, 189, 248, 0.2)',
  },
  {
    id: 'night_jackpot',
    title: 'НОЧНОЙ ДЖЕКПОТ',
    shortDesc: 'В коридорах 2 ценных ящика, Клевер и Банкомат дают x2',
    durationMs: 12_000,
    weight: 6,
    accent: '#FDE047',
    bgClass: 'bg-yellow-950/90',
    borderClass: 'border-yellow-400/65',
    textClass: 'text-yellow-100',
    vignetteRgba: 'rgba(250, 204, 21, 0.2)',
  },
];

const EVENT_MAP: Record<DormEventId, DormEventMeta> = DORM_EVENTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DormEventId, DormEventMeta>
);

export function getDormEventMeta(id: DormEventId): DormEventMeta {
  return EVENT_MAP[id];
}

export function getActiveEventId(
  state: HauntedDormState | null,
  nowMs: number
): DormEventId | null {
  const ev = state?.activeEvent;
  if (!ev) return null;
  if (nowMs >= ev.startedAt && nowMs < ev.endsAt) {
    return ev.id;
  }
  return null;
}

export function isEventActive(
  state: HauntedDormState | null,
  id: DormEventId,
  nowMs: number
): boolean {
  return getActiveEventId(state, nowMs) === id;
}

export function pickWeightedRandomEvent(
  excludeId: DormEventId | null
): DormEventMeta {
  const pool = excludeId
    ? DORM_EVENTS.filter((e) => e.id !== excludeId)
    : [...DORM_EVENTS];
  const totalWeight = pool.reduce((sum, e) => sum + e.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const item of pool) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return pool[0];
}