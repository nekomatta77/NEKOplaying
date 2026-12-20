import { motion } from 'framer-motion';
import {
  Activity,
  Award,
  Battery,
  Bomb,
  Clock,
  Clover,
  Coins,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Ghost,
  Hammer,
  Heart,
  Moon,
  RotateCcw,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
  Undo2,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import type { RoomPlayer } from '../../types/platform';
import { Avatar } from '../../components/Avatars';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { getMonsterArchetype } from './catalog';
import { DORM_ROOMS } from './map';
import { PERK_RARITY_META, getPerkById } from './perks';
import type {
  HauntedDormState,
  PerkIconId,
  SpectatorActionType,
  SurvivorActor,
  SurvivorMatchStats,
} from './types';

export function PerkIcon({
  icon,
  className = 'h-4 w-4',
}: {
  icon: PerkIconId;
  className?: string;
}) {
  switch (icon) {
    case 'coins':
      return <Coins className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'crosshair':
      return <Crosshair className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'skull':
      return <Skull className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'clover':
      return <Clover className={className} />;
    case 'snowflake':
      return <Snowflake className={className} />;
    case 'swords':
      return <Swords className={className} />;
    case 'ghost':
      return <Ghost className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'battery':
      return <Battery className={className} />;
    case 'bomb':
      return <Bomb className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'hammer':
      return <Hammer className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'star':
      return <Star className={className} />;
  }
}

interface PerkSelectionModalProps {
  choiceIds: readonly string[];
  wave: number;
  deadlineAt: number;
  nowMs: number;
  isHunter: boolean;
  onSelect: (perkId: string) => void;
}

export function PerkSelectionModal({
  choiceIds,
  wave,
  deadlineAt,
  nowMs,
  isHunter,
  onSelect,
}: PerkSelectionModalProps) {
  const secLeft = Math.max(0, Math.ceil((deadlineAt - nowMs) / 1000));

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-2xl rounded-3xl border border-white/15 bg-[#121726]/95 p-4 sm:p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p
              className={`text-xs font-black tracking-wide uppercase ${
                isHunter ? 'text-rose-300' : 'text-violet-300'
              }`}
            >
              Волна усиления {wave}/3
            </p>
            <h3 className="text-base sm:text-lg font-black text-white">
              Выбери 1 из 3 перков
            </h3>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 font-mono text-sm font-black text-amber-200">
            <Clock className="h-3.5 w-3.5" />
            <span>{secLeft}с</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {choiceIds.map((id) => {
            const perk = getPerkById(id);
            if (!perk) return null;
            const rarity = PERK_RARITY_META[perk.rarity];

            return (
              <button
                key={perk.id}
                type="button"
                onClick={() => onSelect(perk.id)}
                className={`group flex flex-col justify-between rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:brightness-110 cursor-pointer ${rarity.borderClass} ${rarity.bgClass}`}
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${rarity.borderClass} bg-black/35 ${rarity.textClass}`}
                    >
                      <PerkIcon icon={perk.icon} className="h-4.5 w-4.5" />
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${rarity.badgeClass}`}
                    >
                      {rarity.label}
                    </span>
                  </div>

                  <p className="text-sm font-black text-white leading-snug">
                    {perk.title}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-300 leading-snug">
                    {perk.desc}
                  </p>
                </div>

                <div className="mt-3 text-[11px] font-bold text-white/80 group-hover:text-white">
                  Выбрать
                </div>
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

export function OwnedPerksStrip({ perkIds }: { perkIds?: readonly string[] }) {
  if (!perkIds || perkIds.length === 0) return null;

  return (
    <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto pb-0.5">
      {perkIds.map((id) => {
        const perk = getPerkById(id);
        if (!perk) return null;
        const rarity = PERK_RARITY_META[perk.rarity];
        return (
          <div
            key={perk.id}
            title={`${perk.title}: ${perk.desc}`}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-bold ${rarity.borderClass} ${rarity.bgClass} ${rarity.textClass}`}
          >
            <PerkIcon icon={perk.icon} className="h-3 w-3" />
            <span className="max-w-22 truncate text-white/90">{perk.title}</span>
          </div>
        );
      })}
    </div>
  );
}

interface SpectatorControlBarProps {
  livingSurvivors: readonly SurvivorActor[];
  spectateTarget: string | null;
  cooldownLeftMs: number;
  onSelectTarget: (target: string) => void;
  onAction: (action: SpectatorActionType) => void;
}

export function SpectatorControlBar({
  livingSurvivors,
  spectateTarget,
  cooldownLeftMs,
  onSelectTarget,
  onAction,
}: SpectatorControlBarProps) {
  const targetIsHunter = spectateTarget === 'hunter';
  const targetActor = livingSurvivors.find((a) => a.uid === spectateTarget) ?? null;
  const canSupportDoor =
    cooldownLeftMs <= 0 &&
    Boolean(targetActor && targetActor.roomIndex !== null && targetActor.state === 'sleeping');
  const canReveal = cooldownLeftMs <= 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-200">
          <Eye className="h-3.5 w-3.5 text-cyan-400" />
          <span>Режим наблюдателя</span>
        </span>
        <span className="font-mono text-[11px] font-bold text-slate-400">
          {cooldownLeftMs > 0
            ? `Помощь: ${Math.ceil(cooldownLeftMs / 1000)}с`
            : 'Помощь готова'}
        </span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {livingSurvivors.map((actor) => {
          const active = spectateTarget === actor.uid;
          return (
            <button
              key={actor.uid}
              type="button"
              onClick={() => onSelectTarget(actor.uid)}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                active
                  ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-100'
                  : 'border-white/10 bg-[#0B0E14]/80 text-slate-300 hover:border-white/25'
              }`}
            >
              {actor.name.slice(0, 10)}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onSelectTarget('hunter')}
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
            targetIsHunter
              ? 'border-rose-400/70 bg-rose-500/25 text-rose-100'
              : 'border-rose-500/30 bg-[#0B0E14]/80 text-rose-300 hover:border-rose-400/60'
          }`}
        >
          <Ghost className="h-3 w-3" />
          <span>Охотник</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!canSupportDoor}
          onClick={() => onAction('support_door')}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/18 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/28 disabled:opacity-40 cursor-pointer"
        >
          <Shield className="h-3.5 w-3.5" />
          <span>Поддержка двери +10%</span>
        </button>

        <button
          type="button"
          disabled={!canReveal}
          onClick={() => onAction('reveal_hunter')}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/18 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/28 disabled:opacity-40 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Подсветка -10% брони</span>
        </button>
      </div>
    </div>
  );
}

interface MvpBadge {
  uid: string;
  label: string;
  colorClass: string;
}

function formatNum(value: number): string {
  const n = Math.round(value);
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface DormResultsScreenProps {
  gameState: HauntedDormState;
  players: readonly RoomPlayer[];
  currentUid: string;
  isHost: boolean;
  hostActionBusy: boolean;
  onRestart: () => void;
  onReturnToLobby: () => void;
}

export function DormResultsScreen({
  gameState,
  players,
  currentUid,
  isHost,
  hostActionBusy,
  onRestart,
  onReturnToLobby,
}: DormResultsScreenProps) {
  const activeMonsterArch = getMonsterArchetype(gameState.ghost.monsterId);
  const hunterPlayer = gameState.hunterUid
    ? players.find((p) => p.uid === gameState.hunterUid)
    : null;

  const allSurvivorsList = Object.values(gameState.survivors ?? {})
    .filter(Boolean)
    .sort((a, b) => {
      const aliveA = a.state !== 'dead' ? 1 : 0;
      const aliveB = b.state !== 'dead' ? 1 : 0;
      if (aliveA !== aliveB) return aliveB - aliveA;
      const statsA = gameState.survivorStats?.[a.uid];
      const statsB = gameState.survivorStats?.[b.uid];
      return (statsB?.turretDamage ?? 0) - (statsA?.turretDamage ?? 0);
    });

  // Вычисляем медали MVP по реальной боевой статистике
  const medalsByUid: Record<string, MvpBadge[]> = {};
  const addMedal = (uid: string, label: string, colorClass: string) => {
    if (!medalsByUid[uid]) medalsByUid[uid] = [];
    medalsByUid[uid].push({ uid, label, colorClass });
  };

  let topDmgUid = '';
  let topDmg = 0;
  let topWallUid = '';
  let topWall = 0;
  let topGoldUid = '';
  let topGold = 0;
  let topSupportUid = '';
  let topSupport = 0;
  let topLootUid = '';
  let topLoot = 0;

  allSurvivorsList.forEach((actor) => {
    const st: Partial<SurvivorMatchStats> =
      gameState.survivorStats?.[actor.uid] ?? {};
    if ((st.turretDamage ?? 0) > topDmg) {
      topDmg = st.turretDamage ?? 0;
      topDmgUid = actor.uid;
    }
    if ((st.doorDamageTaken ?? 0) > topWall) {
      topWall = st.doorDamageTaken ?? 0;
      topWallUid = actor.uid;
    }
    if ((st.goldSpent ?? 0) > topGold) {
      topGold = st.goldSpent ?? 0;
      topGoldUid = actor.uid;
    }
    if ((st.supportUsed ?? 0) > topSupport) {
      topSupport = st.supportUsed ?? 0;
      topSupportUid = actor.uid;
    }
    if ((st.lootboxesOpened ?? 0) > topLoot) {
      topLoot = st.lootboxesOpened ?? 0;
      topLootUid = actor.uid;
    }
  });

  if (topDmgUid && topDmg > 0) {
    addMedal(
      topDmgUid,
      'Главный дамагер',
      'border-rose-400/45 bg-rose-500/15 text-rose-200'
    );
  }
  if (topWallUid && topWall > 0) {
    addMedal(
      topWallUid,
      'Железная стена',
      'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
    );
  }
  if (topGoldUid && topGold > 0) {
    addMedal(
      topGoldUid,
      'Магнат ночи',
      'border-amber-400/45 bg-amber-500/15 text-amber-200'
    );
  }
  if (topSupportUid && topSupport > 0) {
    addMedal(
      topSupportUid,
      'Поддержка команды',
      'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
    );
  }
  if (topLootUid && topLoot > 0) {
    addMedal(
      topLootUid,
      'Охотник за лутом',
      'border-violet-400/45 bg-violet-500/15 text-violet-200'
    );
  }

  const gStats = gameState.ghost.stats;
  const hunterIsMvp =
    gameState.winner === 'hunter' ||
    (gStats?.playersEliminated ?? 0) >= 2 ||
    (gStats?.doorsBroken ?? 0) >= 2;

  return (
    <main className="relative z-10 mx-auto mt-3 flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-24 sm:pb-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-white/10 bg-[#131824] p-4 sm:p-6 shadow-2xl"
      >
        <div className="mb-5 flex flex-col items-center text-center">
          <div
            className={`mb-2.5 flex h-14 w-14 items-center justify-center rounded-2xl border ${
              gameState.winner === 'survivors'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
            }`}
          >
            {gameState.winner === 'survivors' ? (
              <Trophy className="h-8 w-8" />
            ) : (
              <Ghost className="h-8 w-8" />
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white">
            {gameState.winner === 'survivors'
              ? 'Победа выживших!'
              : 'Победа Охотника!'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-slate-400">
            {gameState.winReason === 'monster_slain'
              ? `${activeMonsterArch.name} был уничтожен турелями`
              : gameState.winReason === 'dawn'
                ? 'Выжившие дождались рассвета'
                : 'Все жильцы общежития выбыли'}
          </p>
        </div>

        {/* Карточка Охотника со статистикой */}
        <div className="mb-4 rounded-2xl border border-purple-500/35 bg-purple-500/12 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {hunterPlayer ? (
                <Avatar avatarId={hunterPlayer.avatar} size="sm" />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600/30 text-rose-300">
                  <Ghost className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-black text-white">
                    {hunterPlayer ? hunterPlayer.name : `ИИ ${activeMonsterArch.name}`}
                  </p>
                  {hunterIsMvp && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/50 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                      <Award className="h-2.5 w-2.5" />
                      <span>Гроза общаги</span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-purple-300">
                  {activeMonsterArch.name} · Ур.{gameState.ghost.level} · Перков:{' '}
                  {gameState.ghost.perkIds?.length ?? 0}
                </p>
              </div>
            </div>
            {gameState.winner === 'hunter' && (
              <Crown className="h-5 w-5 text-amber-400 shrink-0" />
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-5 gap-1.5 text-center">
            <div className="rounded-xl bg-black/25 px-1.5 py-1">
              <p className="text-[9px] text-slate-400">Урон</p>
              <p className="font-mono text-xs font-black text-rose-200">
                {formatNum(gStats?.damageDealt ?? 0)}
              </p>
            </div>
            <div className="rounded-xl bg-black/25 px-1.5 py-1">
              <p className="text-[9px] text-slate-400">Дверей</p>
              <p className="font-mono text-xs font-black text-amber-200">
                {gStats?.doorsBroken ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-black/25 px-1.5 py-1">
              <p className="text-[9px] text-slate-400">Построек</p>
              <p className="font-mono text-xs font-black text-cyan-200">
                {gStats?.buildingsDestroyed ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-black/25 px-1.5 py-1">
              <p className="text-[9px] text-slate-400">Выбито</p>
              <p className="font-mono text-xs font-black text-rose-300">
                {gStats?.playersEliminated ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-black/25 px-1.5 py-1">
              <p className="text-[9px] text-slate-400">Душ</p>
              <p className="font-mono text-xs font-black text-purple-200">
                {formatNum(gStats?.soulsCollected ?? gameState.ghost.souls)}
              </p>
            </div>
          </div>
        </div>

        {/* Выжившие со статистикой и медалями MVP */}
        <div className="space-y-2">
          {allSurvivorsList.map((actor) => {
            const isMe = actor.uid === currentUid;
            const rm =
              actor.roomIndex !== null
                ? gameState.dormRooms?.[String(actor.roomIndex)]
                : null;
            const survived = actor.state !== 'dead';
            const st = gameState.survivorStats?.[actor.uid];
            const badges = medalsByUid[actor.uid] ?? [];

            return (
              <div
                key={actor.uid}
                className={`rounded-2xl border p-3 ${
                  isMe
                    ? 'border-violet-500/45 bg-violet-500/12'
                    : 'border-white/8 bg-[#0B0E14]/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Avatar avatarId={actor.avatar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">
                          {actor.name}
                        </p>
                        {isMe && (
                          <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                            Вы
                          </span>
                        )}
                        {badges.map((b) => (
                          <span
                            key={b.label}
                            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold ${b.colorClass}`}
                          >
                            <Award className="h-2.5 w-2.5" />
                            <span>{b.label}</span>
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        {rm
                          ? `${DORM_ROOMS[rm.index].name} · Кровать У${st?.maxBedLevel ?? rm.bedLevel} · Дверь У${st?.maxDoorLevel ?? rm.doorLevel}`
                          : 'Не успел занять комнату'}
                      </p>
                    </div>
                  </div>

                  {survived ? (
                    <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                      Выжил
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-300">
                      Выбыл
                    </span>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1.5 text-center sm:grid-cols-6">
                  <div className="rounded-lg bg-black/25 px-1.5 py-1">
                    <p className="text-[9px] text-slate-400">Урон</p>
                    <p className="font-mono text-[11px] font-black text-amber-200">
                      {formatNum(st?.turretDamage ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/25 px-1.5 py-1">
                    <p className="text-[9px] text-slate-400">Осада</p>
                    <p className="font-mono text-[11px] font-black text-cyan-200">
                      {formatNum(st?.doorDamageTaken ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/25 px-1.5 py-1">
                    <p className="text-[9px] text-slate-400">Потрачено</p>
                    <p className="font-mono text-[11px] font-black text-yellow-200">
                      {formatNum(st?.goldSpent ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-black/25 px-1.5 py-1">
                    <p className="text-[9px] text-slate-400">Перки</p>
                    <p className="font-mono text-[11px] font-black text-violet-200">
                      {actor.perkIds?.length ?? st?.perksCount ?? 0}
                    </p>
                  </div>
                  <div className="hidden rounded-lg bg-black/25 px-1.5 py-1 sm:block">
                    <p className="text-[9px] text-slate-400">Лутбоксы</p>
                    <p className="font-mono text-[11px] font-black text-emerald-200">
                      {st?.lootboxesOpened ?? 0}
                    </p>
                  </div>
                  <div className="hidden rounded-lg bg-black/25 px-1.5 py-1 sm:block">
                    <p className="text-[9px] text-slate-400">Время</p>
                    <p className="font-mono text-[11px] font-black text-slate-200">
                      {st?.survivedSec ?? rm?.survivedSec ?? 0}с
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 hidden sm:flex items-center justify-center gap-3">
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