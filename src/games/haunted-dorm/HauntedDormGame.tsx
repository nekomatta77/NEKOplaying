import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpCircle,
  BedDouble,
  Clock,
  Coins,
  Crosshair,
  Crown,
  DoorClosed,
  Flame,
  Footprints,
  Ghost,
  HeartPulse,
  LogOut,
  RotateCcw,
  Skull,
  Snowflake,
  Trash2,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import type { GameComponentProps } from '../../types/platform';
import { Avatar } from '../../components/Avatars';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { FullscreenControl } from '../../components/ui/FullscreenControl';
import { getServerNow } from '../../lib/firebase';
import { getSortedPlayers } from '../../services/roomService';
import {
  isDormMuted,
  playDormBuildSound,
  playDormDoorHitSound,
  playDormLoseSound,
  playDormRepairSound,
  playDormRoarSound,
  playDormShotSound,
  playDormWinSound,
  setDormMuted,
} from './sound';
import {
  drawDormScene,
  getDoorLabel,
  hitTestDormMap,
  type LocalFloatingText,
  type LocalParticle,
  type LocalProjectile,
  type MapSelection,
} from './sprites';
import {
  claimDormRoom,
  finalizePrepAndStartNight,
  isHauntedDormState,
  pushHostGameTick,
  restartHauntedDormGame,
  sendHunterCommand,
  updateMyDormRoom,
} from './sync';
import {
  ALTAR_POS,
  BED_LEVELS,
  CRYO_LEVELS,
  DOOR_LEVELS,
  GENERATOR_LEVELS,
  HUNTER_DASH_COOLDOWN_MS,
  HUNTER_DASH_DURATION_MS,
  HUNTER_RAGE_COOLDOWN_MS,
  HUNTER_RAGE_DURATION_MS,
  MAP_HEIGHT,
  MAP_WIDTH,
  REPAIR_COOLDOWN_MS,
  REPAIR_LEVELS,
  ROOM_LAYOUTS,
  TURRET_LEVELS,
  getBuildingLevels,
  getBuildingTitle,
  getMonsterStatForLevel,
  getRoomEnergyPerSec,
  getRoomGoldPerSec,
  type BuildingType,
  type DormRoomState,
  type HauntedDormMode,
  type HauntedDormState,
} from './types';

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function getModeTitle(mode: HauntedDormMode): string {
  if (mode === 'nightmare') return 'Кошмар';
  if (mode === 'hunter') return 'Охотник';
  return 'Против ИИ';
}

