import { getAvatarMeta } from '../../components/Avatars';
import { getDormAsset } from './assets';
import { TESLA_LEVELS, TURRET_LEVELS, getRoomTurretRange } from './catalog';
import { getActiveEventId, getDormEventMeta } from './events';
import {
  DORM_ROOMS,
  GHOST_SPAWN_TILE,
  MAP_GRID,
  PLAYER_SPAWN_CENTER,
  TILE_CORRIDOR,
  TILE_GHOST_ZONE,
  TILE_ROOM,
  TILE_WALL,
  tileToWorldCenter,
} from './map';
import { PERK_RARITY_META } from './perks';
import {
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  tileKey,
  type BuildingType,
  type ComputedSurvivorModifiers,
  type DormEventId,
  type DormRoomDef,
  type DormRoomState,
  type GhostState,
  type HauntedDormState,
  type LootboxState,
  type PlacedBuilding,
  type SurvivorActor,
  type WorldPos,
} from './types';

export interface CameraView {
  x: number;
  y: number;
  zoom: number;
}

export interface LocalProjectile {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  color: string;
  glow: string;
  radius: number;
  progress: number;
}

export interface LightningBoltFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LocalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LocalFloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface SpecialRingFx {
  x: number;
  y: number;
  color: string;
  radiusMax?: number;
  progress: number;
}

export interface JoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
}

export type DormSelection =
  | { kind: 'bed'; roomIndex: number }
  | { kind: 'door'; roomIndex: number }
  | { kind: 'tile'; roomIndex: number; col: number; row: number };

export interface DormRenderFrame {
  ctx: CanvasRenderingContext2D;
  viewW: number;
  viewH: number;
  cam: CameraView;
  state: HauntedDormState;
  currentUid: string;
  myRoomIndex: number | null;
  myRunnerRoomIdx: number | null;
  mySurvivorMods?: ComputedSurvivorModifiers;
  selection: DormSelection | null;
  interpSurvivors: Record<string, WorldPos>;
  interpGhost: WorldPos;
  ghostTrail: readonly WorldPos[];
  doorShakes: Record<number, number>;
  turretRecoils: Record<string, number>;
  projectiles: readonly LocalProjectile[];
  lightningBolts: readonly LightningBoltFx[];
  particles: readonly LocalParticle[];
  floatingTexts: readonly LocalFloatingText[];
  specialRings: readonly SpecialRingFx[];
  joystick: JoystickVisual;
  nowMs: number;
  timeSec: number;
}

const INK = '#121623';

const CORRIDOR_TORCHES: readonly { col: number; row: number }[] = [
  { col: 11, row: 7 },
  { col: 18, row: 7 },
  { col: 11, row: 16 },
  { col: 18, row: 16 },
  { col: 11, row: 24 },
  { col: 18, row: 24 },
  { col: 12, row: 4 },
  { col: 17, row: 4 },
];

interface BakedTileCache {
  corridorA: HTMLCanvasElement;
  corridorB: HTMLCanvasElement;
  roomWood: HTMLCanvasElement;
  roomBroken: HTMLCanvasElement;
  wallTop: HTMLCanvasElement;
  wallFront: HTMLCanvasElement;
}

let tileCache: BakedTileCache | null = null;
let darknessCanvas: HTMLCanvasElement | null = null;
let darknessCtx: CanvasRenderingContext2D | null = null;

function makeOffscreenTile(
  draw: (ctx: CanvasRenderingContext2D, s: number) => void
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, TILE_SIZE);
  return c;
}

