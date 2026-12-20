import { motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  Flame,
  RotateCcw,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Undo2,
  Zap,
} from 'lucide-react';
import { Avatar } from '../../components/Avatars';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { BLOCK_COLORS, getModeLabel, getThemeByIndex } from './engine';
import {
  BOARD_SIZE,
  EMPTY_CELL,
  STONE_CELL,
  type BlockBlastPersonalBest,
  type BlockBlastState,
  type CellCoord,
  type MicroQuest,
  type PlayerBoardSnapshot,
} from './types';

interface BlockCellVisualProps {
  value: number;
  styleOffset?: number;
  previewColorId?: number | null;
  isClearPreview?: boolean;
  isJustPlaced?: boolean;
  isJustCleared?: boolean;
  isJustStone?: boolean;
  emptyBg: string;
  compact?: boolean;
}

export function BlockCellVisual({
  value,
  styleOffset = 0,
  previewColorId = null,
  isClearPreview = false,
  isJustPlaced = false,
  isJustCleared = false,
  isJustStone = false,
  emptyBg,
  compact = false,
}: BlockCellVisualProps) {
  const isStone = value === STONE_CELL;
  const isFilled = value !== EMPTY_CELL;
  const effectiveColorId = isFilled
    ? isStone
      ? STONE_CELL
      : ((value - 1 + styleOffset) % 8) + 1
    : previewColorId
      ? ((previewColorId - 1 + styleOffset) % 8) + 1
      : 0;

  const palette = effectiveColorId ? BLOCK_COLORS[effectiveColorId] : null;
  const radiusClass = compact ? 'rounded-[4px]' : 'rounded-lg';

  if (isFilled && palette) {
    return (
      <motion.div
        initial={
          isJustStone
            ? { scale: 1.38, y: -6 }
            : isJustPlaced
              ? { scale: 0.72 }
              : false
        }
        animate={{ scale: 1, y: 0 }}
        transition={
          isJustStone
            ? { type: 'spring', stiffness: 460, damping: 18 }
            : { type: 'spring', stiffness: 520, damping: 24 }
        }
        className={`relative h-full w-full overflow-hidden ${radiusClass} border transition-shadow duration-150 ${
          isClearPreview
            ? 'border-white ring-2 ring-white/85 brightness-125'
            : isJustStone
              ? 'border-rose-400 ring-2 ring-rose-500/75'
              : isStone
                ? 'border-slate-400/50'
                : 'border-white/25'
        }`}
        style={{
          background: isStone
            ? 'linear-gradient(145deg, #64748B 0%, #334155 60%, #1E293B 100%)'
            : `linear-gradient(145deg, ${palette.light} 0%, ${palette.base} 52%, ${palette.dark} 100%)`,
          boxShadow: isClearPreview
            ? `0 0 14px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.55)`
            : isJustStone
              ? '0 0 16px rgba(244, 63, 94, 0.65), inset 0 1px 0 rgba(255,255,255,0.3)'
              : 'inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -2px 0 rgba(0,0,0,0.3)',
        }}
      >
        {isStone ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-[62%] w-[62%] rounded-sm border border-slate-300/30 bg-slate-900/40" />
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-x-[14%] top-[10%] h-[22%] rounded-full bg-white/28" />
        )}
        {isClearPreview && (
          <div className="pointer-events-none absolute inset-0 animate-pulse bg-white/25" />
        )}
      </motion.div>
    );
  }

  if (previewColorId && palette) {
    return (
      <div
        className={`h-full w-full ${radiusClass} border-2 transition-all duration-100 ${
          isClearPreview ? 'animate-pulse border-white' : 'border-white/70'
        }`}
        style={{
          backgroundColor: `${palette.base}66`,
          boxShadow: `0 0 12px ${palette.glow}`,
        }}
      />
    );
  }

  return (
    <div
      className={`h-full w-full ${radiusClass} border transition-all duration-200 ${
        isJustCleared
          ? 'border-white/60 bg-white/30'
          : isClearPreview
            ? 'border-white/50 bg-white/15'
            : 'border-white/6'
      }`}
      style={
        !isJustCleared && !isClearPreview
          ? { backgroundColor: emptyBg }
          : undefined
      }
    />
  );
}

interface MicroQuestBannerProps {
  quest: MicroQuest;
  nowMs: number;
}