export function HauntedDormGame({
  room,
  currentUid,
  profile,
  isHost,
  onReturnToLobby,
  onLeaveRoom,
}: GameComponentProps) {
  const players = useMemo(() => getSortedPlayers(room), [room]);
  const gameState = isHauntedDormState(room.gameState) ? room.gameState : null;

  const [muted, setMuted] = useState<boolean>(() => isDormMuted());
  const [nowTick, setNowTick] = useState<number>(() => getServerNow());
  const [selection, setSelection] = useState<MapSelection | null>(null);
  const [hostActionBusy, setHostActionBusy] = useState(false);

  // Локальные ресурсы игрока для мгновенного отклика кнопок без задержки сети
  const [localGold, setLocalGold] = useState(30);
  const [localEnergy, setLocalEnergy] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<HauntedDormState | null>(null);
  const playersRef = useRef(players);
  const selectionRef = useRef<MapSelection | null>(null);
  const myRoomIndexRef = useRef<number | null>(null);

  // Локальные визуальные буферы для 60 FPS Canvas
  const renderMonsterPosRef = useRef({ x: ALTAR_POS.x, y: ALTAR_POS.y });
  const projectilesRef = useRef<LocalProjectile[]>([]);
  const particlesRef = useRef<LocalParticle[]>([]);
  const floatingTextsRef = useRef<LocalFloatingText[]>([]);
  const doorShakesRef = useRef<Record<number, number>>({});
  const turretRecoilsRef = useRef<Record<string, number>>({});
  const turretCooldownsRef = useRef<Record<string, number>>({});
  const botActionTimerRef = useRef<Record<number, number>>({});
  const lastMonsterAttackSeenRef = useRef<number>(0);
  const lastMonsterLevelSeenRef = useRef<number>(1);
  const lastResultSoundRef = useRef<number>(0);
  const prepStartedRef = useRef<number>(0);
  const lastMatchStartRef = useRef<number>(0);
  const projIdRef = useRef<number>(1);

  stateRef.current = gameState;
  playersRef.current = players;
  selectionRef.current = selection;

  const isHunter = Boolean(gameState && gameState.hunterUid === currentUid);

  const myRoom: DormRoomState | null = useMemo(() => {
    if (!gameState || isHunter) return null;
    const found = Object.values(gameState.dormRooms).find(
      (r) => r.ownerUid === currentUid
    );
    return found ?? null;
  }, [gameState, isHunter, currentUid]);

  myRoomIndexRef.current = myRoom ? myRoom.index : null;

  // Сброс локального состояния при новом матче
  useEffect(() => {
    if (!gameState) return;
    if (lastMatchStartRef.current === gameState.startedAt) return;

    lastMatchStartRef.current = gameState.startedAt;
    prepStartedRef.current = 0;
    lastResultSoundRef.current = 0;
    lastMonsterAttackSeenRef.current = 0;
    lastMonsterLevelSeenRef.current = 1;
    projectilesRef.current = [];
    particlesRef.current = [];
    floatingTextsRef.current = [];
    doorShakesRef.current = {};
    turretRecoilsRef.current = {};
    turretCooldownsRef.current = {};
    botActionTimerRef.current = {};
    renderMonsterPosRef.current = { x: ALTAR_POS.x, y: ALTAR_POS.y };

    setSelection(null);
    setLocalGold(myRoom?.gold ?? 30);
    setLocalEnergy(myRoom?.energy ?? 0);
  }, [gameState, myRoom?.gold, myRoom?.energy]);

  // Мягкий таймер для HUD (250 мс) + накопление локальных ресурсов
  useEffect(() => {
    if (!gameState || gameState.phase === 'finished') return;
    let lastTime = getServerNow();

    const id = window.setInterval(() => {
      const now = getServerNow();
      const dt = Math.min(1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      setNowTick(now);

      const st = stateRef.current;
      const roomIdx = myRoomIndexRef.current;
      if (st && st.phase === 'playing' && roomIdx !== null) {
        const rm = st.dormRooms[String(roomIdx)];
        if (rm && rm.alive) {
          const gPerSec = getRoomGoldPerSec(rm);
          const ePerSec = getRoomEnergyPerSec(rm);
          if (gPerSec > 0) {
            setLocalGold((g) => g + gPerSec * dt);
          }
          if (ePerSec > 0) {
            setLocalEnergy((e) => e + ePerSec * dt);
          }
        }
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [gameState?.startedAt, gameState?.phase]);

  // Звук победы / поражения при завершении матча
  useEffect(() => {
    if (!gameState || gameState.phase !== 'finished') return;
    if (lastResultSoundRef.current === gameState.startedAt) return;
    lastResultSoundRef.current = gameState.startedAt;

    const iWon =
      (isHunter && gameState.winner === 'hunter') ||
      (!isHunter && gameState.winner === 'survivors' && (myRoom?.alive ?? false));

    if (iWon) {
      playDormWinSound();
    } else {
      playDormLoseSound();
    }
  }, [gameState, isHunter, myRoom?.alive]);

  // Вспомогательные генераторы частиц и всплывающих текстов
  const spawnBurst = useCallback(
    (x: number, y: number, color: string, count = 8) => {
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = 28 + Math.random() * 55;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          size: 2.5 + Math.random() * 2.5,
          color,
          life: 0.42,
          maxLife: 0.42,
        });
      }
    },
    []
  );

  const spawnFloatText = useCallback(
    (x: number, y: number, text: string, color: string) => {
      floatingTextsRef.current.push({
        x,
        y,
        text,
        color,
        life: 0.85,
        maxLife: 0.85,
      });
    },
    []
  );

  // Реакция на удары монстра и апгрейд уровня (звуки, тряска двери, искры на всех клиентах)
  useEffect(() => {
    if (!gameState) return;
    const m = gameState.monster;

    if (m.lastAttackAt > lastMonsterAttackSeenRef.current) {
      lastMonsterAttackSeenRef.current = m.lastAttackAt;
      playDormDoorHitSound();
      if (m.targetRoomIndex !== null) {
        doorShakesRef.current[m.targetRoomIndex] = 1;
        const layout = ROOM_LAYOUTS[m.targetRoomIndex];
        if (layout) {
          spawnBurst(layout.doorPos.x, layout.doorPos.y, '#FBBF24', 7);
          const dmg = getMonsterStatForLevel(m.level, gameState.mode).damage;
          spawnFloatText(layout.doorPos.x, layout.doorPos.y - 16, `-${dmg}`, '#FB7185');
        }
      }
    }

    if (m.level > lastMonsterLevelSeenRef.current) {
      lastMonsterLevelSeenRef.current = m.level;
      playDormRoarSound();
      spawnBurst(m.x, m.y, '#E879F9', 14);
      spawnFloatText(m.x, m.y - 34, `ОХОТНИК УР.${m.level}!`, '#F0ABFC');
    }
  }, [
    gameState?.monster.lastAttackAt,
    gameState?.monster.level,
    gameState?.monster.targetRoomIndex,
    gameState?.monster.x,
    gameState?.monster.y,
    gameState?.mode,
    spawnBurst,
    spawnFloatText,
  ]);

  // =========================================================================
  // АВТОРИТАТИВНАЯ СИМУЛЯЦИЯ ХОСТА (250 мс тик: Монстр, Турели, Дроны, Боты)
  // =========================================================================
  useEffect(() => {
    if (!isHost) return;

    const TICK_MS = 250;
    const DT = TICK_MS / 1000;

    const timer = window.setInterval(() => {
      const st = stateRef.current;
      if (!st || st.phase === 'finished') return;

      const now = getServerNow();

      // 1. Завершение фазы подготовки
      if (st.phase === 'prep') {
        if (now >= st.prepEndsAt && prepStartedRef.current !== st.startedAt) {
          prepStartedRef.current = st.startedAt;
          void finalizePrepAndStartNight(room.code, st, playersRef.current);
        }
        return;
      }

      // 2. Проверка победы по рассвету (время вышло)
      if (now >= st.endsAt) {
        const winUpdates: Record<string, unknown> = {
          phase: 'finished',
          winner: 'survivors',
          winReason: 'dawn',
        };
        Object.values(st.dormRooms).forEach((rm) => {
          if (rm.ownerUid && rm.alive) {
            winUpdates[`dormRooms/${rm.index}/survivedSec`] = Math.round(
              (st.endsAt - st.startedAt) / 1000
            );
          }
        });
        void pushHostGameTick(room.code, winUpdates);
        return;
      }

      const updates: Record<string, unknown> = {};
      const monster = { ...st.monster };
      const isNightmare = st.mode === 'nightmare';
      const isHumanHunter = st.mode === 'hunter' && Boolean(st.hunterUid);

      const livingRooms = Object.values(st.dormRooms).filter(
        (r) => Boolean(r.ownerUid) && r.alive
      );

      // Если не осталось ни одного выжившего — победа Охотника
      if (livingRooms.length === 0) {
        void pushHostGameTick(room.code, {
          phase: 'finished',
          winner: 'hunter',
          winReason: 'all_eliminated',
        });
        return;
      }

      // 3. Обработка команд игрока-Охотника (скиллы и выбор цели)
      if (isHumanHunter && st.hunterCommand) {
        const cmd = st.hunterCommand;
        if (
          cmd.rageRequestedAt > monster.lastRageAt &&
          now - monster.lastRageAt >= HUNTER_RAGE_COOLDOWN_MS
        ) {
          monster.lastRageAt = now;
          monster.rageUntil = now + HUNTER_RAGE_DURATION_MS;
        }
        if (
          cmd.dashRequestedAt > monster.lastDashAt &&
          now - monster.lastDashAt >= HUNTER_DASH_COOLDOWN_MS
        ) {
          monster.lastDashAt = now;
          monster.dashUntil = now + HUNTER_DASH_DURATION_MS;
        }

        if (cmd.targetRoomIndex === -1) {
          monster.targetRoomIndex = null;
          monster.aiState = 'retreating';
        } else if (
          typeof cmd.targetRoomIndex === 'number' &&
          st.dormRooms[String(cmd.targetRoomIndex)]?.alive &&
          st.dormRooms[String(cmd.targetRoomIndex)]?.ownerUid
        ) {
          monster.targetRoomIndex = cmd.targetRoomIndex;
          if (monster.aiState === 'retreating' || monster.aiState === 'healing' || monster.aiState === 'patrol') {
            monster.aiState = 'chasing';
          }
        }
      } else {
        // 4. ИИ-Охотник: отступает лечиться при HP < 32%, иначе выбирает цель и атакует
        const hpRatio = monster.hp / monster.maxHp;
        if (
          hpRatio < 0.32 &&
          monster.aiState !== 'retreating' &&
          monster.aiState !== 'healing'
        ) {
          monster.aiState = 'retreating';
          monster.targetRoomIndex = null;
        } else if (monster.aiState === 'healing' && hpRatio >= 0.92) {
          monster.aiState = 'patrol';
        }

        if (monster.aiState === 'patrol' || monster.aiState === 'chasing' || monster.aiState === 'attacking') {
          const currentTarget =
            monster.targetRoomIndex !== null
              ? st.dormRooms[String(monster.targetRoomIndex)]
              : null;

          if (!currentTarget || !currentTarget.alive || !currentTarget.ownerUid) {
            // Выбираем ближайшую живую комнату (с лёгким рандомом)
            const sorted = [...livingRooms].sort((a, b) => {
              const la = ROOM_LAYOUTS[a.index].attackPos;
              const lb = ROOM_LAYOUTS[b.index].attackPos;
              const da = Math.hypot(la.x - monster.x, la.y - monster.y);
              const db = Math.hypot(lb.x - monster.x, lb.y - monster.y);
              return da - db;
            });
            const pick =
              sorted.length > 1 && Math.random() < 0.3 ? sorted[1] : sorted[0];
            monster.targetRoomIndex = pick.index;
            monster.aiState = 'chasing';
          }

          // Периодическая ярость ИИ-охотника
          if (
            monster.aiState === 'attacking' &&
            now - monster.lastRageAt >= (isNightmare ? 16_000 : 24_000) &&
            Math.random() < 0.15
          ) {
            monster.lastRageAt = now;
            monster.rageUntil = now + 5000;
          }
        }
      }

      // 5. Движение и атаки Монстра
      const isRaging = now < monster.rageUntil;
      const isDashing = now < monster.dashUntil;
      const isSlowed = now < monster.slowUntil;

      let moveSpeed = isNightmare ? 118 : 96;
      if (isRaging) moveSpeed *= 1.25;
      if (isDashing) moveSpeed *= 1.55;
      if (isSlowed) moveSpeed *= 1 - Math.min(0.55, monster.slowFactor);

      if (monster.aiState === 'retreating' || monster.aiState === 'healing') {
        const dx = ALTAR_POS.x - monster.x;
        const dy = ALTAR_POS.y - monster.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 10) {
          monster.x = ALTAR_POS.x;
          monster.y = ALTAR_POS.y;
          monster.aiState = 'healing';
          const heal = monster.maxHp * 0.13 * DT;
          monster.hp = Math.min(monster.maxHp, monster.hp + heal);
        } else {
          monster.x += (dx / dist) * Math.min(dist, moveSpeed * DT);
          monster.y += (dy / dist) * Math.min(dist, moveSpeed * DT);
        }
      } else if (monster.targetRoomIndex !== null) {
        const targetRoom = st.dormRooms[String(monster.targetRoomIndex)];
        const layout = ROOM_LAYOUTS[monster.targetRoomIndex];

        if (targetRoom && targetRoom.alive && layout) {
          const tx = layout.attackPos.x;
          const ty = layout.attackPos.y;
          const dx = tx - monster.x;
          const dy = ty - monster.y;
          const dist = Math.hypot(dx, dy);

          if (dist > 8) {
            monster.aiState = 'chasing';
            // Движение по коридору (сначала к центру коридора x=210, если далеко по Y)
            let goalX = tx;
            let goalY = ty;
            if (Math.abs(ty - monster.y) > 22 && Math.abs(monster.x - 210) > 12) {
              goalX = 210;
              goalY = monster.y;
            }
            const gdx = goalX - monster.x;
            const gdy = goalY - monster.y;
            const gdist = Math.hypot(gdx, gdy) || 1;
            const step = Math.min(gdist, moveSpeed * DT);
            monster.x += (gdx / gdist) * step;
            monster.y += (gdy / gdist) * step;
            if (Math.abs(gdx) > 1) {
              monster.facing = gdx < 0 ? 'left' : 'right';
            }
          } else {
            monster.x = tx;
            monster.y = ty;
            monster.facing = layout.side === 'left' ? 'left' : 'right';
            monster.aiState = 'attacking';

            // Атака двери
            let atkCooldown = isNightmare ? 880 : 1020;
            if (isRaging) atkCooldown *= 0.56;
            if (isSlowed) atkCooldown *= 1 + monster.slowFactor;

            if (now - monster.lastAttackAt >= atkCooldown) {
              monster.lastAttackAt = now;
              const stat = getMonsterStatForLevel(monster.level, st.mode);
              const nextDoorHp = Math.max(0, targetRoom.doorHp - stat.damage);
              updates[`dormRooms/${targetRoom.index}/doorHp`] = nextDoorHp;

              // Опыт монстра + повышение уровня
              monster.xp += 15;
              if (nextDoorHp <= 0) {
                updates[`dormRooms/${targetRoom.index}/alive`] = false;
                updates[`dormRooms/${targetRoom.index}/survivedSec`] = Math.max(
                  1,
                  Math.round((now - st.startedAt) / 1000)
                );
                monster.xp += 85;
                monster.targetRoomIndex = null;
                monster.aiState = 'patrol';
              }

              const curStat = getMonsterStatForLevel(monster.level, st.mode);
              if (monster.level < 8 && monster.xp >= curStat.xpToNext) {
                monster.xp -= curStat.xpToNext;
                monster.level += 1;
                const nextStat = getMonsterStatForLevel(monster.level, st.mode);
                const hpBonus = nextStat.maxHp - monster.maxHp;
                monster.maxHp = nextStat.maxHp;
                monster.hp = Math.min(
                  nextStat.maxHp,
                  monster.hp + hpBonus + nextStat.maxHp * 0.22
                );
              }
            }
          }
        }
      }

      // 6. Урон от всех Турелей и Крио-башен + лечение от Рем-дронов + ИИ-боты
      let totalMonsterDamage = 0;

      for (const rm of livingRooms) {
        const layout = ROOM_LAYOUTS[rm.index];
        const slots = rm.slots ?? {};

        // Рем-дроны чинят дверь комнаты
        let droneHealPerSec = 0;
        Object.entries(slots).forEach(([slotKey, b]) => {
          if (!b) return;
          const slotIdx = Number(slotKey);
          const pos = layout.slots[slotIdx];
          if (!pos) return;

          if (b.type === 'repair') {
            const stRep = REPAIR_LEVELS[Math.min(REPAIR_LEVELS.length - 1, b.level - 1)];
            droneHealPerSec += stRep.value;
          } else if (b.type === 'turret') {
            const tStat = TURRET_LEVELS[Math.min(TURRET_LEVELS.length - 1, b.level - 1)];
            const dist = Math.hypot(monster.x - pos.x, monster.y - pos.y);
            const cdKey = `${rm.index}-${slotIdx}`;
            const lastShot = turretCooldownsRef.current[cdKey] ?? 0;

            if (dist <= tStat.range && now - lastShot >= tStat.fireIntervalMs) {
              turretCooldownsRef.current[cdKey] = now;
              totalMonsterDamage += tStat.value;
            }
          } else if (b.type === 'cryo') {
            const cStat = CRYO_LEVELS[Math.min(CRYO_LEVELS.length - 1, b.level - 1)];
            const dist = Math.hypot(monster.x - pos.x, monster.y - pos.y);
            const cdKey = `${rm.index}-${slotIdx}`;
            const lastShot = turretCooldownsRef.current[cdKey] ?? 0;

            if (dist <= cStat.range && now - lastShot >= 1250) {
              turretCooldownsRef.current[cdKey] = now;
              totalMonsterDamage += cStat.value;
              monster.slowUntil = now + 2600;
              monster.slowFactor = Math.max(monster.slowFactor, cStat.slowFactor);
            }
          }
        });

        if (droneHealPerSec > 0) {
          const curHp =
            typeof updates[`dormRooms/${rm.index}/doorHp`] === 'number'
              ? (updates[`dormRooms/${rm.index}/doorHp`] as number)
              : rm.doorHp;
          if (curHp > 0 && curHp < rm.doorMaxHp) {
            updates[`dormRooms/${rm.index}/doorHp`] = Math.min(
              rm.doorMaxHp,
              Math.round(curHp + droneHealPerSec * DT)
            );
          }
        }

        // Умная экономика и апгрейды ИИ-ботов в пустых комнатах
        if (rm.isBot) {
          const nextBotGold = rm.gold + getRoomGoldPerSec(rm) * DT;
          const nextBotEnergy = rm.energy + getRoomEnergyPerSec(rm) * DT;
          updates[`dormRooms/${rm.index}/gold`] = Math.round(nextBotGold * 10) / 10;
          updates[`dormRooms/${rm.index}/energy`] = Math.round(nextBotEnergy * 10) / 10;

          const lastBotAct = botActionTimerRef.current[rm.index] ?? 0;
          if (now - lastBotAct >= 2400) {
            botActionTimerRef.current[rm.index] = now;
            const underAttack =
              monster.targetRoomIndex === rm.index && monster.aiState === 'attacking';

            // Приоритет 1: срочный апгрейд двери под атакой
            const nextDoor = DOOR_LEVELS[rm.doorLevel];
            if (
              underAttack &&
              nextDoor &&
              nextBotGold >= nextDoor.goldCost &&
              nextBotEnergy >= nextDoor.energyCost
            ) {
              updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
              updates[`dormRooms/${rm.index}/doorMaxHp`] = nextDoor.value;
              updates[`dormRooms/${rm.index}/doorHp`] = nextDoor.value;
              updates[`dormRooms/${rm.index}/gold`] = nextBotGold - nextDoor.goldCost;
              updates[`dormRooms/${rm.index}/energy`] = nextBotEnergy - nextDoor.energyCost;
            } else {
              // Приоритет 2: поставить 1-2 турели и генератор
              const emptySlot = [0, 1, 2, 3].find((idx) => !slots[String(idx)]);
              const turretCount = Object.values(slots).filter(
                (s) => s?.type === 'turret'
              ).length;
              const genCount = Object.values(slots).filter(
                (s) => s?.type === 'generator'
              ).length;

              if (emptySlot !== undefined && turretCount < 2 && nextBotGold >= TURRET_LEVELS[0].goldCost) {
                updates[`dormRooms/${rm.index}/slots/${emptySlot}`] = {
                  type: 'turret',
                  level: 1,
                };
                updates[`dormRooms/${rm.index}/gold`] = nextBotGold - TURRET_LEVELS[0].goldCost;
              } else if (
                emptySlot !== undefined &&
                genCount === 0 &&
                rm.bedLevel >= 2 &&
                nextBotGold >= GENERATOR_LEVELS[0].goldCost
              ) {
                updates[`dormRooms/${rm.index}/slots/${emptySlot}`] = {
                  type: 'generator',
                  level: 1,
                };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextBotGold - GENERATOR_LEVELS[0].goldCost;
              } else {
                // Приоритет 3: качать кровать или турель
                const nextBed = BED_LEVELS[rm.bedLevel];
                if (
                  nextBed &&
                  nextBotGold >= nextBed.goldCost &&
                  nextBotEnergy >= nextBed.energyCost &&
                  rm.bedLevel <= rm.doorLevel + 1
                ) {
                  updates[`dormRooms/${rm.index}/bedLevel`] = nextBed.level;
                  updates[`dormRooms/${rm.index}/gold`] = nextBotGold - nextBed.goldCost;
                  updates[`dormRooms/${rm.index}/energy`] =
                    nextBotEnergy - nextBed.energyCost;
                } else if (
                  nextDoor &&
                  nextBotGold >= nextDoor.goldCost &&
                  nextBotEnergy >= nextDoor.energyCost
                ) {
                  updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
                  updates[`dormRooms/${rm.index}/doorMaxHp`] = nextDoor.value;
                  updates[`dormRooms/${rm.index}/doorHp`] = nextDoor.value;
                  updates[`dormRooms/${rm.index}/gold`] = nextBotGold - nextDoor.goldCost;
                  updates[`dormRooms/${rm.index}/energy`] =
                    nextBotEnergy - nextDoor.energyCost;
                } else {
                  // Качаем первую доступную турель
                  const turretEntry = Object.entries(slots).find(
                    ([, b]) => b?.type === 'turret' && b.level < TURRET_LEVELS.length
                  );
                  if (turretEntry && turretEntry[1]) {
                    const nextT = TURRET_LEVELS[turretEntry[1].level];
                    if (
                      nextT &&
                      nextBotGold >= nextT.goldCost &&
                      nextBotEnergy >= nextT.energyCost
                    ) {
                      updates[`dormRooms/${rm.index}/slots/${turretEntry[0]}/level`] =
                        nextT.level;
                      updates[`dormRooms/${rm.index}/gold`] =
                        nextBotGold - nextT.goldCost;
                      updates[`dormRooms/${rm.index}/energy`] =
                        nextBotEnergy - nextT.energyCost;
                    }
                  }
                }
              }
            }
          }
        }
      }

      if (totalMonsterDamage > 0) {
        monster.hp = Math.max(0, Math.round(monster.hp - totalMonsterDamage));
      }

      updates.monster = monster;

      // Проверка убийства Охотника!
      if (monster.hp <= 0) {
        updates.phase = 'finished';
        updates.winner = 'survivors';
        updates.winReason = 'monster_slain';
        livingRooms.forEach((rm) => {
          updates[`dormRooms/${rm.index}/survivedSec`] = Math.max(
            1,
            Math.round((now - st.startedAt) / 1000)
          );
        });
      }

      void pushHostGameTick(room.code, updates);
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [isHost, room.code]);

  // =========================================================================
  // 60 FPS CANVAS РЕНДЕРИНГ + ПЛАВНАЯ ИНТЕРПОЛЯЦИЯ И СНАРЯДЫ НА ВСЕХ УСТРОЙСТВАХ
  // =========================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = MAP_WIDTH * dpr;
    canvas.height = MAP_HEIGHT * dpr;

    let rafId = 0;
    let prevFrame = performance.now();
    const localVisualShotTimers: Record<string, number> = {};

    const renderLoop = (perfNow: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (perfNow - prevFrame) / 1000));
      prevFrame = perfNow;

      const st = stateRef.current;
      if (st) {
        const nowMs = getServerNow();
        const timeSec = perfNow / 1000;

        // Плавная интерполяция позиции монстра между сетевыми тиками
        const pos = renderMonsterPosRef.current;
        const lerp = 1 - Math.exp(-10 * dt);
        pos.x += (st.monster.x - pos.x) * lerp;
        pos.y += (st.monster.y - pos.y) * lerp;

        // Локальные визуальные выстрелы турелей и крио-башен (60 FPS красота без нагрузки на сеть)
        if (st.phase === 'playing') {
          Object.values(st.dormRooms).forEach((rm) => {
            if (!rm.ownerUid || !rm.alive) return;
            const layout = ROOM_LAYOUTS[rm.index];
            const slots = rm.slots ?? {};

            Object.entries(slots).forEach(([slotKey, b]) => {
              if (!b || (b.type !== 'turret' && b.type !== 'cryo')) return;
              const sIdx = Number(slotKey);
              const sp = layout.slots[sIdx];
              if (!sp) return;

              const dist = Math.hypot(pos.x - sp.x, pos.y - sp.y);
              const range =
                b.type === 'turret'
                  ? TURRET_LEVELS[Math.min(TURRET_LEVELS.length - 1, b.level - 1)].range
                  : CRYO_LEVELS[Math.min(CRYO_LEVELS.length - 1, b.level - 1)].range;
              const interval =
                b.type === 'turret'
                  ? TURRET_LEVELS[Math.min(TURRET_LEVELS.length - 1, b.level - 1)]
                      .fireIntervalMs
                  : 1250;

              const key = `${rm.index}-${sIdx}`;
              const lastShot = localVisualShotTimers[key] ?? 0;

              if (dist <= range && perfNow - lastShot >= interval) {
                localVisualShotTimers[key] = perfNow;
                turretRecoilsRef.current[key] = 1;

                const isCryo = b.type === 'cryo';
                if (rm.index === myRoomIndexRef.current) {
                  playDormShotSound(isCryo);
                }

                projectilesRef.current.push({
                  id: (projIdRef.current += 1),
                  x: sp.x,
                  y: sp.y,
                  tx: pos.x,
                  ty: pos.y,
                  color: isCryo ? '#7DD3FC' : b.level >= 5 ? '#FB7185' : '#FDE047',
                  glow: isCryo
                    ? 'rgba(125,211,252,0.5)'
                    : b.level >= 5
                      ? 'rgba(251,113,133,0.5)'
                      : 'rgba(253,224,71,0.45)',
                  isCryo,
                  progress: 0,
                });
              }
            });
          });
        }

        // Обновление снарядов
        const nextProjs: LocalProjectile[] = [];
        for (const p of projectilesRef.current) {
          p.tx = pos.x;
          p.ty = pos.y;
          p.progress += dt * 4.5;
          if (p.progress >= 1) {
            particlesRef.current.push({
              x: pos.x,
              y: pos.y,
              vx: (Math.random() - 0.5) * 70,
              vy: (Math.random() - 0.5) * 70,
              size: 3,
              color: p.color,
              life: 0.25,
              maxLife: 0.25,
            });
          } else {
            nextProjs.push(p);
          }
        }
        projectilesRef.current = nextProjs;

        // Обновление частиц
        const nextParts: LocalParticle[] = [];
        for (const pt of particlesRef.current) {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.life -= dt;
          if (pt.life > 0) nextParts.push(pt);
        }
        particlesRef.current = nextParts;

        // Обновление всплывающих цифр
        const nextTexts: LocalFloatingText[] = [];
        for (const ft of floatingTextsRef.current) {
          ft.y -= 28 * dt;
          ft.life -= dt;
          if (ft.life > 0) nextTexts.push(ft);
        }
        floatingTextsRef.current = nextTexts;

        // Затухание тряски дверей и отдачи турелей
        Object.keys(doorShakesRef.current).forEach((k) => {
          const idx = Number(k);
          doorShakesRef.current[idx] = Math.max(0, doorShakesRef.current[idx] - dt * 4.5);
        });
        Object.keys(turretRecoilsRef.current).forEach((k) => {
          turretRecoilsRef.current[k] = Math.max(0, turretRecoilsRef.current[k] - dt * 6.5);
        });

        ctx.save();
        ctx.scale(dpr, dpr);
        drawDormScene(
          ctx,
          st,
          pos,
          myRoomIndexRef.current,
          selectionRef.current,
          doorShakesRef.current,
          turretRecoilsRef.current,
          projectilesRef.current,
          particlesRef.current,
          floatingTextsRef.current,
          nowMs,
          timeSec
        );
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // =========================================================================
  // ВЗАИМОДЕЙСТВИЕ ИГРОКА С КАРТОЙ И ПОСТРОЙКАМИ
  // =========================================================================
  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !gameState || gameState.phase === 'finished') return;

    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;

    const hit = hitTestDormMap(
      x,
      y,
      gameState.phase,
      myRoom ? myRoom.index : null,
      isHunter
    );

    if (!hit) {
      setSelection(null);
      return;
    }

    if (hit.kind === 'room' && gameState.phase === 'prep' && !isHunter) {
      playDormBuildSound();
      void claimDormRoom(
        room.code,
        currentUid,
        profile,
        hit.roomIndex,
        gameState.dormRooms
      );
      return;
    }

    if (isHunter && gameState.phase === 'playing') {
      if (hit.kind === 'altar') {
        void sendHunterCommand(room.code, { targetRoomIndex: -1 });
        spawnFloatText(ALTAR_POS.x, ALTAR_POS.y - 20, 'ЛЕЧЕНИЕ', '#6EE7B7');
      } else if (hit.kind === 'door') {
        const target = gameState.dormRooms[String(hit.roomIndex)];
        if (target?.alive && target.ownerUid) {
          void sendHunterCommand(room.code, { targetRoomIndex: hit.roomIndex });
          const lp = ROOM_LAYOUTS[hit.roomIndex].doorPos;
          spawnFloatText(lp.x, lp.y - 22, 'АТАКА!', '#FB7185');
        }
      }
      return;
    }

    if (hit.kind === 'bed' || hit.kind === 'door' || hit.kind === 'slot') {
      setSelection(hit);
    }
  };

  const spendAndSync = async (
    goldCost: number,
    energyCost: number,
    patch: Record<string, unknown>
  ): Promise<boolean> => {
    if (!myRoom || !myRoom.alive) return false;
    if (localGold < goldCost || localEnergy < energyCost) return false;

    const nextGold = Math.max(0, Math.floor(localGold - goldCost));
    const nextEnergy = Math.max(0, Math.floor(localEnergy - energyCost));
    setLocalGold(nextGold);
    setLocalEnergy(nextEnergy);

    await updateMyDormRoom(room.code, myRoom.index, {
      ...patch,
      gold: nextGold,
      energy: nextEnergy,
    });
    return true;
  };

  const handleUpgradeBed = async () => {
    if (!myRoom) return;
    const next = BED_LEVELS[myRoom.bedLevel];
    if (!next) return;
    const ok = await spendAndSync(next.goldCost, next.energyCost, {
      bedLevel: next.level,
    });
    if (ok) {
      playDormBuildSound();
      const pos = ROOM_LAYOUTS[myRoom.index].bedPos;
      spawnBurst(pos.x, pos.y, '#FDE047', 10);
      spawnFloatText(pos.x, pos.y - 20, `Кровать У${next.level}`, '#FDE047');
    }
  };

  const handleUpgradeDoor = async () => {
    if (!myRoom) return;
    const next = DOOR_LEVELS[myRoom.doorLevel];
    if (!next) return;
    const ok = await spendAndSync(next.goldCost, next.energyCost, {
      doorLevel: next.level,
      doorMaxHp: next.value,
      doorHp: next.value,
    });
    if (ok) {
      playDormBuildSound();
      const pos = ROOM_LAYOUTS[myRoom.index].doorPos;
      spawnBurst(pos.x, pos.y, '#38BDF8', 10);
      spawnFloatText(pos.x, pos.y - 20, `Дверь У${next.level}`, '#38BDF8');
    }
  };

  const handleEmergencyRepair = async () => {
    if (!myRoom || !myRoom.alive) return;
    const now = getServerNow();
    if (now - myRoom.lastRepairAt < REPAIR_COOLDOWN_MS) return;
    if (myRoom.doorHp >= myRoom.doorMaxHp) return;

    const healAmount = Math.round(myRoom.doorMaxHp * 0.36);
    const nextHp = Math.min(myRoom.doorMaxHp, myRoom.doorHp + healAmount);

    playDormRepairSound();
    const pos = ROOM_LAYOUTS[myRoom.index].doorPos;
    spawnBurst(pos.x, pos.y, '#34D399', 10);
    spawnFloatText(pos.x, pos.y - 22, `+${nextHp - myRoom.doorHp} HP`, '#6EE7B7');

    await updateMyDormRoom(room.code, myRoom.index, {
      doorHp: nextHp,
      lastRepairAt: now,
    });
  };

  const handleBuildSlot = async (slotIndex: number, type: BuildingType) => {
    if (!myRoom) return;
    const stat = getBuildingLevels(type)[0];
    const ok = await spendAndSync(stat.goldCost, stat.energyCost, {
      [`slots/${slotIndex}`]: { type, level: 1 },
    });
    if (ok) {
      playDormBuildSound();
      const pos = ROOM_LAYOUTS[myRoom.index].slots[slotIndex];
      spawnBurst(pos.x, pos.y, '#A78BFA', 10);
      spawnFloatText(pos.x, pos.y - 16, getBuildingTitle(type), '#C4B5FD');
    }
  };

  const handleUpgradeSlot = async (slotIndex: number) => {
    if (!myRoom) return;
    const cur = myRoom.slots?.[String(slotIndex)];
    if (!cur) return;
    const levels = getBuildingLevels(cur.type);
    const next = levels[cur.level];
    if (!next) return;

    const ok = await spendAndSync(next.goldCost, next.energyCost, {
      [`slots/${slotIndex}/level`]: next.level,
    });
    if (ok) {
      playDormBuildSound();
      const pos = ROOM_LAYOUTS[myRoom.index].slots[slotIndex];
      spawnBurst(pos.x, pos.y, '#34D399', 10);
      spawnFloatText(pos.x, pos.y - 16, `У${next.level}!`, '#6EE7B7');
    }
  };

  const handleSellSlot = async (slotIndex: number) => {
    if (!myRoom) return;
    const cur = myRoom.slots?.[String(slotIndex)];
    if (!cur) return;
    const levels = getBuildingLevels(cur.type);
    const refund = Math.round((levels[cur.level - 1]?.goldCost ?? 15) * 0.5);

    const nextGold = Math.floor(localGold + refund);
    setLocalGold(nextGold);
    playDormRepairSound();
    const pos = ROOM_LAYOUTS[myRoom.index].slots[slotIndex];
    spawnFloatText(pos.x, pos.y - 14, `+${refund}`, '#FDE047');

    await updateMyDormRoom(room.code, myRoom.index, {
      [`slots/${slotIndex}`]: null,
      gold: nextGold,
    });
    setSelection(null);
  };

  const handleHunterSkill = async (skill: 'rage' | 'dash' | 'heal') => {
    if (!isHunter || !gameState) return;
    const now = getServerNow();
    if (skill === 'rage') {
      if (now - gameState.monster.lastRageAt < HUNTER_RAGE_COOLDOWN_MS) return;
      playDormRoarSound();
      await sendHunterCommand(room.code, { rageRequestedAt: now });
    } else if (skill === 'dash') {
      if (now - gameState.monster.lastDashAt < HUNTER_DASH_COOLDOWN_MS) return;
      playDormBuildSound();
      await sendHunterCommand(room.code, { dashRequestedAt: now });
    } else {
      await sendHunterCommand(room.code, { targetRoomIndex: -1 });
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setDormMuted(next);
  };

  const handleHostRestart = async () => {
    if (!gameState || hostActionBusy) return;
    setHostActionBusy(true);
    try {
      await restartHauntedDormGame(room.code, players, gameState.mode);
    } finally {
      setHostActionBusy(false);
    }
  };

  if (!gameState) {
    return (
      <div className="flex h-full items-center justify-center bg-arcade-glow text-slate-300">
        Загрузка...
      </div>
    );
  }

  const prepLeftMs = Math.max(0, gameState.prepEndsAt - nowTick);
  const nightLeftMs = Math.max(0, gameState.endsAt - nowTick);
  const repairCdLeft = myRoom
    ? Math.max(0, REPAIR_COOLDOWN_MS - (nowTick - myRoom.lastRepairAt))
    : 0;
  const rageCdLeft = Math.max(
    0,
    HUNTER_RAGE_COOLDOWN_MS - (nowTick - gameState.monster.lastRageAt)
  );
  const dashCdLeft = Math.max(
    0,
    HUNTER_DASH_COOLDOWN_MS - (nowTick - gameState.monster.lastDashAt)
  );

  const monsterHpPct =
    gameState.monster.maxHp > 0
      ? Math.max(0, Math.min(100, (gameState.monster.hp / gameState.monster.maxHp) * 100))
      : 0;

  // Подсчёт результатов для экрана итогов
  const allOccupants = Object.values(gameState.dormRooms)
    .filter((r) => Boolean(r.ownerUid))
    .sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return b.bedLevel + b.doorLevel - (a.bedLevel + a.doorLevel);
    });

  const hunterPlayer = gameState.hunterUid
    ? players.find((p) => p.uid === gameState.hunterUid)
    : null;

  // Рендер содержимого нижней панели действий
  const renderActionPanel = () => {
    if (gameState.phase === 'prep') {
      return (
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-sm font-black text-white">
              {isHunter
                ? 'Вы — Охотник!'
                : myRoom
                  ? 'Вы заняли комнату!'
                  : 'Выбери свободную комнату'}
            </p>
            <p className="truncate text-xs text-slate-400">
              {isHunter
                ? 'Скоро начнётся охота — ломай двери и не дай им дожить до рассвета'
                : 'Тапни по любой свободной комнате на карте'}
            </p>
          </div>
          <span className="shrink-0 rounded-2xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 font-mono text-lg font-black text-amber-200">
            {Math.max(1, Math.ceil(prepLeftMs / 1000))}с
          </span>
        </div>
      );
    }

    if (isHunter) {
      return (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={rageCdLeft > 0}
            onClick={() => void handleHunterSkill('rage')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-45 cursor-pointer"
          >
            <Flame className="h-5 w-5 text-rose-400" />
            <span className="text-xs font-black">
              {rageCdLeft > 0 ? `${Math.ceil(rageCdLeft / 1000)}с` : 'Ярость'}
            </span>
          </button>

          <button
            type="button"
            disabled={dashCdLeft > 0}
            onClick={() => void handleHunterSkill('dash')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-violet-500/40 bg-violet-500/15 py-2.5 text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-45 cursor-pointer"
          >
            <Footprints className="h-5 w-5 text-violet-300" />
            <span className="text-xs font-black">
              {dashCdLeft > 0 ? `${Math.ceil(dashCdLeft / 1000)}с` : 'Рывок'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleHunterSkill('heal')}
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-emerald-200 transition hover:bg-emerald-500/25 cursor-pointer"
          >
            <HeartPulse className="h-5 w-5 text-emerald-400" />
            <span className="text-xs font-black">К алтарю</span>
          </button>
        </div>
      );
    }

    if (!myRoom || !myRoom.alive) {
      return (
        <div className="flex items-center justify-center gap-2 py-2 text-center">
          <Skull className="h-5 w-5 text-rose-400" />
          <span className="text-sm font-bold text-slate-300">
            Вашу дверь сломали — наблюдаем за матчем
          </span>
        </div>
      );
    }

    // Выбрана Кровать
    if (selection?.kind === 'bed') {
      const cur = BED_LEVELS[myRoom.bedLevel - 1];
      const next = BED_LEVELS[myRoom.bedLevel];
      const canBuy =
        Boolean(next) &&
        localGold >= next.goldCost &&
        localEnergy >= next.energyCost;

      return (
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {cur.name} · Ур.{cur.level}
            </p>
            <p className="text-xs font-semibold text-amber-300">
              +{cur.value} 💰/с {next ? `→ +${next.value} 💰/с` : '(МАКС)'}
            </p>
          </div>

          {next ? (
            <ArcadeButton
              size="sm"
              variant={canBuy ? 'amber' : 'slate'}
              disabled={!canBuy}
              leftIcon={<ArrowUpCircle className="h-4 w-4" />}
              onClick={() => void handleUpgradeBed()}
            >
              {next.goldCost} 💰{next.energyCost > 0 ? ` · ${next.energyCost} ⚡` : ''}
            </ArcadeButton>
          ) : (
            <span className="rounded-xl bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-300">
              МАКС
            </span>
          )}
        </div>
      );
    }

    // Выбрана Дверь
    if (selection?.kind === 'door') {
      const cur = DOOR_LEVELS[myRoom.doorLevel - 1];
      const next = DOOR_LEVELS[myRoom.doorLevel];
      const canBuy =
        Boolean(next) &&
        localGold >= next.goldCost &&
        localEnergy >= next.energyCost;

      return (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {getDoorLabel(myRoom.doorLevel)} · Ур.{cur.level}
            </p>
            <p className="text-xs font-semibold text-cyan-300">
              {Math.ceil(myRoom.doorHp)}/{myRoom.doorMaxHp} HP
              {next ? ` → ${next.value}` : ''}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <ArcadeButton
              size="sm"
              variant="emerald"
              disabled={repairCdLeft > 0 || myRoom.doorHp >= myRoom.doorMaxHp}
              leftIcon={<Wrench className="h-3.5 w-3.5" />}
              onClick={() => void handleEmergencyRepair()}
            >
              {repairCdLeft > 0 ? `${Math.ceil(repairCdLeft / 1000)}с` : 'Чин.'}
            </ArcadeButton>

            {next && (
              <ArcadeButton
                size="sm"
                variant={canBuy ? 'cyan' : 'slate'}
                disabled={!canBuy}
                leftIcon={<ArrowUpCircle className="h-4 w-4" />}
                onClick={() => void handleUpgradeDoor()}
              >
                {next.goldCost} 💰{next.energyCost > 0 ? ` · ${next.energyCost} ⚡` : ''}
              </ArcadeButton>
            )}
          </div>
        </div>
      );
    }

    // Выбран Слот постройки
    if (selection?.kind === 'slot') {
      const existing = myRoom.slots?.[String(selection.slotIndex)] ?? null;

      if (!existing) {
        const buildOptions: {
          type: BuildingType;
          icon: typeof Crosshair;
          color: string;
        }[] = [
          { type: 'turret', icon: Crosshair, color: 'text-amber-300' },
          { type: 'generator', icon: Zap, color: 'text-yellow-300' },
          { type: 'repair', icon: Wrench, color: 'text-emerald-300' },
          { type: 'cryo', icon: Snowflake, color: 'text-cyan-300' },
        ];

        return (
          <div className="grid grid-cols-4 gap-1.5">
            {buildOptions.map(({ type, icon: Icon, color }) => {
              const st = getBuildingLevels(type)[0];
              const affordable =
                localGold >= st.goldCost && localEnergy >= st.energyCost;
              return (
                <button
                  key={type}
                  type="button"
                  disabled={!affordable}
                  onClick={() => void handleBuildSlot(selection.slotIndex, type)}
                  className={`flex flex-col items-center justify-center rounded-2xl border py-2 px-1 transition cursor-pointer ${
                    affordable
                      ? 'border-white/15 bg-[#0B0E14]/90 hover:border-violet-400/60 hover:bg-violet-500/15'
                      : 'border-white/5 bg-[#0B0E14]/40 opacity-45 cursor-not-allowed'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${color}`} />
                  <span className="mt-1 truncate text-[11px] font-bold text-white">
                    {getBuildingTitle(type)}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-slate-300">
                    {st.goldCost}💰{st.energyCost > 0 ? ` ${st.energyCost}⚡` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        );
      }

      // Уже построено — апгрейд или продажа
      const levels = getBuildingLevels(existing.type);
      const cur = levels[existing.level - 1];
      const next = levels[existing.level];
      const canBuy =
        Boolean(next) &&
        localGold >= next.goldCost &&
        localEnergy >= next.energyCost;

      return (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {cur.name} · Ур.{cur.level}
            </p>
            <p className="text-xs font-semibold text-slate-400">
              {existing.type === 'turret'
                ? `Урон: ${cur.value}${next ? ` → ${next.value}` : ''}`
                : existing.type === 'generator'
                  ? `+${cur.value} ⚡/с${next ? ` → +${next.value}` : ''}`
                  : existing.type === 'repair'
                    ? `+${cur.value} HP/с${next ? ` → +${next.value}` : ''}`
                    : `Замедление${next ? ` → Ур.${next.level}` : ' (МАКС)'}`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSellSlot(selection.slotIndex)}
              title="Продать (50%)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-rose-300 transition hover:bg-rose-500/25 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>

            {next ? (
              <ArcadeButton
                size="sm"
                variant={canBuy ? 'violet' : 'slate'}
                disabled={!canBuy}
                leftIcon={<ArrowUpCircle className="h-4 w-4" />}
                onClick={() => void handleUpgradeSlot(selection.slotIndex)}
              >
                {next.goldCost} 💰{next.energyCost > 0 ? ` · ${next.energyCost} ⚡` : ''}
              </ArcadeButton>
            ) : (
              <span className="rounded-xl bg-violet-500/20 px-3 py-1.5 text-xs font-black text-violet-200">
                МАКС
              </span>
            )}
          </div>
        </div>
      );
    }

    // Ничего не выбрано — 3 супер-удобные быстрые кнопки под большой палец
    return (
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setSelection({ kind: 'bed', roomIndex: myRoom.index })}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#0B0E14]/85 py-2.5 px-2 text-xs font-bold text-amber-200 transition hover:border-amber-400/50 cursor-pointer"
        >
          <BedDouble className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="truncate">Кровать У{myRoom.bedLevel}</span>
        </button>

        <button
          type="button"
          onClick={() => setSelection({ kind: 'door', roomIndex: myRoom.index })}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#0B0E14]/85 py-2.5 px-2 text-xs font-bold text-cyan-200 transition hover:border-cyan-400/50 cursor-pointer"
        >
          <DoorClosed className="h-4 w-4 text-cyan-400 shrink-0" />
          <span className="truncate">Дверь У{myRoom.doorLevel}</span>
        </button>

        <button
          type="button"
          disabled={repairCdLeft > 0 || myRoom.doorHp >= myRoom.doorMaxHp}
          onClick={() => void handleEmergencyRepair()}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/15 py-2.5 px-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-45 cursor-pointer"
        >
          <Wrench className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{repairCdLeft > 0 ? `${Math.ceil(repairCdLeft / 1000)}с` : 'Ремонт'}</span>
        </button>
      </div>
    );
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-arcade-glow select-none">
      <div className="pointer-events-none fixed inset-0 bg-arcade-grid opacity-45" />

      {/* Компактная мобильная шапка */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between gap-2 px-3 pt-2.5 sm:px-5 sm:pt-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-purple-600 to-rose-500 text-white shadow-lg">
            <Ghost className="h-5 w-5" />
          </div>
          <div className="min-w-0 hidden sm:block">
            <h1 className="truncate text-base font-black text-white leading-tight">
              Ночная общага
            </h1>
            <p className="text-[11px] font-semibold text-slate-400">
              {getModeTitle(gameState.mode)}
            </p>
          </div>
        </div>

        {/* Таймер рассвета + полоса здоровья Охотника */}
        {gameState.phase !== 'finished' && (
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#131824] px-3 py-1.5 font-mono text-sm font-black text-white">
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              <span>
                {gameState.phase === 'prep'
                  ? `0:0${Math.max(0, Math.ceil(prepLeftMs / 1000))}`
                  : formatClock(nightLeftMs)}
              </span>
            </div>

            {gameState.phase === 'playing' && (
              <div className="flex items-center gap-1.5 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-2.5 py-1.5">
                <Ghost className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <div className="w-14 sm:w-20 h-2 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-linear-to-r from-rose-500 to-fuchsia-400 transition-all duration-200"
                    style={{ width: `${monsterHpPct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-black text-rose-200">
                  У{gameState.monster.level}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1.5">
          <FullscreenControl />

          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#131824] text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {isHost && gameState.phase !== 'finished' && (
            <button
              type="button"
              onClick={() => void onReturnToLobby()}
              title="В комнату"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#1E263B] px-2.5 text-xs font-bold text-slate-100 whitespace-nowrap transition hover:bg-[#27314B] cursor-pointer"
            >
              <Undo2 className="h-4 w-4" />
              <span className="hidden md:inline">В комнату</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onLeaveRoom()}
            title="Выйти"
            className="flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-2.5 text-xs font-bold text-white whitespace-nowrap transition hover:bg-rose-500 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Выйти</span>
          </button>
        </div>
      </header>

      {/* ==================== ЭКРАН ИТОГОВ ==================== */}
      {gameState.phase === 'finished' ? (
        <main className="relative z-10 mx-auto mt-3 flex min-h-0 w-full max-w-2xl flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-24 sm:pb-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-white/10 bg-[#131824] p-5 sm:p-7 shadow-2xl"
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
                  ? 'Охотник был повержен турелями'
                  : gameState.winReason === 'dawn'
                    ? 'Выжившие продержались до рассвета'
                    : 'Все двери в общежитии сломаны'}
              </p>
            </div>

            {/* Карточка игрока-охотника, если был режим hunter */}
            {hunterPlayer && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-purple-500/35 bg-purple-500/12 p-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar avatarId={hunterPlayer.avatar} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {hunterPlayer.name}
                    </p>
                    <p className="text-xs font-semibold text-purple-300">
                      Охотник · Ур.{gameState.monster.level}
                    </p>
                  </div>
                </div>
                {gameState.winner === 'hunter' && (
                  <Crown className="h-5 w-5 text-amber-400 shrink-0" />
                )}
              </div>
            )}

            {/* Список всех комнат */}
            <div className="space-y-2">
              {allOccupants.map((rm) => {
                const isMe = rm.ownerUid === currentUid;
                return (
                  <div
                    key={rm.index}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      isMe
                        ? 'border-violet-500/45 bg-violet-500/12'
                        : 'border-white/8 bg-[#0B0E14]/80'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar avatarId={rm.ownerAvatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-white">
                            {rm.ownerName}
                          </p>
                          {isMe && (
                            <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                              Вы
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-400">
                          Кровать У{rm.bedLevel} · Дверь У{rm.doorLevel}
                        </p>
                      </div>
                    </div>

                    {rm.alive ? (
                      <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                        Выжил
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-300">
                        Выбыл
                      </span>
                    )}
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
                    onClick={() => void handleHostRestart()}
                  >
                    Сыграть ещё
                  </ArcadeButton>
                  <ArcadeButton
                    variant="violet"
                    size="lg"
                    leftIcon={<Undo2 className="h-5 w-5" />}
                    onClick={() => void onReturnToLobby()}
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
                  onClick={() => void handleHostRestart()}
                  className="flex-1"
                >
                  Сыграть ещё
                </ArcadeButton>
                <ArcadeButton
                  variant="violet"
                  size="md"
                  leftIcon={<Undo2 className="h-4 w-4" />}
                  onClick={() => void onReturnToLobby()}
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
      ) : (
        /* ==================== ИГРОВАЯ СЦЕНА (100% STATIC FULLSCREEN) ==================== */
        <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-2 px-3 py-2 overflow-hidden">
          {/* Полоса ресурсов выжившего */}
          {!isHunter && myRoom && gameState.phase === 'playing' && (
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#131824] px-3.5 py-2 shadow-md">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span className="font-mono text-base font-black text-amber-200">
                    {Math.floor(localGold)}
                  </span>
                  <span className="text-[11px] font-bold text-amber-400/80">
                    +{getRoomGoldPerSec(myRoom)}/с
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <Zap className="h-4 w-4 text-cyan-400" />
                  <span className="font-mono text-base font-black text-cyan-200">
                    {Math.floor(localEnergy)}
                  </span>
                  {getRoomEnergyPerSec(myRoom) > 0 && (
                    <span className="text-[11px] font-bold text-cyan-400/80">
                      +{getRoomEnergyPerSec(myRoom)}/с
                    </span>
                  )}
                </div>
              </div>

              <span className="text-[11px] font-bold text-slate-400">
                Дверь: {Math.ceil(myRoom.doorHp)}/{myRoom.doorMaxHp}
              </span>
            </div>
          )}

          {/* Мультяшный Canvas (автоматически вписывается без скролла) */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              className="max-h-full max-w-full aspect-420/620 rounded-3xl border border-white/12 bg-[#181E30] shadow-2xl touch-none cursor-pointer"
            />
          </div>

          {/* Нижняя панель действий под большой палец */}
          <section className="shrink-0 rounded-3xl border border-white/10 bg-[#131824] p-3 shadow-xl">
            {renderActionPanel()}
          </section>
        </main>
      )}
    </div>
  );
}