function getBakedTiles(): BakedTileCache | null {
  if (typeof document === 'undefined') return null;
  if (tileCache) return tileCache;

  const drawStone = (
    ctx: CanvasRenderingContext2D,
    s: number,
    base: string,
    shade: string
  ) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(1, 1, s - 2, 2);
    ctx.fillRect(1, 1, 2, s - 2);
    ctx.fillStyle = shade;
    ctx.fillRect(1, s - 3, s - 2, 2);
    ctx.fillRect(s - 3, 1, 2, s - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(8, 12, 5, 2);
    ctx.fillRect(27, 29, 6, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(21, 10, 3, 3);
    ctx.fillRect(10, 31, 4, 2);
    ctx.fillRect(32, 16, 2, 4);
  };

  const drawWood = (
    ctx: CanvasRenderingContext2D,
    s: number,
    c1: string,
    c2: string,
    grain: string
  ) => {
    const plankH = s / 3;
    for (let i = 0; i < 3; i += 1) {
      const y = i * plankH;
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(0, y, s, plankH);
      ctx.fillStyle = 'rgba(255,235,210,0.045)';
      ctx.fillRect(0, y + 0.5, s, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(0, y + plankH - 1, s, 1);
      ctx.fillStyle = grain;
      ctx.fillRect(4 + i * 7, y + 4, 15, 1.4);
      ctx.fillRect(23 - i * 4, y + 9, 13, 1.2);
      const seamX = (i * 17 + 11) % (s - 6);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(seamX, y, 1.5, plankH);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(seamX - 3, y + 3, 1.5, 1.5);
      ctx.fillRect(seamX + 3, y + plankH - 4, 1.5, 1.5);
    }
  };

  tileCache = {
    corridorA: makeOffscreenTile((ctx, s) =>
      drawStone(ctx, s, '#252E47', 'rgba(0,0,0,0.22)')
    ),
    corridorB: makeOffscreenTile((ctx, s) =>
      drawStone(ctx, s, '#1F273D', 'rgba(0,0,0,0.26)')
    ),
    roomWood: makeOffscreenTile((ctx, s) =>
      drawWood(ctx, s, '#5F4639', '#533C31', 'rgba(255,225,195,0.085)')
    ),
    roomBroken: makeOffscreenTile((ctx, s) =>
      drawWood(ctx, s, '#28202F', '#201927', 'rgba(255,255,255,0.03)')
    ),
    wallTop: makeOffscreenTile((ctx, s) => {
      ctx.fillStyle = '#141A2B';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(2, 2, s - 4, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(0, s - 2, s, 2);
    }),
    wallFront: makeOffscreenTile((ctx, s) => {
      ctx.fillStyle = '#141A2B';
      ctx.fillRect(0, 0, s, s - 16);
      ctx.fillStyle = '#2B3656';
      ctx.fillRect(0, s - 16, s, 16);
      ctx.fillStyle = '#40527F';
      ctx.fillRect(0, s - 17, s, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(1, s - 13, 18, 4);
      ctx.fillRect(23, s - 6, 18, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, s - 8, s, 1.5);
      ctx.fillRect(14, s - 14, 1.5, 6);
      ctx.fillRect(32, s - 7, 1.5, 6);
      ctx.fillRect(0, s - 2, s, 2);
    }),
  };

  return tileCache;
}

function getDarknessLayer(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const w = Math.max(120, Math.round(width * 0.5));
  const h = Math.max(120, Math.round(height * 0.5));
  if (!darknessCanvas) {
    darknessCanvas = document.createElement('canvas');
    darknessCtx = darknessCanvas.getContext('2d');
  }
  if (!darknessCtx) return null;
  if (darknessCanvas.width !== w || darknessCanvas.height !== h) {
    darknessCanvas.width = w;
    darknessCanvas.height = h;
  }
  return { canvas: darknessCanvas, ctx: darknessCtx };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function fillStrokeRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke = INK,
  lineWidth = 2
): void {
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  viewW: number,
  viewH: number,
  cam: CameraView
): WorldPos {
  return {
    x: (screenX - viewW / 2) / cam.zoom + cam.x,
    y: (screenY - viewH / 2) / cam.zoom + cam.y,
  };
}

function drawMiniHpBar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  width: number,
  hp: number,
  maxHp: number
): void {
  if (maxHp <= 0) return;
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  const bx = cx - width / 2;
  fillStrokeRounded(ctx, bx, y, width, 5.5, 2.5, '#0F172A', INK, 1.1);
  ctx.fillStyle =
    ratio > 0.55 ? '#34D399' : ratio > 0.25 ? '#FBBF24' : '#F43F5E';
  roundedRectPath(ctx, bx + 1, y + 1, Math.max(0, (width - 2) * ratio), 3.5, 1.5);
  ctx.fill();
}

function drawMapBase(
  ctx: CanvasRenderingContext2D,
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  timeSec: number,
  activeEvent: DormEventId | null
): void {
  const customCorridor = getDormAsset('floor_corridor');
  const customWall = getDormAsset('wall');
  const baked = getBakedTiles();

  ctx.fillStyle = '#0B0E18';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  for (let r = minRow; r <= maxRow; r += 1) {
    for (let c = minCol; c <= maxCol; c += 1) {
      const t = MAP_GRID[r * GRID_COLS + c];
      const wx = c * TILE_SIZE;
      const wy = r * TILE_SIZE;

      if (t === TILE_WALL) {
        if (customWall) {
          ctx.drawImage(customWall, wx, wy, TILE_SIZE, TILE_SIZE);
        } else {
          const hasFloorBelow =
            r + 1 < GRID_ROWS &&
            MAP_GRID[(r + 1) * GRID_COLS + c] !== TILE_WALL;
          if (baked) {
            ctx.drawImage(
              hasFloorBelow ? baked.wallFront : baked.wallTop,
              wx,
              wy
            );
          } else {
            ctx.fillStyle = '#181E31';
            ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
          }
        }
        continue;
      }

      if (t === TILE_CORRIDOR) {
        if (customCorridor) {
          ctx.drawImage(customCorridor, wx, wy, TILE_SIZE, TILE_SIZE);
        } else if (baked) {
          const checker = ((c + r) & 1) === 0;
          ctx.drawImage(checker ? baked.corridorA : baked.corridorB, wx, wy);
        } else {
          ctx.fillStyle = ((c + r) & 1) === 0 ? '#232B42' : '#1E253A';
          ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
        }

        // Мягкая тень от верхней стены на пол коридора
        if (r > 0 && MAP_GRID[(r - 1) * GRID_COLS + c] === TILE_WALL) {
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(wx, wy, TILE_SIZE, 8);
        }
        continue;
      }

      if (t === TILE_GHOST_ZONE) {
        const checker = ((c + r) & 1) === 0;
        ctx.fillStyle = checker ? '#361426' : '#2C1020';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = 'rgba(244,63,94,0.1)';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx + 0.5, wy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        continue;
      }

      if (t === TILE_ROOM) {
        ctx.fillStyle = '#4A3630';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  // Ковровая дорожка в центральном вертикальном коридоре
  ctx.save();
  fillStrokeRounded(
    ctx,
    14 * TILE_SIZE + 14,
    5 * TILE_SIZE + 12,
    TILE_SIZE * 2 - 28,
    21 * TILE_SIZE,
    12,
    'rgba(109, 40, 217, 0.22)',
    'rgba(251, 191, 36, 0.26)',
    1.5
  );
  ctx.restore();

  // Стартовый холл
  const spawnCenter = tileToWorldCenter(PLAYER_SPAWN_CENTER);
  ctx.save();
  ctx.fillStyle = 'rgba(139, 92, 246, 0.2)';
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.44)';
  ctx.lineWidth = 2;
  roundedRectPath(ctx, spawnCenter.x - 42, spawnCenter.y - 22, 126, 86, 14);
  ctx.fill();
  ctx.stroke();
  ctx.font = '800 10px Rubik, Inter, sans-serif';
  ctx.fillStyle = 'rgba(233, 213, 255, 0.8)';
  ctx.textAlign = 'center';
  ctx.fillText('ХОЛЛ', spawnCenter.x + 21, spawnCenter.y + 24);
  ctx.restore();

  // Живые настенные факелы с мерцанием
  const isStorm = activeEvent === 'magnetic_storm' || activeEvent === 'thunderstorm';
  for (let i = 0; i < CORRIDOR_TORCHES.length; i += 1) {
    const t = CORRIDOR_TORCHES[i];
    if (
      t.col < minCol - 2 ||
      t.col > maxCol + 2 ||
      t.row < minRow - 2 ||
      t.row > maxRow + 2
    ) {
      continue;
    }
    const tx = (t.col + 0.5) * TILE_SIZE;
    const ty = (t.row + 0.78) * TILE_SIZE;
    const flick = 0.86 + Math.sin(timeSec * 10 + i * 2.1) * 0.14;

    const glow = ctx.createRadialGradient(
      tx,
      ty + 6,
      2,
      tx,
      ty + 6,
      54 * flick
    );
    if (isStorm) {
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
      glow.addColorStop(0.55, 'rgba(14, 165, 233, 0.14)');
      glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
    } else {
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
      glow.addColorStop(0.55, 'rgba(249, 115, 22, 0.14)');
      glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tx, ty + 6, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.fillRect(tx - 2.5, ty - 2, 5, 8);
    ctx.strokeRect(tx - 2.5, ty - 2, 5, 8);

    ctx.fillStyle = isStorm ? '#0EA5E9' : '#F97316';
    ctx.beginPath();
    ctx.moveTo(tx - 4.5, ty - 2);
    ctx.quadraticCurveTo(tx, ty - 11 * flick, tx + 4.5, ty - 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isStorm ? '#E0F2FE' : '#FEF08A';
    ctx.beginPath();
    ctx.arc(tx, ty - 4.2, 2.2 * flick, 0, Math.PI * 2);
    ctx.fill();
  }

  // Магический алтарь Охотника наверху
  const altar = tileToWorldCenter(GHOST_SPAWN_TILE);
  const pulse = 0.88 + Math.sin(timeSec * 3.5) * 0.12;
  const grad = ctx.createRadialGradient(
    altar.x + 22,
    altar.y,
    6,
    altar.x + 22,
    altar.y,
    60 * pulse
  );
  grad.addColorStop(0, 'rgba(244, 63, 94, 0.65)');
  grad.addColorStop(0.55, 'rgba(168, 85, 247, 0.28)');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(altar.x + 22, altar.y, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(altar.x + 22, altar.y);
  ctx.rotate(timeSec * 0.7);
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.78)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-timeSec * 1.4);
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawRoomInterior(
  ctx: CanvasRenderingContext2D,
  def: DormRoomDef,
  room: DormRoomState,
  isMine: boolean,
  isMyRunnerInside: boolean,
  selection: DormSelection | null,
  ghostPos: WorldPos,
  turretRecoils: Record<string, number>,
  nowMs: number,
  timeSec: number,
  activeEvent: DormEventId | null
): void {
  const ix = def.innerX * TILE_SIZE;
  const iy = def.innerY * TILE_SIZE;
  const iw = def.innerW * TILE_SIZE;
  const ih = def.innerH * TILE_SIZE;

  const isEliminated = room.locked && !room.alive;
  const isBreached = room.locked && room.doorBroken && room.alive;
  const isEmpd = nowMs < room.empUntil;
  const isFrosted = nowMs < (room.frostSlowUntil ?? 0);
  const isOvercharged = nowMs < (room.overchargeUntil ?? 0);
  const isRegenSurge = activeEvent === 'regen_surge' && room.alive && room.locked;

  const customRoomFloor = getDormAsset('floor_room');
  const baked = getBakedTiles();

  // Чистый деревянный пол комнаты (без перекрывающего коврика поверх слотов)
  for (let r = def.innerY; r < def.innerY + def.innerH; r += 1) {
    for (let c = def.innerX; c < def.innerX + def.innerW; c += 1) {
      const wx = c * TILE_SIZE;
      const wy = r * TILE_SIZE;
      if (customRoomFloor && !isEliminated) {
        ctx.drawImage(customRoomFloor, wx, wy, TILE_SIZE, TILE_SIZE);
      } else if (baked) {
        ctx.drawImage(
          isEliminated ? baked.roomBroken : baked.roomWood,
          wx,
          wy
        );
      } else {
        ctx.fillStyle = isEliminated ? '#221B29' : '#563F35';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  // Лёгкая внутренняя тень от верхней и боковых стен для глубины
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(ix, iy, iw, 6);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(ix, iy, 4, ih);
  ctx.fillRect(ix + iw - 4, iy, 4, ih);

  // Мягкое освещение комнаты (тревожный свет при проломе, иней от Лича, мягкий свет лампы)
  if (room.locked && room.alive) {
    const rad = Math.max(iw, ih) * 0.72;
    const lg = ctx.createRadialGradient(
      ix + iw / 2,
      iy + ih / 2,
      8,
      ix + iw / 2,
      iy + ih / 2,
      rad
    );
    if (isBreached) {
      const alarm = 0.16 + Math.sin(timeSec * 8) * 0.07;
      lg.addColorStop(0, `rgba(244, 63, 94, ${alarm})`);
      lg.addColorStop(1, 'rgba(244, 63, 94, 0)');
    } else if (isFrosted) {
      lg.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
      lg.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
    } else if (isRegenSurge) {
      lg.addColorStop(0, 'rgba(52, 211, 153, 0.18)');
      lg.addColorStop(1, 'rgba(52, 211, 153, 0)');
    } else {
      lg.addColorStop(
        0,
        isMine ? 'rgba(254, 240, 138, 0.15)' : 'rgba(254, 240, 138, 0.09)'
      );
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    }
    ctx.fillStyle = lg;
    ctx.fillRect(ix, iy, iw, ih);
  }

  // Чёткая рамка комнаты
  ctx.strokeStyle = isBreached
    ? '#F43F5E'
    : isMine
      ? '#8B5CF6'
      : isMyRunnerInside && !room.locked
        ? '#34D399'
        : isEliminated
          ? '#4C1D2F'
          : '#374569';
  ctx.lineWidth = isMine || isBreached ? 3 : 2;
  ctx.strokeRect(ix + 1, iy + 1, iw - 2, ih - 2);

  // Слоты-клетки и постройки
  const tiles = room.tiles ?? {};
  for (const tile of def.buildableTiles) {
    const k = tileKey(tile.col, tile.row);
    const building = tiles[k] ?? null;
    const tx = tile.col * TILE_SIZE;
    const ty = tile.row * TILE_SIZE;
    const isSelected =
      selection?.kind === 'tile' &&
      selection.roomIndex === def.index &&
      selection.col === tile.col &&
      selection.row === tile.row;

    if (!building || building.hp <= 0) {
      if (isMine && room.alive) {
        fillStrokeRounded(
          ctx,
          tx + 5,
          ty + 5,
          TILE_SIZE - 10,
          TILE_SIZE - 10,
          7,
          isSelected ? 'rgba(253, 224, 71, 0.24)' : 'rgba(15, 23, 42, 0.28)',
          isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.2)',
          isSelected ? 2 : 1
        );
        ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.26)';
        ctx.lineWidth = 1.6;
        const cx = tx + TILE_SIZE / 2;
        const cy = ty + TILE_SIZE / 2;
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, cy);
        ctx.lineTo(cx + 4.5, cy);
        ctx.moveTo(cx, cy - 4.5);
        ctx.lineTo(cx, cy + 4.5);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
      }
      continue;
    }

    drawPlacedBuilding(
      ctx,
      tx + TILE_SIZE / 2,
      ty + TILE_SIZE / 2,
      building,
      isSelected,
      room.alive,
      isEmpd,
      isFrosted,
      isOvercharged,
      activeEvent === 'magnetic_storm',
      ghostPos,
      turretRecoils[`${def.index}_${k}`] ?? 0,
      timeSec
    );
  }

  // Кровать
  const bedCenter = tileToWorldCenter(def.bedTile);
  const bedSelected =
    selection?.kind === 'bed' && selection.roomIndex === def.index;
  drawCartoonBed(ctx, bedCenter.x, bedCenter.y, room, bedSelected, timeSec);

  // Зелёные поднимающиеся искры при «Приливе регенерации»
  if (isRegenSurge) {
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const ph = (timeSec * 0.7 + def.index * 0.19 + i * 0.33) % 1;
      const mx = ix + ((i + 0.5) / 3) * iw + Math.sin(timeSec * 3 + i) * 5;
      const my = iy + ih - ph * ih;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.65;
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(mx - 1, my - 3.5, 2, 7);
      ctx.fillRect(mx - 3.5, my - 1, 7, 2);
    }
    ctx.restore();
  }

  // Плашка размера + стартового бонуса свободной комнаты ИЛИ имя хозяина
  if (!room.locked) {
    const slotsCount = def.buildableTiles.length;
    const tagText = `${def.sizeTag} · ${slotsCount} мест`;
    ctx.font = '800 10px Rubik, Inter, sans-serif';
    const w = ctx.measureText(tagText).width + 14;
    const bx = ix + iw / 2 - w / 2;
    const by = room.starterPerkLabel ? iy + ih / 2 - 18 : iy + ih / 2 - 9;

    const badgeBg =
      def.sizeTag === 'XL'
        ? '#D97706'
        : def.sizeTag === 'L'
          ? '#7C3AED'
          : def.sizeTag === 'M'
            ? '#0284C7'
            : '#334155';

    fillStrokeRounded(ctx, bx, by, w, 18, 9, badgeBg, INK, 1.6);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(tagText, ix + iw / 2, by + 12.5);

    if (room.starterPerkLabel) {
      ctx.font = '800 9.5px Inter, sans-serif';
      const pw = Math.min(iw - 8, ctx.measureText(room.starterPerkLabel).width + 14);
      const px = ix + iw / 2 - pw / 2;
      const py = by + 21;
      fillStrokeRounded(ctx, px, py, pw, 17, 8, '#065F46', '#34D399', 1.4);
      ctx.fillStyle = '#ECFDF5';
      ctx.fillText(room.starterPerkLabel, ix + iw / 2, py + 11.8);
    }
  } else {
    const label = room.ownerName.slice(0, 12);
    ctx.font = '800 10px Inter, sans-serif';
    const tw = Math.min(iw, ctx.measureText(label).width + 14);
    const bx = ix + iw / 2 - tw / 2;
    const by = iy - 16;
    fillStrokeRounded(
      ctx,
      bx,
      by,
      tw,
      15,
      7,
      isBreached
        ? '#BE123C'
        : isMine
          ? '#6D28D9'
          : isEliminated
            ? '#3F1D2E'
            : '#1E293B',
      INK,
      1.4
    );
    ctx.fillStyle = isEliminated ? '#FDA4AF' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(label, ix + iw / 2, by + 10.8);
  }

  // ЭМИ, перегрузка или ледяная рамка
  if ((isEmpd || isFrosted || isOvercharged) && room.alive) {
    ctx.save();
    ctx.strokeStyle = isEmpd
      ? `rgba(56, 189, 248, ${0.55 + Math.sin(timeSec * 16) * 0.3})`
      : isOvercharged
        ? `rgba(250, 204, 21, ${0.55 + Math.sin(timeSec * 14) * 0.3})`
        : 'rgba(125, 211, 252, 0.78)';
    ctx.lineWidth = 3;
    ctx.strokeRect(ix + 2, iy + 2, iw - 4, ih - 4);
    ctx.restore();
  }
}

/**
 * Круг реального радиуса атаки — рисуется ТОЛЬКО при выделении конкретной построенной Турели или Теслы.
 */
function drawSelectedTowerRange(
  ctx: CanvasRenderingContext2D,
  state: HauntedDormState,
  myRoomIndex: number | null,
  selection: DormSelection | null,
  activeEvent: DormEventId | null,
  mySurvivorMods: ComputedSurvivorModifiers | undefined,
  timeSec: number
): void {
  if (!selection || selection.kind !== 'tile') return;
  if (myRoomIndex === null || selection.roomIndex !== myRoomIndex) return;

  const room = state.dormRooms?.[String(selection.roomIndex)];
  if (!room || !room.alive) return;

  const building = room.tiles?.[tileKey(selection.col, selection.row)];
  if (!building || building.hp <= 0) return;
  if (building.type !== 'turret' && building.type !== 'tesla') return;

  const isTesla = building.type === 'tesla';
  const statList = isTesla ? TESLA_LEVELS : TURRET_LEVELS;
  const stat = statList[Math.max(0, Math.min(statList.length - 1, building.level - 1))];
  const radius = getRoomTurretRange(
    stat.range,
    isTesla,
    activeEvent,
    mySurvivorMods
  );
  const center = tileToWorldCenter({ col: selection.col, row: selection.row });

  ctx.save();
  ctx.fillStyle = isTesla
    ? 'rgba(56, 189, 248, 0.12)'
    : 'rgba(250, 204, 21, 0.1)';
  ctx.strokeStyle = isTesla
    ? 'rgba(56, 189, 248, 0.65)'
    : 'rgba(253, 224, 71, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -timeSec * 22;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawLootbox(
  ctx: CanvasRenderingContext2D,
  box: LootboxState,
  nowMs: number,
  timeSec: number
): void {
  const rarityMeta = PERK_RARITY_META[box.rarity];
  const color = box.isJackpot ? '#FDE047' : rarityMeta.hex;

  if (box.opened) {
    const elapsed = nowMs - (box.openedAt ?? 0);
    if (elapsed > 2000 || elapsed < 0) return;
    const alpha = Math.max(0, 1 - elapsed / 2000);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(box.x, box.y, 12 + (elapsed / 2000) * 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(box.x - 10, box.y - 2, 20, 8);
    ctx.restore();
    return;
  }

  const bob = Math.sin(timeSec * 4.5 + box.col) * 2.5;
  const pulse = 0.8 + Math.sin(timeSec * 6 + box.row) * 0.2;

  ctx.save();
  ctx.translate(box.x, box.y + bob);

  // Светящийся ореол редкости под ящиком
  const glow = ctx.createRadialGradient(0, 2, 2, 0, 2, 24 * pulse);
  glow.addColorStop(0, `${color}66`);
  glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 2, 25, 0, Math.PI * 2);
  ctx.fill();

  // Тень
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 12 - bob * 0.5, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Корпус ящика снабжения
  fillStrokeRounded(
    ctx,
    -13,
    -9,
    26,
    20,
    5,
    box.isJackpot ? '#78350F' : '#1E293B',
    color,
    2
  );
  // Крышка
  fillStrokeRounded(
    ctx,
    -14,
    -12,
    28,
    8,
    4,
    box.isJackpot ? '#B45309' : '#334155',
    INK,
    1.5
  );
  // Золотые / цветные ремни и замок
  ctx.fillStyle = color;
  ctx.fillRect(-2.5, -11, 5, 20);
  fillStrokeRounded(ctx, -4, -3.5, 8, 7, 2, '#FEF08A', INK, 1.2);

  // Небольшой ярлык сверху
  if (box.isJackpot) {
    ctx.font = '900 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.strokeText('ДЖЕКПОТ', 0, -17);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('ДЖЕКПОТ', 0, -17);
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -18, 2.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCartoonBed(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  room: DormRoomState,
  isSelected: boolean,
  timeSec: number
): void {
  const customBed = getDormAsset('bed');
  const lv = room.bedLevel;
  const sleeping = room.locked && room.alive;

  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, x - 21, y - 21, 42, 42, 9);
    ctx.stroke();
  }

  ctx.save();
  if (room.locked && !room.alive) {
    ctx.globalAlpha = 0.4;
  }

  if (lv >= 13 && sleeping) {
    const glow = 0.24 + Math.sin(timeSec * 4.5) * 0.08;
    ctx.fillStyle =
      lv >= 15
        ? `rgba(34, 211, 238, ${glow})`
        : `rgba(192, 132, 252, ${glow})`;
    roundedRectPath(ctx, x - 22, y - 22, 44, 44, 11);
    ctx.fill();
  }

  if (customBed) {
    ctx.drawImage(customBed, x - 20, y - 20, 40, 40);
  } else {
    const framePalette = [
      '#78523B',
      '#8B5A3C',
      '#A16207',
      '#0F766E',
      '#1D4ED8',
      '#2563EB',
      '#6D28D9',
      '#9D174D',
      '#BE185D',
      '#B45309',
      '#D97706',
      '#0284C7',
      '#06B6D4',
      '#7E22CE',
      '#4F46E5',
      '#E11D48',
    ];
    const blanketPalette = [
      '#64748B',
      '#3B82F6',
      '#10B981',
      '#14B8A6',
      '#F59E0B',
      '#FB923C',
      '#EC4899',
      '#C084FC',
      '#8B5CF6',
      '#EF4444',
      '#FBBF24',
      '#38BDF8',
      '#67E8F9',
      '#A855F7',
      '#818CF8',
      '#22D3EE',
    ];

    const idx = Math.max(0, Math.min(15, lv - 1));
    const frame = framePalette[idx];
    const blanket = blanketPalette[idx];

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    roundedRectPath(ctx, x - 16, y - 16, 35, 37, 7);
    ctx.fill();

    fillStrokeRounded(ctx, x - 18, y - 19, 36, 38, 7, frame, INK, 2);
    fillStrokeRounded(ctx, x - 14, y - 14, 28, 30, 5, '#F8FAFC', INK, 1.2);
    fillStrokeRounded(ctx, x - 11, y - 13, 22, 10, 4, '#FFFFFF', '#CBD5E1', 1);

    const breathe = sleeping ? Math.sin(timeSec * 3.4 + room.index) * 1.15 : 0;

    fillStrokeRounded(
      ctx,
      x - 14,
      y - 2 - breathe * 0.4,
      28,
      18 + breathe * 0.4,
      5,
      blanket,
      INK,
      1.5
    );
    fillStrokeRounded(
      ctx,
      x - 13,
      y - 3 - breathe * 0.4,
      26,
      4.5,
      2,
      lv >= 11 ? '#FEF08A' : 'rgba(255,255,255,0.88)',
      INK,
      1
    );
    // Угловой декор на кровати высоких тиров
    if (lv >= 8) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.5)';
      ctx.fillRect(x - 10, y + 6, 20, 2);
    }
  }

  if (sleeping) {
    const meta = getAvatarMeta(room.ownerAvatar);
    ctx.fillStyle = '#FDE68A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y - 8, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = meta.accent;
    ctx.beginPath();
    ctx.arc(x, y - 10, 7.3, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x - 2.6, y - 7.5, 1.6, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 2.6, y - 7.5, 1.6, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    const zp = (timeSec * 0.85 + room.index * 0.37) % 1;
    ctx.save();
    ctx.globalAlpha = Math.sin(zp * Math.PI);
    ctx.font = '900 9.5px Rubik, sans-serif';
    ctx.fillStyle = '#BAE6FD';
    ctx.textAlign = 'center';
    ctx.fillText('Z', x + 12 + zp * 6, y - 11 - zp * 13);
    ctx.restore();
  }

  const badgeW = lv >= 10 ? 25 : 22;
  fillStrokeRounded(
    ctx,
    x - badgeW / 2,
    y + 10,
    badgeW,
    11,
    5,
    '#0F172A',
    '#FBBF24',
    1.1
  );
  ctx.font = '800 8px Inter, sans-serif';
  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'center';
  ctx.fillText(`У${lv}`, x, y + 18.2);

  if (sleeping && (room.doorBroken || room.bedHp < room.bedMaxHp)) {
    drawMiniHpBar(ctx, x, y - 26, 36, room.bedHp, room.bedMaxHp);
  }

  ctx.restore();
}

function drawCartoonDoor(
  ctx: CanvasRenderingContext2D,
  def: DormRoomDef,
  room: DormRoomState,
  isSelected: boolean,
  shake: number,
  nowMs: number,
  timeSec: number
): void {
  const customDoor = getDormAsset('door');
  const dc = tileToWorldCenter(def.doorTile);
  const horizontal = def.doorSide === 'north' || def.doorSide === 'south';

  ctx.fillStyle = '#2B2F44';
  ctx.fillRect(
    def.doorTile.col * TILE_SIZE,
    def.doorTile.row * TILE_SIZE,
    TILE_SIZE,
    TILE_SIZE
  );

  if (room.locked && room.doorBroken && room.alive) {
    if (isSelected) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.4;
      roundedRectPath(
        ctx,
        def.doorTile.col * TILE_SIZE + 2,
        def.doorTile.row * TILE_SIZE + 2,
        TILE_SIZE - 4,
        TILE_SIZE - 4,
        6
      );
      ctx.stroke();
    }
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(dc.x - 16, dc.y - 6, 8, 5);
    ctx.strokeRect(dc.x - 16, dc.y - 6, 8, 5);
    ctx.fillRect(dc.x + 8, dc.y + 3, 9, 5);
    ctx.strokeRect(dc.x + 8, dc.y + 3, 9, 5);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(dc.x - 4, dc.y + 9, 6, 4);
    return;
  }

  if (!room.locked || !room.alive) {
    if (!room.locked) {
      ctx.fillStyle = '#925B3A';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      if (horizontal) {
        ctx.fillRect(def.doorTile.col * TILE_SIZE + 4, dc.y - 14, 8, 28);
        ctx.strokeRect(def.doorTile.col * TILE_SIZE + 4, dc.y - 14, 8, 28);
      } else {
        ctx.fillRect(dc.x - 14, def.doorTile.row * TILE_SIZE + 4, 28, 8);
        ctx.strokeRect(dc.x - 14, def.doorTile.row * TILE_SIZE + 4, 28, 8);
      }
    }
    return;
  }

  const jitter = shake > 0 ? Math.sin(timeSec * 65) * shake * 3.5 : 0;
  const cx = dc.x + (horizontal ? jitter : 0);
  const cy = dc.y + (horizontal ? 0 : jitter);
  const w = horizontal ? TILE_SIZE - 4 : 16;
  const h = horizontal ? 16 : TILE_SIZE - 4;
  const repairBlocked = nowMs < (room.repairBlockedUntil ?? 0);

  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.6;
    roundedRectPath(ctx, cx - w / 2 - 4, cy - h / 2 - 4, w + 8, h + 8, 7);
    ctx.stroke();
  }

  if (room.doorLevel >= 13) {
    const pulse = 0.25 + Math.sin(timeSec * 6) * 0.1;
    ctx.save();
    ctx.fillStyle =
      room.doorLevel >= 16
        ? `rgba(250, 204, 21, ${pulse})`
        : room.doorLevel >= 14
          ? `rgba(34, 211, 238, ${pulse})`
          : `rgba(236, 72, 153, ${pulse})`;
    roundedRectPath(ctx, cx - w / 2 - 3, cy - h / 2 - 3, w + 6, h + 6, 6);
    ctx.fill();
    ctx.restore();
  }

  if (nowMs < room.shieldUntil) {
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 2.2;
    roundedRectPath(ctx, cx - w / 2 - 5, cy - h / 2 - 5, w + 10, h + 10, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (repairBlocked) {
    ctx.save();
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2.4;
    roundedRectPath(ctx, cx - w / 2 - 3, cy - h / 2 - 3, w + 6, h + 6, 6);
    ctx.stroke();
    ctx.restore();
  }

  if (customDoor) {
    ctx.save();
    ctx.translate(cx, cy);
    if (!horizontal) ctx.rotate(Math.PI / 2);
    ctx.drawImage(customDoor, -(TILE_SIZE - 4) / 2, -10, TILE_SIZE - 4, 20);
    ctx.restore();
  } else {
    const doorColors = [
      { fill: '#C2855A', trim: '#78350F' },
      { fill: '#B4693E', trim: '#78350F' },
      { fill: '#8C4D27', trim: '#D97706' },
      { fill: '#7C5841', trim: '#CBD5E1' },
      { fill: '#64748B', trim: '#E2E8F0' },
      { fill: '#475569', trim: '#F59E0B' },
      { fill: '#334155', trim: '#38BDF8' },
      { fill: '#CBD5E1', trim: '#475569' },
      { fill: '#F59E0B', trim: '#FEF08A' },
      { fill: '#818CF8', trim: '#E0E7FF' },
      { fill: '#38BDF8', trim: '#E0F2FE' },
      { fill: '#4C1D95', trim: '#C084FC' },
      { fill: '#EC4899', trim: '#FBCFE8' },
      { fill: '#6366F1', trim: '#67E8F9' },
      { fill: '#06B6D4', trim: '#FEF08A' },
      { fill: '#E11D48', trim: '#FEF08A' },
    ];
    const pal = doorColors[Math.max(0, Math.min(15, room.doorLevel - 1))];

    fillStrokeRounded(ctx, cx - w / 2, cy - h / 2, w, h, 4, pal.fill, INK, 2);

    ctx.fillStyle = pal.trim;
    if (horizontal) {
      ctx.fillRect(cx - w / 2 + 5, cy - 2, w - 10, 4);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(cx - w / 2 + 6, cy - 4, 2.5, 8);
      ctx.fillRect(cx + w / 2 - 8.5, cy - 4, 2.5, 8);
    } else {
      ctx.fillRect(cx - 2, cy - h / 2 + 5, 4, h - 10);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(cx - 4, cy - h / 2 + 6, 8, 2.5);
      ctx.fillRect(cx - 4, cy + h / 2 - 8.5, 8, 2.5);
    }
  }

  // Многостадийные трещины повреждений двери
  const hpRatio = room.doorMaxHp > 0 ? room.doorHp / room.doorMaxHp : 1;
  if (hpRatio < 0.78) {
    ctx.strokeStyle = hpRatio < 0.3 ? '#FB7185' : '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 4);
    ctx.lineTo(cx - 1, cy + 1);
    ctx.lineTo(cx + 5, cy - 3);
    if (hpRatio < 0.5) {
      ctx.moveTo(cx - 1, cy + 1);
      ctx.lineTo(cx + 2, cy + 5);
      ctx.lineTo(cx + 8, cy + 3);
    }
    if (hpRatio < 0.25) {
      ctx.moveTo(cx - 10, cy + 3);
      ctx.lineTo(cx - 5, cy - 2);
      ctx.lineTo(cx - 8, cy - 5);
    }
    ctx.stroke();
  }

  drawMiniHpBar(ctx, cx, cy - h / 2 - 10, 40, room.doorHp, room.doorMaxHp);
}

function drawPlacedBuilding(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  building: PlacedBuilding,
  isSelected: boolean,
  roomAlive: boolean,
  isEmpd: boolean,
  isFrosted: boolean,
  isOvercharged: boolean,
  isMagneticStorm: boolean,
  ghostPos: WorldPos,
  recoil: number,
  timeSec: number
): void {
  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.4;
    roundedRectPath(ctx, x - 20, y - 20, 40, 40, 9);
    ctx.stroke();
  }

  ctx.save();
  if (!roomAlive) ctx.globalAlpha = 0.4;

  // Мягкая тень под зданием
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 12.5, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const isWeapon = building.type === 'turret' || building.type === 'tesla';
  if (isWeapon && isOvercharged && !isEmpd) {
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + Math.sin(timeSec * 18) * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 18 + Math.sin(timeSec * 14) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (building.type === 'console' && isMagneticStorm) {
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.5 + Math.sin(timeSec * 12) * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawBuildingSprite(
    ctx,
    x,
    y,
    building.type,
    building.level,
    ghostPos,
    recoil,
    timeSec
  );

  if (isEmpd && isWeapon) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8);
    ctx.lineTo(x + 8, y + 8);
    ctx.moveTo(x + 8, y - 8);
    ctx.lineTo(x - 8, y + 8);
    ctx.stroke();
  } else if (isFrosted && isWeapon) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (building.hp < building.maxHp && building.maxHp > 0) {
    drawMiniHpBar(ctx, x, y - 21, 30, building.hp, building.maxHp);
  }

  const lvBadgeW = building.level >= 10 ? 18 : 15;
  fillStrokeRounded(
    ctx,
    x + 20 - lvBadgeW,
    y + 6,
    lvBadgeW,
    12,
    4,
    '#0F172A',
    '#94A3B8',
    1
  );
  ctx.font = '800 8px Inter, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(String(building.level), x + 20 - lvBadgeW / 2, y + 14.5);

  ctx.restore();
}

function drawBuildingSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  type: BuildingType,
  level: number,
  ghostPos: WorldPos,
  recoil: number,
  timeSec: number
): void {
  switch (type) {
    case 'turret': {
      const customBase = getDormAsset('turret_base');
      const customGun = getDormAsset('turret_gun');
      const angle = Math.atan2(ghostPos.y - y, ghostPos.x - x);
      const kick = recoil * 3.8;

      if (customBase) {
        ctx.drawImage(customBase, x - 16, y - 16, 32, 32);
      } else {
        const baseColor =
          level >= 13 ? '#1E1B4B' : level >= 8 ? '#1E293B' : '#334155';
        const baseBorder =
          level >= 14 ? '#22D3EE' : level >= 10 ? '#F43F5E' : INK;
        fillStrokeRounded(
          ctx,
          x - 14,
          y - 14,
          28,
          28,
          7,
          baseColor,
          baseBorder,
          level >= 10 ? 2 : 1.8
        );
        // Угловые болты крепления платформы
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(x - 11, y - 11, 2.5, 2.5);
        ctx.fillRect(x + 8.5, y - 11, 2.5, 2.5);
        ctx.fillRect(x - 11, y + 8.5, 2.5, 2.5);
        ctx.fillRect(x + 8.5, y + 8.5, 2.5, 2.5);
      }

      if (customGun) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(customGun, -16 - kick, -16, 32, 32);
        ctx.restore();
        return;
      }

      const palette = [
        '#38BDF8',
        '#0EA5E9',
        '#22D3EE',
        '#34D399',
        '#10B981',
        '#A3E635',
        '#FACC15',
        '#F59E0B',
        '#FB923C',
        '#F472B6',
        '#E879F9',
        '#C084FC',
        '#F43F5E',
        '#818CF8',
        '#FEF08A',
        '#FFFFFF',
      ];
      const col = palette[Math.max(0, Math.min(15, level - 1))];

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      // Вращающееся кольцо радара/ядра на 12–16 тирах
      if (level >= 12) {
        ctx.save();
        ctx.rotate(timeSec * 2.8);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (level >= 10) {
        fillStrokeRounded(ctx, 1 - kick, -8.5, 16, 4, 2, col, INK, 1.3);
        fillStrokeRounded(ctx, 3 - kick, -2.2, 17, 4.4, 2, col, INK, 1.4);
        fillStrokeRounded(ctx, 1 - kick, 4.5, 16, 4, 2, col, INK, 1.3);
      } else if (level >= 4) {
        fillStrokeRounded(ctx, 1 - kick, -6.5, 16, 4.5, 2, col, INK, 1.5);
        fillStrokeRounded(ctx, 1 - kick, 2, 16, 4.5, 2, col, INK, 1.5);
      } else {
        fillStrokeRounded(ctx, 1 - kick, -3.5, 16, 7, 3, col, INK, 1.6);
      }

      // Дульная вспышка при выстреле
      if (recoil > 0.62) {
        const flashR = (recoil - 0.5) * 14;
        const flashX = level >= 10 ? 20 - kick : 18 - kick;
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(flashX, 0, flashR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(flashX, 0, flashR * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, level >= 10 ? 10 : 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (level >= 13) {
        ctx.fillStyle =
          level >= 16
            ? '#22D3EE'
            : `rgba(254, 240, 138, ${0.72 + Math.sin(timeSec * 10) * 0.28})`;
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.beginPath();
        ctx.arc(-3, -3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    case 'tesla': {
      const orbColors = [
        '#38BDF8',
        '#22D3EE',
        '#67E8F9',
        '#818CF8',
        '#C084FC',
        '#FEF08A',
      ];
      const orb = orbColors[Math.max(0, Math.min(5, level - 1))];
      fillStrokeRounded(ctx, x - 14, y - 13, 28, 26, 7, '#1E293B', INK, 1.8);
      fillStrokeRounded(ctx, x - 9, y + 3, 18, 5, 2.5, '#B45309', INK, 1.3);
      fillStrokeRounded(ctx, x - 7, y - 3, 14, 5, 2.5, '#D97706', INK, 1.3);

      const pulse = 0.8 + Math.sin(timeSec * 14) * 0.2;
      ctx.fillStyle = `rgba(56, 189, 248, ${0.42 * pulse})`;
      ctx.beginPath();
      ctx.arc(x, y - 9, level >= 4 ? 12 : 10, 0, Math.PI * 2);
      ctx.fill();

      // Микро-искры вокруг сферы
      ctx.strokeStyle = orb;
      ctx.lineWidth = 1.2;
      const a0 = timeSec * 7;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a0) * 6, y - 9 + Math.sin(a0) * 6);
      ctx.lineTo(x + Math.cos(a0) * 11, y - 9 + Math.sin(a0) * 11);
      ctx.moveTo(x + Math.cos(a0 + 2.4) * 6, y - 9 + Math.sin(a0 + 2.4) * 6);
      ctx.lineTo(x + Math.cos(a0 + 2.4) * 10, y - 9 + Math.sin(a0 + 2.4) * 10);
      ctx.stroke();

      ctx.fillStyle = orb;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y - 9, level >= 4 ? 6.8 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    case 'clover': {
      const leafPalette = ['#34D399', '#10B981', '#FACC15', '#38BDF8'];
      const leafColor = leafPalette[Math.max(0, Math.min(3, level - 1))];
      fillStrokeRounded(
        ctx,
        x - 13,
        y - 13,
        26,
        26,
        7,
        level >= 3 ? '#422006' : '#064E3B',
        INK,
        1.8
      );
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(timeSec * 2) * 0.08);
      ctx.fillStyle = leafColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      const offsets = [
        [-4.5, -4.5],
        [4.5, -4.5],
        [-4.5, 4.5],
        [4.5, 4.5],
      ];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        ctx.arc(ox, oy, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    case 'barricade': {
      const cols = [
        '#92400E',
        '#A16207',
        '#78350F',
        '#64748B',
        '#475569',
        '#334155',
        '#1E293B',
        '#0EA5E9',
        '#22D3EE',
        '#7C3AED',
      ];
      const fill = cols[Math.max(0, Math.min(9, level - 1))];
      fillStrokeRounded(ctx, x - 16, y - 15, 32, 30, 6, fill, INK, 2.2);
      ctx.strokeStyle = level >= 9 ? '#FEF08A' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 5);
      ctx.lineTo(x + 11, y - 5);
      ctx.moveTo(x - 11, y + 5);
      ctx.lineTo(x + 11, y + 5);
      ctx.stroke();
      ctx.fillStyle = level >= 8 ? '#67E8F9' : '#FDE047';
      ctx.beginPath();
      ctx.arc(x - 10, y - 10, 1.8, 0, Math.PI * 2);
      ctx.arc(x + 10, y - 10, 1.8, 0, Math.PI * 2);
      ctx.arc(x - 10, y + 10, 1.8, 0, Math.PI * 2);
      ctx.arc(x + 10, y + 10, 1.8, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    case 'console': {
      const screenPalette = [
        '#8B5CF6',
        '#7C3AED',
        '#6366F1',
        '#3B82F6',
        '#0EA5E9',
        '#22D3EE',
        '#10B981',
        '#F59E0B',
        '#EC4899',
        '#FEF08A',
      ];
      const scr = screenPalette[Math.max(0, Math.min(9, level - 1))];
      fillStrokeRounded(ctx, x - 15, y - 12, 30, 24, 6, '#1E293B', INK, 1.8);
      fillStrokeRounded(ctx, x - 11, y - 8, 22, 13, 3, scr, INK, 1.2);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(x - 6, y + 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(x + 6, y + 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = level >= 10 ? '#0F172A' : '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(x + 1, y - 6);
      ctx.lineTo(x - 3, y - 1);
      ctx.lineTo(x, y - 1);
      ctx.lineTo(x - 1, y + 3);
      ctx.lineTo(x + 3, y - 2);
      ctx.lineTo(x, y - 2);
      ctx.closePath();
      ctx.fill();
      return;
    }

    case 'mine': {
      const oreColors = [
        '#64748B',
        '#D97706',
        '#94A3B8',
        '#E2E8F0',
        '#FACC15',
        '#34D399',
        '#38BDF8',
        '#E879F9',
      ];
      const ore = oreColors[Math.max(0, Math.min(7, level - 1))];
      fillStrokeRounded(ctx, x - 14, y - 12, 28, 24, 6, '#44403C', INK, 1.8);
      ctx.fillStyle = ore;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 6);
      ctx.lineTo(x - 2, y - 9);
      ctx.lineTo(x + 4, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + 1, y + 7);
      ctx.lineTo(x + 7, y - 5);
      ctx.lineTo(x + 12, y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    case 'repair': {
      fillStrokeRounded(
        ctx,
        x - 14,
        y - 12,
        28,
        24,
        6,
        level >= 6 ? '#0E7490' : '#065F46',
        INK,
        1.8
      );
      ctx.fillStyle = level >= 6 ? '#22D3EE' : '#34D399';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x - 5, y - 1.8, 10, 3.6);
      ctx.fillRect(x - 1.8, y - 5, 3.6, 10);
      return;
    }

    case 'atm': {
      fillStrokeRounded(
        ctx,
        x - 13,
        y - 15,
        26,
        30,
        6,
        level >= 4 ? '#38BDF8' : '#F59E0B',
        INK,
        1.8
      );
      fillStrokeRounded(ctx, x - 9, y - 11, 18, 10, 3, '#0F172A', INK, 1);
      ctx.font = '900 10px Rubik, sans-serif';
      ctx.fillStyle = '#4ADE80';
      ctx.textAlign = 'center';
      ctx.fillText('$', x, y - 2.5);
      fillStrokeRounded(ctx, x - 8, y + 3, 16, 4, 2, '#FEF08A', INK, 1);
      return;
    }

    case 'thorns': {
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#312E81', INK, 1.8);
      const pulse = 0.75 + Math.sin(timeSec * 8) * 0.25;
      ctx.fillStyle =
        level >= 4
          ? `rgba(56, 189, 248, ${pulse})`
          : `rgba(250, 204, 21, ${pulse})`;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 11 : 5;
        const px = x + Math.cos(ang) * r;
        const py = y + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    case 'fridge': {
      fillStrokeRounded(ctx, x - 12, y - 15, 24, 30, 6, '#E0F2FE', INK, 1.8);
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 2);
      ctx.lineTo(x + 11, y - 2);
      ctx.stroke();
      ctx.fillStyle = level >= 4 ? '#0284C7' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(x, y + 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    case 'shield': {
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#0C4A6E', INK, 1.8);
      ctx.fillStyle = level >= 3 ? '#7DD3FC' : '#38BDF8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x + 9, y - 5);
      ctx.lineTo(x + 7, y + 6);
      ctx.lineTo(x, y + 11);
      ctx.lineTo(x - 7, y + 6);
      ctx.lineTo(x - 9, y - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    case 'trap': {
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#3F2D20', INK, 1.8);
      ctx.strokeStyle = level >= 3 ? '#38BDF8' : '#FDBA74';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 7);
      ctx.lineTo(x + 7, y + 7);
      ctx.moveTo(x + 7, y - 7);
      ctx.lineTo(x - 7, y + 7);
      ctx.stroke();
      return;
    }

    case 'amplifier': {
      fillStrokeRounded(ctx, x - 14, y - 14, 28, 28, 7, '#581C87', INK, 1.8);
      ctx.fillStyle = level >= 3 ? '#FACC15' : '#F43F5E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x + 9, y + 7);
      ctx.lineTo(x - 9, y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    case 'overclock': {
      fillStrokeRounded(ctx, x - 14, y - 14, 28, 28, 7, '#0F172A', INK, 1.8);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(timeSec * (4 + level));
      ctx.strokeStyle = level >= 3 ? '#F472B6' : '#22D3EE';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    case 'charm': {
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#451A03', INK, 1.8);
      const glow = 0.75 + Math.sin(timeSec * 5) * 0.25;
      ctx.fillStyle = `rgba(253, 224, 71, ${glow})`;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 4, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 4, y);
      ctx.closePath();
      ctx.fill();
      return;
    }
  }
}

function drawRunningSurvivor(
  ctx: CanvasRenderingContext2D,
  actor: SurvivorActor,
  x: number,
  y: number,
  isMe: boolean,
  timeSec: number
): void {
  const customSurvivor = getDormAsset('survivor');
  const meta = getAvatarMeta(actor.avatar);
  const stride = actor.moving ? Math.sin(timeSec * 14) : 0;
  const bob = actor.moving ? Math.abs(Math.sin(timeSec * 14)) * 2.5 : 0;
  const dir = actor.facing === 'left' ? -1 : 1;

  ctx.save();
  ctx.translate(x, y - bob);

  // Лёгкая пыль под ногами при беге
  if (actor.moving) {
    const dp = (timeSec * 5 + actor.x * 0.05) % 1;
    ctx.fillStyle = `rgba(226, 232, 240, ${(1 - dp) * 0.28})`;
    ctx.beginPath();
    ctx.arc(-dir * (6 + dp * 10), 12 + bob - dp * 4, 2 + dp * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isMe) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 14 + bob, 14, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 14 + bob, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (customSurvivor) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.drawImage(customSurvivor, -16, -18, 32, 34);
    ctx.restore();
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-4 + stride * 3.5, 11, 3.6, 0, Math.PI * 2);
    ctx.arc(4 - stride * 3.5, 11, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    fillStrokeRounded(ctx, -9, -2, 18, 14, 6, meta.bgFrom, INK, 1.8);
    // Маленький рюкзак за спиной
    fillStrokeRounded(ctx, -dir * 9 - 2, 0, 4, 9, 2, '#334155', INK, 1.2);

    ctx.fillStyle = '#FDE68A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -8, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = meta.accent;
    ctx.beginPath();
    ctx.arc(0, -10.5, 9.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-2.5 + dir * 2, -7.5, 1.6, 0, Math.PI * 2);
    ctx.arc(3 + dir * 2, -7.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = '800 10px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  const label = actor.name.slice(0, 11);
  ctx.strokeText(label, 0, -23);
  ctx.fillStyle = isMe ? '#6EE7B7' : '#FFFFFF';
  ctx.fillText(label, 0, -23);

  ctx.restore();
}

function drawCartoonGhost(
  ctx: CanvasRenderingContext2D,
  ghost: GhostState,
  x: number,
  y: number,
  ghostTrail: readonly WorldPos[],
  isBloodMoon: boolean,
  isFrenzy: boolean,
  nowMs: number,
  timeSec: number
): void {
  const customGhost = getDormAsset('ghost');
  const mId = ghost.monsterId ?? 'reaper';
  const isRaging = nowMs < ghost.rageUntil || isBloodMoon || isFrenzy;
  const isPhaseShift = nowMs < (ghost.phaseShiftUntil ?? 0);
  const isSlowed = nowMs < ghost.slowUntil;
  const isStunned = nowMs < ghost.stunUntil;
  const isBurning = nowMs < (ghost.burnUntil ?? 0);
  const isRevealed = nowMs < (ghost.revealedUntil ?? 0);
  const isHealing = ghost.aiState === 'healing';
  const isRetreating = ghost.aiState === 'retreating';

  const paletteMap = {
    reaper: { body: '#7C3AED', cloak: '#4C1D95', hi: '#C084FC', eye: '#FFFFFF', pupil: '#0F172A' },
    vampire: { body: '#9F1239', cloak: '#4C0519', hi: '#FB7185', eye: '#FEF08A', pupil: '#DC2626' },
    phantom: { body: '#0891B2', cloak: '#164E63', hi: '#67E8F9', eye: '#ECFEFF', pupil: '#0284C7' },
    berserker: { body: '#C2410C', cloak: '#7C2D12', hi: '#FDBA74', eye: '#FEF08A', pupil: '#7F1D1D' },
    lich: { body: '#1D4ED8', cloak: '#1E3A8A', hi: '#7DD3FC', eye: '#E0F2FE', pupil: '#0284C7' },
  } as const;
  const pal = paletteMap[mId];

  // Визуальный след движения при беге, рывке или фазовом сдвиге
  if (ghostTrail.length > 0 && (ghost.moving || isPhaseShift)) {
    ctx.save();
    for (let i = 0; i < ghostTrail.length; i += 1) {
      const tp = ghostTrail[i];
      const alpha = ((i + 1) / (ghostTrail.length + 1)) * (isPhaseShift ? 0.35 : 0.2);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = isPhaseShift ? '#22D3EE' : pal.hi;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 10 + (i / ghostTrail.length) * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const hitElapsed = nowMs - ghost.lastAttackAt;
  const lunge =
    hitElapsed >= 0 && hitElapsed < 240
      ? Math.sin((hitElapsed / 240) * Math.PI) * 10
      : 0;

  const dir = ghost.facing === 'left' ? -1 : 1;
  const bob = Math.sin(timeSec * 6) * 3;
  const mx = x + dir * lunge;
  const my = y + bob;

  // Дуга удара при замахе / попадании
  if (hitElapsed >= 0 && hitElapsed < 220) {
    const p = hitElapsed / 220;
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.85;
    ctx.strokeStyle = isRaging ? '#FDE047' : pal.hi;
    ctx.lineWidth = 4 - p * 2.5;
    ctx.beginPath();
    ctx.arc(
      ghost.lastAttackX,
      ghost.lastAttackY,
      16 + p * 18,
      dir > 0 ? -0.9 : Math.PI - 0.9,
      dir > 0 ? 0.9 : Math.PI + 0.9
    );
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(mx, my);

  if (isPhaseShift) {
    ctx.globalAlpha = 0.5;
  }

  // Свечение/метка раскрытия от наблюдателя или Грозового фронта
  if (isRevealed) {
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + Math.sin(timeSec * 14) * 0.3})`;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (isRaging || isHealing || isSlowed || isPhaseShift) {
    const auraColor = isPhaseShift
      ? 'rgba(34, 211, 238, 0.45)'
      : isRaging
        ? 'rgba(244, 63, 94, 0.45)'
        : isHealing
          ? 'rgba(52, 211, 153, 0.4)'
          : 'rgba(56, 189, 248, 0.36)';
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(0, 0, 31 + Math.sin(timeSec * 10) * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.46)';
  ctx.beginPath();
  ctx.ellipse(0, 24 - bob * 0.5, 17, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (customGhost) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.drawImage(customGhost, -22, -24, 44, 44);
    ctx.restore();
  } else {
    const scale =
      (mId === 'berserker' ? 1.12 : 1) +
      Math.min(0.14, (ghost.level - 1) * 0.008);
    ctx.save();
    ctx.scale(scale, scale);

    // Задний слой плаща
    const sway = Math.sin(timeSec * 8) * 3;
    ctx.fillStyle = pal.cloak;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, -2);
    ctx.quadraticCurveTo(-24, 14, -14 + sway, 21);
    ctx.lineTo(14 - sway * 0.5, 21);
    ctx.quadraticCurveTo(24, 14, 20, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Крылья Вампира
    if (mId === 'vampire') {
      const flap = Math.sin(timeSec * 11) * 5;
      ctx.fillStyle = '#4C0519';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-30, -13 + flap);
      ctx.lineTo(-24, 6 + flap * 0.5);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(14, -4);
      ctx.lineTo(30, -13 + flap);
      ctx.lineTo(24, 6 + flap * 0.5);
      ctx.lineTo(14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const bodyColor = isRaging && mId !== 'lich' ? '#E11D48' : pal.body;

    // Основное тело
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-18, 2);
    ctx.bezierCurveTo(-20, -22, 20, -22, 18, 2);
    ctx.lineTo(19, 17);
    ctx.quadraticCurveTo(12 + sway, 10, 6, 18);
    ctx.quadraticCurveTo(sway, 11, -6, 18);
    ctx.quadraticCurveTo(-12 + sway, 10, -19, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Лавовые трещины для Берсерка
    if (mId === 'berserker') {
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, 6);
      ctx.lineTo(-2, 11);
      ctx.lineTo(5, 8);
      ctx.stroke();
    }

    // Блик
    ctx.fillStyle = pal.hi;
    ctx.globalAlpha = 0.44;
    ctx.beginPath();
    ctx.ellipse(-5, -10, 7, 4, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = isPhaseShift ? 0.5 : 1;

    // Рога / корона / капюшон
    const hornScale = 1 + Math.min(0.8, (ghost.level - 1) * 0.047);
    if (mId === 'lich') {
      ctx.fillStyle = '#7DD3FC';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-12, -13);
      ctx.lineTo(-14, -24);
      ctx.lineTo(-6, -18);
      ctx.lineTo(0, -27);
      ctx.lineTo(6, -18);
      ctx.lineTo(14, -24);
      ctx.lineTo(12, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 3; i += 1) {
        const ang = timeSec * 3.5 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 24, Math.sin(ang) * 14, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mId === 'vampire') {
      ctx.fillStyle = '#1E102E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-16, -6);
      ctx.lineTo(-20, -20);
      ctx.lineTo(-8, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, -6);
      ctx.lineTo(20, -20);
      ctx.lineTo(8, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (mId === 'phantom') {
      ctx.fillStyle = '#67E8F9';
      ctx.beginPath();
      ctx.arc(0, -20 + Math.sin(timeSec * 8) * 2, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const thick = mId === 'berserker' ? 1.35 : 1;
      ctx.fillStyle = mId === 'berserker' ? '#FDE047' : '#F59E0B';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -13);
      ctx.quadraticCurveTo(
        -20 * hornScale * thick,
        -27 * hornScale * thick,
        -6,
        -18
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(11, -13);
      ctx.quadraticCurveTo(
        20 * hornScale * thick,
        -27 * hornScale * thick,
        6,
        -18
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Коса Жнеца с анимацией взмаха
    if (mId === 'reaper') {
      const swingRot =
        hitElapsed >= 0 && hitElapsed < 220
          ? Math.sin((hitElapsed / 220) * Math.PI) * 0.9 * dir
          : 0;
      ctx.save();
      ctx.translate(dir * 14, 4);
      ctx.rotate(swingRot);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(dir * 6, -18);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dir * 6, -18);
      ctx.quadraticCurveTo(dir * 18, -20, dir * 14, -9);
      ctx.lineTo(dir * 5, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Светящиеся глаза
    const eyeShift = dir * 2.5;
    ctx.fillStyle = isRaging ? '#FEF08A' : pal.eye;
    ctx.beginPath();
    ctx.ellipse(-6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isRaging ? '#DC2626' : pal.pupil;
    ctx.beginPath();
    ctx.arc(-5.5 + eyeShift + dir, -2.5, 2.1, 0, Math.PI * 2);
    ctx.arc(6.5 + eyeShift + dir, -2.5, 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11 + eyeShift, -9);
    ctx.lineTo(-2 + eyeShift, -6);
    ctx.moveTo(11 + eyeShift, -9);
    ctx.lineTo(2 + eyeShift, -6);
    ctx.stroke();

    ctx.fillStyle = '#1E102E';
    ctx.beginPath();
    ctx.arc(eyeShift, 5, 6.5, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    if (mId === 'vampire') {
      ctx.beginPath();
      ctx.moveTo(-5 + eyeShift, 5);
      ctx.lineTo(-3 + eyeShift, 11.5);
      ctx.lineTo(-1 + eyeShift, 5);
      ctx.moveTo(1 + eyeShift, 5);
      ctx.lineTo(3 + eyeShift, 11.5);
      ctx.lineTo(5 + eyeShift, 5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4 + eyeShift, 5);
      ctx.lineTo(-2 + eyeShift, 9);
      ctx.lineTo(0 + eyeShift, 5);
      ctx.lineTo(2 + eyeShift, 9);
      ctx.lineTo(4 + eyeShift, 5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // Пламя поджогов от перков
  if (isBurning) {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.78)';
    const fl = Math.sin(timeSec * 22) * 3;
    ctx.beginPath();
    ctx.arc(-8, 12 + fl * 0.4, 4, 0, Math.PI * 2);
    ctx.arc(8, 10 - fl * 0.4, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isStunned) {
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.lineTo(16, 14);
    ctx.moveTo(16, -12);
    ctx.lineTo(-16, 14);
    ctx.moveTo(-18, 2);
    ctx.lineTo(18, 2);
    ctx.stroke();
  }

  ctx.restore();

  const barW = 56;
  const barH = 6.5;
  const bx = mx - barW / 2;
  const by = my - 37;

  fillStrokeRounded(ctx, bx, by, barW, barH, 3, '#0F172A', INK, 1.4);
  const ratio =
    ghost.maxHp > 0 ? Math.max(0, Math.min(1, ghost.hp / ghost.maxHp)) : 0;
  ctx.fillStyle = isHealing ? '#34D399' : isRaging ? '#FB7185' : '#F43F5E';
  roundedRectPath(ctx, bx + 1, by + 1, (barW - 2) * ratio, barH - 2, 2);
  ctx.fill();

  const lvlW = ghost.level >= 10 ? 40 : 36;
  fillStrokeRounded(
    ctx,
    mx - lvlW / 2,
    by - 14,
    lvlW,
    13,
    6,
    '#1E1B4B',
    '#C084FC',
    1.2
  );
  ctx.font = '900 8.5px Inter, sans-serif';
  ctx.fillStyle = '#F5D0FE';
  ctx.textAlign = 'center';
  ctx.fillText(`УР.${ghost.level}`, mx, by - 4.5);

  if (isRetreating || isHealing || isRevealed) {
    const stText = isHealing
      ? 'ЛЕЧИТСЯ'
      : isRetreating
        ? 'ОТСТУПАЕТ'
        : 'РАСКРЫТ';
    ctx.font = '800 8px Inter, sans-serif';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.strokeText(stText, mx, by - 18);
    ctx.fillStyle = isRevealed && !isHealing && !isRetreating ? '#FDE047' : '#6EE7B7';
    ctx.fillText(stText, mx, by - 18);
  }
}

function drawBlackoutOverlay(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  cam: CameraView,
  state: HauntedDormState,
  currentUid: string,
  interpGhost: WorldPos,
  interpSurvivors: Record<string, WorldPos>,
  timeSec: number
): void {
  const layer = getDarknessLayer(viewW, viewH);
  if (!layer) return;

  const { canvas: dc, ctx: dctx } = layer;
  const sx = dc.width / viewW;
  const sy = dc.height / viewH;

  dctx.save();
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, dc.width, dc.height);
  dctx.fillStyle = 'rgba(4, 7, 16, 0.84)';
  dctx.fillRect(0, 0, dc.width, dc.height);

  dctx.globalCompositeOperation = 'destination-out';

  const punchLight = (wx: number, wy: number, worldRadius: number) => {
    const px = ((wx - cam.x) * cam.zoom + viewW / 2) * sx;
    const py = ((wy - cam.y) * cam.zoom + viewH / 2) * sy;
    const r = Math.max(12, worldRadius * cam.zoom * ((sx + sy) * 0.5));
    const g = dctx.createRadialGradient(px, py, r * 0.18, px, py, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(px, py, r, 0, Math.PI * 2);
    dctx.fill();
  };

  // Свет из живых занятых комнат
  for (const def of DORM_ROOMS) {
    const rm = state.dormRooms?.[String(def.index)];
    if (!rm || !rm.locked || !rm.alive) continue;
    const cx = (def.innerX + def.innerW / 2) * TILE_SIZE;
    const cy = (def.innerY + def.innerH / 2) * TILE_SIZE;
    punchLight(cx, cy, Math.max(def.innerW, def.innerH) * TILE_SIZE * 0.85);
  }

  // Слабое свечение факелов
  const flick = 0.92 + Math.sin(timeSec * 8) * 0.08;
  for (const t of CORRIDOR_TORCHES) {
    punchLight((t.col + 0.5) * TILE_SIZE, (t.row + 0.5) * TILE_SIZE, 82 * flick);
  }

  // Аура Охотника
  punchLight(interpGhost.x, interpGhost.y, 105);

  // Фонарик текущего бегущего игрока
  const myPos = interpSurvivors[currentUid];
  if (myPos && state.survivors?.[currentUid]?.state === 'running') {
    punchLight(myPos.x, myPos.y, 130);
  }

  dctx.restore();

  ctx.save();
  ctx.drawImage(dc, 0, 0, viewW, viewH);
  ctx.restore();
}

export function renderDormWorld(frame: DormRenderFrame): void {
  const {
    ctx,
    viewW,
    viewH,
    cam,
    state,
    currentUid,
    myRoomIndex,
    myRunnerRoomIdx,
    mySurvivorMods,
    selection,
    interpSurvivors,
    interpGhost,
    ghostTrail,
    doorShakes,
    turretRecoils,
    projectiles,
    lightningBolts,
    particles,
    floatingTexts,
    specialRings,
    joystick,
    nowMs,
    timeSec,
  } = frame;

  const activeEvent = getActiveEventId(state, nowMs);
  const isBloodMoon = activeEvent === 'blood_moon';
  const isFrenzy = activeEvent === 'hunter_frenzy';

  ctx.clearRect(0, 0, viewW, viewH);
  ctx.fillStyle = '#0B0E18';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const halfW = viewW / (2 * cam.zoom) + TILE_SIZE;
  const halfH = viewH / (2 * cam.zoom) + TILE_SIZE;
  const minCol = Math.max(0, Math.floor((cam.x - halfW) / TILE_SIZE));
  const maxCol = Math.min(GRID_COLS - 1, Math.ceil((cam.x + halfW) / TILE_SIZE));
  const minRow = Math.max(0, Math.floor((cam.y - halfH) / TILE_SIZE));
  const maxRow = Math.min(GRID_ROWS - 1, Math.ceil((cam.y + halfH) / TILE_SIZE));

  drawMapBase(ctx, minCol, maxCol, minRow, maxRow, timeSec, activeEvent);

  const dormRooms = state.dormRooms ?? {};

  for (const def of DORM_ROOMS) {
    const rm = dormRooms[String(def.index)];
    if (!rm) continue;

    drawRoomInterior(
      ctx,
      def,
      rm,
      myRoomIndex === def.index,
      myRunnerRoomIdx === def.index,
      selection,
      interpGhost,
      turretRecoils,
      nowMs,
      timeSec,
      activeEvent
    );

    const doorSelected =
      selection?.kind === 'door' && selection.roomIndex === def.index;
    drawCartoonDoor(
      ctx,
      def,
      rm,
      doorSelected,
      doorShakes[def.index] ?? 0,
      nowMs,
      timeSec
    );
  }

  // Точечный радиус выбранной Турели/Теслы (показывается только при клике на башню)
  drawSelectedTowerRange(
    ctx,
    state,
    myRoomIndex,
    selection,
    activeEvent,
    mySurvivorMods,
    timeSec
  );

  // Лутбоксы в коридорах
  if (state.lootboxes) {
    Object.values(state.lootboxes).forEach((box) => {
      if (!box) return;
      drawLootbox(ctx, box, nowMs, timeSec);
    });
  }

  // Бегущие выжившие
  const survivors = state.survivors ?? {};
  Object.values(survivors).forEach((actor) => {
    if (!actor || actor.state !== 'running') return;
    const pos = interpSurvivors[actor.uid] ?? { x: actor.x, y: actor.y };
    drawRunningSurvivor(ctx, actor, pos.x, pos.y, actor.uid === currentUid, timeSec);
  });

  // Ударные волны способностей (монстры, Вспышка, Оберег)
  for (const ring of specialRings) {
    const maxR = ring.radiusMax ?? 215;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - ring.progress);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 4.5 * (1 - ring.progress * 0.4);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 18 + ring.progress * maxR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawCartoonGhost(
    ctx,
    state.ghost,
    interpGhost.x,
    interpGhost.y,
    ghostTrail,
    isBloodMoon,
    isFrenzy,
    nowMs,
    timeSec
  );

  // Разветвлённые молнии Теслы и Грозового фронта
  for (const bolt of lightningBolts) {
    const alpha = Math.max(0, bolt.life / bolt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = bolt.color;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(bolt.x1, bolt.y1);
    const segments = 6;
    for (let i = 1; i < segments; i += 1) {
      const t = i / segments;
      const mx =
        bolt.x1 + (bolt.x2 - bolt.x1) * t + (Math.random() - 0.5) * 16;
      const my =
        bolt.y1 + (bolt.y2 - bolt.y1) * t + (Math.random() - 0.5) * 16;
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(bolt.x2, bolt.y2);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // Снаряды с мягким трассером
  for (const p of projectiles) {
    const px = p.x + (p.tx - p.x) * p.progress;
    const py = p.y + (p.ty - p.y) * p.progress;
    const tailP = Math.max(0, p.progress - 0.14);
    const tx = p.x + (p.tx - p.x) * tailP;
    const ty = p.y + (p.ty - p.y) * tailP;

    ctx.save();
    ctx.strokeStyle = p.glow;
    ctx.lineWidth = p.radius * 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.fillStyle = p.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(px, py, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Частицы
  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Всплывающие цифры/подписи
  for (const ft of floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 12px Rubik, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore();

  // Атмосферные эффекты активного события (10 событий ночи)
  if (activeEvent === 'blackout') {
    drawBlackoutOverlay(
      ctx,
      viewW,
      viewH,
      cam,
      state,
      currentUid,
      interpGhost,
      interpSurvivors,
      timeSec
    );
  } else if (activeEvent === 'anomaly_fog') {
    ctx.save();
    for (let i = 0; i < 4; i += 1) {
      const fx = ((timeSec * (18 + i * 7) + i * 240) % (viewW + 300)) - 150;
      const fy = (i * 0.24 + 0.12) * viewH;
      const fg = ctx.createRadialGradient(fx, fy, 20, fx, fy, 190);
      fg.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
      fg.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    ctx.restore();
  } else if (activeEvent === 'gold_rush' || activeEvent === 'night_jackpot') {
    ctx.save();
    ctx.fillStyle = '#FDE047';
    for (let i = 0; i < 18; i += 1) {
      const gx = ((i * 97 + timeSec * (14 + (i % 4) * 5)) % viewW);
      const gy = ((i * 53 + timeSec * (32 + (i % 5) * 9)) % viewH);
      ctx.globalAlpha = 0.22 + (i % 3) * 0.12;
      ctx.fillRect(gx, gy, 2.5, 4);
    }
    ctx.restore();
  } else if (activeEvent === 'thunderstorm' && state.activeEvent?.lastStrikeAt) {
    const flashElapsed = nowMs - state.activeEvent.lastStrikeAt;
    if (flashElapsed >= 0 && flashElapsed < 220) {
      ctx.save();
      ctx.fillStyle = `rgba(224, 242, 254, ${(1 - flashElapsed / 220) * 0.32})`;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
  }

  if (activeEvent) {
    const evMeta = getDormEventMeta(activeEvent);
    ctx.save();
    const edgeGrad = ctx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      Math.min(viewW, viewH) * 0.28,
      viewW / 2,
      viewH / 2,
      Math.max(viewW, viewH) * 0.72
    );
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, evMeta.vignetteRgba);
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  // Виртуальный джойстик
  if (joystick.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joystick.originX, joystick.originY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(139, 92, 246, 0.88)';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joystick.knobX, joystick.knobY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}