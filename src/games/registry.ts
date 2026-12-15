import type { ComponentType } from 'react';
import { LayoutGrid, Zap, type LucideIcon } from 'lucide-react';
import type { GameComponentProps, RoomPlayer } from '../types/platform';
import { BlockBlastGame } from './block-blast/BlockBlastGame';
import { createInitialBlockBlastState } from './block-blast/sync';
import { ReactionDuelGame } from './reaction-duel/ReactionDuelGame';
import { createInitialReactionState } from './reaction-duel/sync';

export type GameAvailability = 'available' | 'coming_soon';

export interface GameModeOption {
  id: string;
  label: string;
}

export interface GameModule {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  durationLabel: string;
  tags: string[];
  status: GameAvailability;
  gradientFrom: string;
  gradientTo: string;
  icon: LucideIcon;
  modes?: GameModeOption[];
  defaultMode?: string;
  createInitialState?: (
    players: RoomPlayer[],
    gameMode?: string
  ) => Record<string, unknown>;
  component?: ComponentType<GameComponentProps>;
}

export const GAMES_REGISTRY: GameModule[] = [
  {
    id: 'block-blast',
    title: 'Block Blast',
    subtitle: 'Головоломка 8×8',
    description:
      'Устанавливай фигуры, выбивай серии комбо и обгоняй соперников на одинаковом потоке блоков.',
    minPlayers: 2,
    maxPlayers: 8,
    durationLabel: '3 мин',
    tags: ['Головоломка', 'Комбо'],
    status: 'available',
    gradientFrom: '#F59E0B',
    gradientTo: '#EC4899',
    icon: LayoutGrid,
    defaultMode: 'timer-180',
    modes: [
      { id: 'timer-180', label: '3 мин' },
      { id: 'timer-120', label: '2 мин' },
      { id: 'survival', label: 'До поражения' },
    ],
    createInitialState: createInitialBlockBlastState,
    component: BlockBlastGame,
  },
  {
    id: 'reaction-duel',
    title: 'Реакция',
    subtitle: 'Дуэль на скорость',
    description:
      'Три раунда на чистые рефлексы. Дождись зелёного сигнала и кликни быстрее соперников.',
    minPlayers: 2,
    maxPlayers: 8,
    durationLabel: '~2 мин',
    tags: ['Реакция'],
    status: 'available',
    gradientFrom: '#7C3AED',
    gradientTo: '#06B6D4',
    icon: Zap,
    createInitialState: createInitialReactionState,
    component: ReactionDuelGame,
  },
];

export function getGameById(gameId: string): GameModule | undefined {
  return GAMES_REGISTRY.find((game) => game.id === gameId);
}

export function getGameModeLabel(
  gameId: string,
  gameMode?: string
): string | null {
  const game = getGameById(gameId);
  if (!game?.modes || game.modes.length === 0) return null;
  const targetId = gameMode ?? game.defaultMode ?? game.modes[0].id;
  return game.modes.find((m) => m.id === targetId)?.label ?? game.modes[0].label;
}