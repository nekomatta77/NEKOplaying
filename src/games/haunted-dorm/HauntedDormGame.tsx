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
  Gamepad2,
  Ghost,
  LocateFixed,
  LogOut,
  Pickaxe,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Trash2,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GameComponentProps } from '../../types/platform';
import { Avatar } from '../../components/Avatars';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { FullscreenControl } from '../../components/ui/FullscreenControl';
import { getServerNow } from '../../lib/firebase';
import { getSortedPlayers } from '../../services/roomService';
import {
  ATM_LEVELS,
  BED_LEVELS,
  BUILDING_CATALOG,
  CONSOLE_LEVELS,
  DOOR_LEVELS,
  FRIDGE_LEVELS,
  REPAIR_LEVELS,
  THORNS_LEVELS,
  TURRET_LEVELS,
  countBuildingInRoom,
  getBuildingMeta,
  getGhostStat,
  getRoomEnergyPerSec,
  getRoomGoldPerSec,
  hasRoomAmplifier,
} from './catalog';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  PLAYER_SPAWN_CENTER,
  findNextWaypoint,
  getRoomIndexAtTile,
  moveWithCollision,
  tileToWorldCenter,
  worldToTile,
} from './map';
import {
  renderDormWorld,
  screenToWorld,
  type CameraView,
  type DormSelection,
  type EmpRingFx,
  type JoystickVisual,
  type LocalFloatingText,
  type LocalParticle,
  type LocalProjectile,
} from './renderer';
import {
  isDormMuted,
  playDormBuildSound,
  playDormCoinSound,
  playDormDoorHitSound,
  playDormEliminatedSound,
  playDormEmpSound,
  playDormLockBedSound,
  playDormLoseSound,
  playDormRepairSound,
  playDormRoarSound,
  playDormShotSound,
  playDormWinSound,
  setDormMuted,
} from './sound';
import {
  claimBedAndSleep,
  isHauntedDormState,
  pushHostTick,
  pushHunterInput,
  restartHauntedDormGame,
  syncSurvivorMove,
  updateDormRoomFields,
} from './sync';
import {
  GHOST_DASH_COOLDOWN_MS,
  GHOST_DASH_DURATION_MS,
  GHOST_EMP_COOLDOWN_MS,
  GHOST_EMP_DURATION_MS,
  GHOST_EMP_RADIUS,
  GHOST_RAGE_COOLDOWN_MS,
  GHOST_RAGE_DURATION_MS,
  REPAIR_COOLDOWN_MS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  tileKey,
  type BuildingCategory,
  type BuildingType,
  type DormRoomState,
  type HauntedDormMode,
  type HauntedDormState,
  type WorldPos,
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

function getBuildingIcon(type: BuildingType) {
  switch (type) {
    case 'turret':
      return Crosshair;
    case 'console':
      return Gamepad2;
    case 'mine':
      return Pickaxe;
    case 'repair':
      return Wrench;
    case 'atm':
      return Coins;
    case 'thorns':
      return Zap;
    case 'fridge':
      return Snowflake;
    case 'shield':
      return Shield;
    case 'trap':
      return Skull;
    case 'amplifier':
      return Sparkles;
  }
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
  const isCanvasActive = Boolean(gameState && gameState.phase !== 'finished');

  const [muted, setMuted] = useState<boolean>(() => isDormMuted());
  const [nowTick, setNowTick] = useState<number>(() => getServerNow());
  const [selection, setSelection] = useState<DormSelection | null>(null);
  const [shopTab, setShopTab] = useState<BuildingCategory>('basic');
  const [zoomOut, setZoomOut] = useState<boolean>(false);
  const [hostActionBusy, setHostActionBusy] = useState(false);
  const [nearBedRoomIdx, setNearBedRoomIdx] = useState<number | null>(null);
  const [sleepingBusy, setSleepingBusy] = useState(false);
  const [loadingSlow, setLoadingSlow] = useState(false);

  // Локальный баланс игрока (для 0ms реакции магазина)
  const [localGold, setLocalGold] = useState(25);
  const [localEnergy, setLocalEnergy] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef<HauntedDormState | null>(null);
  const selectionRef = useRef<DormSelection | null>(null);
  const myRoomIdxRef = useRef<number | null>(null);
  const myRunnerRoomIdxRef = useRef<number | null>(null);
  const localGoldRef = useRef(25);
  const localEnergyRef = useRef(0);

  // Камера и управление
  const cameraRef = useRef<CameraView>({
    x: tileToWorldCenter(PLAYER_SPAWN_CENTER).x,
    y: tileToWorldCenter(PLAYER_SPAWN_CENTER).y,
    zoom: 1,
  });
  const targetZoomRef = useRef<number>(1);
  const localActorPosRef = useRef<WorldPos>(
    tileToWorldCenter(PLAYER_SPAWN_CENTER)
  );
  const localFacingRef = useRef<'left' | 'right'>('right');
  const localMovingRef = useRef<boolean>(false);
  const lastSentMoveRef = useRef<{ x: number; y: number; moving: boolean }>({
    x: -1,
    y: -1,
    moving: false,
  });
  const keysPressedRef = useRef<Set<string>>(new Set());

  // Сенсорный джойстик и панорамирование камеры
  const joystickRef = useRef<{
    pointerId: number | null;
    originX: number;
    originY: number;
    knobX: number;
    knobY: number;
    dx: number;
    dy: number;
  }>({
    pointerId: null,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
    dx: 0,
    dy: 0,
  });

  const panRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    moved: false,
  });

  // Визуальные буферы 60 FPS
  const interpSurvivorsRef = useRef<Record<string, WorldPos>>({});
  const interpGhostRef = useRef<WorldPos>(tileToWorldCenter(GHOST_SPAWN_TILE));
  const projectilesRef = useRef<LocalProjectile[]>([]);
  const particlesRef = useRef<LocalParticle[]>([]);
  const floatingTextsRef = useRef<LocalFloatingText[]>([]);
  const empRingsRef = useRef<EmpRingFx[]>([]);
  const doorShakesRef = useRef<Record<number, number>>({});
  const turretRecoilsRef = useRef<Record<string, number>>({});
  const hostTurretCdRef = useRef<Record<string, number>>({});
  const botBuildTimerRef = useRef<Record<number, number>>({});

  const lastMatchStartRef = useRef<number>(0);
  const lastGhostAtkRef = useRef<number>(0);
  const lastGhostLvlRef = useRef<number>(1);
  const lastEmpFxRef = useRef<number>(0);
  const lastResultSoundRef = useRef<number>(0);
  const projIdRef = useRef<number>(1);

  stateRef.current = gameState;
  selectionRef.current = selection;
  localGoldRef.current = localGold;
  localEnergyRef.current = localEnergy;

  // Если gameState долго не приходит (например, старый кэш PWA), показываем кнопку обновления
  useEffect(() => {
    if (gameState) {
      setLoadingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setLoadingSlow(true), 3500);
    return () => window.clearTimeout(timer);
  }, [gameState]);

  const isHunter = Boolean(gameState && gameState.hunterUid === currentUid);

  const myActor = useMemo(() => {
    if (!gameState || isHunter) return null;
    return gameState.survivors?.[currentUid] ?? null;
  }, [gameState, isHunter, currentUid]);

  const myRoom: DormRoomState | null = useMemo(() => {
    if (!gameState || isHunter) return null;
    const found = Object.values(gameState.dormRooms ?? {}).find(
      (r) => Boolean(r) && r.ownerUid === currentUid && r.locked
    );
    return found ?? null;
  }, [gameState, isHunter, currentUid]);

  myRoomIdxRef.current = myRoom ? myRoom.index : null;
  const isControllingCharacter =
    gameState?.phase !== 'finished' &&
    (isHunter || myActor?.state === 'running');

  // Инициализация / сброс при старте нового матча
  useEffect(() => {
    if (!gameState) return;
    if (lastMatchStartRef.current === gameState.startedAt) return;

    lastMatchStartRef.current = gameState.startedAt;
    lastGhostAtkRef.current = 0;
    lastGhostLvlRef.current = 1;
    lastEmpFxRef.current = 0;
    lastResultSoundRef.current = 0;
    projectilesRef.current = [];
    particlesRef.current = [];
    floatingTextsRef.current = [];
    empRingsRef.current = [];
    doorShakesRef.current = {};
    turretRecoilsRef.current = {};
    hostTurretCdRef.current = {};
    botBuildTimerRef.current = {};
    interpSurvivorsRef.current = {};
    lastSentMoveRef.current = { x: -1, y: -1, moving: false };

    const startGhostPos = { x: gameState.ghost.x, y: gameState.ghost.y };
    interpGhostRef.current = startGhostPos;

    if (isHunter) {
      localActorPosRef.current = { ...startGhostPos };
      cameraRef.current = { x: startGhostPos.x, y: startGhostPos.y, zoom: 0.92 };
    } else {
      const me = gameState.survivors?.[currentUid];
      const spawn = me
        ? { x: me.x, y: me.y }
        : tileToWorldCenter(PLAYER_SPAWN_CENTER);
      localActorPosRef.current = spawn;
      cameraRef.current = { x: spawn.x, y: spawn.y, zoom: 1 };
    }

    setZoomOut(false);
    targetZoomRef.current = isHunter ? 0.92 : 1;
    setSelection(null);
    setNearBedRoomIdx(null);
    setLocalGold(myRoom?.gold ?? 25);
    setLocalEnergy(myRoom?.energy ?? 0);
  }, [gameState, isHunter, currentUid, myRoom?.gold, myRoom?.energy]);

  // Клавиатура WASD / Стрелки для ПК
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      keysPressedRef.current.add(e.code);
    };
    const onUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const spawnBurst = useCallback(
    (x: number, y: number, color: string, count = 8) => {
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = 30 + Math.random() * 62;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          size: 2.5 + Math.random() * 2.5,
          color,
          life: 0.44,
          maxLife: 0.44,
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

  // Накопление золота/энергии + HUD тик (раз в 250 мс)
  useEffect(() => {
    if (!gameState || gameState.phase === 'finished') return;
    let lastTime = getServerNow();
    let syncAccum = 0;

    const id = window.setInterval(() => {
      const now = getServerNow();
      const dt = Math.min(1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      setNowTick(now);

      const st = stateRef.current;
      const rIdx = myRoomIdxRef.current;
      if (st && rIdx !== null) {
        const rm = st.dormRooms?.[String(rIdx)];
        if (rm && rm.locked && rm.alive) {
          const gSec = getRoomGoldPerSec(rm);
          const eSec = getRoomEnergyPerSec(rm);
          if (gSec > 0) setLocalGold((g) => g + gSec * dt);
          if (eSec > 0) setLocalEnergy((e) => e + eSec * dt);

          syncAccum += dt;
          if (syncAccum >= 2.5) {
            syncAccum = 0;
            void updateDormRoomFields(room.code, rIdx, {
              gold: Math.floor(localGoldRef.current),
              energy: Math.floor(localEnergyRef.current),
            });
          }
        }
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [gameState?.startedAt, gameState?.phase, room.code]);

  // Звук и спецэффекты от действий Охотника на всех клиентах
  useEffect(() => {
    if (!gameState) return;
    const g = gameState.ghost;

    if (g.lastAttackAt > lastGhostAtkRef.current) {
      lastGhostAtkRef.current = g.lastAttackAt;
      playDormDoorHitSound();
      if (g.targetRoomIndex !== null) {
        doorShakesRef.current[g.targetRoomIndex] = 1;
        const def = DORM_ROOMS[g.targetRoomIndex];
        if (def) {
          const dp = tileToWorldCenter(def.doorTile);
          spawnBurst(dp.x, dp.y, '#FBBF24', 8);
          const dmg = getGhostStat(g.level, gameState.mode).damage;
          spawnFloatText(dp.x, dp.y - 16, `-${dmg}`, '#FB7185');
        }
      }
    }

    if (g.level > lastGhostLvlRef.current) {
      lastGhostLvlRef.current = g.level;
      playDormRoarSound();
      spawnBurst(g.x, g.y, '#E879F9', 14);
      spawnFloatText(g.x, g.y - 36, `ОХОТНИК УР.${g.level}!`, '#F0ABFC');
    }

    if (g.lastEmpFxAt > lastEmpFxRef.current) {
      lastEmpFxRef.current = g.lastEmpFxAt;
      playDormEmpSound();
      empRingsRef.current.push({ x: g.x, y: g.y, progress: 0 });
      spawnFloatText(g.x, g.y - 40, 'ЭМИ-УДАР!', '#38BDF8');
    }
  }, [
    gameState?.ghost.lastAttackAt,
    gameState?.ghost.level,
    gameState?.ghost.lastEmpFxAt,
    gameState?.ghost.targetRoomIndex,
    gameState?.ghost.x,
    gameState?.ghost.y,
    gameState?.mode,
    spawnBurst,
    spawnFloatText,
  ]);

  // Звук финала
  useEffect(() => {
    if (!gameState || gameState.phase !== 'finished') return;
    if (lastResultSoundRef.current === gameState.startedAt) return;
    lastResultSoundRef.current = gameState.startedAt;

    const iWon =
      (isHunter && gameState.winner === 'hunter') ||
      (!isHunter && gameState.winner === 'survivors' && (myRoom?.alive ?? false));

    if (iWon) playDormWinSound();
    else playDormLoseSound();
  }, [gameState, isHunter, myRoom?.alive]);

  // Если игрока вытолкнуло из комнаты, которую только что успел занять соперник
  useEffect(() => {
    if (!gameState || isHunter || myActor?.state !== 'running') return;
    const pos = localActorPosRef.current;
    const tile = worldToTile(pos.x, pos.y);
    const rIdx = getRoomIndexAtTile(tile.col, tile.row);
    if (rIdx >= 0) {
      const rm = gameState.dormRooms?.[String(rIdx)];
      if (rm && rm.locked && rm.ownerUid !== currentUid) {
        const outside = tileToWorldCenter(DORM_ROOMS[rIdx].outsideTile);
        localActorPosRef.current = { ...outside };
        void syncSurvivorMove(
          room.code,
          currentUid,
          outside.x,
          outside.y,
          localFacingRef.current,
          false
        );
      }
    }
  }, [gameState?.dormRooms, isHunter, myActor?.state, currentUid, room.code]);

  // =========================================================================
  // АВТОРИТАТИВНАЯ СИМУЛЯЦИЯ ХОСТА (250 мс: Боты, Охотник, Турели, Спецздания)
  // =========================================================================
  useEffect(() => {
    if (!isHost) return;

    const TICK_MS = 250;
    const DT = TICK_MS / 1000;

    const timer = window.setInterval(() => {
      const st = stateRef.current;
      if (!st || st.phase === 'finished') return;

      const now = getServerNow();
      const updates: Record<string, unknown> = {};
      const dormRooms = st.dormRooms ?? {};
      const survivors = st.survivors ?? {};
      const ghost = { ...st.ghost };

      const isNightmare = st.mode === 'nightmare';
      const isHumanHunter = st.mode === 'hunter' && Boolean(st.hunterUid);

      // 1. Бег ИИ-ботов по коридорам к свободным комнатам
      const freeRoomsList = DORM_ROOMS.filter(
        (d) => !dormRooms[String(d.index)]?.locked
      );
      const claimedThisTick = new Set<number>();

      Object.values(survivors).forEach((actor) => {
        if (!actor || !actor.isBot || actor.state !== 'running') return;

        let targetIdx = actor.targetRoomIndex;
        const targetRoom =
          targetIdx !== null ? dormRooms[String(targetIdx)] : null;

        if (
          targetIdx === null ||
          !targetRoom ||
          targetRoom.locked ||
          claimedThisTick.has(targetIdx)
        ) {
          const candidates = freeRoomsList.filter(
            (d) => !claimedThisTick.has(d.index)
          );
          if (candidates.length > 0) {
            candidates.sort((a, b) => {
              const pa = tileToWorldCenter(a.bedTile);
              const pb = tileToWorldCenter(b.bedTile);
              return (
                Math.hypot(pa.x - actor.x, pa.y - actor.y) -
                Math.hypot(pb.x - actor.x, pb.y - actor.y)
              );
            });
            targetIdx = candidates[0].index;
            updates[`survivors/${actor.uid}/targetRoomIndex`] = targetIdx;
          } else {
            targetIdx = null;
          }
        }

        if (targetIdx !== null) {
          const def = DORM_ROOMS[targetIdx];
          const bedPos = tileToWorldCenter(def.bedTile);
          const distToBed = Math.hypot(bedPos.x - actor.x, bedPos.y - actor.y);

          if (distToBed <= 24 && !claimedThisTick.has(targetIdx)) {
            claimedThisTick.add(targetIdx);
            updates[`dormRooms/${targetIdx}/ownerUid`] = actor.uid;
            updates[`dormRooms/${targetIdx}/ownerName`] = actor.name;
            updates[`dormRooms/${targetIdx}/ownerAvatar`] = actor.avatar;
            updates[`dormRooms/${targetIdx}/isBot`] = true;
            updates[`dormRooms/${targetIdx}/locked`] = true;
            updates[`dormRooms/${targetIdx}/alive`] = true;

            updates[`survivors/${actor.uid}/state`] = 'sleeping';
            updates[`survivors/${actor.uid}/roomIndex`] = targetIdx;
            updates[`survivors/${actor.uid}/moving`] = false;
            updates[`survivors/${actor.uid}/x`] = Math.round(bedPos.x);
            updates[`survivors/${actor.uid}/y`] = Math.round(bedPos.y);
          } else {
            const wp = findNextWaypoint(
              { x: actor.x, y: actor.y },
              def.bedTile,
              dormRooms,
              false,
              false
            );
            if (wp) {
              const dx = wp.x - actor.x;
              const dy = wp.y - actor.y;
              const dist = Math.hypot(dx, dy) || 1;
              const botSpeed = 128;
              const step = Math.min(dist, botSpeed * DT);
              const nx = Math.round(actor.x + (dx / dist) * step);
              const ny = Math.round(actor.y + (dy / dist) * step);
              if (nx !== actor.x) updates[`survivors/${actor.uid}/x`] = nx;
              if (ny !== actor.y) updates[`survivors/${actor.uid}/y`] = ny;
              if (!actor.moving) updates[`survivors/${actor.uid}/moving`] = true;
              if (Math.abs(dx) > 0.5) {
                const nextFace = dx < 0 ? 'left' : 'right';
                if (nextFace !== actor.facing) {
                  updates[`survivors/${actor.uid}/facing`] = nextFace;
                }
              }
            }
          }
        }
      });

      // 2. Переход prep -> playing (по таймеру или ускорение до 3с, когда все легли спать)
      const allRunners = Object.values(survivors).filter(
        (a) => Boolean(a) && a.state === 'running'
      );
      if (st.phase === 'prep') {
        const allAsleep =
          Object.values(survivors).length > 0 && allRunners.length === 0;
        if (now >= st.prepEndsAt) {
          updates.phase = 'playing';
          ghost.aiState = 'patrol';
          updates.ghost = ghost;
        } else if (allAsleep && st.prepEndsAt - now > 3000) {
          const newStart = now + 3000;
          updates.prepEndsAt = newStart;
          updates.startedAt = newStart;
          updates.endsAt = newStart + (st.endsAt - st.startedAt);
        }
        if (Object.keys(updates).length > 0) {
          void pushHostTick(room.code, updates);
        }
        return;
      }

      // 3. Проверка рассвета (победа выживших)
      if (now >= st.endsAt) {
        updates.phase = 'finished';
        updates.winner = 'survivors';
        updates.winReason = 'dawn';
        Object.values(dormRooms).forEach((rm) => {
          if (rm && rm.locked && rm.alive) {
            updates[`dormRooms/${rm.index}/survivedSec`] = Math.round(
              (st.endsAt - st.startedAt) / 1000
            );
          }
        });
        void pushHostTick(room.code, updates);
        return;
      }

      const livingLockedRooms = Object.values(dormRooms).filter(
        (r) => Boolean(r) && r.locked && r.alive
      );
      const livingRunners = allRunners;

      if (livingLockedRooms.length === 0 && livingRunners.length === 0) {
        void pushHostTick(room.code, {
          phase: 'finished',
          winner: 'hunter',
          winReason: 'all_eliminated',
        });
        return;
      }

      const isRaging = now < ghost.rageUntil;
      const isDashing = now < ghost.dashUntil;
      const isSlowed = now < ghost.slowUntil;
      const isStunned = now < ghost.stunUntil;

      const triggerEmp = () => {
        ghost.lastEmpAt = now;
        ghost.lastEmpFxAt = now;
        livingLockedRooms.forEach((rm) => {
          const def = DORM_ROOMS[rm.index];
          const center = {
            x: (def.innerX + def.innerW / 2) * TILE_SIZE,
            y: (def.innerY + def.innerH / 2) * TILE_SIZE,
          };
          if (Math.hypot(center.x - ghost.x, center.y - ghost.y) <= GHOST_EMP_RADIUS) {
            updates[`dormRooms/${rm.index}/empUntil`] = now + GHOST_EMP_DURATION_MS;
          }
        });
      };

      const attackRoomDoor = (targetRoom: DormRoomState) => {
        const tiles = targetRoom.tiles ?? {};
        let hasFridgeLevel = 0;
        let hasThornsLevel = 0;
        let hasShield = false;
        let hasTrap = false;

        Object.values(tiles).forEach((b) => {
          if (!b) return;
          if (b.type === 'fridge') hasFridgeLevel = Math.max(hasFridgeLevel, b.level);
          if (b.type === 'thorns') hasThornsLevel = Math.max(hasThornsLevel, b.level);
          if (b.type === 'shield') hasShield = true;
          if (b.type === 'trap') hasTrap = true;
        });

        if (hasFridgeLevel > 0) {
          const fStat = FRIDGE_LEVELS[Math.min(FRIDGE_LEVELS.length - 1, hasFridgeLevel - 1)];
          ghost.slowUntil = now + 2400;
          ghost.slowFactor = Math.max(ghost.slowFactor, fStat.value / 100);
        }

        if (hasTrap && now >= targetRoom.trapCooldownUntil) {
          ghost.stunUntil = now + 2000;
          updates[`dormRooms/${targetRoom.index}/trapCooldownUntil`] = now + 18_000;
          return;
        }

        let atkCd = isNightmare ? 820 : 980;
        if (isRaging) atkCd *= 0.55;
        if (now < ghost.slowUntil) atkCd *= 1 + ghost.slowFactor;

        if (now - ghost.lastAttackAt < atkCd) return;
        ghost.lastAttackAt = now;

        if (now < targetRoom.shieldUntil) {
          return;
        }

        const gStat = getGhostStat(ghost.level, st.mode);
        const nextHp = Math.max(0, targetRoom.doorHp - gStat.damage);

        if (
          hasShield &&
          nextHp > 0 &&
          nextHp / targetRoom.doorMaxHp <= 0.3 &&
          now >= targetRoom.shieldCooldownUntil
        ) {
          updates[`dormRooms/${targetRoom.index}/shieldUntil`] = now + 3000;
          updates[`dormRooms/${targetRoom.index}/shieldCooldownUntil`] = now + 28_000;
        }

        if (hasThornsLevel > 0) {
          const tStat = THORNS_LEVELS[Math.min(THORNS_LEVELS.length - 1, hasThornsLevel - 1)];
          const reflect = Math.round(tStat.value + gStat.damage * 0.25);
          ghost.hp = Math.max(0, ghost.hp - reflect);
        }

        updates[`dormRooms/${targetRoom.index}/doorHp`] = nextHp;

        ghost.xp += 14;
        if (nextHp <= 0) {
          updates[`dormRooms/${targetRoom.index}/alive`] = false;
          updates[`dormRooms/${targetRoom.index}/survivedSec`] = Math.max(
            1,
            Math.round((now - st.startedAt) / 1000)
          );
          if (targetRoom.ownerUid && survivors[targetRoom.ownerUid]) {
            updates[`survivors/${targetRoom.ownerUid}/state`] = 'dead';
          }
          ghost.xp += 95;
          ghost.targetRoomIndex = null;
          ghost.aiState = 'patrol';
        }

        const curStat = getGhostStat(ghost.level, st.mode);
        if (ghost.level < 12 && ghost.xp >= curStat.xpToNext) {
          ghost.xp -= curStat.xpToNext;
          ghost.level += 1;
          const nextStat = getGhostStat(ghost.level, st.mode);
          const hpGain = nextStat.maxHp - ghost.maxHp;
          ghost.maxHp = nextStat.maxHp;
          ghost.hp = Math.min(
            nextStat.maxHp,
            ghost.hp + hpGain + nextStat.maxHp * 0.2
          );
        }
      };

      // 4. Охотник (игрок vs ИИ)
      if (isHumanHunter && st.hunterInput) {
        const hi = st.hunterInput;
        if (!isStunned) {
          ghost.x = hi.x;
          ghost.y = hi.y;
          ghost.facing = hi.facing;
          ghost.moving = hi.moving;
        } else {
          ghost.moving = false;
        }

        if (
          hi.rageRequestedAt > ghost.lastRageAt &&
          now - ghost.lastRageAt >= GHOST_RAGE_COOLDOWN_MS
        ) {
          ghost.lastRageAt = now;
          ghost.rageUntil = now + GHOST_RAGE_DURATION_MS;
        }
        if (
          hi.empRequestedAt > ghost.lastEmpAt &&
          now - ghost.lastEmpAt >= GHOST_EMP_COOLDOWN_MS
        ) {
          triggerEmp();
        }
        if (
          hi.dashRequestedAt > ghost.lastDashAt &&
          now - ghost.lastDashAt >= GHOST_DASH_COOLDOWN_MS
        ) {
          ghost.lastDashAt = now;
          ghost.dashUntil = now + GHOST_DASH_DURATION_MS;
        }

        const altarCenter = tileToWorldCenter(GHOST_SPAWN_TILE);
        if (Math.hypot(ghost.x - (altarCenter.x + 22), ghost.y - altarCenter.y) <= 75) {
          ghost.aiState = 'healing';
          ghost.hp = Math.min(ghost.maxHp, ghost.hp + ghost.maxHp * 0.14 * DT);
        } else {
          ghost.aiState = 'patrol';
        }

        if (!isStunned) {
          let hitDoorRoom: DormRoomState | null = null;
          for (const rm of livingLockedRooms) {
            const def = DORM_ROOMS[rm.index];
            const dp = tileToWorldCenter(def.doorTile);
            if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= 58) {
              hitDoorRoom = rm;
              break;
            }
          }
          if (hitDoorRoom) {
            ghost.targetRoomIndex = hitDoorRoom.index;
            ghost.aiState = 'attacking_door';
            attackRoomDoor(hitDoorRoom);
          } else {
            ghost.targetRoomIndex = null;
          }
        }
      } else {
        const hpRatio = ghost.hp / ghost.maxHp;
        if (
          hpRatio < 0.3 &&
          ghost.aiState !== 'retreating' &&
          ghost.aiState !== 'healing'
        ) {
          ghost.aiState = 'retreating';
          ghost.targetRoomIndex = null;
          ghost.targetRunnerUid = null;
        } else if (ghost.aiState === 'healing' && hpRatio >= 0.92) {
          ghost.aiState = 'patrol';
        }

        let moveSpeed = isNightmare ? 148 : 122;
        if (isRaging) moveSpeed *= 1.28;
        if (isDashing) moveSpeed *= 1.5;
        if (isSlowed) moveSpeed *= 1 - Math.min(0.5, ghost.slowFactor);

        if (isStunned) {
          ghost.moving = false;
        } else if (ghost.aiState === 'retreating' || ghost.aiState === 'healing') {
          const altarPos = tileToWorldCenter(GHOST_SPAWN_TILE);
          const dist = Math.hypot(altarPos.x - ghost.x, altarPos.y - ghost.y);
          if (dist <= 22) {
            ghost.aiState = 'healing';
            ghost.moving = false;
            ghost.hp = Math.min(ghost.maxHp, ghost.hp + ghost.maxHp * 0.14 * DT);
          } else {
            const wp = findNextWaypoint(
              { x: ghost.x, y: ghost.y },
              GHOST_SPAWN_TILE,
              dormRooms,
              true,
              true
            );
            if (wp) {
              const dx = wp.x - ghost.x;
              const dy = wp.y - ghost.y;
              const d = Math.hypot(dx, dy) || 1;
              const step = Math.min(d, moveSpeed * 1.15 * DT);
              ghost.x = Math.round(ghost.x + (dx / d) * step);
              ghost.y = Math.round(ghost.y + (dy / d) * step);
              ghost.moving = true;
              if (Math.abs(dx) > 0.5) ghost.facing = dx < 0 ? 'left' : 'right';
            }
          }
        } else {
          const nearestRunner =
            livingRunners.length > 0
              ? [...livingRunners].sort(
                  (a, b) =>
                    Math.hypot(a.x - ghost.x, a.y - ghost.y) -
                    Math.hypot(b.x - ghost.x, b.y - ghost.y)
                )[0]
              : null;

          if (
            nearestRunner &&
            Math.hypot(nearestRunner.x - ghost.x, nearestRunner.y - ghost.y) < 340
          ) {
            ghost.aiState = 'hunting_runner';
            ghost.targetRunnerUid = nearestRunner.uid;
            const targetTile = worldToTile(nearestRunner.x, nearestRunner.y);
            const wp = findNextWaypoint(
              { x: ghost.x, y: ghost.y },
              targetTile,
              dormRooms,
              true,
              true
            );
            if (wp) {
              const dx = wp.x - ghost.x;
              const dy = wp.y - ghost.y;
              const d = Math.hypot(dx, dy) || 1;
              const step = Math.min(d, moveSpeed * 1.08 * DT);
              ghost.x = Math.round(ghost.x + (dx / d) * step);
              ghost.y = Math.round(ghost.y + (dy / d) * step);
              ghost.moving = true;
              if (Math.abs(dx) > 0.5) ghost.facing = dx < 0 ? 'left' : 'right';
            }
          } else {
            let currentTarget =
              ghost.targetRoomIndex !== null
                ? dormRooms[String(ghost.targetRoomIndex)]
                : null;

            if (!currentTarget || !currentTarget.locked || !currentTarget.alive) {
              const sorted = [...livingLockedRooms].sort((a, b) => {
                const pa = tileToWorldCenter(DORM_ROOMS[a.index].outsideTile);
                const pb = tileToWorldCenter(DORM_ROOMS[b.index].outsideTile);
                return (
                  Math.hypot(pa.x - ghost.x, pa.y - ghost.y) -
                  Math.hypot(pb.x - ghost.x, pb.y - ghost.y)
                );
              });
              if (sorted.length > 0) {
                const pick =
                  sorted.length > 1 && Math.random() < 0.35
                    ? sorted[1]
                    : sorted[0];
                ghost.targetRoomIndex = pick.index;
                currentTarget = pick;
              }
            }

            if (currentTarget) {
              const def = DORM_ROOMS[currentTarget.index];
              const goalPos = tileToWorldCenter(def.outsideTile);
              const dist = Math.hypot(goalPos.x - ghost.x, goalPos.y - ghost.y);

              if (dist <= 18) {
                ghost.x = Math.round(goalPos.x);
                ghost.y = Math.round(goalPos.y);
                ghost.moving = false;
                ghost.aiState = 'attacking_door';
                const doorCenter = tileToWorldCenter(def.doorTile);
                if (Math.abs(doorCenter.x - ghost.x) > 2) {
                  ghost.facing = doorCenter.x < ghost.x ? 'left' : 'right';
                }

                if (
                  now - ghost.lastRageAt >= (isNightmare ? 16_000 : 24_000) &&
                  Math.random() < 0.14
                ) {
                  ghost.lastRageAt = now;
                  ghost.rageUntil = now + 5500;
                }
                if (
                  ghost.level >= 3 &&
                  now - ghost.lastEmpAt >= (isNightmare ? 22_000 : 30_000) &&
                  Math.random() < 0.12
                ) {
                  triggerEmp();
                }

                attackRoomDoor(currentTarget);
              } else {
                ghost.aiState = 'chasing_door';
                const wp = findNextWaypoint(
                  { x: ghost.x, y: ghost.y },
                  def.outsideTile,
                  dormRooms,
                  true,
                  true
                );
                if (wp) {
                  const dx = wp.x - ghost.x;
                  const dy = wp.y - ghost.y;
                  const d = Math.hypot(dx, dy) || 1;
                  const step = Math.min(d, moveSpeed * DT);
                  ghost.x = Math.round(ghost.x + (dx / d) * step);
                  ghost.y = Math.round(ghost.y + (dy / d) * step);
                  ghost.moving = true;
                  if (Math.abs(dx) > 0.5) ghost.facing = dx < 0 ? 'left' : 'right';
                }
              }
            }
          }
        }
      }

      // 5. Проверка поимки неприкрытых бегунов Охотником
      if (!isStunned) {
        for (const runner of livingRunners) {
          if (Math.hypot(runner.x - ghost.x, runner.y - ghost.y) <= 28) {
            updates[`survivors/${runner.uid}/state`] = 'dead';
            updates[`survivors/${runner.uid}/moving`] = false;
            ghost.xp += 75;
          }
        }
      }

      // 6. Стрельба турелей, автопочинка дверей и экономика ИИ-ботов
      let totalTurretDmg = 0;

      for (const rm of livingLockedRooms) {
        const def = DORM_ROOMS[rm.index];
        const tiles = rm.tiles ?? {};
        const roomEmpd = now < rm.empUntil;
        const dmgMult = hasRoomAmplifier(rm) ? 1.35 : 1;

        let repairPctPerSec = 0;

        Object.entries(tiles).forEach(([tk, b]) => {
          if (!b) return;
          if (b.type === 'repair') {
            const rs = REPAIR_LEVELS[Math.min(REPAIR_LEVELS.length - 1, b.level - 1)];
            repairPctPerSec += rs.value;
          } else if (b.type === 'turret' && !roomEmpd) {
            const [cStr, rStr] = tk.split('_');
            const tp = tileToWorldCenter({
              col: Number(cStr),
              row: Number(rStr),
            });
            const ts = TURRET_LEVELS[Math.min(TURRET_LEVELS.length - 1, b.level - 1)];
            const dist = Math.hypot(ghost.x - tp.x, ghost.y - tp.y);
            const cdKey = `${rm.index}_${tk}`;
            const last = hostTurretCdRef.current[cdKey] ?? 0;

            if (dist <= ts.range && now - last >= ts.fireIntervalMs) {
              hostTurretCdRef.current[cdKey] = now;
              totalTurretDmg += Math.round(ts.value * dmgMult);
            }
          }
        });

        if (repairPctPerSec > 0) {
          const curHp =
            typeof updates[`dormRooms/${rm.index}/doorHp`] === 'number'
              ? (updates[`dormRooms/${rm.index}/doorHp`] as number)
              : rm.doorHp;
          if (curHp > 0 && curHp < rm.doorMaxHp) {
            const heal = rm.doorMaxHp * (repairPctPerSec / 100) * DT;
            updates[`dormRooms/${rm.index}/doorHp`] = Math.min(
              rm.doorMaxHp,
              Math.round(curHp + heal)
            );
          }
        }

        if (rm.isBot) {
          const nextG = rm.gold + getRoomGoldPerSec(rm) * DT;
          const nextE = rm.energy + getRoomEnergyPerSec(rm) * DT;
          updates[`dormRooms/${rm.index}/gold`] = Math.round(nextG * 10) / 10;
          updates[`dormRooms/${rm.index}/energy`] = Math.round(nextE * 10) / 10;

          const lastAct = botBuildTimerRef.current[rm.index] ?? 0;
          if (now - lastAct >= 2200) {
            botBuildTimerRef.current[rm.index] = now;
            const underAttack =
              ghost.targetRoomIndex === rm.index &&
              ghost.aiState === 'attacking_door';
            const nextDoor = DOOR_LEVELS[rm.doorLevel];
            const nextBed = BED_LEVELS[rm.bedLevel];

            if (
              underAttack &&
              nextDoor &&
              nextG >= nextDoor.goldCost &&
              nextE >= nextDoor.energyCost
            ) {
              updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
              updates[`dormRooms/${rm.index}/doorMaxHp`] = nextDoor.value;
              updates[`dormRooms/${rm.index}/doorHp`] = nextDoor.value;
              updates[`dormRooms/${rm.index}/gold`] = nextG - nextDoor.goldCost;
              updates[`dormRooms/${rm.index}/energy`] = nextE - nextDoor.energyCost;
            } else {
              const emptyTile = def.buildableTiles.find(
                (t) => !tiles[tileKey(t.col, t.row)]
              );
              const turrets = countBuildingInRoom(rm, 'turret');
              const consoles = countBuildingInRoom(rm, 'console');
              const repairs = countBuildingInRoom(rm, 'repair');

              if (emptyTile && turrets < 2 && nextG >= TURRET_LEVELS[0].goldCost) {
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'turret', level: 1 };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - TURRET_LEVELS[0].goldCost;
              } else if (
                nextBed &&
                nextG >= nextBed.goldCost &&
                nextE >= nextBed.energyCost &&
                rm.bedLevel <= rm.doorLevel + 1
              ) {
                updates[`dormRooms/${rm.index}/bedLevel`] = nextBed.level;
                updates[`dormRooms/${rm.index}/gold`] = nextG - nextBed.goldCost;
                updates[`dormRooms/${rm.index}/energy`] =
                  nextE - nextBed.energyCost;
              } else if (
                emptyTile &&
                consoles === 0 &&
                rm.bedLevel >= 4 &&
                nextG >= CONSOLE_LEVELS[0].goldCost
              ) {
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'console', level: 1 };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - CONSOLE_LEVELS[0].goldCost;
              } else if (
                emptyTile &&
                repairs === 0 &&
                rm.doorLevel >= 2 &&
                nextG >= REPAIR_LEVELS[0].goldCost
              ) {
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'repair', level: 1 };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - REPAIR_LEVELS[0].goldCost;
              } else if (
                nextDoor &&
                nextG >= nextDoor.goldCost &&
                nextE >= nextDoor.energyCost
              ) {
                updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
                updates[`dormRooms/${rm.index}/doorMaxHp`] = nextDoor.value;
                updates[`dormRooms/${rm.index}/doorHp`] = nextDoor.value;
                updates[`dormRooms/${rm.index}/gold`] = nextG - nextDoor.goldCost;
                updates[`dormRooms/${rm.index}/energy`] =
                  nextE - nextDoor.energyCost;
              } else if (
                emptyTile &&
                turrets < Math.min(5, def.buildableTiles.length - 1) &&
                nextG >= TURRET_LEVELS[0].goldCost
              ) {
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'turret', level: 1 };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - TURRET_LEVELS[0].goldCost;
              } else {
                const upgEntry = Object.entries(tiles).find(
                  ([, b]) => b?.type === 'turret' && b.level < TURRET_LEVELS.length
                );
                if (upgEntry && upgEntry[1]) {
                  const nextT = TURRET_LEVELS[upgEntry[1].level];
                  if (
                    nextT &&
                    nextG >= nextT.goldCost &&
                    nextE >= nextT.energyCost
                  ) {
                    updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/level`] =
                      nextT.level;
                    updates[`dormRooms/${rm.index}/gold`] = nextG - nextT.goldCost;
                    updates[`dormRooms/${rm.index}/energy`] =
                      nextE - nextT.energyCost;
                  }
                }
              }
            }
          }
        }
      }

      if (totalTurretDmg > 0) {
        ghost.hp = Math.max(0, Math.round(ghost.hp - totalTurretDmg));
      }

      updates.ghost = ghost;

      if (ghost.hp <= 0) {
        updates.phase = 'finished';
        updates.winner = 'survivors';
        updates.winReason = 'monster_slain';
        livingLockedRooms.forEach((rm) => {
          updates[`dormRooms/${rm.index}/survivedSec`] = Math.max(
            1,
            Math.round((now - st.startedAt) / 1000)
          );
        });
      }

      void pushHostTick(room.code, updates);
    }, TICK_MS);

    return () => window.clearInterval(timer);
  }, [isHost, room.code]);

  // =========================================================================
  // 60 FPS ГЛАВНЫЙ ЦИКЛ (гарантированно запускается при появлении Canvas)
  // =========================================================================
  useEffect(() => {
    if (!isCanvasActive) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = Math.max(240, container.clientWidth || window.innerWidth - 24);
    let viewH = Math.max(240, container.clientHeight || window.innerHeight - 200);
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      const nextW = container.clientWidth;
      const nextH = container.clientHeight;
      if (nextW <= 0 || nextH <= 0) return;
      viewW = nextW;
      viewH = nextH;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
    };
    resize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', resize);

    let rafId = 0;
    let prevFrame = performance.now();
    let lastPosSyncAt = 0;
    let lastNearBedIdx: number | null = null;
    const visualShotTimers: Record<string, number> = {};

    const frame = (perfNow: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (perfNow - prevFrame) / 1000));
      prevFrame = perfNow;

      const st = stateRef.current;
      if (st) {
        const nowMs = getServerNow();
        const timeSec = perfNow / 1000;
        const dormRooms = st.dormRooms ?? {};
        const survivors = st.survivors ?? {};
        const amHunter = st.hunterUid === currentUid;
        const mySrv = survivors[currentUid];

        // 1. Ввод (виртуальный джойстик + WASD/Стрелки)
        let ix = joystickRef.current.dx;
        let iy = joystickRef.current.dy;
        const keys = keysPressedRef.current;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) iy -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) iy += 1;

        const len = Math.hypot(ix, iy);
        if (len > 1) {
          ix /= len;
          iy /= len;
        }
        const isMovingInput = len > 0.08;

        // 2. Локальное движение (отправляем в Firebase ТОЛЬКО при реальном изменении позиции)
        if (st.phase !== 'finished') {
          if (amHunter) {
            const stunned = nowMs < st.ghost.stunUntil;
            let spd = 135;
            if (nowMs < st.ghost.rageUntil) spd *= 1.25;
            if (nowMs < st.ghost.dashUntil) spd *= 1.5;
            if (nowMs < st.ghost.slowUntil) {
              spd *= 1 - Math.min(0.5, st.ghost.slowFactor);
            }

            if (!stunned && isMovingInput) {
              const moved = moveWithCollision(
                localActorPosRef.current.x,
                localActorPosRef.current.y,
                ix * spd * dt,
                iy * spd * dt,
                14,
                dormRooms,
                true,
                st.phase === 'playing'
              );
              localActorPosRef.current = moved;
              if (Math.abs(ix) > 0.1) {
                localFacingRef.current = ix < 0 ? 'left' : 'right';
              }
              localMovingRef.current = true;
            } else {
              localMovingRef.current = false;
            }

            interpGhostRef.current = { ...localActorPosRef.current };

            if (perfNow - lastPosSyncAt >= 130) {
              const rx = Math.round(localActorPosRef.current.x);
              const ry = Math.round(localActorPosRef.current.y);
              const prev = lastSentMoveRef.current;
              const movedEnough =
                Math.abs(rx - prev.x) >= 2 ||
                Math.abs(ry - prev.y) >= 2 ||
                localMovingRef.current !== prev.moving;

              if (movedEnough) {
                lastPosSyncAt = perfNow;
                lastSentMoveRef.current = {
                  x: rx,
                  y: ry,
                  moving: localMovingRef.current,
                };
                void pushHunterInput(room.code, {
                  x: rx,
                  y: ry,
                  facing: localFacingRef.current,
                  moving: localMovingRef.current,
                });
              }
            }
          } else if (mySrv && mySrv.state === 'running') {
            const spd = 148;
            if (isMovingInput) {
              const moved = moveWithCollision(
                localActorPosRef.current.x,
                localActorPosRef.current.y,
                ix * spd * dt,
                iy * spd * dt,
                12,
                dormRooms,
                false,
                false
              );
              localActorPosRef.current = moved;
              if (Math.abs(ix) > 0.1) {
                localFacingRef.current = ix < 0 ? 'left' : 'right';
              }
              localMovingRef.current = true;
            } else {
              localMovingRef.current = false;
            }

            interpSurvivorsRef.current[currentUid] = { ...localActorPosRef.current };

            const curTile = worldToTile(
              localActorPosRef.current.x,
              localActorPosRef.current.y
            );
            const rIdx = getRoomIndexAtTile(curTile.col, curTile.row);
            myRunnerRoomIdxRef.current = rIdx >= 0 ? rIdx : null;

            let foundNearBed: number | null = null;
            if (rIdx >= 0) {
              const rm = dormRooms[String(rIdx)];
              if (rm && !rm.locked) {
                const bedPos = tileToWorldCenter(DORM_ROOMS[rIdx].bedTile);
                if (
                  Math.hypot(
                    bedPos.x - localActorPosRef.current.x,
                    bedPos.y - localActorPosRef.current.y
                  ) <= 78
                ) {
                  foundNearBed = rIdx;
                }
              }
            }

            if (foundNearBed !== lastNearBedIdx) {
              lastNearBedIdx = foundNearBed;
              setNearBedRoomIdx(foundNearBed);
            }

            if (perfNow - lastPosSyncAt >= 140) {
              const rx = Math.round(localActorPosRef.current.x);
              const ry = Math.round(localActorPosRef.current.y);
              const prev = lastSentMoveRef.current;
              const movedEnough =
                Math.abs(rx - prev.x) >= 2 ||
                Math.abs(ry - prev.y) >= 2 ||
                localMovingRef.current !== prev.moving;

              if (movedEnough) {
                lastPosSyncAt = perfNow;
                lastSentMoveRef.current = {
                  x: rx,
                  y: ry,
                  moving: localMovingRef.current,
                };
                void syncSurvivorMove(
                  room.code,
                  currentUid,
                  rx,
                  ry,
                  localFacingRef.current,
                  localMovingRef.current
                );
              }
            }
          } else {
            myRunnerRoomIdxRef.current = null;
            if (lastNearBedIdx !== null) {
              lastNearBedIdx = null;
              setNearBedRoomIdx(null);
            }
          }
        }

        // 3. Интерполяция остальных персонажей и Охотника
        const lerp = 1 - Math.exp(-11 * dt);
        Object.values(survivors).forEach((actor) => {
          if (!actor) return;
          if (actor.uid === currentUid && !amHunter && actor.state === 'running') {
            return;
          }
          const prev = interpSurvivorsRef.current[actor.uid] ?? {
            x: actor.x,
            y: actor.y,
          };
          prev.x += (actor.x - prev.x) * lerp;
          prev.y += (actor.y - prev.y) * lerp;
          interpSurvivorsRef.current[actor.uid] = prev;
        });

        if (!amHunter) {
          interpGhostRef.current.x +=
            (st.ghost.x - interpGhostRef.current.x) * lerp;
          interpGhostRef.current.y +=
            (st.ghost.y - interpGhostRef.current.y) * lerp;
        }

        // 4. Камера
        const cam = cameraRef.current;
        cam.zoom += (targetZoomRef.current - cam.zoom) * Math.min(1, dt * 8);

        if (amHunter || mySrv?.state === 'running') {
          cam.x += (localActorPosRef.current.x - cam.x) * Math.min(1, dt * 8);
          cam.y += (localActorPosRef.current.y - cam.y) * Math.min(1, dt * 8);
        }

        const minCamX = Math.min(WORLD_WIDTH / 2, viewW / (2 * cam.zoom) - 24);
        const maxCamX = Math.max(WORLD_WIDTH / 2, WORLD_WIDTH - viewW / (2 * cam.zoom) + 24);
        const minCamY = Math.min(WORLD_HEIGHT / 2, viewH / (2 * cam.zoom) - 24);
        const maxCamY = Math.max(WORLD_HEIGHT / 2, WORLD_HEIGHT - viewH / (2 * cam.zoom) + 24);
        cam.x = Math.max(minCamX, Math.min(maxCamX, cam.x));
        cam.y = Math.max(minCamY, Math.min(maxCamY, cam.y));

        // 5. Локальные визуальные выстрелы турелей + Банкомат
        if (st.phase === 'playing') {
          const gPos = interpGhostRef.current;
          Object.values(dormRooms).forEach((rm) => {
            if (!rm || !rm.locked || !rm.alive || nowMs < rm.empUntil) return;
            const tiles = rm.tiles ?? {};

            let atmLevel = 0;
            let atmPos: WorldPos | null = null;
            Object.entries(tiles).forEach(([tk, b]) => {
              if (b?.type === 'atm') {
                atmLevel = Math.max(atmLevel, b.level);
                const [cs, rs] = tk.split('_');
                atmPos = tileToWorldCenter({ col: Number(cs), row: Number(rs) });
              }
            });

            Object.entries(tiles).forEach(([tk, b]) => {
              if (!b || b.type !== 'turret') return;
              const [cs, rs] = tk.split('_');
              const tp = tileToWorldCenter({ col: Number(cs), row: Number(rs) });
              const ts =
                TURRET_LEVELS[Math.min(TURRET_LEVELS.length - 1, b.level - 1)];
              const dist = Math.hypot(gPos.x - tp.x, gPos.y - tp.y);
              const cdKey = `${rm.index}_${tk}`;
              const lastShot = visualShotTimers[cdKey] ?? 0;

              if (dist <= ts.range && perfNow - lastShot >= ts.fireIntervalMs) {
                visualShotTimers[cdKey] = perfNow;
                turretRecoilsRef.current[cdKey] = 1;

                if (rm.index === myRoomIdxRef.current) {
                  playDormShotSound(b.level);
                  if (atmLevel > 0) {
                    const bonus =
                      ATM_LEVELS[Math.min(ATM_LEVELS.length - 1, atmLevel - 1)]
                        .value;
                    setLocalGold((g) => g + bonus);
                    playDormCoinSound();
                    if (atmPos) {
                      floatingTextsRef.current.push({
                        x: (atmPos as WorldPos).x,
                        y: (atmPos as WorldPos).y - 14,
                        text: `+${bonus}💰`,
                        color: '#FDE047',
                        life: 0.75,
                        maxLife: 0.75,
                      });
                    }
                  }
                }

                const pColor =
                  b.level >= 8
                    ? '#F43F5E'
                    : b.level >= 6
                      ? '#C084FC'
                      : b.level >= 4
                        ? '#38BDF8'
                        : '#FDE047';

                projectilesRef.current.push({
                  id: (projIdRef.current += 1),
                  x: tp.x,
                  y: tp.y,
                  tx: gPos.x,
                  ty: gPos.y,
                  color: pColor,
                  glow:
                    b.level >= 6
                      ? 'rgba(244, 63, 94, 0.45)'
                      : 'rgba(253, 224, 71, 0.45)',
                  radius: b.level >= 6 ? 4.4 : 3.5,
                  progress: 0,
                });
              }
            });
          });
        }

        const nextProjs: LocalProjectile[] = [];
        for (const p of projectilesRef.current) {
          p.tx = interpGhostRef.current.x;
          p.ty = interpGhostRef.current.y;
          p.progress += dt * 4.6;
          if (p.progress >= 1) {
            particlesRef.current.push({
              x: p.tx,
              y: p.ty,
              vx: (Math.random() - 0.5) * 75,
              vy: (Math.random() - 0.5) * 75,
              size: 2.8,
              color: p.color,
              life: 0.24,
              maxLife: 0.24,
            });
          } else {
            nextProjs.push(p);
          }
        }
        projectilesRef.current = nextProjs;

        particlesRef.current = particlesRef.current.filter((pt) => {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.life -= dt;
          return pt.life > 0;
        });

        floatingTextsRef.current = floatingTextsRef.current.filter((ft) => {
          ft.y -= 26 * dt;
          ft.life -= dt;
          return ft.life > 0;
        });

        empRingsRef.current = empRingsRef.current.filter((r) => {
          r.progress += dt * 1.9;
          return r.progress < 1;
        });

        Object.keys(doorShakesRef.current).forEach((k) => {
          const idx = Number(k);
          doorShakesRef.current[idx] = Math.max(
            0,
            doorShakesRef.current[idx] - dt * 4.5
          );
        });
        Object.keys(turretRecoilsRef.current).forEach((k) => {
          turretRecoilsRef.current[k] = Math.max(
            0,
            turretRecoilsRef.current[k] - dt * 6.5
          );
        });

        const joyVis: JoystickVisual = {
          active: joystickRef.current.pointerId !== null,
          originX: joystickRef.current.originX,
          originY: joystickRef.current.originY,
          knobX: joystickRef.current.knobX,
          knobY: joystickRef.current.knobY,
        };

        ctx.save();
        ctx.scale(dpr, dpr);
        renderDormWorld(
          ctx,
          viewW,
          viewH,
          cam,
          st,
          currentUid,
          myRoomIdxRef.current,
          myRunnerRoomIdxRef.current,
          selectionRef.current,
          interpSurvivorsRef.current,
          interpGhostRef.current,
          doorShakesRef.current,
          turretRecoilsRef.current,
          projectilesRef.current,
          particlesRef.current,
          floatingTextsRef.current,
          empRingsRef.current,
          joyVis,
          nowMs,
          timeSec
        );
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [currentUid, room.code, isCanvasActive]);

  // =========================================================================
  // ОБРАБОТКА КАСАНИЙ CANVAS
  // =========================================================================
  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !gameState || gameState.phase === 'finished') return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Безопасно для iOS Safari
    }

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (isControllingCharacter) {
      joystickRef.current = {
        pointerId: e.pointerId,
        originX: sx,
        originY: sy,
        knobX: sx,
        knobY: sy,
        dx: 0,
        dy: 0,
      };
      return;
    }

    panRef.current = {
      pointerId: e.pointerId,
      startX: sx,
      startY: sy,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (joystickRef.current.pointerId === e.pointerId) {
      const dx = sx - joystickRef.current.originX;
      const dy = sy - joystickRef.current.originY;
      const maxR = 44;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const nx = dist > 0 ? dx / dist : 0;
      const ny = dist > 0 ? dy / dist : 0;

      joystickRef.current.knobX = joystickRef.current.originX + nx * clamped;
      joystickRef.current.knobY = joystickRef.current.originY + ny * clamped;
      joystickRef.current.dx = (nx * clamped) / maxR;
      joystickRef.current.dy = (ny * clamped) / maxR;
      return;
    }

    if (panRef.current.pointerId === e.pointerId) {
      const ddx = sx - panRef.current.startX;
      const ddy = sy - panRef.current.startY;
      if (Math.hypot(ddx, ddy) > 8) {
        panRef.current.moved = true;
      }
      if (panRef.current.moved) {
        cameraRef.current.x =
          panRef.current.camStartX - ddx / cameraRef.current.zoom;
        cameraRef.current.y =
          panRef.current.camStartY - ddy / cameraRef.current.zoom;
      }
    }
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (joystickRef.current.pointerId === e.pointerId) {
      joystickRef.current.pointerId = null;
      joystickRef.current.dx = 0;
      joystickRef.current.dy = 0;
      return;
    }

    if (panRef.current.pointerId === e.pointerId) {
      const wasTap = !panRef.current.moved;
      panRef.current.pointerId = null;

      if (wasTap && myRoom && myRoom.alive && canvasRef.current && containerRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const world = screenToWorld(
          sx,
          sy,
          containerRef.current.clientWidth,
          containerRef.current.clientHeight,
          cameraRef.current
        );
        const tile = worldToTile(world.x, world.y);
        const def = DORM_ROOMS[myRoom.index];

        if (tile.col === def.doorTile.col && tile.row === def.doorTile.row) {
          setSelection({ kind: 'door', roomIndex: myRoom.index });
          return;
        }
        if (tile.col === def.bedTile.col && tile.row === def.bedTile.row) {
          setSelection({ kind: 'bed', roomIndex: myRoom.index });
          return;
        }
        const isBuildable = def.buildableTiles.some(
          (t) => t.col === tile.col && t.row === tile.row
        );
        if (isBuildable) {
          setSelection({
            kind: 'tile',
            roomIndex: myRoom.index,
            col: tile.col,
            row: tile.row,
          });
          return;
        }

        setSelection(null);
      }
    }
  };

  const handleSleepInBed = useCallback(async () => {
    if (nearBedRoomIdx === null || sleepingBusy || !gameState) return;
    setSleepingBusy(true);
    try {
      const ok = await claimBedAndSleep(
        room.code,
        currentUid,
        profile,
        nearBedRoomIdx
      );
      if (ok) {
        playDormLockBedSound();
        const def = DORM_ROOMS[nearBedRoomIdx];
        const center = {
          x: (def.innerX + def.innerW / 2) * TILE_SIZE,
          y: (def.innerY + def.innerH / 2) * TILE_SIZE,
        };
        cameraRef.current.x = center.x;
        cameraRef.current.y = center.y;
        spawnBurst(center.x, center.y, '#34D399', 12);
        setNearBedRoomIdx(null);
      } else {
        playDormEliminatedSound();
      }
    } finally {
      setSleepingBusy(false);
    }
  }, [nearBedRoomIdx, sleepingBusy, gameState, room.code, currentUid, profile, spawnBurst]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'KeyE' || e.code === 'Space') && nearBedRoomIdx !== null) {
        e.preventDefault();
        void handleSleepInBed();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nearBedRoomIdx, handleSleepInBed]);

  const spendResources = async (
    goldCost: number,
    energyCost: number,
    patch: Record<string, unknown>
  ): Promise<boolean> => {
    if (!myRoom || !myRoom.alive) return false;
    if (localGold < goldCost || localEnergy < energyCost) return false;

    const nextG = Math.max(0, Math.floor(localGold - goldCost));
    const nextE = Math.max(0, Math.floor(localEnergy - energyCost));
    setLocalGold(nextG);
    setLocalEnergy(nextE);

    await updateDormRoomFields(room.code, myRoom.index, {
      ...patch,
      gold: nextG,
      energy: nextE,
    });
    return true;
  };

  const handleUpgradeBed = async () => {
    if (!myRoom) return;
    const next = BED_LEVELS[myRoom.bedLevel];
    if (!next) return;
    const ok = await spendResources(next.goldCost, next.energyCost, {
      bedLevel: next.level,
    });
    if (ok) {
      playDormBuildSound();
      const pos = tileToWorldCenter(DORM_ROOMS[myRoom.index].bedTile);
      spawnBurst(pos.x, pos.y, '#FDE047', 10);
      spawnFloatText(pos.x, pos.y - 18, `Кровать У${next.level}`, '#FDE047');
    }
  };

  const handleUpgradeDoor = async () => {
    if (!myRoom) return;
    const next = DOOR_LEVELS[myRoom.doorLevel];
    if (!next) return;
    const ok = await spendResources(next.goldCost, next.energyCost, {
      doorLevel: next.level,
      doorMaxHp: next.value,
      doorHp: next.value,
    });
    if (ok) {
      playDormBuildSound();
      const pos = tileToWorldCenter(DORM_ROOMS[myRoom.index].doorTile);
      spawnBurst(pos.x, pos.y, '#38BDF8', 10);
      spawnFloatText(pos.x, pos.y - 18, `Дверь У${next.level}`, '#38BDF8');
    }
  };

  const handleEmergencyRepair = async () => {
    if (!myRoom || !myRoom.alive) return;
    const now = getServerNow();
    if (now - myRoom.lastRepairAt < REPAIR_COOLDOWN_MS) return;
    if (myRoom.doorHp >= myRoom.doorMaxHp) return;

    const heal = Math.round(myRoom.doorMaxHp * 0.35);
    const nextHp = Math.min(myRoom.doorMaxHp, myRoom.doorHp + heal);
    playDormRepairSound();
    const pos = tileToWorldCenter(DORM_ROOMS[myRoom.index].doorTile);
    spawnBurst(pos.x, pos.y, '#34D399', 10);
    spawnFloatText(pos.x, pos.y - 20, `+${nextHp - myRoom.doorHp}`, '#6EE7B7');

    await updateDormRoomFields(room.code, myRoom.index, {
      doorHp: nextHp,
      lastRepairAt: now,
    });
  };

  const handleBuildTile = async (
    col: number,
    row: number,
    type: BuildingType
  ) => {
    if (!myRoom) return;
    const meta = getBuildingMeta(type);
    if (countBuildingInRoom(myRoom, type) >= meta.maxPerRoom) return;

    const lv1 = meta.levels[0];
    const k = tileKey(col, row);
    const ok = await spendResources(lv1.goldCost, lv1.energyCost, {
      [`tiles/${k}`]: { type, level: 1 },
    });
    if (ok) {
      playDormBuildSound();
      const pos = tileToWorldCenter({ col, row });
      spawnBurst(pos.x, pos.y, '#A78BFA', 9);
      spawnFloatText(pos.x, pos.y - 14, meta.title, '#DDD6FE');
    }
  };

  const handleUpgradeTile = async (col: number, row: number) => {
    if (!myRoom) return;
    const k = tileKey(col, row);
    const cur = myRoom.tiles?.[k];
    if (!cur) return;
    const meta = getBuildingMeta(cur.type);
    const next = meta.levels[cur.level];
    if (!next) return;

    const ok = await spendResources(next.goldCost, next.energyCost, {
      [`tiles/${k}/level`]: next.level,
    });
    if (ok) {
      playDormBuildSound();
      const pos = tileToWorldCenter({ col, row });
      spawnBurst(pos.x, pos.y, '#34D399', 9);
      spawnFloatText(pos.x, pos.y - 14, `У${next.level}!`, '#6EE7B7');
    }
  };

  const handleSellTile = async (col: number, row: number) => {
    if (!myRoom) return;
    const k = tileKey(col, row);
    const cur = myRoom.tiles?.[k];
    if (!cur) return;

    const meta = getBuildingMeta(cur.type);
    const curStat = meta.levels[cur.level - 1];
    const refundG = Math.round((curStat?.goldCost ?? 0) * 0.5);
    const refundE = Math.round((curStat?.energyCost ?? 0) * 0.5);

    const nextG = Math.floor(localGold + refundG);
    const nextE = Math.floor(localEnergy + refundE);
    setLocalGold(nextG);
    setLocalEnergy(nextE);

    playDormRepairSound();
    const pos = tileToWorldCenter({ col, row });
    spawnFloatText(
      pos.x,
      pos.y - 14,
      refundG > 0 ? `+${refundG}💰` : `+${refundE}⚡`,
      '#FDE047'
    );

    await updateDormRoomFields(room.code, myRoom.index, {
      [`tiles/${k}`]: null,
      gold: nextG,
      energy: nextE,
    });
    setSelection(null);
  };

  const handleHunterSkill = async (skill: 'rage' | 'emp' | 'dash') => {
    if (!isHunter || !gameState) return;
    const now = getServerNow();
    if (skill === 'rage') {
      if (now - gameState.ghost.lastRageAt < GHOST_RAGE_COOLDOWN_MS) return;
      playDormRoarSound();
      await pushHunterInput(room.code, { rageRequestedAt: now });
    } else if (skill === 'emp') {
      if (now - gameState.ghost.lastEmpAt < GHOST_EMP_COOLDOWN_MS) return;
      playDormEmpSound();
      await pushHunterInput(room.code, { empRequestedAt: now });
    } else {
      if (now - gameState.ghost.lastDashAt < GHOST_DASH_COOLDOWN_MS) return;
      playDormBuildSound();
      await pushHunterInput(room.code, { dashRequestedAt: now });
    }
  };

  const handleRecenterMyRoom = () => {
    if (!myRoom) return;
    const def = DORM_ROOMS[myRoom.index];
    cameraRef.current.x = (def.innerX + def.innerW / 2) * TILE_SIZE;
    cameraRef.current.y = (def.innerY + def.innerH / 2) * TILE_SIZE;
  };

  const handleToggleZoom = () => {
    const next = !zoomOut;
    setZoomOut(next);
    targetZoomRef.current = next ? 0.68 : 1;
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
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-arcade-glow px-6 text-center text-slate-300">
        <p className="text-sm font-semibold">Загрузка матча...</p>
        {loadingSlow && (
          <div className="flex flex-col items-center gap-3">
            <p className="max-w-xs text-xs text-slate-400">
              Долго синхронизируется — обнови страницу, чтобы подтянуть свежую версию игры.
            </p>
            <ArcadeButton
              size="sm"
              variant="violet"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => window.location.reload()}
            >
              Обновить
            </ArcadeButton>
          </div>
        )}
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
    GHOST_RAGE_COOLDOWN_MS - (nowTick - gameState.ghost.lastRageAt)
  );
  const empCdLeft = Math.max(
    0,
    GHOST_EMP_COOLDOWN_MS - (nowTick - gameState.ghost.lastEmpAt)
  );
  const dashCdLeft = Math.max(
    0,
    GHOST_DASH_COOLDOWN_MS - (nowTick - gameState.ghost.lastDashAt)
  );

  const ghostHpPct =
    gameState.ghost.maxHp > 0
      ? Math.max(0, Math.min(100, (gameState.ghost.hp / gameState.ghost.maxHp) * 100))
      : 0;

  const allSurvivorsList = Object.values(gameState.survivors ?? {})
    .filter(Boolean)
    .sort((a, b) => {
      const aliveA = a.state !== 'dead' ? 1 : 0;
      const aliveB = b.state !== 'dead' ? 1 : 0;
      if (aliveA !== aliveB) return aliveB - aliveA;
      const rmA = a.roomIndex !== null ? gameState.dormRooms?.[String(a.roomIndex)] : null;
      const rmB = b.roomIndex !== null ? gameState.dormRooms?.[String(b.roomIndex)] : null;
      return (rmB?.bedLevel ?? 0) - (rmA?.bedLevel ?? 0);
    });

  const hunterPlayer = gameState.hunterUid
    ? players.find((p) => p.uid === gameState.hunterUid)
    : null;

  const renderBottomPanel = () => {
    if (isHunter) {
      if (gameState.phase === 'prep') {
        return (
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="min-w-0">
              <p className="text-sm font-black text-rose-300">
                Вы — Охотник!
              </p>
              <p className="truncate text-xs text-slate-400">
                Жди пробуждения, затем лови бегунов и ломай двери джойстиком
              </p>
            </div>
            <span className="shrink-0 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-mono text-base font-black text-rose-200">
              {Math.max(1, Math.ceil(prepLeftMs / 1000))}с
            </span>
          </div>
        );
      }

      return (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={rageCdLeft > 0}
            onClick={() => void handleHunterSkill('rage')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-rose-500/40 bg-rose-500/15 py-2 text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-45 cursor-pointer"
          >
            <Flame className="h-4 w-4 text-rose-400" />
            <span className="text-xs font-black">
              {rageCdLeft > 0 ? `${Math.ceil(rageCdLeft / 1000)}с` : 'Ярость'}
            </span>
          </button>

          <button
            type="button"
            disabled={empCdLeft > 0}
            onClick={() => void handleHunterSkill('emp')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-cyan-400/40 bg-cyan-500/15 py-2 text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-45 cursor-pointer"
          >
            <RadioTower className="h-4 w-4 text-cyan-300" />
            <span className="text-xs font-black">
              {empCdLeft > 0 ? `${Math.ceil(empCdLeft / 1000)}с` : 'ЭМИ'}
            </span>
          </button>

          <button
            type="button"
            disabled={dashCdLeft > 0}
            onClick={() => void handleHunterSkill('dash')}
            className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-violet-500/40 bg-violet-500/15 py-2 text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-45 cursor-pointer"
          >
            <Footprints className="h-4 w-4 text-violet-300" />
            <span className="text-xs font-black">
              {dashCdLeft > 0 ? `${Math.ceil(dashCdLeft / 1000)}с` : 'Рывок'}
            </span>
          </button>
        </div>
      );
    }

    if (myActor?.state === 'dead') {
      return (
        <div className="flex items-center justify-center gap-2 py-2 text-center">
          <Skull className="h-5 w-5 text-rose-400" />
          <span className="text-sm font-bold text-slate-300">
            Вы выбыли — двигайте карту, чтобы наблюдать
          </span>
        </div>
      );
    }

    if (myActor?.state === 'running') {
      return (
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {nearBedRoomIdx !== null
                ? `${DORM_ROOMS[nearBedRoomIdx].name} (${DORM_ROOMS[nearBedRoomIdx].buildableTiles.length} мест)`
                : gameState.phase === 'prep'
                  ? 'Беги в свободную комнату!'
                  : 'Охотник вышел! Срочно найди кровать!'}
            </p>
            <p className="truncate text-xs text-slate-400">
              {nearBedRoomIdx !== null
                ? 'Жми «Лечь спать», чтобы запереть дверь'
                : 'Джойстик на экране или WASD · угловые комнаты больше'}
            </p>
          </div>

          {nearBedRoomIdx !== null && (
            <ArcadeButton
              size="sm"
              variant="emerald"
              loading={sleepingBusy}
              leftIcon={<BedDouble className="h-4 w-4" />}
              onClick={() => void handleSleepInBed()}
            >
              Лечь спать
            </ArcadeButton>
          )}
        </div>
      );
    }

    if (!myRoom || !myRoom.alive) return null;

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
              {next.goldCost}💰{next.energyCost > 0 ? ` ${next.energyCost}⚡` : ''}
            </ArcadeButton>
          ) : (
            <span className="rounded-xl bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-300">
              МАКС
            </span>
          )}
        </div>
      );
    }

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
              {cur.name} · Ур.{cur.level}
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
                {next.goldCost}💰{next.energyCost > 0 ? ` ${next.energyCost}⚡` : ''}
              </ArcadeButton>
            )}
          </div>
        </div>
      );
    }

    if (selection?.kind === 'tile') {
      const k = tileKey(selection.col, selection.row);
      const existing = myRoom.tiles?.[k] ?? null;

      if (!existing) {
        const items = BUILDING_CATALOG.filter((b) => b.category === shopTab);
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-white/10 bg-[#0B0E14] p-0.5">
                <button
                  type="button"
                  onClick={() => setShopTab('basic')}
                  className={`rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    shopTab === 'basic'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  База
                </button>
                <button
                  type="button"
                  onClick={() => setShopTab('special')}
                  className={`rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    shopTab === 'special'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Спецтехника ⚡
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelection(null)}
                className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                Закрыть
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {items.map((meta) => {
                const Icon = getBuildingIcon(meta.type);
                const lv1 = meta.levels[0];
                const builtCount = countBuildingInRoom(myRoom, meta.type);
                const maxed = builtCount >= meta.maxPerRoom;
                const affordable =
                  !maxed &&
                  localGold >= lv1.goldCost &&
                  localEnergy >= lv1.energyCost;

                return (
                  <button
                    key={meta.type}
                    type="button"
                    disabled={!affordable}
                    onClick={() =>
                      void handleBuildTile(selection.col, selection.row, meta.type)
                    }
                    className={`flex min-w-22 shrink-0 flex-col items-center rounded-2xl border px-2 py-2 text-center transition cursor-pointer ${
                      affordable
                        ? 'border-white/15 bg-[#0B0E14]/90 hover:border-violet-400/60 hover:bg-violet-500/15'
                        : 'border-white/5 bg-[#0B0E14]/45 opacity-45 cursor-not-allowed'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-cyan-300" />
                    <span className="mt-1 text-[11px] font-bold text-white leading-tight">
                      {meta.title}
                    </span>
                    <span className="mt-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {maxed
                        ? 'Лимит'
                        : `${lv1.goldCost > 0 ? `${lv1.goldCost}💰` : ''}${
                            lv1.goldCost > 0 && lv1.energyCost > 0 ? ' ' : ''
                          }${lv1.energyCost > 0 ? `${lv1.energyCost}⚡` : ''}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      const meta = getBuildingMeta(existing.type);
      const cur = meta.levels[existing.level - 1];
      const next = meta.levels[existing.level];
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
            <p className="truncate text-xs font-semibold text-slate-400">
              {meta.shortDesc}
              {next ? ` → Ур.${next.level}` : ' (МАКС)'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSellTile(selection.col, selection.row)}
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
                onClick={() =>
                  void handleUpgradeTile(selection.col, selection.row)
                }
              >
                {next.goldCost > 0 ? `${next.goldCost}💰` : ''}
                {next.goldCost > 0 && next.energyCost > 0 ? ' ' : ''}
                {next.energyCost > 0 ? `${next.energyCost}⚡` : ''}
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
      {/* Компактная верхняя шапка */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between gap-2 px-3 pt-2.5 sm:px-5 sm:pt-3">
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

        {/* Таймер и полоса HP Охотника */}
        {gameState.phase !== 'finished' && (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 font-mono text-sm font-black ${
                gameState.phase === 'prep'
                  ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                  : 'border-white/10 bg-[#131824] text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              <span>
                {gameState.phase === 'prep'
                  ? formatClock(prepLeftMs)
                  : formatClock(nightLeftMs)}
              </span>
            </div>

            {gameState.phase === 'playing' && (
              <div className="flex items-center gap-1.5 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-2.5 py-1.5">
                <Ghost className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <div className="w-12 sm:w-20 h-2 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-linear-to-r from-rose-500 to-fuchsia-400 transition-all duration-200"
                    style={{ width: `${ghostHpPct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-black text-rose-200">
                  У{gameState.ghost.level}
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
                  ? 'Охотник был уничтожен турелями'
                  : gameState.winReason === 'dawn'
                    ? 'Выжившие дождались рассвета'
                    : 'Все жильцы общежития выбыли'}
              </p>
            </div>

            {hunterPlayer && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-purple-500/35 bg-purple-500/12 p-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar avatarId={hunterPlayer.avatar} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {hunterPlayer.name}
                    </p>
                    <p className="text-xs font-semibold text-purple-300">
                      Охотник · Ур.{gameState.ghost.level}
                    </p>
                  </div>
                </div>
                {gameState.winner === 'hunter' && (
                  <Crown className="h-5 w-5 text-amber-400 shrink-0" />
                )}
              </div>
            )}

            <div className="space-y-2">
              {allSurvivorsList.map((actor) => {
                const isMe = actor.uid === currentUid;
                const rm =
                  actor.roomIndex !== null
                    ? gameState.dormRooms?.[String(actor.roomIndex)]
                    : null;
                const survived = actor.state !== 'dead';

                return (
                  <div
                    key={actor.uid}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      isMe
                        ? 'border-violet-500/45 bg-violet-500/12'
                        : 'border-white/8 bg-[#0B0E14]/80'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar avatarId={actor.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-white">
                            {actor.name}
                          </p>
                          {isMe && (
                            <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                              Вы
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-400">
                          {rm
                            ? `${DORM_ROOMS[rm.index].name} · Кровать У${rm.bedLevel} · Дверь У${rm.doorLevel}`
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
        /* ==================== ИГРОВОЙ МИР С КАМЕРОЙ ==================== */
        <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-2 px-3 py-2 overflow-hidden">
          {!isHunter && myRoom && (
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#131824] px-3 py-1.5 shadow-md">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span className="font-mono text-sm sm:text-base font-black text-amber-200">
                    {Math.floor(localGold)}
                  </span>
                  <span className="text-[11px] font-bold text-amber-400/80">
                    +{getRoomGoldPerSec(myRoom)}/с
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <Zap className="h-4 w-4 text-cyan-400" />
                  <span className="font-mono text-sm sm:text-base font-black text-cyan-200">
                    {Math.floor(localEnergy)}
                  </span>
                  {getRoomEnergyPerSec(myRoom) > 0 && (
                    <span className="text-[11px] font-bold text-cyan-400/80">
                      +{getRoomEnergyPerSec(myRoom)}/с
                    </span>
                  )}
                </div>
              </div>

              <span className="truncate text-[11px] font-bold text-slate-400">
                {DORM_ROOMS[myRoom.index].name} · {Math.ceil(myRoom.doorHp)}/
                {myRoom.doorMaxHp}
              </span>
            </div>
          )}

          <div
            ref={containerRef}
            className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-white/12 bg-[#0D101B] shadow-2xl"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
            />

            <div className="absolute right-2.5 top-2.5 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={handleToggleZoom}
                title={zoomOut ? 'Приблизить' : 'Обзор карты'}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#0B0E14]/85 text-slate-200 shadow-lg transition hover:bg-violet-600 hover:text-white cursor-pointer"
              >
                {zoomOut ? (
                  <ZoomIn className="h-4 w-4" />
                ) : (
                  <ZoomOut className="h-4 w-4" />
                )}
              </button>

              {myRoom && (
                <button
                  type="button"
                  onClick={handleRecenterMyRoom}
                  title="К моей комнате"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#0B0E14]/85 text-cyan-300 shadow-lg transition hover:bg-cyan-600 hover:text-white cursor-pointer"
                >
                  <LocateFixed className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <section className="shrink-0 rounded-3xl border border-white/10 bg-[#131824] p-2.5 sm:p-3 shadow-xl">
            {renderBottomPanel()}
          </section>
        </main>
      )}
    </div>
  );
}