import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowUpCircle,
  BedDouble,
  Clock,
  CloudFog,
  CloudLightning,
  Clover,
  Coins,
  Crosshair,
  DoorClosed,
  EyeOff,
  Flame,
  Footprints,
  Gamepad2,
  Gauge,
  Ghost,
  HeartPulse,
  LocateFixed,
  LogOut,
  Magnet,
  Moon,
  Pickaxe,
  RadioTower,
  RefreshCw,
  Shield,
  ShieldAlert,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Tag,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GameComponentProps } from '../../types/platform';
import { ArcadeButton } from '../../components/ui/ArcadeButton';
import { FullscreenControl } from '../../components/ui/FullscreenControl';
import { getServerNow } from '../../lib/firebase';
import { getSortedPlayers } from '../../services/roomService';
import { preloadDormAssets } from './assets';
import {
  ATM_LEVELS,
  BED_LEVELS,
  BUILDING_CATALOG,
  CLOVER_LEVELS,
  DOOR_LEVELS,
  GHOST_LEVELS,
  HUNTER_UPGRADES,
  MONSTER_CATALOG,
  TESLA_LEVELS,
  TURRET_LEVELS,
  countBuildingInRoom,
  getBedMaxHp,
  getBuildingMaxHp,
  getBuildingMeta,
  getDoorMaxHp,
  getEffectiveCost,
  getGhostEffectiveCooldownMs,
  getGhostEffectiveDamage,
  getHunterUpgradeCost,
  getHunterUpgradeLevel,
  getMonsterArchetype,
  getRoomEnergyPerSec,
  getRoomGoldPerSec,
  getRoomTurretFireRateMult,
  getRoomTurretRange,
} from './catalog';
import {
  DormResultsScreen,
  OwnedPerksStrip,
  PerkSelectionModal,
  SpectatorControlBar,
} from './DormOverlays';
import { getActiveEventId, getDormEventMeta } from './events';
import { createHostSimRuntime, runHostSimulationTick } from './hostSim';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  PLAYER_SPAWN_CENTER,
  getRoomIndexAtTile,
  moveWithCollision,
  tileToWorldCenter,
  worldToTile,
} from './map';
import {
  computeHunterModifiers,
  computeSurvivorModifiers,
  getPerkById,
  pickRandomSinglePerkId,
} from './perks';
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
  chooseHunterPerk,
  chooseSurvivorPerk,
  claimBedAndSleep,
  claimLootboxTransaction,
  isHauntedDormState,
  pushHostTick,
  pushHunterInput,
  pushSpectatorRequest,
  restartHauntedDormGame,
  syncSurvivorMove,
  updateDormRoomFields,
} from './sync';
import {
  FLASH_COOLDOWN_MS,
  FLASH_COST_ENERGY,
  GHOST_DASH_COOLDOWN_MS,
  GHOST_RAGE_COOLDOWN_MS,
  OVERCHARGE_COOLDOWN_MS,
  OVERCHARGE_COST_ENERGY,
  OVERCHARGE_DURATION_MS,
  REPAIR_COOLDOWN_MS,
  SPECTATOR_ACTION_COOLDOWN_MS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  tileKey,
  type BuildingCategory,
  type BuildingType,
  type ComputedSurvivorModifiers,
  type DormEventId,
  type DormRoomState,
  type HauntedDormMode,
  type HauntedDormState,
  type HunterUpgradeStat,
  type LootboxState,
  type MonsterId,
  type SpectatorActionType,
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

function EventIcon({
  eventId,
  className = 'h-3.5 w-3.5',
}: {
  eventId: DormEventId;
  className?: string;
}) {
  switch (eventId) {
    case 'blood_moon':
      return <Moon className={className} />;
    case 'gold_rush':
      return <Sun className={className} />;
    case 'blackout':
      return <EyeOff className={className} />;
    case 'magnetic_storm':
      return <Magnet className={className} />;
    case 'anomaly_fog':
      return <CloudFog className={className} />;
    case 'hunter_frenzy':
      return <Flame className={className} />;
    case 'energy_crisis':
      return <Tag className={className} />;
    case 'regen_surge':
      return <HeartPulse className={className} />;
    case 'thunderstorm':
      return <CloudLightning className={className} />;
    case 'night_jackpot':
      return <Sparkles className={className} />;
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
  const [spectateTarget, setSpectateTarget] = useState<string | null>(null);

  const [localGold, setLocalGold] = useState(30);
  const [localEnergy, setLocalEnergy] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const stateRef = useRef<HauntedDormState | null>(null);
  const selectionRef = useRef<DormSelection | null>(null);
  const myRoomIdxRef = useRef<number | null>(null);
  const myRunnerRoomIdxRef = useRef<number | null>(null);
  const mySurvivorModsRef = useRef<ComputedSurvivorModifiers | undefined>(undefined);
  const localGoldRef = useRef(30);
  const localEnergyRef = useRef(0);
  const localGoldSpentRef = useRef(0);
  const localLootOpenedRef = useRef(0);
  const pendingLootGoldRef = useRef(0);
  const pendingLootEnergyRef = useRef(0);
  const pickingBoxIdsRef = useRef<Set<string>>(new Set());
  const spectateTargetRef = useRef<string | null>(null);
  const spectateAutoFollowRef = useRef(false);

  const hostSimRuntimeRef = useRef(createHostSimRuntime());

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

  const netSurvivorSnapRef = useRef<Record<string, NetSnapshotTracker>>({});
  const netGhostSnapRef = useRef<NetSnapshotTracker | null>(null);

  const interpSurvivorsRef = useRef<Record<string, WorldPos>>({});
  const interpGhostRef = useRef<WorldPos>(tileToWorldCenter(GHOST_SPAWN_TILE));
  const ghostTrailRef = useRef<WorldPos[]>([]);
  const projectilesRef = useRef<LocalProjectile[]>([]);
  const lightningBoltsRef = useRef<LightningBoltFx[]>([]);
  const particlesRef = useRef<LocalParticle[]>([]);
  const floatingTextsRef = useRef<LocalFloatingText[]>([]);
  const specialRingsRef = useRef<SpecialRingFx[]>([]);
  const doorShakesRef = useRef<Record<number, number>>({});
  const turretRecoilsRef = useRef<Record<string, number>>({});
  const lastBreachAlertRef = useRef<Record<number, number>>({});

  const lastMatchStartRef = useRef<number>(0);
  const lastGhostAtkRef = useRef<number>(0);
  const lastGhostLvlRef = useRef<number>(1);
  const lastSpecialFxRef = useRef<number>(0);
  const lastFlashFxRef = useRef<number>(0);
  const lastEventStartedRef = useRef<number>(0);
  const lastThunderStrikeRef = useRef<number>(0);
  const lastResultSoundRef = useRef<number>(0);
  const projIdRef = useRef<number>(1);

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

  const mySurvivorMods = useMemo(
    () => computeSurvivorModifiers(myActor?.perkIds),
    [myActor?.perkIds]
  );

  const hunterMods = useMemo(
    () => computeHunterModifiers(gameState?.ghost.perkIds),
    [gameState?.ghost.perkIds]
  );

  const livingSurvivors = useMemo(() => {
    if (!gameState) return [];
    return Object.values(gameState.survivors ?? {}).filter(
      (a) => Boolean(a) && a.state !== 'dead'
    );
  }, [gameState]);

  stateRef.current = gameState;
  selectionRef.current = selection;
  myRoomIdxRef.current = myRoom ? myRoom.index : null;
  mySurvivorModsRef.current = mySurvivorMods;
  localGoldRef.current = localGold;
  localEnergyRef.current = localEnergy;
  spectateTargetRef.current = spectateTarget;

  const isControllingCharacter =
    gameState?.phase !== 'finished' &&
    (isHunter || myActor?.state === 'running');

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

  // Автовыбор первой цели в режиме наблюдателя после гибели
  useEffect(() => {
    if (!gameState || isHunter || myActor?.state !== 'dead') return;
    if (
      spectateTarget === 'hunter' ||
      (spectateTarget && livingSurvivors.some((s) => s.uid === spectateTarget))
    ) {
      return;
    }
    if (livingSurvivors.length > 0) {
      setSpectateTarget(livingSurvivors[0].uid);
      spectateAutoFollowRef.current = true;
    } else {
      setSpectateTarget('hunter');
      spectateAutoFollowRef.current = true;
    }
  }, [gameState, isHunter, myActor?.state, spectateTarget, livingSurvivors]);

  // Снапшоты координат для dead-reckoning интерполяции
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

  // Инициализация нового матча
  useEffect(() => {
    if (!gameState) return;
    if (lastMatchStartRef.current === gameState.startedAt) return;

    lastMatchStartRef.current = gameState.startedAt;
    lastGhostAtkRef.current = 0;
    lastGhostLvlRef.current = 1;
    lastSpecialFxRef.current = 0;
    lastFlashFxRef.current = 0;
    lastEventStartedRef.current = 0;
    lastThunderStrikeRef.current = 0;
    lastResultSoundRef.current = 0;
    lastBreachAlertRef.current = {};

    const rt = createHostSimRuntime();
    rt.ghostPos = { x: gameState.ghost.x, y: gameState.ghost.y };
    hostSimRuntimeRef.current = rt;

    netSurvivorSnapRef.current = {};
    netGhostSnapRef.current = null;
    projectilesRef.current = [];
    lightningBoltsRef.current = [];
    particlesRef.current = [];
    floatingTextsRef.current = [];
    specialRingsRef.current = [];
    ghostTrailRef.current = [];
    doorShakesRef.current = {};
    turretRecoilsRef.current = {};
    interpSurvivorsRef.current = {};
    pickingBoxIdsRef.current = new Set();
    pendingLootGoldRef.current = 0;
    pendingLootEnergyRef.current = 0;
    localGoldSpentRef.current = 0;
    localLootOpenedRef.current = 0;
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
    setSpectateTarget(null);
    spectateAutoFollowRef.current = false;
    setHunterTab('skills');
    const existingRoom = Object.values(gameState.dormRooms ?? {}).find(
      (r) => Boolean(r) && r.ownerUid === currentUid && r.locked
    );
    setLocalGold(existingRoom?.gold ?? 30);
    setLocalEnergy(existingRoom?.energy ?? 0);
  }, [gameState, isHunter, currentUid]);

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
        const speed = 30 + Math.random() * 68;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          size: 2.5 + Math.random() * 2.5,
          color,
          life: 0.46,
          maxLife: 0.46,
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
        life: 1.0,
        maxLife: 1.0,
      });
    },
    []
  );

  const applyLootboxReward = useCallback(
    async (claimed: LootboxState) => {
      localLootOpenedRef.current += 1;
      playDormCoinSound();
      spawnBurst(claimed.x, claimed.y, '#FDE047', 12);

      const st = stateRef.current;
      const roomIdx = myRoomIdxRef.current;
      const actor = st?.survivors?.[currentUid];

      const statUpdates: Record<string, unknown> = {
        [`survivorStats/${currentUid}/lootboxesOpened`]:
          localLootOpenedRef.current,
      };

      if (claimed.rewardType === 'gold') {
        const amt = claimed.rewardAmount;
        if (roomIdx !== null) {
          const nextG = Math.floor(localGoldRef.current + amt);
          setLocalGold(nextG);
          statUpdates[`dormRooms/${roomIdx}/gold`] = nextG;
        } else {
          pendingLootGoldRef.current += amt;
        }
        spawnFloatText(claimed.x, claimed.y - 18, `+${amt} золота`, '#FDE047');
      } else if (claimed.rewardType === 'energy') {
        const amt = claimed.rewardAmount;
        if (roomIdx !== null) {
          const nextE = Math.floor(localEnergyRef.current + amt);
          setLocalEnergy(nextE);
          statUpdates[`dormRooms/${roomIdx}/energy`] = nextE;
        } else {
          pendingLootEnergyRef.current += amt;
        }
        spawnFloatText(claimed.x, claimed.y - 18, `+${amt} энергии`, '#38BDF8');
      } else if (claimed.rewardType === 'perk') {
        const owned = actor?.perkIds ?? [];
        const pickedId = pickRandomSinglePerkId(
          'survivor',
          owned,
          claimed.isJackpot ? ['rare', 'epic', 'legendary'] : ['common', 'rare']
        );
        if (pickedId) {
          await chooseSurvivorPerk(room.code, currentUid, pickedId);
          const meta = getPerkById(pickedId);
          spawnFloatText(
            claimed.x,
            claimed.y - 18,
            meta ? `Перк: ${meta.title}` : 'Новый перк',
            '#C084FC'
          );
        }
      } else if (claimed.rewardType === 'bed_boost') {
        if (roomIdx !== null && st?.dormRooms?.[String(roomIdx)]) {
          const rm = st.dormRooms[String(roomIdx)];
          const nextLvl = Math.min(BED_LEVELS.length, rm.bedLevel + 1);
          const maxHp = getBedMaxHp(nextLvl, mySurvivorModsRef.current);
          statUpdates[`dormRooms/${roomIdx}/bedLevel`] = nextLvl;
          statUpdates[`dormRooms/${roomIdx}/bedMaxHp`] = maxHp;
          statUpdates[`dormRooms/${roomIdx}/bedHp`] = maxHp;
          statUpdates[`survivorStats/${currentUid}/maxBedLevel`] = nextLvl;
        } else {
          statUpdates[`survivors/${currentUid}/bonusBedLevels`] =
            (actor?.bonusBedLevels ?? 0) + 1;
        }
        spawnFloatText(claimed.x, claimed.y - 18, '+1 ур. кровати', '#4ADE80');
      }

      await pushHostTick(room.code, statUpdates);
    },
    [currentUid, room.code, spawnBurst, spawnFloatText]
  );

  // Локальное накопление золота/энергии + Клевер удачи + HUD тик (250 мс)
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
          const activeEventId = getActiveEventId(st, now);
          const sMods = mySurvivorModsRef.current;
          const gSec = getRoomGoldPerSec(rm, activeEventId, sMods);
          const eSec = getRoomEnergyPerSec(rm, activeEventId, sMods);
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

          const cloverCd = Math.round(
            10_000 / Math.max(0.5, sMods?.cloverSpeedMult ?? 1)
          );
          if (
            cloverLvl > 0 &&
            st.phase === 'playing' &&
            now - (rm.lastCloverAt ?? 0) >= cloverCd
          ) {
            const cStat =
              CLOVER_LEVELS[Math.min(CLOVER_LEVELS.length - 1, cloverLvl - 1)];
            const jackpotMult = activeEventId === 'night_jackpot' ? 2 : 1;
            const totalMult =
              cStat.value * (sMods?.cloverValueMult ?? 1) * jackpotMult;
            const roll = Math.random();

            if (roll < 0.45) {
              const bonusGold = Math.round((16 + rm.bedLevel * 10) * totalMult);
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
              const bonusEnergy = Math.round(5 * totalMult);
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
              const healDoor = Math.round(rm.doorMaxHp * 0.14 * totalMult);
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

  // Звуки и визуальные эффекты атак, проломов, событий, Вспышки и молний
  useEffect(() => {
    if (!gameState) return;
    const g = gameState.ghost;

    if (g.lastAttackAt > lastGhostAtkRef.current) {
      lastGhostAtkRef.current = g.lastAttackAt;
      playDormDoorHitSound();
      if (g.targetRoomIndex !== null) {
        doorShakesRef.current[g.targetRoomIndex] = 1;
      }
      spawnBurst(g.lastAttackX, g.lastAttackY, '#FBBF24', 9);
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

    if (g.lastFlashFxAt > lastFlashFxRef.current) {
      lastFlashFxRef.current = g.lastFlashFxAt;
      playDormEmpSound();
      specialRingsRef.current.push({
        x: g.x,
        y: g.y,
        color: '#FEF08A',
        radiusMax: 150,
        progress: 0,
      });
      spawnFloatText(g.x, g.y - 34, 'ВСПЫШКА!', '#FEF08A');
    }

    const ev = gameState.activeEvent;
    if (ev && ev.startedAt > lastEventStartedRef.current) {
      lastEventStartedRef.current = ev.startedAt;
      if (ev.id === 'gold_rush' || ev.id === 'night_jackpot') {
        playDormCoinSound();
      } else {
        playDormRoarSound();
      }
    }

    if (
      ev?.id === 'thunderstorm' &&
      ev.lastStrikeAt &&
      ev.lastStrikeAt > lastThunderStrikeRef.current
    ) {
      lastThunderStrikeRef.current = ev.lastStrikeAt;
      const sx = ev.strikeX ?? g.x;
      const sy = ev.strikeY ?? g.y;
      playDormEmpSound();
      lightningBoltsRef.current.push({
        x1: sx + (Math.random() - 0.5) * 40,
        y1: sy - 260,
        x2: sx,
        y2: sy,
        color: '#38BDF8',
        life: 0.28,
        maxLife: 0.28,
      });
      spawnBurst(sx, sy, '#7DD3FC', 12);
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

  // Выталкивание, если комнату успел запереть другой игрок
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
  // ХОСТ-СИМУЛЯЦИЯ (150 мс) через вынесенный hostSim.ts
  // =========================================================================
  useEffect(() => {
    if (!isHost) return;
    const TICK_MS = 150;
    const DT = TICK_MS / 1000;

    const timer = window.setInterval(() => {
      const st = stateRef.current;
      if (!st || st.phase === 'finished') return;
      const updates = runHostSimulationTick(
        st,
        hostSimRuntimeRef.current,
        getServerNow(),
        DT
      );
      if (Object.keys(updates).length > 0) {
        void pushHostTick(room.code, updates);
      }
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
    let lastTrailAt = 0;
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
        const activeEventId = getActiveEventId(st, nowMs);
        const arch = getMonsterArchetype(st.ghost.monsterId);
        const gPerkMods = computeHunterModifiers(st.ghost.perkIds);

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
              gPerkMods.moveSpeedMult *
              (1 + (st.ghost.speedUpgrades ?? 0) * 0.06);
            if (activeEventId === 'blood_moon') spd *= 1.12;
            if (activeEventId === 'hunter_frenzy') spd *= 1.35;
            if (activeEventId === 'anomaly_fog') spd *= 0.88;
            if (nowMs < st.ghost.rageUntil) spd *= 1.24;
            if (nowMs < st.ghost.dashUntil) spd *= 1.5;
            if (nowMs < (st.ghost.phaseShiftUntil ?? 0)) spd *= 1.65;
            if (nowMs < st.ghost.slowUntil) {
              const effSlow =
                Math.min(0.5, st.ghost.slowFactor) *
                (1 - gPerkMods.slowResistPct);
              spd *= 1 - effSlow;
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

            // Автоподбор ближайшего лутбокса бегущим игроком
            if (st.lootboxes) {
              for (const box of Object.values(st.lootboxes)) {
                if (!box || box.opened || pickingBoxIdsRef.current.has(box.id)) {
                  continue;
                }
                const distBox = Math.hypot(
                  box.x - localActorPosRef.current.x,
                  box.y - localActorPosRef.current.y
                );
                if (distBox <= 32) {
                  pickingBoxIdsRef.current.add(box.id);
                  void claimLootboxTransaction(
                    room.code,
                    box.id,
                    currentUid,
                    profile.name
                  ).then((claimed) => {
                    if (claimed) {
                      void applyLootboxReward(claimed);
                    }
                  });
                }
              }
            }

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

        // След движения монстра
        if (perfNow - lastTrailAt >= 45) {
          lastTrailAt = perfNow;
          ghostTrailRef.current.push({
            x: interpGhostRef.current.x,
            y: interpGhostRef.current.y,
          });
          if (ghostTrailRef.current.length > 6) {
            ghostTrailRef.current.shift();
          }
        }

        // Камера (следит за игроком, или за выбранной целью наблюдателя)
        const cam = cameraRef.current;
        cam.zoom += (targetZoomRef.current - cam.zoom) * Math.min(1, dt * 8);

        if (amHunter || mySrv?.state === 'running') {
          cam.x += (localActorPosRef.current.x - cam.x) * Math.min(1, dt * 8);
          cam.y += (localActorPosRef.current.y - cam.y) * Math.min(1, dt * 8);
        } else if (mySrv?.state === 'dead' && spectateAutoFollowRef.current) {
          const tId = spectateTargetRef.current;
          if (tId === 'hunter') {
            cam.x += (interpGhostRef.current.x - cam.x) * Math.min(1, dt * 6);
            cam.y += (interpGhostRef.current.y - cam.y) * Math.min(1, dt * 6);
          } else if (tId) {
            const targetActor = survivors[tId];
            if (targetActor && targetActor.roomIndex !== null) {
              const def = DORM_ROOMS[targetActor.roomIndex];
              const cx = (def.innerX + def.innerW / 2) * TILE_SIZE;
              const cy = (def.innerY + def.innerH / 2) * TILE_SIZE;
              cam.x += (cx - cam.x) * Math.min(1, dt * 6);
              cam.y += (cy - cam.y) * Math.min(1, dt * 6);
            } else if (targetActor) {
              const p = interpSurvivorsRef.current[tId] ?? {
                x: targetActor.x,
                y: targetActor.y,
              };
              cam.x += (p.x - cam.x) * Math.min(1, dt * 6);
              cam.y += (p.y - cam.y) * Math.min(1, dt * 6);
            }
          }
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

        // Визуальные выстрелы турелей/Теслы и Банкомат
        if (st.phase === 'playing') {
          const gPos = interpGhostRef.current;
          Object.values(dormRooms).forEach((rm) => {
            if (!rm || !rm.locked || !rm.alive || nowMs < rm.empUntil) return;
            const tiles = rm.tiles ?? {};
            const ownerMods =
              rm.ownerUid === currentUid
                ? mySurvivorModsRef.current
                : undefined;
            const fireRateMult = getRoomTurretFireRateMult(rm, nowMs, ownerMods);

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
              const isTesla = b.type === 'tesla';
              const statList = isTesla ? TESLA_LEVELS : TURRET_LEVELS;
              const ts = statList[Math.min(statList.length - 1, b.level - 1)];
              const effRange = getRoomTurretRange(
                ts.range,
                isTesla,
                activeEventId,
                ownerMods
              );
              const effInterval = Math.max(
                220,
                Math.round(ts.fireIntervalMs / fireRateMult)
              );
              const dist = Math.hypot(gPos.x - tp.x, gPos.y - tp.y);
              const cdKey = `${rm.index}_${tk}`;
              const lastShot = visualShotTimers[cdKey] ?? 0;

              if (dist <= effRange && perfNow - lastShot >= effInterval) {
                visualShotTimers[cdKey] = perfNow;
                turretRecoilsRef.current[cdKey] = 1;

                if (rm.index === myRoomIdxRef.current) {
                  playDormShotSound(
                    isTesla ? 9 : Math.ceil(b.level * 0.7)
                  );
                  if (atmLevel > 0) {
                    const atmMult =
                      (ownerMods?.atmGoldMult ?? 1) *
                      (activeEventId === 'night_jackpot' ? 2 : 1);
                    const bonus = Math.round(
                      ATM_LEVELS[Math.min(ATM_LEVELS.length - 1, atmLevel - 1)]
                        .value * atmMult
                    );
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

                if (isTesla) {
                  lightningBoltsRef.current.push({
                    x1: tp.x,
                    y1: tp.y - 8,
                    x2: gPos.x,
                    y2: gPos.y,
                    color: b.level >= 5 ? '#C084FC' : '#38BDF8',
                    life: 0.19,
                    maxLife: 0.19,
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
                        ? 'rgba(244, 63, 94, 0.48)'
                        : 'rgba(253, 224, 71, 0.48)',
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
          p.progress += dt * 4.8;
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
        renderDormWorld({
          ctx,
          viewW,
          viewH,
          cam,
          state: st,
          currentUid,
          myRoomIndex: myRoomIdxRef.current,
          myRunnerRoomIdx: myRunnerRoomIdxRef.current,
          mySurvivorMods: mySurvivorModsRef.current,
          selection: selectionRef.current,
          interpSurvivors: interpSurvivorsRef.current,
          interpGhost: interpGhostRef.current,
          ghostTrail: ghostTrailRef.current,
          doorShakes: doorShakesRef.current,
          turretRecoils: turretRecoilsRef.current,
          projectiles: projectilesRef.current,
          lightningBolts: lightningBoltsRef.current,
          particles: particlesRef.current,
          floatingTexts: floatingTextsRef.current,
          specialRings: specialRingsRef.current,
          joystick: joyVis,
          nowMs,
          timeSec,
        });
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
  }, [currentUid, room.code, profile.name, isCanvasActive, applyLootboxReward]);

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
        spectateAutoFollowRef.current = false;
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

      if (wasTap && canvasRef.current && containerRef.current && gameState) {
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

        // Живой спящий игрок может забрать выпавший «Ночной джекпот» тапом по ящику
        if (myRoom && myRoom.alive && gameState.lootboxes) {
          for (const box of Object.values(gameState.lootboxes)) {
            if (!box || box.opened || !box.isJackpot) continue;
            if (Math.hypot(world.x - box.x, world.y - box.y) <= 28) {
              if (!pickingBoxIdsRef.current.has(box.id)) {
                pickingBoxIdsRef.current.add(box.id);
                void claimLootboxTransaction(
                  room.code,
                  box.id,
                  currentUid,
                  profile.name
                ).then((claimed) => {
                  if (claimed) void applyLootboxReward(claimed);
                });
              }
              return;
            }
          }
        }

        if (myRoom && myRoom.alive) {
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

        // Переносим найденные в коридорах золото и энергию из лутбоксов в комнату
        const bonusG = pendingLootGoldRef.current;
        const bonusE = pendingLootEnergyRef.current;
        if (bonusG > 0 || bonusE > 0) {
          pendingLootGoldRef.current = 0;
          pendingLootEnergyRef.current = 0;
          const nextG = 30 + bonusG;
          const nextE = bonusE;
          setLocalGold(nextG);
          setLocalEnergy(nextE);
          await updateDormRoomFields(room.code, nearBedRoomIdx, {
            gold: nextG,
            energy: nextE,
          });
        }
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

  const activeEventId = getActiveEventId(gameState, nowTick);

  const spendResources = async (
    baseGoldCost: number,
    baseEnergyCost: number,
    roomPatch: Record<string, unknown>,
    extraRootUpdates?: Record<string, unknown>
  ): Promise<boolean> => {
    if (!myRoom || !myRoom.alive) return false;
    const cost = getEffectiveCost(
      baseGoldCost,
      baseEnergyCost,
      activeEventId,
      mySurvivorMods.costDiscount
    );
    if (localGold < cost.goldCost || localEnergy < cost.energyCost) return false;

    const nextG = Math.max(0, Math.floor(localGold - cost.goldCost));
    const nextE = Math.max(0, Math.floor(localEnergy - cost.energyCost));
    setLocalGold(nextG);
    setLocalEnergy(nextE);
    localGoldSpentRef.current += cost.goldCost;

    const rootUpdates: Record<string, unknown> = {
      [`dormRooms/${myRoom.index}/gold`]: nextG,
      [`dormRooms/${myRoom.index}/energy`]: nextE,
      [`survivorStats/${currentUid}/goldSpent`]: localGoldSpentRef.current,
      ...(extraRootUpdates ?? {}),
    };
    Object.entries(roomPatch).forEach(([k, v]) => {
      rootUpdates[`dormRooms/${myRoom.index}/${k}`] = v;
    });

    await pushHostTick(room.code, rootUpdates);
    return true;
  };

  const handleUpgradeBed = async () => {
    if (!myRoom) return;
    const next = BED_LEVELS[myRoom.bedLevel];
    if (!next) return;
    if (next.reqDoorLevel && myRoom.doorLevel < next.reqDoorLevel) return;

    const nextBedHp = getBedMaxHp(next.level, mySurvivorMods);
    const ok = await spendResources(
      next.goldCost,
      next.energyCost,
      { bedLevel: next.level, bedMaxHp: nextBedHp, bedHp: nextBedHp },
      { [`survivorStats/${currentUid}/maxBedLevel`]: next.level }
    );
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
    const nextDoorHp = getDoorMaxHp(next.level, mySurvivorMods);
    const ok = await spendResources(
      next.goldCost,
      next.energyCost,
      {
        doorLevel: next.level,
        doorMaxHp: nextDoorHp,
        doorHp: nextDoorHp,
        doorBroken: false,
        doorBrokenAt: 0,
      },
      { [`survivorStats/${currentUid}/maxDoorLevel`]: next.level }
    );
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
      const restoredHp = Math.round(
        myRoom.doorMaxHp * Math.min(0.8, 0.4 * mySurvivorMods.repairMult)
      );
      playDormLockBedSound();
      const pos = tileToWorldCenter(DORM_ROOMS[myRoom.index].doorTile);
      spawnBurst(pos.x, pos.y, '#34D399', 12);
      spawnFloatText(pos.x, pos.y - 20, 'Дверь восстановлена', '#6EE7B7');

      await updateDormRoomFields(room.code, myRoom.index, {
        doorBroken: false,
        doorBrokenAt: 0,
        doorHp: restoredHp,
        lastRepairAt: now,
      });
      return;
    }

    if (myRoom.doorHp >= myRoom.doorMaxHp) return;
    const heal = Math.round(
      myRoom.doorMaxHp * 0.36 * mySurvivorMods.repairMult
    );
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

  // Активная способность выжившего «Перегрузка» (+45% скорострельности на 5с)
  const handleOvercharge = async () => {
    if (!myRoom || !myRoom.alive) return;
    const now = getServerNow();
    const cdMs = Math.round(OVERCHARGE_COOLDOWN_MS * mySurvivorMods.overchargeCdMult);
    if (now - (myRoom.lastOverchargeAt ?? 0) < cdMs) return;
    if (localEnergy < OVERCHARGE_COST_ENERGY) return;

    const nextE = Math.max(0, Math.floor(localEnergy - OVERCHARGE_COST_ENERGY));
    setLocalEnergy(nextE);
    const durMs = OVERCHARGE_DURATION_MS + mySurvivorMods.overchargeDurBonusMs;
    playDormEmpSound();

    const def = DORM_ROOMS[myRoom.index];
    const cx = (def.innerX + def.innerW / 2) * TILE_SIZE;
    const cy = (def.innerY + def.innerH / 2) * TILE_SIZE;
    specialRingsRef.current.push({
      x: cx,
      y: cy,
      color: '#FACC15',
      radiusMax: 120,
      progress: 0,
    });
    spawnFloatText(cx, cy - 16, 'ПЕРЕГРУЗКА!', '#FEF08A');

    await updateDormRoomFields(room.code, myRoom.index, {
      energy: nextE,
      overchargeUntil: now + durMs,
      lastOverchargeAt: now,
    });
  };

  // Активная способность выжившего «Вспышка» (отброс на 1.5 тайла + стан 2с)
  const handleFlash = async () => {
    if (!myRoom || !myRoom.alive) return;
    const now = getServerNow();
    const cdMs = Math.round(FLASH_COOLDOWN_MS * mySurvivorMods.flashCdMult);
    if (now - (myRoom.lastFlashAt ?? 0) < cdMs) return;
    if (localEnergy < FLASH_COST_ENERGY) return;

    const nextE = Math.max(0, Math.floor(localEnergy - FLASH_COST_ENERGY));
    setLocalEnergy(nextE);
    playDormEmpSound();

    const def = DORM_ROOMS[myRoom.index];
    const dc = tileToWorldCenter(def.doorTile);
    specialRingsRef.current.push({
      x: dc.x,
      y: dc.y,
      color: '#FEF08A',
      radiusMax: 165,
      progress: 0,
    });

    await updateDormRoomFields(room.code, myRoom.index, {
      energy: nextE,
      lastFlashAt: now,
      flashRequestedAt: now,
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
    const maxHp = getBuildingMaxHp(type, 1, mySurvivorMods);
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

    const nextMaxHp = getBuildingMaxHp(cur.type, next.level, mySurvivorMods);
    const ok = await spendResources(next.goldCost, next.energyCost, {
      [`tiles/${k}/level`]: next.level,
      [`tiles/${k}/hp`]: nextMaxHp,
      [`tiles/${k}/maxHp`]: nextMaxHp,
    });
    if (ok) {
      playDormBuildSound();
      const pos = tileToWorldCenter({ col, row });
      spawnBurst(pos.x, pos.y, '#34D399', 9);
      spawnFloatText(pos.x, pos.y - 14, `У${next.level}`, '#6EE7B7');
    }
  };

  const handleSellTile = async (col: number, row: number) => {
    if (!myRoom) return;
    const k = tileKey(col, row);
    const cur = myRoom.tiles?.[k];
    if (!cur) return;

    const meta = getBuildingMeta(cur.type);
    const curStat = meta.levels[Math.min(meta.levels.length - 1, cur.level - 1)];
    const refundMult = Math.min(0.95, 0.5 + mySurvivorMods.sellRefundBonus);
    const refundG = Math.round((curStat?.goldCost ?? 0) * refundMult);
    const refundE = Math.round((curStat?.energyCost ?? 0) * refundMult);

    const nextG = Math.floor(localGold + refundG);
    const nextE = Math.floor(localEnergy + refundE);
    setLocalGold(nextG);
    setLocalEnergy(nextE);

    playDormRepairSound();
    const pos = tileToWorldCenter({ col, row });
    spawnFloatText(
      pos.x,
      pos.y - 14,
      refundG > 0 ? `+${refundG} зол.` : `+${refundE} эн.`,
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
      gameState.ghost,
      hunterMods
    );
    const specialCdMs = getGhostEffectiveCooldownMs(
      arch.specialCooldownMs,
      gameState.ghost,
      hunterMods
    );
    const dashCdMs = getGhostEffectiveCooldownMs(
      GHOST_DASH_COOLDOWN_MS,
      gameState.ghost,
      hunterMods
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

  const handlePickPerk = async (perkId: string) => {
    playDormBuildSound();
    if (isHunter) {
      await chooseHunterPerk(room.code, perkId);
    } else {
      await chooseSurvivorPerk(room.code, currentUid, perkId);
    }
  };

  const handleSpectatorSelect = (target: string) => {
    setSpectateTarget(target);
    spectateAutoFollowRef.current = true;
  };

  const handleSpectatorAction = async (action: SpectatorActionType) => {
    if (!gameState || !myActor || myActor.state !== 'dead') return;
    const now = getServerNow();
    if (now - (myActor.lastSpectatorActionAt ?? 0) < SPECTATOR_ACTION_COOLDOWN_MS) {
      return;
    }

    const targetActor = livingSurvivors.find((a) => a.uid === spectateTarget);
    if (action === 'support_door' && (!targetActor || targetActor.roomIndex === null)) {
      return;
    }

    playDormRepairSound();
    await pushSpectatorRequest(room.code, {
      uid: currentUid,
      action,
      targetRoomIndex:
        action === 'support_door' && targetActor ? targetActor.roomIndex : null,
      requestedAt: now,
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
  const activeEventMeta = activeEventId ? getDormEventMeta(activeEventId) : null;
  const prepLeftMs = Math.max(0, gameState.prepEndsAt - nowTick);
  const nightLeftMs = Math.max(0, gameState.endsAt - nowTick);

  const repairBlocked = myRoom
    ? nowTick < (myRoom.repairBlockedUntil ?? 0)
    : false;
  const repairCdLeft = myRoom
    ? Math.max(0, REPAIR_COOLDOWN_MS - (nowTick - myRoom.lastRepairAt))
    : 0;
  const overchargeCdMs = Math.round(
    OVERCHARGE_COOLDOWN_MS * mySurvivorMods.overchargeCdMult
  );
  const overchargeCdLeft = myRoom
    ? Math.max(0, overchargeCdMs - (nowTick - (myRoom.lastOverchargeAt ?? 0)))
    : 0;
  const flashCdMs = Math.round(FLASH_COOLDOWN_MS * mySurvivorMods.flashCdMult);
  const flashCdLeft = myRoom
    ? Math.max(0, flashCdMs - (nowTick - (myRoom.lastFlashAt ?? 0)))
    : 0;
  const spectatorCdLeft = myActor
    ? Math.max(
        0,
        SPECTATOR_ACTION_COOLDOWN_MS -
          (nowTick - (myActor.lastSpectatorActionAt ?? 0))
      )
    : 0;

  const effRageCdMs = getGhostEffectiveCooldownMs(
    GHOST_RAGE_COOLDOWN_MS,
    gameState.ghost,
    hunterMods
  );
  const effSpecialCdMs = getGhostEffectiveCooldownMs(
    activeMonsterArch.specialCooldownMs,
    gameState.ghost,
    hunterMods
  );
  const effDashCdMs = getGhostEffectiveCooldownMs(
    GHOST_DASH_COOLDOWN_MS,
    gameState.ghost,
    hunterMods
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

  const pendingPerks = isHunter
    ? gameState.ghost.pendingPerkChoices
    : myActor?.pendingPerkChoices;
  const pendingPerkWave = isHunter
    ? (gameState.ghost.pendingPerkWave ?? 1)
    : (myActor?.pendingPerkWave ?? 1);
  const pendingPerkDeadline = isHunter
    ? (gameState.ghost.pendingPerkDeadlineAt ?? 0)
    : (myActor?.pendingPerkDeadlineAt ?? 0);

  const myOwnedPerks = isHunter ? gameState.ghost.perkIds : myActor?.perkIds;

  const formatCostShort = (baseG: number, baseE: number): string => {
    const c = getEffectiveCost(
      baseG,
      baseE,
      activeEventId,
      mySurvivorMods.costDiscount
    );
    const parts: string[] = [];
    if (c.goldCost > 0) parts.push(`${c.goldCost} зол.`);
    if (c.energyCost > 0) parts.push(`${c.energyCost} эн.`);
    return parts.join(' · ');
  };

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
                      className="mb-1 h-2.5 w-2.5 rounded-full"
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
                activeEventId,
                hunterMods,
                nowTick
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
        <SpectatorControlBar
          livingSurvivors={livingSurvivors}
          spectateTarget={spectateTarget}
          cooldownLeftMs={spectatorCdLeft}
          onSelectTarget={handleSpectatorSelect}
          onAction={(act) => void handleSpectatorAction(act)}
        />
      );
    }

    if (myActor?.state === 'running') {
      const hoveredRoom =
        nearBedRoomIdx !== null
          ? gameState.dormRooms?.[String(nearBedRoomIdx)]
          : null;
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
                  : 'В коридорах спрятаны ящики снабжения'}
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
      const effCost = next
        ? getEffectiveCost(
            next.goldCost,
            next.energyCost,
            activeEventId,
            mySurvivorMods.costDiscount
          )
        : null;
      const canBuy =
        Boolean(next && effCost) &&
        !doorLocked &&
        localGold >= effCost!.goldCost &&
        localEnergy >= effCost!.energyCost;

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
                  : formatCostShort(next.goldCost, next.energyCost)}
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
      const effCost = next
        ? getEffectiveCost(
            next.goldCost,
            next.energyCost,
            activeEventId,
            mySurvivorMods.costDiscount
          )
        : null;
      const canBuy =
        Boolean(next && effCost) &&
        !blockedByGhost &&
        localGold >= effCost!.goldCost &&
        localEnergy >= effCost!.energyCost;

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
                        next ? ` -> ${getDoorMaxHp(next.level, mySurvivorMods)}` : ''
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
                {formatCostShort(next.goldCost, next.energyCost)}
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
                const effCost = getEffectiveCost(
                  lv1.goldCost,
                  lv1.energyCost,
                  activeEventId,
                  mySurvivorMods.costDiscount
                );
                const builtCount = countBuildingInRoom(myRoom, meta.type);
                const maxed = builtCount >= meta.maxPerRoom;
                const affordable =
                  !maxed &&
                  localGold >= effCost.goldCost &&
                  localEnergy >= effCost.energyCost;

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
                          {effCost.goldCost > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-amber-300">
                              <Coins className="h-2.5 w-2.5" />
                              {effCost.goldCost}
                            </span>
                          )}
                          {effCost.energyCost > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-cyan-300">
                              <Zap className="h-2.5 w-2.5" />
                              {effCost.energyCost}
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
      const effCost = next
        ? getEffectiveCost(
            next.goldCost,
            next.energyCost,
            activeEventId,
            mySurvivorMods.costDiscount
          )
        : null;
      const canBuy =
        Boolean(next && effCost) &&
        localGold >= effCost!.goldCost &&
        localEnergy >= effCost!.energyCost;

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
              title={`Продать (${Math.round(Math.min(0.95, 0.5 + mySurvivorMods.sellRefundBonus) * 100)}%)`}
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
                {formatCostShort(next.goldCost, next.energyCost)}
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
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => setSelection({ kind: 'bed', roomIndex: myRoom.index })}
          className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-white/12 bg-[#0B0E14]/85 py-2 px-1 text-[10px] font-bold text-amber-200 transition hover:border-amber-400/50 cursor-pointer"
        >
          <BedDouble className="h-4 w-4 text-amber-400" />
          <span className="truncate w-full text-center">Кров. У{myRoom.bedLevel}</span>
        </button>

        <button
          type="button"
          onClick={() => setSelection({ kind: 'door', roomIndex: myRoom.index })}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 px-1 text-[10px] font-bold transition cursor-pointer ${
            myRoom.doorBroken
              ? 'border-rose-500/60 bg-rose-500/25 text-rose-200'
              : 'border-white/12 bg-[#0B0E14]/85 text-cyan-200 hover:border-cyan-400/50'
          }`}
        >
          <DoorClosed className="h-4 w-4" />
          <span className="truncate w-full text-center">
            {myRoom.doorBroken ? 'Сломана' : `Дверь У${myRoom.doorLevel}`}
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
          className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 py-2 px-1 text-[10px] font-bold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-40 cursor-pointer"
        >
          <Wrench className="h-4 w-4 text-emerald-400" />
          <span>
            {repairBlocked
              ? 'Блок'
              : repairCdLeft > 0
                ? `${Math.ceil(repairCdLeft / 1000)}с`
                : 'Ремонт'}
          </span>
        </button>

        <button
          type="button"
          disabled={overchargeCdLeft > 0 || localEnergy < OVERCHARGE_COST_ENERGY}
          onClick={() => void handleOvercharge()}
          title={`Перегрузка (+45% темп, ${OVERCHARGE_COST_ENERGY} эн.)`}
          className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-400/45 bg-amber-500/18 py-2 px-1 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/28 disabled:opacity-40 cursor-pointer"
        >
          <Zap className="h-4 w-4 text-amber-300" />
          <span className="truncate w-full text-center">
            {overchargeCdLeft > 0
              ? `${Math.ceil(overchargeCdLeft / 1000)}с`
              : `Форс. ${OVERCHARGE_COST_ENERGY}`}
          </span>
        </button>

        <button
          type="button"
          disabled={flashCdLeft > 0 || localEnergy < FLASH_COST_ENERGY}
          onClick={() => void handleFlash()}
          title={`Вспышка (отброс + стан 2с, ${FLASH_COST_ENERGY} эн.)`}
          className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-yellow-300/45 bg-yellow-400/18 py-2 px-1 text-[10px] font-bold text-yellow-100 transition hover:bg-yellow-400/28 disabled:opacity-40 cursor-pointer"
        >
          <Sparkles className="h-4 w-4 text-yellow-200" />
          <span className="truncate w-full text-center">
            {flashCdLeft > 0
              ? `${Math.ceil(flashCdLeft / 1000)}с`
              : `Всп. ${FLASH_COST_ENERGY}`}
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
                activeEventMeta
                  ? `${activeEventMeta.borderClass} ${activeEventMeta.bgClass} ${activeEventMeta.textClass}`
                  : gameState.phase === 'prep'
                    ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-[#131824] text-white'
              }`}
            >
              {activeEventId ? (
                <EventIcon eventId={activeEventId} className="h-3.5 w-3.5" />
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
                <div className="h-2 w-12 overflow-hidden rounded-full bg-black/50 sm:w-20">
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

      {/* ==================== ЭКРАН ИТОГОВ С MVP ==================== */}
      {gameState.phase === 'finished' ? (
        <DormResultsScreen
          gameState={gameState}
          players={players}
          currentUid={currentUid}
          isHost={isHost}
          hostActionBusy={hostActionBusy}
          onRestart={() => void handleHostRestart()}
          onReturnToLobby={() => void onReturnToLobby()}
        />
      ) : (
        /* ==================== ИГРОВОЙ МИР ==================== */
        <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-1.5 px-3 py-2 overflow-hidden">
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
                      +{getRoomGoldPerSec(myRoom, activeEventId, mySurvivorMods)}/с
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <Zap className="h-4 w-4 text-cyan-400" />
                    <span className="font-mono text-sm sm:text-base font-black text-cyan-200">
                      {Math.floor(localEnergy)}
                    </span>
                    {getRoomEnergyPerSec(myRoom, activeEventId, mySurvivorMods) > 0 && (
                      <span className="text-[11px] font-bold text-cyan-400/80">
                        +{getRoomEnergyPerSec(myRoom, activeEventId, mySurvivorMods)}/с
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

          {/* Полоса уже выбранных перков */}
          {myOwnedPerks && myOwnedPerks.length > 0 && (
            <div className="shrink-0">
              <OwnedPerksStrip perkIds={myOwnedPerks} />
            </div>
          )}

          {/* Контейнер карты на 100% оставшейся высоты */}
          <div
            ref={containerRef}
            className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-white/12 bg-[#0B0E18] shadow-2xl"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
            />

            {/* Баннер активного события (любого из 10) */}
            {activeEventMeta && activeEventId && (
              <div
                className={`pointer-events-none absolute left-1/2 top-2.5 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-black tracking-wide shadow-lg max-w-[92%] ${activeEventMeta.borderClass} ${activeEventMeta.bgClass} ${activeEventMeta.textClass}`}
              >
                <EventIcon eventId={activeEventId} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {activeEventMeta.title} · {activeEventMeta.shortDesc}
                </span>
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

      {/* Рогалик-окно выбора 1 из 3 перков */}
      {gameState.phase === 'playing' &&
        pendingPerks &&
        pendingPerks.length > 0 && (
          <PerkSelectionModal
            choiceIds={pendingPerks}
            wave={pendingPerkWave}
            deadlineAt={pendingPerkDeadline}
            nowMs={nowTick}
            isHunter={isHunter}
            onSelect={(id) => void handlePickPerk(id)}
          />
        )}
    </div>
  );
}