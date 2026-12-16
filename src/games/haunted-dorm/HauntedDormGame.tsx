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
  Clover,
  Coins,
  Crosshair,
  Crown,
  DoorClosed,
  Flame,
  Footprints,
  Gamepad2,
  Gauge,
  Ghost,
  LocateFixed,
  LogOut,
  Moon,
  Pickaxe,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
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
import { preloadDormAssets } from './assets';
import {
  ATM_LEVELS,
  BARRICADE_LEVELS,
  BED_LEVELS,
  BUILDING_CATALOG,
  CHARM_LEVELS,
  CLOVER_LEVELS,
  CONSOLE_LEVELS,
  DOOR_LEVELS,
  FRIDGE_LEVELS,
  GHOST_LEVELS,
  HUNTER_UPGRADES,
  MONSTER_CATALOG,
  REPAIR_LEVELS,
  SHIELD_LEVELS,
  TESLA_LEVELS,
  THORNS_LEVELS,
  TRAP_LEVELS,
  TURRET_LEVELS,
  countBuildingInRoom,
  getBedMaxHp,
  getBuildingMaxHp,
  getBuildingMeta,
  getGhostBaseStat,
  getGhostEffectiveCooldownMs,
  getGhostEffectiveDamage,
  getGhostEffectiveMaxHp,
  getHunterUpgradeCost,
  getHunterUpgradeLevel,
  getMonsterArchetype,
  getRoomEnergyPerSec,
  getRoomGoldPerSec,
  getRoomTurretDamageMult,
  getRoomTurretFireRateMult,
} from './catalog';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  PLAYER_SPAWN_CENTER,
  findNextWaypoint,
  getRoomIndexAtTile,
  moveWithCollision,
  planGhostBreachStep,
  tileToWorldCenter,
  worldToTile,
} from './map';
import {
  renderDormWorld,
  screenToWorld,
  type CameraView,
  type DormSelection,
  type JoystickVisual,
  type LightningBoltFx,
  type LocalFloatingText,
  type LocalParticle,
  type LocalProjectile,
  type SpecialRingFx,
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
  BLOOD_MOON_DURATION_MS,
  BLOOD_MOON_INTERVAL_MS,
  GHOST_DASH_COOLDOWN_MS,
  GHOST_DASH_DURATION_MS,
  GHOST_RAGE_COOLDOWN_MS,
  GHOST_RAGE_DURATION_MS,
  GHOST_SPECIAL_RADIUS,
  GOLD_RUSH_CHANCE,
  GOLD_RUSH_COOLDOWN_MAX_MS,
  GOLD_RUSH_COOLDOWN_MIN_MS,
  GOLD_RUSH_DURATION_MS,
  GOLD_RUSH_MAX_DELAY_MS,
  GOLD_RUSH_MIN_DELAY_MS,
  GOLD_RUSH_RETRY_MAX_MS,
  GOLD_RUSH_RETRY_MIN_MS,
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
  type HunterUpgradeStat,
  type MonsterId,
  type WorldPos,
} from './types';

function randomRange(min: number, max: number): number {
  return min + Math.floor(Math.random() * Math.max(1, max - min));
}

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
    case 'tesla':
      return Zap;
    case 'clover':
      return Clover;
    case 'barricade':
      return ShieldAlert;
    case 'console':
      return Gamepad2;
    case 'mine':
      return Pickaxe;
    case 'repair':
      return Wrench;
    case 'atm':
      return Coins;
    case 'thorns':
      return RadioTower;
    case 'fridge':
      return Snowflake;
    case 'shield':
      return Shield;
    case 'trap':
      return Skull;
    case 'amplifier':
      return Swords;
    case 'overclock':
      return Gauge;
    case 'charm':
      return Sparkles;
  }
}

function isGhostInsideOrInDoorway(
  ghostX: number,
  ghostY: number,
  roomIndex: number
): boolean {
  const tile = worldToTile(ghostX, ghostY);
  if (getRoomIndexAtTile(tile.col, tile.row) === roomIndex) {
    return true;
  }
  const doorCenter = tileToWorldCenter(DORM_ROOMS[roomIndex].doorTile);
  return Math.hypot(ghostX - doorCenter.x, ghostY - doorCenter.y) < 34;
}

interface NetSnapshotTracker {
  x: number;
  y: number;
  vx: number;
  vy: number;
  receivedAt: number;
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
  const [hunterTab, setHunterTab] = useState<'skills' | 'upgrades'>('skills');
  const [zoomOut, setZoomOut] = useState<boolean>(false);
  const [hostActionBusy, setHostActionBusy] = useState(false);
  const [nearBedRoomIdx, setNearBedRoomIdx] = useState<number | null>(null);
  const [sleepingBusy, setSleepingBusy] = useState(false);
  const [loadingSlow, setLoadingSlow] = useState(false);

  const [localGold, setLocalGold] = useState(30);
  const [localEnergy, setLocalEnergy] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef<HauntedDormState | null>(null);
  const selectionRef = useRef<DormSelection | null>(null);
  const myRoomIdxRef = useRef<number | null>(null);
  const myRunnerRoomIdxRef = useRef<number | null>(null);
  const localGoldRef = useRef(30);
  const localEnergyRef = useRef(0);