export function MicroQuestBanner({ quest, nowMs }: MicroQuestBannerProps) {
  const totalMs = Math.max(1, quest.endsAt - quest.startedAt);
  const leftMs = Math.max(0, quest.endsAt - nowMs);
  const timePct = Math.max(0, Math.min(100, (leftMs / totalMs) * 100));
  const progressPct = Math.max(
    0,
    Math.min(100, (quest.progress / Math.max(1, quest.target)) * 100)
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="w-full rounded-2xl border border-amber-400/40 bg-[#131824]/92 px-3 py-2 shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Target className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="truncate text-xs font-black text-white">
            {quest.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-lg bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200">
            +{quest.bonusPoints}
          </span>
          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold text-slate-300">
            <Clock className="h-3 w-3 text-slate-400" />
            {Math.ceil(leftMs / 1000)}с
          </span>
        </div>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-linear-to-r from-amber-400 to-emerald-400 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] font-black text-amber-200">
          {Math.min(quest.progress, quest.target)}/{quest.target}
        </span>
      </div>

      <div className="mt-1 h-0.5 w-full overflow-hidden rounded-full bg-white/5">
        <div
          className="h-full bg-sky-400/75 transition-all duration-200"
          style={{ width: `${timePct}%` }}
        />
      </div>
    </motion.div>
  );
}

interface SpectatorLiveBoardProps {
  livingBoards: readonly PlayerBoardSnapshot[];
  selectedUid: string | null;
  onSelectUid: (uid: string) => void;
  nowMs: number;
}

export function SpectatorLiveBoard({
  livingBoards,
  selectedUid,
  onSelectUid,
  nowMs,
}: SpectatorLiveBoardProps) {
  const target =
    livingBoards.find((b) => b.uid === selectedUid) ?? livingBoards[0] ?? null;

  if (!target) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-3xl border border-white/10 bg-[#131824] p-6 text-center">
        <Skull className="h-8 w-8 text-rose-400" />
        <p className="text-base font-black text-white">Ходы закончились</p>
        <p className="text-xs text-slate-400">
          Ожидаем завершения матча...
        </p>
      </div>
    );
  }

  const theme = getThemeByIndex(target.themeIndex);
  const recentMove = nowMs - target.lastMoveAt < 850;
  const placedSet = new Set<string>(
    recentMove ? target.lastPlacedCells.map((c) => `${c.row}_${c.col}`) : []
  );
  const clearedSet = new Set<string>(
    recentMove ? target.lastClearedCells.map((c) => `${c.row}_${c.col}`) : []
  );
  const stoneSet = new Set<string>(
    recentMove ? target.lastStoneCells.map((c) => `${c.row}_${c.col}`) : []
  );

  return (
    <div className="flex min-h-0 w-full max-w-md flex-1 flex-col items-center justify-center gap-2.5">
      {/* Переключатель живых игроков */}
      <div className="flex w-full items-center justify-between gap-2 rounded-2xl border border-cyan-400/35 bg-[#131824]/95 px-3 py-2">
        <div className="flex shrink-0 items-center gap-1.5">
          <Eye className="h-4 w-4 text-cyan-300" />
          <span className="text-xs font-black text-cyan-200">Эфир</span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {livingBoards.map((board) => {
            const active = board.uid === target.uid;
            return (
              <button
                key={board.uid}
                type="button"
                onClick={() => onSelectUid(board.uid)}
                className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/25 text-white'
                    : 'border-white/10 bg-[#0B0E14]/80 text-slate-300 hover:border-white/25'
                }`}
              >
                {board.name.slice(0, 10)} · {board.score}
              </button>
            );
          })}
        </div>
      </div>

      {/* Инфо-шапка наблюдаемого игрока */}
      <div className="flex w-full items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#131824] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar avatarId={target.avatar} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {target.name}
            </p>
            <p className="text-[11px] font-semibold text-slate-400">
              {theme.name} · {target.apm} ход/мин
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {target.combo > 1 && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/20 px-2 py-1 font-mono text-xs font-black text-amber-200">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              x{target.combo}
            </span>
          )}
          <span className="font-mono text-lg font-black text-white">
            {target.score}
          </span>
        </div>
      </div>

      {/* Входящая атака у наблюдаемого игрока */}
      {target.incomingAttack && (
        <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-rose-500/50 bg-rose-950/75 px-3 py-1.5 text-xs font-bold text-rose-200">
          <span className="inline-flex items-center gap-1.5 truncate">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span className="truncate">
              Входящая атака от {target.incomingAttack.fromName}: +{target.incomingAttack.count} камн.
            </span>
          </span>
          <span className="shrink-0 font-mono text-rose-300">
            {target.incomingAttack.turnsLeft} ход
          </span>
        </div>
      )}

      {/* Полноценная живая доска 8x8 */}
      <div
        className="relative aspect-square w-full max-w-[390px] rounded-3xl border p-2.5 shadow-2xl transition-colors duration-500"
        style={{
          backgroundColor: theme.boardBg,
          borderColor: theme.gridBorder,
          boxShadow: `0 16px 48px ${theme.glow}`,
        }}
      >
        <div
          className="grid h-full w-full gap-1"
          style={{
            gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${BOARD_SIZE}, minmax(0, 1fr))`,
          }}
        >
          {target.grid.map((row, r) =>
            row.map((cell, c) => {
              const key = `${r}_${c}`;
              return (
                <BlockCellVisual
                  key={key}
                  value={cell}
                  styleOffset={target.allClearStyleOffset}
                  isJustPlaced={placedSet.has(key)}
                  isJustCleared={clearedSet.has(key)}
                  isJustStone={stoneSet.has(key)}
                  emptyBg={theme.cellEmpty}
                />
              );
            })
          )}
        </div>

        {recentMove && target.lastMoveScore > 0 && (
          <motion.div
            key={target.lastMoveAt}
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: -6, scale: 1 }}
            className="pointer-events-none absolute right-3 top-3 rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-2.5 py-1 font-mono text-xs font-black text-emerald-200 shadow-lg"
          >
            +{target.lastMoveScore}
          </motion.div>
        )}
      </div>
    </div>
  );
}

interface BlockBlastResultsScreenProps {
  gameState: BlockBlastState;
  boardsList: readonly PlayerBoardSnapshot[];
  currentUid: string;
  isHost: boolean;
  hostActionBusy: boolean;
  personalBest: BlockBlastPersonalBest;
  isNewRecord: boolean;
  onRestart: () => void;
  onReturnToLobby: () => void;
}

export function BlockBlastResultsScreen({
  gameState,
  boardsList,
  currentUid,
  isHost,
  hostActionBusy,
  personalBest,
  isNewRecord,
  onRestart,
  onReturnToLobby,
}: BlockBlastResultsScreenProps) {
  const sorted = [...boardsList].sort((a, b) => b.score - a.score);
  const winner =
    sorted.find((b) => b.uid === gameState.winnerUid) ?? sorted[0] ?? null;
  const myBoard = sorted.find((b) => b.uid === currentUid) ?? null;
  const isDuel = gameState.mode === 'attack';

  return (
    <main className="relative z-10 mx-auto mt-3 flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-24 sm:pb-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-white/10 bg-[#131824] p-4 sm:p-6 shadow-2xl"
      >
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-2.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <Trophy className="h-8 w-8" />
          </div>

          {isNewRecord && (
            <span className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-500/20 px-3 py-0.5 text-[11px] font-black tracking-wide text-amber-200">
              <Award className="h-3.5 w-3.5" />
              НОВЫЙ РЕКОРД
            </span>
          )}

          <h2 className="text-2xl sm:text-3xl font-black text-white">
            {winner
              ? winner.uid === currentUid
                ? 'Победа!'
                : `Победил ${winner.name}`
              : 'Матч завершён'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-slate-400">
            {getModeLabel(gameState.mode)} ·{' '}
            {gameState.winReason === 'time'
              ? 'Время раунда вышло'
              : 'Все игроки завершили ходы'}
          </p>
        </div>

        {/* Личная сводка и сравнение с рекордом */}
        {myBoard && (
          <div className="mb-4 rounded-2xl border border-violet-500/35 bg-violet-500/10 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-black text-violet-200">
                Твоя аналитика раунда
              </span>
              <span className="font-mono text-[11px] font-bold text-amber-300">
                Рекорд режима: {personalBest.bestScore}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
              <div className="rounded-xl bg-black/30 p-2">
                <p className="text-[10px] text-slate-400">Очки</p>
                <p className="font-mono text-sm font-black text-white">
                  {myBoard.score}
                </p>
              </div>
              <div className="rounded-xl bg-black/30 p-2">
                <p className="text-[10px] text-slate-400">Скорость</p>
                <p className="font-mono text-sm font-black text-cyan-200">
                  {myBoard.apm}/м
                </p>
              </div>
              <div className="rounded-xl bg-black/30 p-2">
                <p className="text-[10px] text-slate-400">Макс комбо</p>
                <p className="font-mono text-sm font-black text-amber-200">
                  x{myBoard.maxCombo}
                </p>
              </div>
              <div className="rounded-xl bg-black/30 p-2">
                <p className="text-[10px] text-slate-400">Лучший ход</p>
                <p className="font-mono text-sm font-black text-emerald-200">
                  +{myBoard.bestMoveScore}
                </p>
              </div>
              <div className="rounded-xl bg-black/30 p-2">
                <p className="text-[10px] text-slate-400">Линий</p>
                <p className="font-mono text-sm font-black text-violet-200">
                  {myBoard.linesCleared}
                </p>
              </div>
              <div className="rounded-xl bg-black/30 p-2">
                <p className="text-[10px] text-slate-400">All Clear</p>
                <p className="font-mono text-sm font-black text-yellow-200">
                  {myBoard.allClears}
                </p>
              </div>
            </div>

            {isDuel && (
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 py-1.5 text-xs font-bold text-rose-200">
                  <Swords className="h-3.5 w-3.5 shrink-0" />
                  <span>Атак: {myBoard.attacksSent}</span>
                </div>
                <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-1.5 text-xs font-bold text-emerald-200">
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span>Отбито: {myBoard.attacksBlocked}</span>
                </div>
                <div className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-500/20 py-1.5 text-xs font-bold text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>Камней: {myBoard.stonesCleared}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Таблица всех игроков */}
        <div className="space-y-2">
          {sorted.map((board, idx) => {
            const isMe = board.uid === currentUid;
            const isWin = winner?.uid === board.uid;
            return (
              <div
                key={board.uid}
                className={`rounded-2xl border p-3 ${
                  isMe
                    ? 'border-violet-500/45 bg-violet-500/12'
                    : 'border-white/8 bg-[#0B0E14]/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 font-mono text-xs font-black text-slate-200">
                      {idx + 1}
                    </span>
                    <Avatar avatarId={board.avatar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">
                          {board.name}
                        </p>
                        {isMe && (
                          <span className="rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                            Вы
                          </span>
                        )}
                        {isWin && (
                          <Crown className="h-4 w-4 shrink-0 text-amber-400" />
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        {board.apm} ход/м · Комбо x{board.maxCombo} · Ход +{board.bestMoveScore} · Линий {board.linesCleared}
                        {board.allClears > 0 ? ` · AC ${board.allClears}` : ''}
                        {isDuel ? ` · Атак ${board.attacksSent}/${board.attacksBlocked}` : ''}
                      </p>
                    </div>
                  </div>

                  <span className="shrink-0 font-mono text-lg font-black text-amber-200">
                    {board.score}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 hidden items-center justify-center gap-3 sm:flex">
          {isHost ? (
            <>
              <ArcadeButton
                variant="emerald"
                size="lg"
                loading={hostActionBusy}
                leftIcon={<RotateCcw className="h-5 w-5" />}
                onClick={onRestart}
              >
                Сыграть ещё
              </ArcadeButton>
              <ArcadeButton
                variant="violet"
                size="lg"
                leftIcon={<Undo2 className="h-5 w-5" />}
                onClick={onReturnToLobby}
              >
                В комнату
              </ArcadeButton>
            </>
          ) : (
            <p className="text-sm font-semibold text-slate-400">
              Ждём решение хоста
            </p>
          )}
        </div>
      </motion.div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0B0E14]/95 px-3 py-3 sm:hidden">
        {isHost ? (
          <div className="mx-auto flex max-w-md gap-2.5">
            <ArcadeButton
              variant="emerald"
              size="md"
              loading={hostActionBusy}
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={onRestart}
              className="flex-1"
            >
              Сыграть ещё
            </ArcadeButton>
            <ArcadeButton
              variant="violet"
              size="md"
              leftIcon={<Undo2 className="h-4 w-4" />}
              onClick={onReturnToLobby}
              className="flex-1"
            >
              В комнату
            </ArcadeButton>
          </div>
        ) : (
          <p className="py-1 text-center text-xs font-semibold text-slate-400">
            Ждём решение хоста
          </p>
        )}
      </div>
    </main>
  );
}

export function QuestSuccessToast({ bonus }: { bonus: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10 }}
      className="pointer-events-none inline-flex items-center gap-1.5 rounded-full border border-emerald-400/60 bg-emerald-950/90 px-3 py-1 text-xs font-black text-emerald-200 shadow-lg"
    >
      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
      <span>Задание выполнено: +{bonus}</span>
      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
    </motion.div>
  );
}

export function ThemeBadge({
  name,
  accent,
}: {
  name: string;
  accent: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold text-slate-200"
      style={{ borderColor: `${accent}66`, backgroundColor: `${accent}1A` }}
    >
      <Zap className="h-2.5 w-2.5" style={{ color: accent }} />
      <span>{name}</span>
    </span>
  );
}

export function coordsToKeySet(coords: readonly CellCoord[]): Set<string> {
  return new Set(coords.map((c) => `${c.row}_${c.col}`));
}