  const cameraRef = useRef<CameraView>({
    x: tileToWorldCenter(PLAYER_SPAWN_CENTER).x,
    y: tileToWorldCenter(PLAYER_SPAWN_CENTER).y,
    zoom: 1,
  });
  const targetZoomRef = useRef<number>(1);
  const localActorPosRef = useRef<WorldPos>(
    tileToWorldCenter(PLAYER_SPAWN_CENTER)
  );
  const localVelRef = useRef<WorldPos>({ x: 0, y: 0 });
  const localFacingRef = useRef<'left' | 'right'>('right');
  const localMovingRef = useRef<boolean>(false);
  const lastSentMoveRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    moving: boolean;
  }>({ x: -1, y: -1, vx: 0, vy: 0, moving: false });
  const keysPressedRef = useRef<Set<string>>(new Set());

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

  const hostBotPosRef = useRef<Record<string, WorldPos>>({});
  const hostGhostPosRef = useRef<WorldPos | null>(null);

  const netSurvivorSnapRef = useRef<Record<string, NetSnapshotTracker>>({});
  const netGhostSnapRef = useRef<NetSnapshotTracker | null>(null);

  const interpSurvivorsRef = useRef<Record<string, WorldPos>>({});
  const interpGhostRef = useRef<WorldPos>(tileToWorldCenter(GHOST_SPAWN_TILE));
  const projectilesRef = useRef<LocalProjectile[]>([]);
  const lightningBoltsRef = useRef<LightningBoltFx[]>([]);
  const particlesRef = useRef<LocalParticle[]>([]);
  const floatingTextsRef = useRef<LocalFloatingText[]>([]);
  const specialRingsRef = useRef<SpecialRingFx[]>([]);
  const doorShakesRef = useRef<Record<number, number>>({});
  const turretRecoilsRef = useRef<Record<string, number>>({});
  const hostTurretCdRef = useRef<Record<string, number>>({});
  const botBuildTimerRef = useRef<Record<number, number>>({});
  const lastBreachAlertRef = useRef<Record<number, number>>({});

  const lastMatchStartRef = useRef<number>(0);
  const lastGhostAtkRef = useRef<number>(0);
  const lastGhostLvlRef = useRef<number>(1);
  const lastSpecialFxRef = useRef<number>(0);
  const lastBloodMoonSeenRef = useRef<number>(0);
  const lastGoldRushSeenRef = useRef<number>(0);
  const lastResultSoundRef = useRef<number>(0);
  const projIdRef = useRef<number>(1);

  stateRef.current = gameState;
  selectionRef.current = selection;
  localGoldRef.current = localGold;
  localEnergyRef.current = localEnergy;

  useEffect(() => {
    preloadDormAssets();
  }, []);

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

  useEffect(() => {
    if (!gameState) return;
    const nowPerf = performance.now();

    Object.values(gameState.survivors ?? {}).forEach((actor) => {
      if (!actor) return;
      const prev = netSurvivorSnapRef.current[actor.uid];
      if (
        !prev ||
        prev.x !== actor.x ||
        prev.y !== actor.y ||
        prev.vx !== (actor.vx ?? 0) ||
        prev.vy !== (actor.vy ?? 0)
      ) {
        netSurvivorSnapRef.current[actor.uid] = {
          x: actor.x,
          y: actor.y,
          vx: actor.vx ?? 0,
          vy: actor.vy ?? 0,
          receivedAt: nowPerf,
        };
      }
    });

    const g = gameState.ghost;
    const prevG = netGhostSnapRef.current;
    if (
      !prevG ||
      prevG.x !== g.x ||
      prevG.y !== g.y ||
      prevG.vx !== (g.vx ?? 0) ||
      prevG.vy !== (g.vy ?? 0)
    ) {
      netGhostSnapRef.current = {
        x: g.x,
        y: g.y,
        vx: g.vx ?? 0,
        vy: g.vy ?? 0,
        receivedAt: nowPerf,
      };
    }
  }, [gameState]);

  useEffect(() => {
    if (!gameState) return;
    if (lastMatchStartRef.current === gameState.startedAt) return;

    lastMatchStartRef.current = gameState.startedAt;
    lastGhostAtkRef.current = 0;
    lastGhostLvlRef.current = 1;
    lastSpecialFxRef.current = 0;
    lastBloodMoonSeenRef.current = 0;
    lastGoldRushSeenRef.current = 0;
    lastResultSoundRef.current = 0;
    lastBreachAlertRef.current = {};
    hostBotPosRef.current = {};
    hostGhostPosRef.current = { x: gameState.ghost.x, y: gameState.ghost.y };
    netSurvivorSnapRef.current = {};
    netGhostSnapRef.current = null;
    projectilesRef.current = [];
    lightningBoltsRef.current = [];
    particlesRef.current = [];
    floatingTextsRef.current = [];
    specialRingsRef.current = [];
    doorShakesRef.current = {};
    turretRecoilsRef.current = {};
    hostTurretCdRef.current = {};
    botBuildTimerRef.current = {};
    interpSurvivorsRef.current = {};
    lastSentMoveRef.current = { x: -1, y: -1, vx: 0, vy: 0, moving: false };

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
    setHunterTab('skills');
    setLocalGold(myRoom?.gold ?? 30);
    setLocalEnergy(myRoom?.energy ?? 0);
  }, [gameState, isHunter, currentUid, myRoom?.gold, myRoom?.energy]);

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
        life: 0.95,
        maxLife: 0.95,
      });
    },
    []
  );

  // Локальное накопление ресурсов + Клевер удачи + HUD тик (250 мс)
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
          const isBloodMoon = now < st.bloodMoonUntil;
          const isGoldRush = now < (st.goldRushUntil ?? 0);
          const gSec = getRoomGoldPerSec(rm, isBloodMoon, isGoldRush);
          const eSec = getRoomEnergyPerSec(rm, isGoldRush);
          if (gSec > 0) setLocalGold((g) => g + gSec * dt);
          if (eSec > 0) setLocalEnergy((e) => e + eSec * dt);

          const tiles = rm.tiles ?? {};
          let cloverLvl = 0;
          let cloverPos: WorldPos | null = null;
          for (const [tk, b] of Object.entries(tiles)) {
            if (b && b.hp > 0 && b.type === 'clover') {
              cloverLvl = Math.max(cloverLvl, b.level);
              const [cs, rs] = tk.split('_');
              cloverPos = tileToWorldCenter({ col: Number(cs), row: Number(rs) });
            }
          }

          if (
            cloverLvl > 0 &&
            st.phase === 'playing' &&
            now - (rm.lastCloverAt ?? 0) >= 10_000
          ) {
            const cStat =
              CLOVER_LEVELS[Math.min(CLOVER_LEVELS.length - 1, cloverLvl - 1)];
            const roll = Math.random();
            if (roll < 0.45) {
              const bonusGold = Math.round(
                (16 + rm.bedLevel * 10) * cStat.value
              );
              const nextG = Math.floor(localGoldRef.current + bonusGold);
              setLocalGold(nextG);
              playDormCoinSound();
              if (cloverPos) {
                spawnFloatText(
                  cloverPos.x,
                  cloverPos.y - 16,
                  `+${bonusGold} золота`,
                  '#4ADE80'
                );
              }
              void updateDormRoomFields(room.code, rIdx, {
                gold: nextG,
                lastCloverAt: now,
              });
            } else if (roll < 0.8) {
              const bonusEnergy = Math.round(5 * cStat.value);
              const nextE = Math.floor(localEnergyRef.current + bonusEnergy);
              setLocalEnergy(nextE);
              playDormCoinSound();
              if (cloverPos) {
                spawnFloatText(
                  cloverPos.x,
                  cloverPos.y - 16,
                  `+${bonusEnergy} энергии`,
                  '#38BDF8'
                );
              }
              void updateDormRoomFields(room.code, rIdx, {
                energy: nextE,
                lastCloverAt: now,
              });
            } else {
              const healDoor = Math.round(rm.doorMaxHp * 0.14 * cStat.value);
              const nextDoorHp = Math.min(rm.doorMaxHp, rm.doorHp + healDoor);
              playDormRepairSound();
              if (cloverPos) {
                spawnFloatText(
                  cloverPos.x,
                  cloverPos.y - 16,
                  'Удача: ремонт',
                  '#FDE047'
                );
              }
              void updateDormRoomFields(room.code, rIdx, {
                doorHp: nextDoorHp,
                lastCloverAt: now,
              });
            }
          }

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
  }, [gameState?.startedAt, gameState?.phase, room.code, spawnFloatText]);

  // Звуки и визуальные эффекты способностей монстров, атак и глобальных событий
  useEffect(() => {
    if (!gameState) return;
    const g = gameState.ghost;

    if (g.lastAttackAt > lastGhostAtkRef.current) {
      lastGhostAtkRef.current = g.lastAttackAt;
      playDormDoorHitSound();
      if (g.targetRoomIndex !== null) {
        doorShakesRef.current[g.targetRoomIndex] = 1;
      }
      spawnBurst(g.lastAttackX, g.lastAttackY, '#FBBF24', 8);
      if (g.lastAttackDmg > 0) {
        spawnFloatText(
          g.lastAttackX,
          g.lastAttackY - 16,
          `-${g.lastAttackDmg}`,
          '#FB7185'
        );
      }
    }

    Object.values(gameState.dormRooms ?? {}).forEach((rm) => {
      if (!rm || !rm.doorBroken || !rm.doorBrokenAt) return;
      const seen = lastBreachAlertRef.current[rm.index] ?? 0;
      if (rm.doorBrokenAt > seen) {
        lastBreachAlertRef.current[rm.index] = rm.doorBrokenAt;
        playDormRoarSound();
        const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
        spawnBurst(dp.x, dp.y, '#F43F5E', 14);
        spawnFloatText(dp.x, dp.y - 22, 'ДВЕРЬ ПРОЛОМЛЕНА!', '#FDA4AF');
      }
    });

    if (g.level > lastGhostLvlRef.current) {
      lastGhostLvlRef.current = g.level;
      playDormRoarSound();
      spawnBurst(g.x, g.y, '#E879F9', 14);
      spawnFloatText(g.x, g.y - 36, `ОХОТНИК УР.${g.level}`, '#F0ABFC');
    }

    if (g.lastSpecialFxAt > lastSpecialFxRef.current) {
      lastSpecialFxRef.current = g.lastSpecialFxAt;
      const fxType = g.lastSpecialFxType ?? g.monsterId;
      const arch = getMonsterArchetype(fxType);
      playDormEmpSound();
      specialRingsRef.current.push({
        x: g.x,
        y: g.y,
        color: arch.accent,
        progress: 0,
      });
      spawnFloatText(
        g.x,
        g.y - 42,
        arch.specialName.toUpperCase(),
        arch.accent
      );
    }

    if (
      gameState.bloodMoonUntil > lastBloodMoonSeenRef.current &&
      getServerNow() < gameState.bloodMoonUntil
    ) {
      lastBloodMoonSeenRef.current = gameState.bloodMoonUntil;
      playDormRoarSound();
    }

    if (
      (gameState.goldRushUntil ?? 0) > lastGoldRushSeenRef.current &&
      getServerNow() < (gameState.goldRushUntil ?? 0)
    ) {
      lastGoldRushSeenRef.current = gameState.goldRushUntil;
      playDormCoinSound();
    }
  }, [gameState, spawnBurst, spawnFloatText]);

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
          0,
          0,
          localFacingRef.current,
          false
        );
      }
    }
  }, [gameState?.dormRooms, isHunter, myActor?.state, currentUid, room.code]);

  // =========================================================================
  // АВТОРИТАТИВНАЯ СИМУЛЯЦИЯ ХОСТА (18 ур. монстра, 4 ветки, случайный Золотой дождь)
  // =========================================================================
  useEffect(() => {
    if (!isHost) return;

    const TICK_MS = 150;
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

      // 1. Бег ИИ-ботов по коридорам с учётом бонусных комнат
      const freeRoomsList = DORM_ROOMS.filter(
        (d) => !dormRooms[String(d.index)]?.locked
      );
      const claimedThisTick = new Set<number>();

      Object.values(survivors).forEach((actor) => {
        if (!actor || !actor.isBot || actor.state !== 'running') return;

        const botPos = hostBotPosRef.current[actor.uid] ?? {
          x: actor.x,
          y: actor.y,
        };
        hostBotPosRef.current[actor.uid] = botPos;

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
              const perkBonusA = dormRooms[String(a.index)]?.starterPerkLabel
                ? -110
                : 0;
              const perkBonusB = dormRooms[String(b.index)]?.starterPerkLabel
                ? -110
                : 0;
              return (
                Math.hypot(pa.x - botPos.x, pa.y - botPos.y) +
                perkBonusA -
                (Math.hypot(pb.x - botPos.x, pb.y - botPos.y) + perkBonusB)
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
          const distToBed = Math.hypot(
            bedPos.x - botPos.x,
            bedPos.y - botPos.y
          );

          if (distToBed <= 24 && !claimedThisTick.has(targetIdx)) {
            claimedThisTick.add(targetIdx);
            updates[`dormRooms/${targetIdx}/ownerUid`] = actor.uid;
            updates[`dormRooms/${targetIdx}/ownerName`] = actor.name;
            updates[`dormRooms/${targetIdx}/ownerAvatar`] = actor.avatar;
            updates[`dormRooms/${targetIdx}/isBot`] = true;
            updates[`dormRooms/${targetIdx}/locked`] = true;
            updates[`dormRooms/${targetIdx}/doorBroken`] = false;
            updates[`dormRooms/${targetIdx}/doorBrokenAt`] = 0;
            updates[`dormRooms/${targetIdx}/alive`] = true;

            updates[`survivors/${actor.uid}/state`] = 'sleeping';
            updates[`survivors/${actor.uid}/roomIndex`] = targetIdx;
            updates[`survivors/${actor.uid}/moving`] = false;
            updates[`survivors/${actor.uid}/vx`] = 0;
            updates[`survivors/${actor.uid}/vy`] = 0;
            updates[`survivors/${actor.uid}/x`] = Math.round(bedPos.x);
            updates[`survivors/${actor.uid}/y`] = Math.round(bedPos.y);
          } else {
            const wp = findNextWaypoint(
              botPos,
              def.bedTile,
              dormRooms,
              false,
              false
            );
            if (wp) {
              const dx = wp.x - botPos.x;
              const dy = wp.y - botPos.y;
              const dist = Math.hypot(dx, dy) || 1;
              const botSpeed = 132;
              const step = Math.min(dist, botSpeed * DT);
              const vx = (dx / dist) * (step / DT);
              const vy = (dy / dist) * (step / DT);
              botPos.x += (dx / dist) * step;
              botPos.y += (dy / dist) * step;

              updates[`survivors/${actor.uid}/x`] = Math.round(botPos.x);
              updates[`survivors/${actor.uid}/y`] = Math.round(botPos.y);
              updates[`survivors/${actor.uid}/vx`] = Math.round(vx);
              updates[`survivors/${actor.uid}/vy`] = Math.round(vy);
              updates[`survivors/${actor.uid}/moving`] = true;
              if (Math.abs(dx) > 0.5) {
                updates[`survivors/${actor.uid}/facing`] =
                  dx < 0 ? 'left' : 'right';
              }
            }
          }
        }
      });

      // 2. Фаза подготовки + выбор монстра игроком-Охотником
      if (
        isHumanHunter &&
        st.hunterInput?.selectedMonsterId &&
        st.hunterInput.selectedMonsterId !== ghost.monsterId &&
        st.phase === 'prep'
      ) {
        const nextMonster = st.hunterInput.selectedMonsterId;
        const nextMax = getGhostEffectiveMaxHp(
          ghost.level,
          ghost.hpUpgrades,
          st.mode,
          nextMonster
        );
        ghost.monsterId = nextMonster;
        ghost.maxHp = nextMax;
        ghost.hp = nextMax;
        updates.ghost = ghost;
      }

      const allRunners = Object.values(survivors).filter(
        (a) => Boolean(a) && a.state === 'running'
      );
      if (st.phase === 'prep') {
        const allAsleep =
          Object.values(survivors).length > 0 && allRunners.length === 0;
        if (now >= st.prepEndsAt) {
          updates.phase = 'playing';
          ghost.aiState = 'patrol';
          ghost.vx = 0;
          ghost.vy = 0;
          updates.ghost = ghost;
        } else if (allAsleep && st.prepEndsAt - now > 3000) {
          const newStart = now + 3000;
          updates.prepEndsAt = newStart;
          updates.startedAt = newStart;
          updates.endsAt = newStart + (st.endsAt - st.startedAt);
          updates.nextBloodMoonAt = newStart + BLOOD_MOON_INTERVAL_MS;
          updates.nextGoldRushAt =
            newStart +
            randomRange(GOLD_RUSH_MIN_DELAY_MS, GOLD_RUSH_MAX_DELAY_MS);
        }
        if (Object.keys(updates).length > 0) {
          void pushHostTick(room.code, updates);
        }
        return;
      }

      // 3. Проверка рассвета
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

      // 4. Глобальные события: Кровавая луна + случайный Золотой дождь (шанс 38%)
      let bloodMoonUntil = st.bloodMoonUntil;
      if (now >= st.nextBloodMoonAt && now >= st.bloodMoonUntil) {
        bloodMoonUntil = now + BLOOD_MOON_DURATION_MS;
        updates.bloodMoonUntil = bloodMoonUntil;
        updates.nextBloodMoonAt = now + BLOOD_MOON_INTERVAL_MS;
      }
      const isBloodMoon = now < bloodMoonUntil;

      let goldRushUntil = st.goldRushUntil ?? 0;
      const nextGoldRushAt =
        st.nextGoldRushAt ??
        st.startedAt +
          randomRange(GOLD_RUSH_MIN_DELAY_MS, GOLD_RUSH_MAX_DELAY_MS);

      if (now >= nextGoldRushAt && now >= goldRushUntil) {
        if (!isBloodMoon && Math.random() < GOLD_RUSH_CHANCE) {
          goldRushUntil = now + GOLD_RUSH_DURATION_MS;
          updates.goldRushUntil = goldRushUntil;
          updates.nextGoldRushAt =
            goldRushUntil +
            randomRange(GOLD_RUSH_COOLDOWN_MIN_MS, GOLD_RUSH_COOLDOWN_MAX_MS);
        } else {
          updates.nextGoldRushAt =
            now + randomRange(GOLD_RUSH_RETRY_MIN_MS, GOLD_RUSH_RETRY_MAX_MS);
        }
      }
      const isGoldRush = now < goldRushUntil;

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

      const arch = getMonsterArchetype(ghost.monsterId);
      ghost.souls = Math.round(((ghost.souls ?? 0) + 3 * DT) * 10) / 10;

      const grantGhostXpAndSouls = (xpGain: number, soulsGain: number) => {
        ghost.xp += xpGain;
        ghost.souls = Math.round((ghost.souls + soulsGain) * 10) / 10;

        let curStat = getGhostBaseStat(ghost.level, st.mode);
        while (ghost.level < GHOST_LEVELS.length && ghost.xp >= curStat.xpToNext) {
          ghost.xp -= curStat.xpToNext;
          ghost.level += 1;
          const nextMaxHp = getGhostEffectiveMaxHp(
            ghost.level,
            ghost.hpUpgrades,
            st.mode,
            ghost.monsterId
          );
          const hpDelta = Math.max(0, nextMaxHp - ghost.maxHp);
          ghost.maxHp = nextMaxHp;
          ghost.hp = Math.min(
            nextMaxHp,
            ghost.hp + hpDelta + Math.round(nextMaxHp * 0.14)
          );
          curStat = getGhostBaseStat(ghost.level, st.mode);
        }
      };

      const isRaging = now < ghost.rageUntil;
      const isDashing = now < ghost.dashUntil;
      const isPhaseShift = now < (ghost.phaseShiftUntil ?? 0);
      const isSlowed = now < ghost.slowUntil;
      const isStunned = now < ghost.stunUntil;

      const rageCdMs = getGhostEffectiveCooldownMs(GHOST_RAGE_COOLDOWN_MS, ghost);
      const specialCdMs = getGhostEffectiveCooldownMs(
        arch.specialCooldownMs,
        ghost
      );
      const dashCdMs = getGhostEffectiveCooldownMs(GHOST_DASH_COOLDOWN_MS, ghost);

      const triggerMonsterSpecial = () => {
        ghost.lastSpecialAt = now;
        ghost.lastSpecialFxAt = now;
        ghost.lastSpecialFxType = ghost.monsterId;

        if (ghost.monsterId === 'reaper') {
          livingLockedRooms.forEach((rm) => {
            const def = DORM_ROOMS[rm.index];
            const center = {
              x: (def.innerX + def.innerW / 2) * TILE_SIZE,
              y: (def.innerY + def.innerH / 2) * TILE_SIZE,
            };
            if (Math.hypot(center.x - ghost.x, center.y - ghost.y) <= GHOST_SPECIAL_RADIUS) {
              updates[`dormRooms/${rm.index}/empUntil`] = now + 4500;
            }
          });
        } else if (ghost.monsterId === 'vampire') {
          let drained = 0;
          livingLockedRooms.forEach((rm) => {
            if (rm.doorBroken) return;
            const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
            if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= GHOST_SPECIAL_RADIUS) {
              const steal = Math.round(
                getGhostEffectiveDamage(ghost, st.mode, isBloodMoon) * 1.4
              );
              const nextHp = Math.max(1, rm.doorHp - steal);
              updates[`dormRooms/${rm.index}/doorHp`] = nextHp;
              drained += steal;
            }
          });
          const heal = Math.round(ghost.maxHp * 0.16) + Math.round(drained * 0.4);
          ghost.hp = Math.min(ghost.maxHp, ghost.hp + heal);
        } else if (ghost.monsterId === 'phantom') {
          ghost.phaseShiftUntil = now + 3500;
        } else if (ghost.monsterId === 'berserker') {
          const baseDmg = getGhostEffectiveDamage(ghost, st.mode, isBloodMoon);
          const slamDmg = Math.round(baseDmg * 2.6);
          livingLockedRooms.forEach((rm) => {
            if (rm.doorBroken) return;
            const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
            if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= 130) {
              const nextHp = Math.max(0, rm.doorHp - slamDmg);
              updates[`dormRooms/${rm.index}/doorHp`] = nextHp;
              updates[`dormRooms/${rm.index}/repairBlockedUntil`] = now + 6000;
              if (nextHp <= 0) {
                updates[`dormRooms/${rm.index}/doorBroken`] = true;
                updates[`dormRooms/${rm.index}/doorBrokenAt`] = now;
              }
            }
          });
        } else if (ghost.monsterId === 'lich') {
          livingLockedRooms.forEach((rm) => {
            const def = DORM_ROOMS[rm.index];
            const center = {
              x: (def.innerX + def.innerW / 2) * TILE_SIZE,
              y: (def.innerY + def.innerH / 2) * TILE_SIZE,
            };
            if (Math.hypot(center.x - ghost.x, center.y - ghost.y) <= GHOST_SPECIAL_RADIUS) {
              updates[`dormRooms/${rm.index}/frostSlowUntil`] = now + 6000;
            }
          });
          ghost.hp = Math.min(
            ghost.maxHp,
            ghost.hp + Math.round(ghost.maxHp * 0.15)
          );
        }
      };

      const getGhostAttackCooldownMs = (): number => {
        let cd = isNightmare ? 880 : 1020;
        cd /= 1 + (ghost.speedUpgrades ?? 0) * 0.05;
        if (ghost.monsterId === 'berserker') {
          const missingRatio = 1 - ghost.hp / Math.max(1, ghost.maxHp);
          cd *= 1 - missingRatio * 0.35;
        }
        if (isRaging) cd *= 0.58;
        if (now < ghost.slowUntil) cd *= 1 + ghost.slowFactor;
        return Math.max(340, cd);
      };

      const applyVampirePassive = (dealtDmg: number) => {
        if (ghost.monsterId === 'vampire' && dealtDmg > 0) {
          ghost.hp = Math.min(
            ghost.maxHp,
            ghost.hp + Math.max(1, Math.round(dealtDmg * 0.22))
          );
        }
      };

      const inspectRoomDefenses = (rm: DormRoomState) => {
        const tiles = rm.tiles ?? {};
        let fridgeLvl = 0;
        let thornsLvl = 0;
        let shieldLvl = 0;
        let trapLvl = 0;
        let charmLvl = 0;
        Object.values(tiles).forEach((b) => {
          if (!b || b.hp <= 0) return;
          if (b.type === 'fridge') fridgeLvl = Math.max(fridgeLvl, b.level);
          if (b.type === 'thorns') thornsLvl = Math.max(thornsLvl, b.level);
          if (b.type === 'shield') shieldLvl = Math.max(shieldLvl, b.level);
          if (b.type === 'trap') trapLvl = Math.max(trapLvl, b.level);
          if (b.type === 'charm') charmLvl = Math.max(charmLvl, b.level);
        });
        return { fridgeLvl, thornsLvl, shieldLvl, trapLvl, charmLvl };
      };

      const ghostFloat = hostGhostPosRef.current ?? { x: ghost.x, y: ghost.y };
      hostGhostPosRef.current = ghostFloat;

      const attackRoomDoor = (targetRoom: DormRoomState) => {
        const { fridgeLvl, thornsLvl, shieldLvl, trapLvl, charmLvl } =
          inspectRoomDefenses(targetRoom);

        if (fridgeLvl > 0) {
          const fStat = FRIDGE_LEVELS[Math.min(FRIDGE_LEVELS.length - 1, fridgeLvl - 1)];
          ghost.slowUntil = now + 2400;
          ghost.slowFactor = Math.max(ghost.slowFactor, fStat.value / 100);
        }

        if (trapLvl > 0 && now >= targetRoom.trapCooldownUntil) {
          const trStat = TRAP_LEVELS[Math.min(TRAP_LEVELS.length - 1, trapLvl - 1)];
          ghost.stunUntil = now + Math.round(trStat.value * 1000);
          updates[`dormRooms/${targetRoom.index}/trapCooldownUntil`] = now + 18_000;
          return;
        }

        if (now - ghost.lastAttackAt < getGhostAttackCooldownMs()) return;
        const doorCenter = tileToWorldCenter(DORM_ROOMS[targetRoom.index].doorTile);
        ghost.lastAttackAt = now;
        ghost.lastAttackX = doorCenter.x;
        ghost.lastAttackY = doorCenter.y;

        if (now < targetRoom.shieldUntil) {
          ghost.lastAttackDmg = 0;
          return;
        }

        const dmg = getGhostEffectiveDamage(ghost, st.mode, isBloodMoon);
        ghost.lastAttackDmg = dmg;
        applyVampirePassive(dmg);
        const nextHp = Math.max(0, targetRoom.doorHp - dmg);

        if (
          shieldLvl > 0 &&
          nextHp > 0 &&
          nextHp / targetRoom.doorMaxHp <= 0.3 &&
          now >= targetRoom.shieldCooldownUntil
        ) {
          const shStat = SHIELD_LEVELS[Math.min(SHIELD_LEVELS.length - 1, shieldLvl - 1)];
          updates[`dormRooms/${targetRoom.index}/shieldUntil`] =
            now + Math.round(shStat.value * 1000);
          updates[`dormRooms/${targetRoom.index}/shieldCooldownUntil`] = now + 28_000;
        }

        if (thornsLvl > 0) {
          const thStat = THORNS_LEVELS[Math.min(THORNS_LEVELS.length - 1, thornsLvl - 1)];
          const reflect = Math.round(thStat.value + dmg * 0.22);
          ghost.hp = Math.max(0, ghost.hp - reflect);
        }

        updates[`dormRooms/${targetRoom.index}/doorHp`] = nextHp;
        grantGhostXpAndSouls(11, 4);

        if (nextHp <= 0) {
          updates[`dormRooms/${targetRoom.index}/doorBroken`] = true;
          updates[`dormRooms/${targetRoom.index}/doorBrokenAt`] = now;
          grantGhostXpAndSouls(28, 22);

          if (charmLvl > 0 && now >= targetRoom.charmCooldownUntil) {
            const chStat =
              CHARM_LEVELS[Math.min(CHARM_LEVELS.length - 1, charmLvl - 1)];
            updates[`dormRooms/${targetRoom.index}/charmCooldownUntil`] =
              now + 35_000;
            ghost.stunUntil = now + Math.round(chStat.value * 1000);
            const outPos = tileToWorldCenter(DORM_ROOMS[targetRoom.index].outsideTile);
            ghostFloat.x = outPos.x;
            ghostFloat.y = outPos.y;
            ghost.x = Math.round(outPos.x);
            ghost.y = Math.round(outPos.y);
          } else {
            ghost.stunUntil = Math.max(ghost.stunUntil, now + 1100);
            ghost.aiState = 'breaching_room';
          }
        }
      };

      const attackRoomBuilding = (
        targetRoom: DormRoomState,
        col: number,
        row: number
      ) => {
        const k = tileKey(col, row);
        const b = targetRoom.tiles?.[k];
        if (!b || b.hp <= 0) return;

        if (now - ghost.lastAttackAt < getGhostAttackCooldownMs()) return;
        const pos = tileToWorldCenter({ col, row });
        const dmg = getGhostEffectiveDamage(ghost, st.mode, isBloodMoon);
        ghost.lastAttackAt = now;
        ghost.lastAttackX = pos.x;
        ghost.lastAttackY = pos.y;
        ghost.lastAttackDmg = dmg;
        applyVampirePassive(dmg);

        const { thornsLvl } = inspectRoomDefenses(targetRoom);
        if (thornsLvl > 0) {
          const thStat = THORNS_LEVELS[Math.min(THORNS_LEVELS.length - 1, thornsLvl - 1)];
          ghost.hp = Math.max(0, ghost.hp - Math.round(thStat.value * 0.6));
        }

        const nextHp = Math.max(0, b.hp - dmg);
        if (nextHp <= 0) {
          updates[`dormRooms/${targetRoom.index}/tiles/${k}`] = null;
          grantGhostXpAndSouls(24, 25);
          ghost.hp = Math.min(
            ghost.maxHp,
            ghost.hp + Math.round(ghost.maxHp * 0.05)
          );
        } else {
          updates[`dormRooms/${targetRoom.index}/tiles/${k}/hp`] = nextHp;
          grantGhostXpAndSouls(9, 5);
        }
      };

      const attackRoomBed = (targetRoom: DormRoomState) => {
        if (now - ghost.lastAttackAt < getGhostAttackCooldownMs()) return;
        const bedPos = tileToWorldCenter(DORM_ROOMS[targetRoom.index].bedTile);
        const dmg = getGhostEffectiveDamage(ghost, st.mode, isBloodMoon);
        ghost.lastAttackAt = now;
        ghost.lastAttackX = bedPos.x;
        ghost.lastAttackY = bedPos.y;
        ghost.lastAttackDmg = dmg;
        applyVampirePassive(dmg);

        const nextBedHp = Math.max(0, targetRoom.bedHp - dmg);
        updates[`dormRooms/${targetRoom.index}/bedHp`] = nextBedHp;

        if (nextBedHp <= 0) {
          updates[`dormRooms/${targetRoom.index}/alive`] = false;
          updates[`dormRooms/${targetRoom.index}/survivedSec`] = Math.max(
            1,
            Math.round((now - st.startedAt) / 1000)
          );
          if (targetRoom.ownerUid && survivors[targetRoom.ownerUid]) {
            updates[`survivors/${targetRoom.ownerUid}/state`] = 'dead';
          }
          grantGhostXpAndSouls(95, 120);
          ghost.hp = Math.min(
            ghost.maxHp,
            ghost.hp + Math.round(ghost.maxHp * 0.14)
          );
          ghost.targetRoomIndex = null;
          ghost.siegeRoomIndex = null;
          ghost.aiState = 'patrol';
        } else {
          grantGhostXpAndSouls(12, 6);
        }
      };

      const stepGhostToward = (target: WorldPos, speed: number) => {
        const dx = target.x - ghostFloat.x;
        const dy = target.y - ghostFloat.y;
        const d = Math.hypot(dx, dy) || 1;
        const step = Math.min(d, speed * DT);
        const vx = (dx / d) * (step / DT);
        const vy = (dy / d) * (step / DT);
        ghostFloat.x += (dx / d) * step;
        ghostFloat.y += (dy / d) * step;
        ghost.x = Math.round(ghostFloat.x);
        ghost.y = Math.round(ghostFloat.y);
        ghost.vx = Math.round(vx);
        ghost.vy = Math.round(vy);
        ghost.moving = true;
        if (Math.abs(dx) > 0.5) ghost.facing = dx < 0 ? 'left' : 'right';
      };

      const stopGhostMotion = () => {
        ghost.vx = 0;
        ghost.vy = 0;
        ghost.moving = false;
      };

      // 5. Охотник (игрок с 4 ветками прокачки vs ИИ с отступлением на хил)
      if (isHumanHunter && st.hunterInput) {
        const hi = st.hunterInput;

        if (
          hi.upgradeStat &&
          hi.upgradeRequestedAt > (ghost.lastUpgradeProcessedAt ?? 0)
        ) {
          ghost.lastUpgradeProcessedAt = hi.upgradeRequestedAt;
          const curLvl = getHunterUpgradeLevel(ghost, hi.upgradeStat);
          const cost = getHunterUpgradeCost(hi.upgradeStat, curLvl);
          if (cost !== null && ghost.souls >= cost) {
            ghost.souls = Math.round((ghost.souls - cost) * 10) / 10;
            if (hi.upgradeStat === 'dmg') {
              ghost.dmgUpgrades = curLvl + 1;
            } else if (hi.upgradeStat === 'speed') {
              ghost.speedUpgrades = curLvl + 1;
            } else if (hi.upgradeStat === 'cd') {
              ghost.cdUpgrades = curLvl + 1;
            } else if (hi.upgradeStat === 'hp') {
              ghost.hpUpgrades = curLvl + 1;
              const nextMax = getGhostEffectiveMaxHp(
                ghost.level,
                ghost.hpUpgrades,
                st.mode,
                ghost.monsterId
              );
              const delta = Math.max(0, nextMax - ghost.maxHp);
              ghost.maxHp = nextMax;
              ghost.hp = Math.min(
                nextMax,
                ghost.hp + delta + Math.round(nextMax * 0.14)
              );
            }
          }
        }

        if (!isStunned) {
          ghostFloat.x = hi.x;
          ghostFloat.y = hi.y;
          ghost.x = hi.x;
          ghost.y = hi.y;
          ghost.vx = hi.vx ?? 0;
          ghost.vy = hi.vy ?? 0;
          ghost.facing = hi.facing;
          ghost.moving = hi.moving;
        } else {
          stopGhostMotion();
        }

        if (
          hi.rageRequestedAt > ghost.lastRageAt &&
          now - ghost.lastRageAt >= rageCdMs
        ) {
          ghost.lastRageAt = now;
          ghost.rageUntil = now + GHOST_RAGE_DURATION_MS;
        }
        if (
          hi.specialRequestedAt > ghost.lastSpecialAt &&
          now - ghost.lastSpecialAt >= specialCdMs
        ) {
          triggerMonsterSpecial();
        }
        if (
          hi.dashRequestedAt > ghost.lastDashAt &&
          now - ghost.lastDashAt >= dashCdMs
        ) {
          ghost.lastDashAt = now;
          ghost.dashUntil = now + GHOST_DASH_DURATION_MS;
        }

        const altarCenter = tileToWorldCenter(GHOST_SPAWN_TILE);
        if (
          Math.hypot(ghost.x - (altarCenter.x + 22), ghost.y - altarCenter.y) <= 78
        ) {
          ghost.aiState = 'healing';
          ghost.hp = Math.min(ghost.maxHp, ghost.hp + ghost.maxHp * 0.16 * DT);
        } else {
          ghost.aiState = 'patrol';
        }

        if (!isStunned) {
          let acted = false;

          let bestBuilding: {
            rm: DormRoomState;
            col: number;
            row: number;
            dist: number;
          } | null = null;

          for (const rm of livingLockedRooms) {
            if (!rm.doorBroken) continue;
            const tiles = rm.tiles ?? {};
            for (const [tk, b] of Object.entries(tiles)) {
              if (!b || b.hp <= 0) continue;
              const [cs, rs] = tk.split('_');
              const col = Number(cs);
              const row = Number(rs);
              const bp = tileToWorldCenter({ col, row });
              const dist = Math.hypot(bp.x - ghost.x, bp.y - ghost.y);
              if (dist <= 58 && (!bestBuilding || dist < bestBuilding.dist)) {
                bestBuilding = { rm, col, row, dist };
              }
            }
          }

          if (bestBuilding) {
            ghost.targetRoomIndex = bestBuilding.rm.index;
            ghost.aiState = 'breaching_room';
            attackRoomBuilding(bestBuilding.rm, bestBuilding.col, bestBuilding.row);
            acted = true;
          }

          if (!acted) {
            for (const rm of livingLockedRooms) {
              if (!rm.doorBroken) continue;
              const bedPos = tileToWorldCenter(DORM_ROOMS[rm.index].bedTile);
              if (Math.hypot(bedPos.x - ghost.x, bedPos.y - ghost.y) <= 58) {
                ghost.targetRoomIndex = rm.index;
                ghost.aiState = 'breaching_room';
                attackRoomBed(rm);
                acted = true;
                break;
              }
            }
          }

          if (!acted) {
            for (const rm of livingLockedRooms) {
              if (rm.doorBroken) continue;
              const dp = tileToWorldCenter(DORM_ROOMS[rm.index].doorTile);
              if (Math.hypot(dp.x - ghost.x, dp.y - ghost.y) <= 58) {
                ghost.targetRoomIndex = rm.index;
                ghost.aiState = 'attacking_door';
                attackRoomDoor(rm);
                acted = true;
                break;
              }
            }
          }

          if (!acted) {
            ghost.targetRoomIndex = null;
          }
        }
      } else {
        const hpRatio = ghost.hp / ghost.maxHp;
        const siegeTooLong =
          ghost.siegeRoomIndex !== null &&
          ghost.siegeStartedAt > 0 &&
          now - ghost.siegeStartedAt > 16_000 &&
          hpRatio < 0.72;

        if (
          (hpRatio < 0.48 || siegeTooLong) &&
          ghost.aiState !== 'retreating' &&
          ghost.aiState !== 'healing'
        ) {
          ghost.aiState = 'retreating';
          ghost.targetRoomIndex = null;
          ghost.targetRunnerUid = null;
          ghost.siegeRoomIndex = null;
          ghost.siegeStartedAt = 0;
        } else if (ghost.aiState === 'healing' && hpRatio >= 0.94) {
          ghost.aiState = 'patrol';
        }

        let moveSpeed = (isNightmare ? 138 : 116) * arch.speedMult;
        if (isBloodMoon) moveSpeed *= 1.12;
        if (isRaging) moveSpeed *= 1.24;
        if (isDashing) moveSpeed *= 1.5;
        if (isPhaseShift) moveSpeed *= 1.65;
        if (isSlowed) moveSpeed *= 1 - Math.min(0.5, ghost.slowFactor);

        if (isStunned) {
          stopGhostMotion();
        } else if (ghost.aiState === 'retreating' || ghost.aiState === 'healing') {
          const altarPos = tileToWorldCenter(GHOST_SPAWN_TILE);
          const dist = Math.hypot(
            altarPos.x - ghostFloat.x,
            altarPos.y - ghostFloat.y
          );
          if (dist <= 26) {
            ghost.aiState = 'healing';
            stopGhostMotion();
            ghost.hp = Math.min(ghost.maxHp, ghost.hp + ghost.maxHp * 0.16 * DT);
          } else {
            const wp = findNextWaypoint(
              ghostFloat,
              GHOST_SPAWN_TILE,
              dormRooms,
              true,
              true
            );
            if (wp) stepGhostToward(wp, moveSpeed * 1.22);
            else stopGhostMotion();
          }
        } else {
          const nearestRunner =
            livingRunners.length > 0
              ? [...livingRunners].sort(
                  (a, b) =>
                    Math.hypot(a.x - ghostFloat.x, a.y - ghostFloat.y) -
                    Math.hypot(b.x - ghostFloat.x, b.y - ghostFloat.y)
                )[0]
              : null;

          if (
            nearestRunner &&
            Math.hypot(
              nearestRunner.x - ghostFloat.x,
              nearestRunner.y - ghostFloat.y
            ) < 320
          ) {
            ghost.aiState = 'hunting_runner';
            ghost.targetRunnerUid = nearestRunner.uid;
            const wp = findNextWaypoint(
              ghostFloat,
              worldToTile(nearestRunner.x, nearestRunner.y),
              dormRooms,
              true,
              true
            );
            if (wp) stepGhostToward(wp, moveSpeed * 1.06);
            else stopGhostMotion();
          } else {
            let currentTarget =
              ghost.targetRoomIndex !== null
                ? dormRooms[String(ghost.targetRoomIndex)]
                : null;

            if (!currentTarget || !currentTarget.locked || !currentTarget.alive) {
              const breached = livingLockedRooms.filter((r) => r.doorBroken);
              const pool = breached.length > 0 ? breached : livingLockedRooms;
              const sorted = [...pool].sort((a, b) => {
                const pa = tileToWorldCenter(DORM_ROOMS[a.index].outsideTile);
                const pb = tileToWorldCenter(DORM_ROOMS[b.index].outsideTile);
                return (
                  Math.hypot(pa.x - ghostFloat.x, pa.y - ghostFloat.y) -
                  Math.hypot(pb.x - ghostFloat.x, pb.y - ghostFloat.y)
                );
              });
              if (sorted.length > 0) {
                const pick =
                  sorted.length > 1 && breached.length === 0 && Math.random() < 0.4
                    ? sorted[1]
                    : sorted[0];
                ghost.targetRoomIndex = pick.index;
                ghost.siegeRoomIndex = pick.index;
                ghost.siegeStartedAt = now;
                currentTarget = pick;
              }
            }

            if (currentTarget) {
              const def = DORM_ROOMS[currentTarget.index];

              if (currentTarget.doorBroken) {
                ghost.aiState = 'breaching_room';
                const plan = planGhostBreachStep(
                  ghostFloat,
                  def,
                  currentTarget,
                  dormRooms
                );

                if (plan) {
                  if (plan.targetBuildingTile) {
                    const bp = tileToWorldCenter(plan.targetBuildingTile);
                    const distToB = Math.hypot(
                      bp.x - ghostFloat.x,
                      bp.y - ghostFloat.y
                    );
                    if (distToB <= 56) {
                      stopGhostMotion();
                      if (Math.abs(bp.x - ghostFloat.x) > 2) {
                        ghost.facing = bp.x < ghostFloat.x ? 'left' : 'right';
                      }
                      attackRoomBuilding(
                        currentTarget,
                        plan.targetBuildingTile.col,
                        plan.targetBuildingTile.row
                      );
                    } else {
                      stepGhostToward(plan.waypoint, moveSpeed);
                    }
                  } else {
                    const bedPos = tileToWorldCenter(def.bedTile);
                    const distToBed = Math.hypot(
                      bedPos.x - ghostFloat.x,
                      bedPos.y - ghostFloat.y
                    );
                    if (distToBed <= 56) {
                      stopGhostMotion();
                      if (Math.abs(bedPos.x - ghostFloat.x) > 2) {
                        ghost.facing = bedPos.x < ghostFloat.x ? 'left' : 'right';
                      }
                      attackRoomBed(currentTarget);
                    } else {
                      stepGhostToward(plan.waypoint, moveSpeed);
                    }
                  }
                } else {
                  stopGhostMotion();
                }
              } else {
                const goalPos = tileToWorldCenter(def.outsideTile);
                const dist = Math.hypot(
                  goalPos.x - ghostFloat.x,
                  goalPos.y - ghostFloat.y
                );

                if (dist <= 16) {
                  ghostFloat.x = goalPos.x;
                  ghostFloat.y = goalPos.y;
                  ghost.x = Math.round(goalPos.x);
                  ghost.y = Math.round(goalPos.y);
                  stopGhostMotion();
                  ghost.aiState = 'attacking_door';
                  if (ghost.siegeRoomIndex !== currentTarget.index) {
                    ghost.siegeRoomIndex = currentTarget.index;
                    ghost.siegeStartedAt = now;
                  }
                  const doorCenter = tileToWorldCenter(def.doorTile);
                  if (Math.abs(doorCenter.x - ghostFloat.x) > 2) {
                    ghost.facing = doorCenter.x < ghostFloat.x ? 'left' : 'right';
                  }

                  if (
                    now - ghost.lastRageAt >= (isNightmare ? 18_000 : 26_000) &&
                    Math.random() < 0.09
                  ) {
                    ghost.lastRageAt = now;
                    ghost.rageUntil = now + 5000;
                  }
                  if (
                    ghost.level >= 3 &&
                    now - ghost.lastSpecialAt >= specialCdMs &&
                    Math.random() < 0.09
                  ) {
                    triggerMonsterSpecial();
                  }

                  attackRoomDoor(currentTarget);
                } else {
                  ghost.aiState = 'chasing_door';
                  const wp = findNextWaypoint(
                    ghostFloat,
                    def.outsideTile,
                    dormRooms,
                    true,
                    true
                  );
                  if (wp) stepGhostToward(wp, moveSpeed);
                  else stopGhostMotion();
                }
              }
            } else {
              stopGhostMotion();
            }
          }
        }
      }

      // 6. Поимка неприкрытых бегунов
      if (!isStunned) {
        for (const runner of livingRunners) {
          if (Math.hypot(runner.x - ghost.x, runner.y - ghost.y) <= 28) {
            updates[`survivors/${runner.uid}/state`] = 'dead';
            updates[`survivors/${runner.uid}/moving`] = false;
            updates[`survivors/${runner.uid}/vx`] = 0;
            updates[`survivors/${runner.uid}/vy`] = 0;
            grantGhostXpAndSouls(75, 110);
          }
        }
      }

      // 7. Турели, Тесла-вышки, Рем-стол и ИИ-боты
      let totalTurretDmg = 0;
      let applyTeslaMicroStun = false;

      for (const rm of livingLockedRooms) {
        const def = DORM_ROOMS[rm.index];
        const tiles = rm.tiles ?? {};
        const roomEmpd = now < rm.empUntil;
        const dmgMult = getRoomTurretDamageMult(rm);
        const fireRateMult = getRoomTurretFireRateMult(rm, now);

        let repairPctPerSec = 0;

        for (const [tk, b] of Object.entries(tiles)) {
          if (!b || b.hp <= 0) continue;
          if (b.type === 'repair') {
            const rs = REPAIR_LEVELS[Math.min(REPAIR_LEVELS.length - 1, b.level - 1)];
            repairPctPerSec += rs.value;
          } else if ((b.type === 'turret' || b.type === 'tesla') && !roomEmpd) {
            const [cStr, rStr] = tk.split('_');
            const tp = tileToWorldCenter({
              col: Number(cStr),
              row: Number(rStr),
            });
            const statList = b.type === 'tesla' ? TESLA_LEVELS : TURRET_LEVELS;
            const ts = statList[Math.min(statList.length - 1, b.level - 1)];
            const effInterval = Math.max(
              260,
              Math.round(ts.fireIntervalMs / fireRateMult)
            );
            const dist = Math.hypot(ghost.x - tp.x, ghost.y - tp.y);
            const cdKey = `${rm.index}_${tk}`;
            const last = hostTurretCdRef.current[cdKey] ?? 0;

            if (dist <= ts.range && now - last >= effInterval) {
              hostTurretCdRef.current[cdKey] = now;
              totalTurretDmg += Math.round(ts.value * dmgMult);
              if (b.type === 'tesla') {
                applyTeslaMicroStun = true;
              }
            }
          }
        }

        if (repairPctPerSec > 0 && now >= (rm.repairBlockedUntil ?? 0)) {
          if (!rm.doorBroken) {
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
          const curBedHp =
            typeof updates[`dormRooms/${rm.index}/bedHp`] === 'number'
              ? (updates[`dormRooms/${rm.index}/bedHp`] as number)
              : rm.bedHp;
          if (curBedHp > 0 && curBedHp < rm.bedMaxHp) {
            const bHeal = rm.bedMaxHp * (repairPctPerSec / 100) * DT;
            updates[`dormRooms/${rm.index}/bedHp`] = Math.min(
              rm.bedMaxHp,
              Math.round(curBedHp + bHeal)
            );
          }
        }

        if (rm.isBot) {
          const nextG = rm.gold + getRoomGoldPerSec(rm, isBloodMoon, isGoldRush) * DT;
          const nextE = rm.energy + getRoomEnergyPerSec(rm, isGoldRush) * DT;
          updates[`dormRooms/${rm.index}/gold`] = Math.round(nextG * 10) / 10;
          updates[`dormRooms/${rm.index}/energy`] = Math.round(nextE * 10) / 10;

          const lastAct = botBuildTimerRef.current[rm.index] ?? 0;
          if (now - lastAct >= 2200) {
            botBuildTimerRef.current[rm.index] = now;
            const ghostInBotRoom = isGhostInsideOrInDoorway(
              ghost.x,
              ghost.y,
              rm.index
            );

            if (
              rm.doorBroken &&
              !ghostInBotRoom &&
              now - rm.lastRepairAt >= REPAIR_COOLDOWN_MS &&
              now >= (rm.repairBlockedUntil ?? 0)
            ) {
              updates[`dormRooms/${rm.index}/doorBroken`] = false;
              updates[`dormRooms/${rm.index}/doorBrokenAt`] = 0;
              updates[`dormRooms/${rm.index}/doorHp`] = Math.round(
                rm.doorMaxHp * 0.4
              );
              updates[`dormRooms/${rm.index}/lastRepairAt`] = now;
              continue;
            }

            const underAttack =
              ghost.targetRoomIndex === rm.index &&
              (ghost.aiState === 'attacking_door' ||
                ghost.aiState === 'breaching_room');
            const nextDoor = DOOR_LEVELS[rm.doorLevel];
            const nextBed = BED_LEVELS[rm.bedLevel];
            const bedAllowed =
              Boolean(nextBed) &&
              (!nextBed.reqDoorLevel || rm.doorLevel >= nextBed.reqDoorLevel);

            if (
              underAttack &&
              !rm.doorBroken &&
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
            } else {
              const emptyTile = def.buildableTiles.find((t) => {
                const b = tiles[tileKey(t.col, t.row)];
                return !b || b.hp <= 0;
              });
              const turrets = countBuildingInRoom(rm, 'turret');
              const consoles = countBuildingInRoom(rm, 'console');
              const repairs = countBuildingInRoom(rm, 'repair');
              const barricades = countBuildingInRoom(rm, 'barricade');

              if (emptyTile && turrets < 2 && nextG >= TURRET_LEVELS[0].goldCost) {
                const hp = getBuildingMaxHp('turret', 1);
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'turret', level: 1, hp, maxHp: hp };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - TURRET_LEVELS[0].goldCost;
              } else if (
                bedAllowed &&
                nextBed &&
                nextG >= nextBed.goldCost &&
                nextE >= nextBed.energyCost &&
                rm.bedLevel <= rm.doorLevel + 2
              ) {
                const nextBedHp = getBedMaxHp(nextBed.level);
                updates[`dormRooms/${rm.index}/bedLevel`] = nextBed.level;
                updates[`dormRooms/${rm.index}/bedMaxHp`] = nextBedHp;
                updates[`dormRooms/${rm.index}/bedHp`] = nextBedHp;
                updates[`dormRooms/${rm.index}/gold`] = nextG - nextBed.goldCost;
                updates[`dormRooms/${rm.index}/energy`] =
                  nextE - nextBed.energyCost;
              } else if (
                !rm.doorBroken &&
                nextDoor &&
                nextG >= nextDoor.goldCost &&
                nextE >= nextDoor.energyCost &&
                (nextBed?.reqDoorLevel
                  ? rm.doorLevel < nextBed.reqDoorLevel
                  : rm.doorLevel < rm.bedLevel)
              ) {
                updates[`dormRooms/${rm.index}/doorLevel`] = nextDoor.level;
                updates[`dormRooms/${rm.index}/doorMaxHp`] = nextDoor.value;
                updates[`dormRooms/${rm.index}/doorHp`] = nextDoor.value;
                updates[`dormRooms/${rm.index}/gold`] = nextG - nextDoor.goldCost;
                updates[`dormRooms/${rm.index}/energy`] =
                  nextE - nextDoor.energyCost;
              } else if (
                emptyTile &&
                barricades === 0 &&
                rm.doorLevel >= 2 &&
                nextG >= BARRICADE_LEVELS[0].goldCost
              ) {
                const nearDoorTile = [...def.buildableTiles]
                  .filter((t) => {
                    const b = tiles[tileKey(t.col, t.row)];
                    return !b || b.hp <= 0;
                  })
                  .sort(
                    (a, b) =>
                      Math.hypot(
                        a.col - def.insideTile.col,
                        a.row - def.insideTile.row
                      ) -
                      Math.hypot(
                        b.col - def.insideTile.col,
                        b.row - def.insideTile.row
                      )
                  )[0];
                if (nearDoorTile) {
                  const hp = getBuildingMaxHp('barricade', 1);
                  updates[
                    `dormRooms/${rm.index}/tiles/${tileKey(nearDoorTile.col, nearDoorTile.row)}`
                  ] = { type: 'barricade', level: 1, hp, maxHp: hp };
                  updates[`dormRooms/${rm.index}/gold`] =
                    nextG - BARRICADE_LEVELS[0].goldCost;
                }
              } else if (
                emptyTile &&
                consoles === 0 &&
                rm.bedLevel >= 5 &&
                nextG >= CONSOLE_LEVELS[0].goldCost
              ) {
                const hp = getBuildingMaxHp('console', 1);
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'console', level: 1, hp, maxHp: hp };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - CONSOLE_LEVELS[0].goldCost;
              } else if (
                emptyTile &&
                repairs === 0 &&
                rm.doorLevel >= 3 &&
                nextG >= REPAIR_LEVELS[0].goldCost
              ) {
                const hp = getBuildingMaxHp('repair', 1);
                updates[
                  `dormRooms/${rm.index}/tiles/${tileKey(emptyTile.col, emptyTile.row)}`
                ] = { type: 'repair', level: 1, hp, maxHp: hp };
                updates[`dormRooms/${rm.index}/gold`] =
                  nextG - REPAIR_LEVELS[0].goldCost;
              } else {
                const upgEntry = Object.entries(tiles).find(
                  ([, b]) =>
                    b && b.hp > 0 && b.type === 'turret' && b.level < TURRET_LEVELS.length
                );
                if (upgEntry && upgEntry[1]) {
                  const nextT = TURRET_LEVELS[upgEntry[1].level];
                  if (
                    nextT &&
                    nextG >= nextT.goldCost &&
                    nextE >= nextT.energyCost
                  ) {
                    const nextHp = getBuildingMaxHp('turret', nextT.level);
                    updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/level`] =
                      nextT.level;
                    updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/hp`] =
                      nextHp;
                    updates[`dormRooms/${rm.index}/tiles/${upgEntry[0]}/maxHp`] =
                      nextHp;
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
        let dmgTaken = totalTurretDmg;
        if (ghost.monsterId === 'phantom') {
          dmgTaken *= 0.82;
        }
        if (isPhaseShift) {
          dmgTaken *= 0.55;
        }
        ghost.hp = Math.max(0, Math.round(ghost.hp - dmgTaken));
      }

      if (applyTeslaMicroStun && !isPhaseShift) {
        ghost.stunUntil = Math.max(ghost.stunUntil, now + 350);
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
  // 60 FPS ГЛАВНЫЙ ЦИКЛ CANVAS
  // =========================================================================
  useEffect(() => {
    if (!isCanvasActive) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = Math.max(240, container.clientWidth || window.innerWidth - 24);
    let viewH = Math.max(240, container.clientHeight || window.innerHeight - 160);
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
        const isBloodMoon = nowMs < st.bloodMoonUntil;
        const arch = getMonsterArchetype(st.ghost.monsterId);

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

        if (st.phase !== 'finished') {
          if (amHunter) {
            const stunned = nowMs < st.ghost.stunUntil;
            let spd =
              130 *
              arch.speedMult *
              (1 + (st.ghost.speedUpgrades ?? 0) * 0.06);
            if (isBloodMoon) spd *= 1.12;
            if (nowMs < st.ghost.rageUntil) spd *= 1.24;
            if (nowMs < st.ghost.dashUntil) spd *= 1.5;
            if (nowMs < (st.ghost.phaseShiftUntil ?? 0)) spd *= 1.65;
            if (nowMs < st.ghost.slowUntil) {
              spd *= 1 - Math.min(0.5, st.ghost.slowFactor);
            }

            if (!stunned && isMovingInput) {
              const prevX = localActorPosRef.current.x;
              const prevY = localActorPosRef.current.y;
              const moved = moveWithCollision(
                prevX,
                prevY,
                ix * spd * dt,
                iy * spd * dt,
                14,
                dormRooms,
                true,
                st.phase === 'playing'
              );
              localActorPosRef.current = moved;
              localVelRef.current = {
                x: (moved.x - prevX) / dt,
                y: (moved.y - prevY) / dt,
              };
              if (Math.abs(ix) > 0.1) {
                localFacingRef.current = ix < 0 ? 'left' : 'right';
              }
              localMovingRef.current = true;
            } else {
              localVelRef.current = { x: 0, y: 0 };
              localMovingRef.current = false;
            }

            interpGhostRef.current = { ...localActorPosRef.current };

            if (perfNow - lastPosSyncAt >= 100) {
              const rx = Math.round(localActorPosRef.current.x);
              const ry = Math.round(localActorPosRef.current.y);
              const rvx = Math.round(localVelRef.current.x);
              const rvy = Math.round(localVelRef.current.y);
              const prev = lastSentMoveRef.current;
              const changed =
                Math.abs(rx - prev.x) >= 2 ||
                Math.abs(ry - prev.y) >= 2 ||
                Math.abs(rvx - prev.vx) >= 15 ||
                Math.abs(rvy - prev.vy) >= 15 ||
                localMovingRef.current !== prev.moving;

              if (changed) {
                lastPosSyncAt = perfNow;
                lastSentMoveRef.current = {
                  x: rx,
                  y: ry,
                  vx: rvx,
                  vy: rvy,
                  moving: localMovingRef.current,
                };
                void pushHunterInput(room.code, {
                  x: rx,
                  y: ry,
                  vx: rvx,
                  vy: rvy,
                  facing: localFacingRef.current,
                  moving: localMovingRef.current,
                });
              }
            }
          } else if (mySrv && mySrv.state === 'running') {
            const spd = 148;
            if (isMovingInput) {
              const prevX = localActorPosRef.current.x;
              const prevY = localActorPosRef.current.y;
              const moved = moveWithCollision(
                prevX,
                prevY,
                ix * spd * dt,
                iy * spd * dt,
                12,
                dormRooms,
                false,
                false
              );
              localActorPosRef.current = moved;
              localVelRef.current = {
                x: (moved.x - prevX) / dt,
                y: (moved.y - prevY) / dt,
              };
              if (Math.abs(ix) > 0.1) {
                localFacingRef.current = ix < 0 ? 'left' : 'right';
              }
              localMovingRef.current = true;
            } else {
              localVelRef.current = { x: 0, y: 0 };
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

            if (perfNow - lastPosSyncAt >= 100) {
              const rx = Math.round(localActorPosRef.current.x);
              const ry = Math.round(localActorPosRef.current.y);
              const rvx = Math.round(localVelRef.current.x);
              const rvy = Math.round(localVelRef.current.y);
              const prev = lastSentMoveRef.current;
              const changed =
                Math.abs(rx - prev.x) >= 2 ||
                Math.abs(ry - prev.y) >= 2 ||
                Math.abs(rvx - prev.vx) >= 15 ||
                Math.abs(rvy - prev.vy) >= 15 ||
                localMovingRef.current !== prev.moving;

              if (changed) {
                lastPosSyncAt = perfNow;
                lastSentMoveRef.current = {
                  x: rx,
                  y: ry,
                  vx: rvx,
                  vy: rvy,
                  moving: localMovingRef.current,
                };
                void syncSurvivorMove(
                  room.code,
                  currentUid,
                  rx,
                  ry,
                  rvx,
                  rvy,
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

        const smoothFactor = 1 - Math.exp(-12 * dt);

        Object.values(survivors).forEach((actor) => {
          if (!actor) return;
          if (actor.uid === currentUid && !amHunter && actor.state === 'running') {
            return;
          }
          const snap = netSurvivorSnapRef.current[actor.uid];
          const leadSec = snap
            ? Math.min(0.2, Math.max(0, (perfNow - snap.receivedAt) / 1000))
            : 0;
          const targetX = actor.x + (actor.vx ?? 0) * leadSec;
          const targetY = actor.y + (actor.vy ?? 0) * leadSec;

          const prev = interpSurvivorsRef.current[actor.uid] ?? {
            x: actor.x,
            y: actor.y,
          };

          if (Math.hypot(targetX - prev.x, targetY - prev.y) > 160) {
            prev.x = targetX;
            prev.y = targetY;
          } else {
            prev.x += (targetX - prev.x) * smoothFactor;
            prev.y += (targetY - prev.y) * smoothFactor;
          }
          interpSurvivorsRef.current[actor.uid] = prev;
        });

        if (!amHunter) {
          const gSnap = netGhostSnapRef.current;
          const leadSec = gSnap
            ? Math.min(0.2, Math.max(0, (perfNow - gSnap.receivedAt) / 1000))
            : 0;
          const targetX = st.ghost.x + (st.ghost.vx ?? 0) * leadSec;
          const targetY = st.ghost.y + (st.ghost.vy ?? 0) * leadSec;

          if (
            Math.hypot(
              targetX - interpGhostRef.current.x,
              targetY - interpGhostRef.current.y
            ) > 160
          ) {
            interpGhostRef.current.x = targetX;
            interpGhostRef.current.y = targetY;
          } else {
            interpGhostRef.current.x +=
              (targetX - interpGhostRef.current.x) * smoothFactor;
            interpGhostRef.current.y +=
              (targetY - interpGhostRef.current.y) * smoothFactor;
          }
        }

        const cam = cameraRef.current;
        cam.zoom += (targetZoomRef.current - cam.zoom) * Math.min(1, dt * 8);

        if (amHunter || mySrv?.state === 'running') {
          cam.x += (localActorPosRef.current.x - cam.x) * Math.min(1, dt * 8);
          cam.y += (localActorPosRef.current.y - cam.y) * Math.min(1, dt * 8);
        }

        const minCamX = Math.min(WORLD_WIDTH / 2, viewW / (2 * cam.zoom) - 24);
        const maxCamX = Math.max(
          WORLD_WIDTH / 2,
          WORLD_WIDTH - viewW / (2 * cam.zoom) + 24
        );
        const minCamY = Math.min(WORLD_HEIGHT / 2, viewH / (2 * cam.zoom) - 24);
        const maxCamY = Math.max(
          WORLD_HEIGHT / 2,
          WORLD_HEIGHT - viewH / (2 * cam.zoom) + 64
        );
        cam.x = Math.max(minCamX, Math.min(maxCamX, cam.x));
        cam.y = Math.max(minCamY, Math.min(maxCamY, cam.y));

        if (st.phase === 'playing') {
          const gPos = interpGhostRef.current;
          Object.values(dormRooms).forEach((rm) => {
            if (!rm || !rm.locked || !rm.alive || nowMs < rm.empUntil) return;
            const tiles = rm.tiles ?? {};
            const fireRateMult = getRoomTurretFireRateMult(rm, nowMs);

            let atmLevel = 0;
            let atmPos: WorldPos | null = null;
            for (const [tk, b] of Object.entries(tiles)) {
              if (b && b.hp > 0 && b.type === 'atm') {
                atmLevel = Math.max(atmLevel, b.level);
                const [cs, rs] = tk.split('_');
                atmPos = tileToWorldCenter({ col: Number(cs), row: Number(rs) });
              }
            }

            for (const [tk, b] of Object.entries(tiles)) {
              if (!b || b.hp <= 0 || (b.type !== 'turret' && b.type !== 'tesla')) {
                continue;
              }
              const [cs, rs] = tk.split('_');
              const tp = tileToWorldCenter({ col: Number(cs), row: Number(rs) });
              const statList = b.type === 'tesla' ? TESLA_LEVELS : TURRET_LEVELS;
              const ts = statList[Math.min(statList.length - 1, b.level - 1)];
              const effInterval = Math.max(
                260,
                Math.round(ts.fireIntervalMs / fireRateMult)
              );
              const dist = Math.hypot(gPos.x - tp.x, gPos.y - tp.y);
              const cdKey = `${rm.index}_${tk}`;
              const lastShot = visualShotTimers[cdKey] ?? 0;

              if (dist <= ts.range && perfNow - lastShot >= effInterval) {
                visualShotTimers[cdKey] = perfNow;
                turretRecoilsRef.current[cdKey] = 1;

                if (rm.index === myRoomIdxRef.current) {
                  playDormShotSound(
                    b.type === 'tesla' ? 9 : Math.ceil(b.level * 0.7)
                  );
                  if (atmLevel > 0) {
                    const bonus =
                      ATM_LEVELS[Math.min(ATM_LEVELS.length - 1, atmLevel - 1)]
                        .value;
                    setLocalGold((g) => g + bonus);
                    playDormCoinSound();
                    if (atmPos) {
                      floatingTextsRef.current.push({
                        x: atmPos.x,
                        y: atmPos.y - 14,
                        text: `+${bonus}`,
                        color: '#FDE047',
                        life: 0.75,
                        maxLife: 0.75,
                      });
                    }
                  }
                }

                if (b.type === 'tesla') {
                  lightningBoltsRef.current.push({
                    x1: tp.x,
                    y1: tp.y - 8,
                    x2: gPos.x,
                    y2: gPos.y,
                    color: b.level >= 5 ? '#C084FC' : '#38BDF8',
                    life: 0.18,
                    maxLife: 0.18,
                  });
                  particlesRef.current.push({
                    x: gPos.x,
                    y: gPos.y,
                    vx: (Math.random() - 0.5) * 80,
                    vy: (Math.random() - 0.5) * 80,
                    size: 3.2,
                    color: '#7DD3FC',
                    life: 0.25,
                    maxLife: 0.25,
                  });
                } else {
                  const pColor =
                    b.level >= 15
                      ? '#FFFFFF'
                      : b.level >= 12
                        ? '#F43F5E'
                        : b.level >= 9
                          ? '#C084FC'
                          : b.level >= 6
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
                      b.level >= 9
                        ? 'rgba(244, 63, 94, 0.45)'
                        : 'rgba(253, 224, 71, 0.45)',
                    radius: b.level >= 10 ? 4.6 : 3.5,
                    progress: 0,
                  });
                }
              }
            }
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

        lightningBoltsRef.current = lightningBoltsRef.current.filter((b) => {
          b.life -= dt;
          return b.life > 0;
        });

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

        specialRingsRef.current = specialRingsRef.current.filter((r) => {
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
          lightningBoltsRef.current,
          particlesRef.current,
          floatingTextsRef.current,
          specialRingsRef.current,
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
  // КАСАНИЯ CANVAS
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
    if (next.reqDoorLevel && myRoom.doorLevel < next.reqDoorLevel) return;

    const nextBedHp = getBedMaxHp(next.level);
    const ok = await spendResources(next.goldCost, next.energyCost, {
      bedLevel: next.level,
      bedMaxHp: nextBedHp,
      bedHp: nextBedHp,
    });
    if (ok) {
      playDormBuildSound();
      const pos = tileToWorldCenter(DORM_ROOMS[myRoom.index].bedTile);
      spawnBurst(pos.x, pos.y, '#FDE047', 10);
      spawnFloatText(pos.x, pos.y - 18, `Кровать У${next.level}`, '#FDE047');
    }
  };

  const ghostInMyRoom = Boolean(
    myRoom &&
      gameState &&
      isGhostInsideOrInDoorway(gameState.ghost.x, gameState.ghost.y, myRoom.index)
  );

  const handleUpgradeDoor = async () => {
    if (!myRoom) return;
    if (myRoom.doorBroken && ghostInMyRoom) return;
    const next = DOOR_LEVELS[myRoom.doorLevel];
    if (!next) return;
    const ok = await spendResources(next.goldCost, next.energyCost, {
      doorLevel: next.level,
      doorMaxHp: next.value,
      doorHp: next.value,
      doorBroken: false,
      doorBrokenAt: 0,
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
    if (now < (myRoom.repairBlockedUntil ?? 0)) return;

    if (myRoom.doorBroken) {
      if (ghostInMyRoom) return;
      const restoredHp = Math.round(myRoom.doorMaxHp * 0.4);
      playDormLockBedSound();
      const pos = tileToWorldCenter(DORM_ROOMS[myRoom.index].doorTile);
      spawnBurst(pos.x, pos.y, '#34D399', 12);
      spawnFloatText(pos.x, pos.y - 20, 'Дверь восстановлена!', '#6EE7B7');

      await updateDormRoomFields(room.code, myRoom.index, {
        doorBroken: false,
        doorBrokenAt: 0,
        doorHp: restoredHp,
        lastRepairAt: now,
      });
      return;
    }

    if (myRoom.doorHp >= myRoom.doorMaxHp) return;
    const heal = Math.round(myRoom.doorMaxHp * 0.36);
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
    const maxHp = getBuildingMaxHp(type, 1);
    const k = tileKey(col, row);
    const ok = await spendResources(lv1.goldCost, lv1.energyCost, {
      [`tiles/${k}`]: { type, level: 1, hp: maxHp, maxHp },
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
    if (!cur || cur.hp <= 0) return;
    const meta = getBuildingMeta(cur.type);
    const next = meta.levels[cur.level];
    if (!next) return;

    const nextMaxHp = getBuildingMaxHp(cur.type, next.level);
    const ok = await spendResources(next.goldCost, next.energyCost, {
      [`tiles/${k}/level`]: next.level,
      [`tiles/${k}/hp`]: nextMaxHp,
      [`tiles/${k}/maxHp`]: nextMaxHp,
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
    const curStat = meta.levels[Math.min(meta.levels.length - 1, cur.level - 1)];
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
      refundG > 0 ? `+${refundG} золота` : `+${refundE} энергии`,
      '#FDE047'
    );

    await updateDormRoomFields(room.code, myRoom.index, {
      [`tiles/${k}`]: null,
      gold: nextG,
      energy: nextE,
    });
    setSelection(null);
  };

  const handleSelectMonster = async (monsterId: MonsterId) => {
    if (!isHunter || !gameState || gameState.phase !== 'prep') return;
    playDormBuildSound();
    await pushHunterInput(room.code, { selectedMonsterId: monsterId });
  };

  const handleHunterSkill = async (skill: 'rage' | 'special' | 'dash') => {
    if (!isHunter || !gameState) return;
    const now = getServerNow();
    const arch = getMonsterArchetype(gameState.ghost.monsterId);
    const rageCdMs = getGhostEffectiveCooldownMs(
      GHOST_RAGE_COOLDOWN_MS,
      gameState.ghost
    );
    const specialCdMs = getGhostEffectiveCooldownMs(
      arch.specialCooldownMs,
      gameState.ghost
    );
    const dashCdMs = getGhostEffectiveCooldownMs(
      GHOST_DASH_COOLDOWN_MS,
      gameState.ghost
    );

    if (skill === 'rage') {
      if (now - gameState.ghost.lastRageAt < rageCdMs) return;
      playDormRoarSound();
      await pushHunterInput(room.code, { rageRequestedAt: now });
    } else if (skill === 'special') {
      if (now - gameState.ghost.lastSpecialAt < specialCdMs) return;
      playDormEmpSound();
      await pushHunterInput(room.code, { specialRequestedAt: now });
    } else {
      if (now - gameState.ghost.lastDashAt < dashCdMs) return;
      playDormBuildSound();
      await pushHunterInput(room.code, { dashRequestedAt: now });
    }
  };

  const handleHunterUpgrade = async (stat: HunterUpgradeStat) => {
    if (!isHunter || !gameState) return;
    const curLvl = getHunterUpgradeLevel(gameState.ghost, stat);
    const cost = getHunterUpgradeCost(stat, curLvl);
    if (cost === null || gameState.ghost.souls < cost) return;

    playDormBuildSound();
    await pushHunterInput(room.code, {
      upgradeStat: stat,
      upgradeRequestedAt: getServerNow(),
    });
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

  const activeMonsterArch = getMonsterArchetype(gameState.ghost.monsterId);
  const prepLeftMs = Math.max(0, gameState.prepEndsAt - nowTick);
  const nightLeftMs = Math.max(0, gameState.endsAt - nowTick);
  const isBloodMoon = nowTick < gameState.bloodMoonUntil;
  const isGoldRush = nowTick < (gameState.goldRushUntil ?? 0);

  const repairBlocked = myRoom
    ? nowTick < (myRoom.repairBlockedUntil ?? 0)
    : false;
  const repairCdLeft = myRoom
    ? Math.max(0, REPAIR_COOLDOWN_MS - (nowTick - myRoom.lastRepairAt))
    : 0;

  const effRageCdMs = getGhostEffectiveCooldownMs(
    GHOST_RAGE_COOLDOWN_MS,
    gameState.ghost
  );
  const effSpecialCdMs = getGhostEffectiveCooldownMs(
    activeMonsterArch.specialCooldownMs,
    gameState.ghost
  );
  const effDashCdMs = getGhostEffectiveCooldownMs(
    GHOST_DASH_COOLDOWN_MS,
    gameState.ghost
  );

  const rageCdLeft = Math.max(0, effRageCdMs - (nowTick - gameState.ghost.lastRageAt));
  const specialCdLeft = Math.max(
    0,
    effSpecialCdMs - (nowTick - gameState.ghost.lastSpecialAt)
  );
  const dashCdLeft = Math.max(0, effDashCdMs - (nowTick - gameState.ghost.lastDashAt));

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

  const renderFloatingPanel = () => {
    if (isHunter) {
      if (gameState.phase === 'prep') {
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-rose-300">
                  Выбери монстра · {activeMonsterArch.name}
                </p>
                <p className="truncate text-[11px] text-slate-300">
                  {activeMonsterArch.passiveDesc}
                </p>
              </div>
              <span className="shrink-0 rounded-xl border border-rose-500/40 bg-rose-500/20 px-2.5 py-1 font-mono text-xs font-black text-rose-200">
                {Math.max(1, Math.ceil(prepLeftMs / 1000))}с
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {MONSTER_CATALOG.map((m) => {
                const selected = gameState.ghost.monsterId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleSelectMonster(m.id)}
                    className={`flex flex-col items-center justify-center rounded-xl border py-1.5 px-1 text-center transition cursor-pointer ${
                      selected
                        ? 'border-rose-400 bg-rose-500/25 text-white shadow'
                        : 'border-white/10 bg-[#0B0E14]/80 text-slate-400 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full mb-1"
                      style={{ backgroundColor: m.accent }}
                    />
                    <span className="w-full truncate text-[10px] font-black leading-tight">
                      {m.name}
                    </span>
                    <span className="w-full truncate text-[9px] opacity-80">
                      {m.specialName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-white/10 bg-[#0B0E14]/90 p-0.5">
              <button
                type="button"
                onClick={() => setHunterTab('skills')}
                className={`rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                  hunterTab === 'skills'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Навыки
              </button>
              <button
                type="button"
                onClick={() => setHunterTab('upgrades')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                  hunterTab === 'upgrades'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Прокачка</span>
                <span className="font-mono text-amber-300">
                  {Math.floor(gameState.ghost.souls)}
                </span>
              </button>
            </div>

            <span className="font-mono text-[11px] font-bold text-rose-300">
              {activeMonsterArch.name} · Урон{' '}
              {getGhostEffectiveDamage(
                gameState.ghost,
                gameState.mode,
                isBloodMoon
              )}
            </span>
          </div>

          {hunterTab === 'skills' ? (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={rageCdLeft > 0}
                onClick={() => void handleHunterSkill('rage')}
                className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-rose-500/40 bg-rose-500/20 py-2 text-rose-200 transition hover:bg-rose-500/30 disabled:opacity-45 cursor-pointer"
              >
                <Flame className="h-4 w-4 text-rose-400" />
                <span className="text-xs font-black">
                  {rageCdLeft > 0 ? `${Math.ceil(rageCdLeft / 1000)}с` : 'Ярость'}
                </span>
              </button>

              <button
                type="button"
                disabled={specialCdLeft > 0}
                onClick={() => void handleHunterSkill('special')}
                className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-cyan-400/40 bg-cyan-500/20 py-2 text-cyan-200 transition hover:bg-cyan-500/30 disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-cyan-300" />
                <span className="text-xs font-black">
                  {specialCdLeft > 0
                    ? `${Math.ceil(specialCdLeft / 1000)}с`
                    : activeMonsterArch.specialName}
                </span>
              </button>

              <button
                type="button"
                disabled={dashCdLeft > 0}
                onClick={() => void handleHunterSkill('dash')}
                className="flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-violet-500/40 bg-violet-500/20 py-2 text-violet-200 transition hover:bg-violet-500/30 disabled:opacity-45 cursor-pointer"
              >
                <Footprints className="h-4 w-4 text-violet-300" />
                <span className="text-xs font-black">
                  {dashCdLeft > 0 ? `${Math.ceil(dashCdLeft / 1000)}с` : 'Рывок'}
                </span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {HUNTER_UPGRADES.map((upg) => {
                const curLvl = getHunterUpgradeLevel(gameState.ghost, upg.stat);
                const cost = getHunterUpgradeCost(upg.stat, curLvl);
                const canAfford = cost !== null && gameState.ghost.souls >= cost;

                return (
                  <button
                    key={upg.stat}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => void handleHunterUpgrade(upg.stat)}
                    className={`flex flex-col items-center justify-center rounded-2xl border px-1 py-2 text-center transition cursor-pointer ${
                      canAfford
                        ? 'border-purple-400/50 bg-purple-500/22 text-white hover:bg-purple-500/32'
                        : 'border-white/10 bg-[#0B0E14]/60 text-slate-400 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <span className="w-full truncate text-[11px] font-black leading-tight">
                      {upg.title} {curLvl}/{upg.maxLevel}
                    </span>
                    <span className="w-full truncate text-[9px] font-semibold text-purple-200/80">
                      {upg.bonusLabel}
                    </span>
                    <span className="mt-0.5 font-mono text-[10px] font-black text-amber-300">
                      {cost !== null ? `${cost} душ` : 'МАКС'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (myActor?.state === 'dead') {
      return (
        <div className="flex items-center justify-center gap-2 py-1 text-center">
          <Skull className="h-4 w-4 text-rose-400" />
          <span className="text-xs sm:text-sm font-bold text-slate-200">
            Вы выбыли — двигайте карту, чтобы наблюдать
          </span>
        </div>
      );
    }

    if (myActor?.state === 'running') {
      const hoveredRoom =
        nearBedRoomIdx !== null ? gameState.dormRooms?.[String(nearBedRoomIdx)] : null;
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
            <p className="truncate text-xs text-slate-300">
              {hoveredRoom?.starterPerkLabel
                ? hoveredRoom.starterPerkLabel
                : nearBedRoomIdx !== null
                  ? 'Жми «Лечь спать», чтобы запереть дверь'
                  : 'В маленьких комнатах спрятаны стартовые бонусы'}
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
      const cur =
        BED_LEVELS[Math.max(0, Math.min(BED_LEVELS.length - 1, myRoom.bedLevel - 1))];
      const next = BED_LEVELS[myRoom.bedLevel];
      const doorLocked = Boolean(
        next?.reqDoorLevel && myRoom.doorLevel < next.reqDoorLevel
      );
      const canBuy =
        Boolean(next) &&
        !doorLocked &&
        localGold >= next.goldCost &&
        localEnergy >= next.energyCost;

      return (
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {cur.name} · Ур.{cur.level}/{BED_LEVELS.length}
            </p>
            <p className="truncate text-xs font-semibold text-amber-300">
              {doorLocked
                ? `Нужна Дверь Ур.${next?.reqDoorLevel}`
                : `+${cur.value}/с${next ? ` -> +${next.value}/с` : ' (МАКС)'}`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {next ? (
              <ArcadeButton
                size="sm"
                variant={canBuy ? 'amber' : 'slate'}
                disabled={!canBuy}
                leftIcon={<ArrowUpCircle className="h-4 w-4" />}
                onClick={() => void handleUpgradeBed()}
              >
                {doorLocked
                  ? `Дверь У${next.reqDoorLevel}`
                  : `${next.goldCost} зол.${next.energyCost > 0 ? ` · ${next.energyCost} эн.` : ''}`}
              </ArcadeButton>
            ) : (
              <span className="rounded-xl bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-300">
                МАКС
              </span>
            )}
          </div>
        </div>
      );
    }

    if (selection?.kind === 'door') {
      const cur =
        DOOR_LEVELS[Math.max(0, Math.min(DOOR_LEVELS.length - 1, myRoom.doorLevel - 1))];
      const next = DOOR_LEVELS[myRoom.doorLevel];
      const blockedByGhost = myRoom.doorBroken && ghostInMyRoom;
      const canBuy =
        Boolean(next) &&
        !blockedByGhost &&
        localGold >= next.goldCost &&
        localEnergy >= next.energyCost;

      return (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {myRoom.doorBroken
                ? 'Дверь проломлена!'
                : `${cur.name} · Ур.${cur.level}/${DOOR_LEVELS.length}`}
            </p>
            <p className="truncate text-xs font-semibold text-cyan-300">
              {blockedByGhost
                ? 'Охотник в комнате — отбивайся!'
                : repairBlocked
                  ? 'Ремонт заблокирован Берсерком!'
                  : myRoom.doorBroken
                    ? 'Можно восстановить или улучшить'
                    : `${Math.ceil(myRoom.doorHp)}/${myRoom.doorMaxHp} HP${
                        next ? ` -> ${next.value}` : ''
                      }`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <ArcadeButton
              size="sm"
              variant="emerald"
              disabled={
                blockedByGhost ||
                repairBlocked ||
                repairCdLeft > 0 ||
                (!myRoom.doorBroken && myRoom.doorHp >= myRoom.doorMaxHp)
              }
              leftIcon={<Wrench className="h-3.5 w-3.5" />}
              onClick={() => void handleEmergencyRepair()}
            >
              {repairCdLeft > 0
                ? `${Math.ceil(repairCdLeft / 1000)}с`
                : myRoom.doorBroken
                  ? 'Восст.'
                  : 'Чин.'}
            </ArcadeButton>

            {next && (
              <ArcadeButton
                size="sm"
                variant={canBuy ? 'cyan' : 'slate'}
                disabled={!canBuy}
                leftIcon={<ArrowUpCircle className="h-4 w-4" />}
                onClick={() => void handleUpgradeDoor()}
              >
                {next.goldCost} зол.
                {next.energyCost > 0 ? ` · ${next.energyCost} эн.` : ''}
              </ArcadeButton>
            )}
          </div>
        </div>
      );
    }

    if (selection?.kind === 'tile') {
      const k = tileKey(selection.col, selection.row);
      const existing = myRoom.tiles?.[k] ?? null;

      if (!existing || existing.hp <= 0) {
        const items = BUILDING_CATALOG.filter((b) => b.category === shopTab);
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-white/10 bg-[#0B0E14]/90 p-0.5">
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
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    shopTab === 'special'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Zap className="h-3 w-3" />
                  <span>Спецтехника</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelection(null)}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/20 cursor-pointer"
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
                    className={`flex min-w-23 shrink-0 flex-col items-center rounded-2xl border px-2 py-2 text-center transition cursor-pointer ${
                      affordable
                        ? 'border-white/15 bg-[#0B0E14]/90 hover:border-violet-400/60 hover:bg-violet-500/20'
                        : 'border-white/5 bg-[#0B0E14]/50 opacity-45 cursor-not-allowed'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-cyan-300" />
                    <span className="mt-1 text-[11px] font-bold text-white leading-tight">
                      {meta.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] font-bold">
                      {maxed ? (
                        <span className="text-slate-400">Лимит</span>
                      ) : (
                        <>
                          {lv1.goldCost > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-amber-300">
                              <Coins className="h-2.5 w-2.5" />
                              {lv1.goldCost}
                            </span>
                          )}
                          {lv1.energyCost > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-cyan-300">
                              <Zap className="h-2.5 w-2.5" />
                              {lv1.energyCost}
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      const meta = getBuildingMeta(existing.type);
      const cur =
        meta.levels[Math.max(0, Math.min(meta.levels.length - 1, existing.level - 1))];
      const next = meta.levels[existing.level];
      const canBuy =
        Boolean(next) &&
        localGold >= next.goldCost &&
        localEnergy >= next.energyCost;

      return (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">
              {cur.name} · Ур.{cur.level}/{meta.levels.length}
            </p>
            <p className="truncate text-xs font-semibold text-slate-300">
              HP: {Math.ceil(existing.hp)}/{existing.maxHp} · {meta.shortDesc}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSellTile(selection.col, selection.row)}
              title="Продать (50%)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/20 text-rose-300 transition hover:bg-rose-500/30 cursor-pointer"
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
                {next.goldCost > 0 ? `${next.goldCost} зол.` : ''}
                {next.goldCost > 0 && next.energyCost > 0 ? ' · ' : ''}
                {next.energyCost > 0 ? `${next.energyCost} эн.` : ''}
              </ArcadeButton>
            ) : (
              <span className="rounded-xl bg-violet-500/25 px-3 py-1.5 text-xs font-black text-violet-200">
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
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/12 bg-[#0B0E14]/85 py-2.5 px-2 text-xs font-bold text-amber-200 transition hover:border-amber-400/50 cursor-pointer"
        >
          <BedDouble className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="truncate">Кровать У{myRoom.bedLevel}</span>
        </button>

        <button
          type="button"
          onClick={() => setSelection({ kind: 'door', roomIndex: myRoom.index })}
          className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-2 text-xs font-bold transition cursor-pointer ${
            myRoom.doorBroken
              ? 'border-rose-500/60 bg-rose-500/25 text-rose-200'
              : 'border-white/12 bg-[#0B0E14]/85 text-cyan-200 hover:border-cyan-400/50'
          }`}
        >
          <DoorClosed className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {myRoom.doorBroken ? 'Сломана!' : `Дверь У${myRoom.doorLevel}`}
          </span>
        </button>

        <button
          type="button"
          disabled={
            repairBlocked ||
            repairCdLeft > 0 ||
            (myRoom.doorBroken && ghostInMyRoom) ||
            (!myRoom.doorBroken && myRoom.doorHp >= myRoom.doorMaxHp)
          }
          onClick={() => void handleEmergencyRepair()}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/20 py-2.5 px-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-45 cursor-pointer"
        >
          <Wrench className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            {repairBlocked
              ? 'Блок'
              : repairCdLeft > 0
                ? `${Math.ceil(repairCdLeft / 1000)}с`
                : myRoom.doorBroken
                  ? 'Восст.'
                  : 'Ремонт'}
          </span>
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
              {getModeTitle(gameState.mode)} · {activeMonsterArch.name}
            </p>
          </div>
        </div>

        {gameState.phase !== 'finished' && (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 font-mono text-sm font-black ${
                isBloodMoon
                  ? 'border-rose-500/60 bg-rose-600/25 text-rose-200'
                  : isGoldRush
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : gameState.phase === 'prep'
                      ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                      : 'border-white/10 bg-[#131824] text-white'
              }`}
            >
              {isBloodMoon ? (
                <Moon className="h-3.5 w-3.5 text-rose-400 fill-rose-400" />
              ) : isGoldRush ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-amber-300" />
              )}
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
                  ? `${activeMonsterArch.name} был уничтожен турелями`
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
                      {activeMonsterArch.name} · Ур.{gameState.ghost.level} · Когти{' '}
                      {gameState.ghost.dmgUpgrades} · Панцирь{' '}
                      {gameState.ghost.hpUpgrades} · Тьма{' '}
                      {gameState.ghost.cdUpgrades ?? 0}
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
        /* ==================== ИГРОВОЙ МИР ==================== */
        <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-2 px-3 py-2 overflow-hidden">
          {isHunter ? (
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-purple-500/30 bg-[#131824] px-3 py-1.5 shadow-md">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 font-mono text-sm font-black text-purple-200">
                  <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                  <span>{Math.floor(gameState.ghost.souls)} душ</span>
                </span>
                <span className="text-xs font-bold text-rose-300">
                  HP {Math.ceil(gameState.ghost.hp)}/{gameState.ghost.maxHp}
                </span>
              </div>
              <span className="truncate text-[11px] font-bold text-slate-400">
                {activeMonsterArch.name} · Ур.{gameState.ghost.level}/{GHOST_LEVELS.length}
              </span>
            </div>
          ) : (
            myRoom && (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#131824] px-3 py-1.5 shadow-md">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <Coins className="h-4 w-4 text-amber-400" />
                    <span className="font-mono text-sm sm:text-base font-black text-amber-200">
                      {Math.floor(localGold)}
                    </span>
                    <span className="text-[11px] font-bold text-amber-400/80">
                      +{getRoomGoldPerSec(myRoom, isBloodMoon, isGoldRush)}/с
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <Zap className="h-4 w-4 text-cyan-400" />
                    <span className="font-mono text-sm sm:text-base font-black text-cyan-200">
                      {Math.floor(localEnergy)}
                    </span>
                    {getRoomEnergyPerSec(myRoom, isGoldRush) > 0 && (
                      <span className="text-[11px] font-bold text-cyan-400/80">
                        +{getRoomEnergyPerSec(myRoom, isGoldRush)}/с
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`truncate text-[11px] font-bold ${
                    myRoom.doorBroken ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  {myRoom.doorBroken
                    ? `Кровать: ${Math.ceil(myRoom.bedHp)}/${myRoom.bedMaxHp}`
                    : `${DORM_ROOMS[myRoom.index].name} · ${Math.ceil(myRoom.doorHp)}/${myRoom.doorMaxHp}`}
                </span>
              </div>
            )
          )}

          {/* Контейнер карты на 100% оставшейся высоты */}
          <div
            ref={containerRef}
            className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-white/12 bg-[#0C0F1A] shadow-2xl"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
            />

            {/* Баннер Кровавой луны или случайного Золотого дождя */}
            {(isBloodMoon || isGoldRush) && (
              <div
                className={`pointer-events-none absolute left-1/2 top-2.5 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-black tracking-wide shadow-lg ${
                  isBloodMoon
                    ? 'border-rose-400/55 bg-rose-950/90 text-rose-200'
                    : 'border-amber-400/60 bg-amber-950/90 text-amber-200'
                }`}
              >
                {isBloodMoon ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-rose-400" />
                    <span>КРОВАВАЯ ЛУНА · Охотник сильнее · +30% золота</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                    <span>ЗОЛОТОЙ ДОЖДЬ · +50% ко всем доходам</span>
                  </>
                )}
              </div>
            )}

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

            {/* Плавающая полупрозрачная панель поверх карты */}
            <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-20 flex justify-center">
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full max-w-xl rounded-2xl border border-white/15 bg-[#111624]/82 p-2.5 sm:p-3 shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md"
              >
                {renderFloatingPanel()}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}