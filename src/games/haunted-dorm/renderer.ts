import { getAvatarMeta } from '../../components/Avatars';
import { getDormAsset } from './assets';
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
import {
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  tileKey,
  type BuildingType,
  type DormRoomDef,
  type DormRoomState,
  type GhostState,
  type HauntedDormState,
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
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(1, 1, s - 2, 2);
    ctx.fillRect(1, 1, 2, s - 2);
    ctx.fillStyle = shade;
    ctx.fillRect(1, s - 3, s - 2, 2);
    ctx.fillRect(s - 3, 1, 2, s - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(8, 12, 4, 2);
    ctx.fillRect(28, 30, 5, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(22, 10, 3, 3);
    ctx.fillRect(10, 32, 4, 2);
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
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y + plankH - 1, s, 1);
      ctx.fillStyle = grain;
      ctx.fillRect(4 + i * 7, y + 4, 14, 1.5);
      ctx.fillRect(24 - i * 4, y + 9, 12, 1.2);
      const seamX = (i * 17 + 11) % (s - 6);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(seamX, y, 1.5, plankH);
    }
  };

  tileCache = {
    corridorA: makeOffscreenTile((ctx, s) =>
      drawStone(ctx, s, '#252E47', 'rgba(0,0,0,0.2)')
    ),
    corridorB: makeOffscreenTile((ctx, s) =>
      drawStone(ctx, s, '#1F273D', 'rgba(0,0,0,0.24)')
    ),
    roomWood: makeOffscreenTile((ctx, s) =>
      drawWood(ctx, s, '#5D4438', '#523B31', 'rgba(255,225,195,0.08)')
    ),
    roomBroken: makeOffscreenTile((ctx, s) =>
      drawWood(ctx, s, '#28202F', '#211A28', 'rgba(255,255,255,0.03)')
    ),
    wallTop: makeOffscreenTile((ctx, s) => {
      ctx.fillStyle = '#151B2C';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(2, 2, s - 4, 2);
    }),
    wallFront: makeOffscreenTile((ctx, s) => {
      ctx.fillStyle = '#151B2C';
      ctx.fillRect(0, 0, s, s - 16);
      ctx.fillStyle = '#2B3656';
      ctx.fillRect(0, s - 16, s, 16);
      ctx.fillStyle = '#3B4B75';
      ctx.fillRect(0, s - 17, s, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, s - 8, s, 1.5);
      ctx.fillRect(14, s - 14, 1.5, 6);
      ctx.fillRect(32, s - 7, 1.5, 6);
      ctx.fillRect(0, s - 2, s, 2);
    }),
  };

  return tileCache;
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
  fillStrokeRounded(ctx, bx, y, width, 5, 2.5, '#0F172A', INK, 1);
  ctx.fillStyle =
    ratio > 0.55 ? '#34D399' : ratio > 0.25 ? '#FBBF24' : '#F43F5E';
  roundedRectPath(ctx, bx + 1, y + 1, (width - 2) * ratio, 3, 1.5);
  ctx.fill();
}

function drawMapBase(
  ctx: CanvasRenderingContext2D,
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  timeSec: number
): void {
  const customCorridor = getDormAsset('floor_corridor');
  const customWall = getDormAsset('wall');
  const baked = getBakedTiles();

  ctx.fillStyle = '#0C0F1A';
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
        continue;
      }

      if (t === TILE_GHOST_ZONE) {
        const checker = ((c + r) & 1) === 0;
        ctx.fillStyle = checker ? '#361426' : '#2C1020';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = 'rgba(244,63,94,0.08)';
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
    'rgba(251, 191, 36, 0.24)',
    1.5
  );
  ctx.restore();

  // Стартовый холл
  const spawnCenter = tileToWorldCenter(PLAYER_SPAWN_CENTER);
  ctx.save();
  ctx.fillStyle = 'rgba(139, 92, 246, 0.2)';
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.42)';
  ctx.lineWidth = 2;
  roundedRectPath(ctx, spawnCenter.x - 42, spawnCenter.y - 22, 126, 86, 14);
  ctx.fill();
  ctx.stroke();
  ctx.font = '800 10px Rubik, Inter, sans-serif';
  ctx.fillStyle = 'rgba(233, 213, 255, 0.78)';
  ctx.textAlign = 'center';
  ctx.fillText('ХОЛЛ', spawnCenter.x + 21, spawnCenter.y + 24);
  ctx.restore();

  // Мерцающие факелы
  for (let i = 0; i < CORRIDOR_TORCHES.length; i += 1) {
    const t = CORRIDOR_TORCHES[i];
    if (
      t.col < minCol - 1 ||
      t.col > maxCol + 1 ||
      t.row < minRow - 1 ||
      t.row > maxRow + 1
    ) {
      continue;
    }
    const tx = (t.col + 0.5) * TILE_SIZE;
    const ty = (t.row + 0.78) * TILE_SIZE;
    const flick = 0.85 + Math.sin(timeSec * 9 + i * 2.1) * 0.15;

    const glow = ctx.createRadialGradient(tx, ty + 6, 2, tx, ty + 6, 46 * flick);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
    glow.addColorStop(0.55, 'rgba(249, 115, 22, 0.12)');
    glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tx, ty + 6, 48, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.fillRect(tx - 2.5, ty - 2, 5, 7);
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(tx, ty - 4, 4.2 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(tx, ty - 4.5, 2.2 * flick, 0, Math.PI * 2);
    ctx.fill();
  }

  // Красный магический алтарь Охотника наверху
  const altar = tileToWorldCenter(GHOST_SPAWN_TILE);
  const pulse = 0.88 + Math.sin(timeSec * 3.5) * 0.12;
  const grad = ctx.createRadialGradient(
    altar.x + 22,
    altar.y,
    6,
    altar.x + 22,
    altar.y,
    56 * pulse
  );
  grad.addColorStop(0, 'rgba(244, 63, 94, 0.6)');
  grad.addColorStop(0.6, 'rgba(168, 85, 247, 0.24)');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(altar.x + 22, altar.y, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(altar.x + 22, altar.y);
  ctx.rotate(timeSec * 0.7);
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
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
  timeSec: number
): void {
  const ix = def.innerX * TILE_SIZE;
  const iy = def.innerY * TILE_SIZE;
  const iw = def.innerW * TILE_SIZE;
  const ih = def.innerH * TILE_SIZE;

  const isEliminated = room.locked && !room.alive;
  const isBreached = room.locked && room.doorBroken && room.alive;
  const isEmpd = nowMs < room.empUntil;
  const isFrosted = nowMs < (room.frostSlowUntil ?? 0);

  const customRoomFloor = getDormAsset('floor_room');
  const baked = getBakedTiles();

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

  // Декоративный коврик
  if (!isEliminated) {
    ctx.save();
    ctx.fillStyle = isMine
      ? 'rgba(139, 92, 246, 0.24)'
      : room.starterPerkLabel && !room.locked
        ? 'rgba(16, 185, 129, 0.2)'
        : def.sizeTag === 'XL'
          ? 'rgba(245, 158, 11, 0.2)'
          : 'rgba(56, 189, 248, 0.14)';
    ctx.strokeStyle = isMine
      ? 'rgba(196, 181, 253, 0.35)'
      : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, ix + 14, iy + 14, iw - 28, ih - 28, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(ix, iy, iw, 6);

  if (room.locked && room.alive) {
    const rad = Math.max(iw, ih) * 0.75;
    const lg = ctx.createRadialGradient(
      ix + iw / 2,
      iy + ih / 2,
      10,
      ix + iw / 2,
      iy + ih / 2,
      rad
    );
    if (isBreached) {
      const alarm = 0.16 + Math.sin(timeSec * 8) * 0.07;
      lg.addColorStop(0, `rgba(244, 63, 94, ${alarm})`);
      lg.addColorStop(1, 'rgba(244, 63, 94, 0)');
    } else if (isFrosted) {
      lg.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      lg.addColorStop(1, 'rgba(56, 189, 248, 0.04)');
    } else {
      lg.addColorStop(
        0,
        isMine ? 'rgba(254, 240, 138, 0.18)' : 'rgba(254, 240, 138, 0.11)'
      );
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    }
    ctx.fillStyle = lg;
    ctx.fillRect(ix, iy, iw, ih);
  }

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

  // Слоты-клетки внутри комнаты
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
          isSelected ? 'rgba(253, 224, 71, 0.24)' : 'rgba(15, 23, 42, 0.3)',
          isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.2)',
          isSelected ? 2 : 1
        );
        ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.24)';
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

  // ЭМИ или ледяная рамка поверх комнаты
  if ((isEmpd || isFrosted) && room.alive) {
    ctx.save();
    ctx.strokeStyle = isEmpd
      ? `rgba(56, 189, 248, ${0.5 + Math.sin(timeSec * 16) * 0.3})`
      : 'rgba(125, 211, 252, 0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(ix + 2, iy + 2, iw - 4, ih - 4);
    ctx.restore();
  }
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

  // Аура хай-тир кровати (13-16 уровни)
  if (lv >= 13 && sleeping) {
    const glow = 0.22 + Math.sin(timeSec * 4.5) * 0.08;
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
    // 16 этапов эволюции кровати
    const framePalette = [
      '#78523B', // 1 Раскладушка
      '#8B5A3C', // 2 Простая койка
      '#A16207', // 3 Деревянная
      '#0F766E', // 4 Уютная кровать
      '#1D4ED8', // 5 Мягкая софа
      '#2563EB', // 6 Орто-матрас
      '#6D28D9', // 7 Люкс-кровать
      '#9D174D', // 8 Бархатное ложе
      '#BE185D', // 9 Королевское ложе
      '#B45309', // 10 Позолота
      '#D97706', // 11 Золотая перина
      '#0284C7', // 12 Алмазная кровать
      '#06B6D4', // 13 Крио-капсула
      '#7E22CE', // 14 Астрал-ложе
      '#4F46E5', // 15 Квантовая капсула
      '#E11D48', // 16 Неоновый трон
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

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundedRectPath(ctx, x - 16, y - 16, 34, 36, 7);
    ctx.fill();

    fillStrokeRounded(ctx, x - 18, y - 19, 36, 38, 7, frame, INK, 2);
    fillStrokeRounded(ctx, x - 14, y - 14, 28, 30, 5, '#F8FAFC', INK, 1.2);
    fillStrokeRounded(ctx, x - 11, y - 13, 22, 10, 4, '#FFFFFF', '#CBD5E1', 1);

    const breathe = sleeping ? Math.sin(timeSec * 3.4 + room.index) * 1.1 : 0;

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
      lv >= 11 ? '#FEF08A' : 'rgba(255,255,255,0.85)',
      INK,
      1
    );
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

  const jitter = shake > 0 ? Math.sin(timeSec * 60) * shake * 3 : 0;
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

  // Энергетическое свечение дверей 13-16 уровней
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
    // 16 этапов эволюции двери
    const doorColors = [
      { fill: '#C2855A', trim: '#78350F' }, // 1 Фанерная
      { fill: '#B4693E', trim: '#78350F' }, // 2 Деревянная
      { fill: '#8C4D27', trim: '#D97706' }, // 3 Дубовая
      { fill: '#7C5841', trim: '#CBD5E1' }, // 4 Обитая железом
      { fill: '#64748B', trim: '#E2E8F0' }, // 5 Железная
      { fill: '#475569', trim: '#F59E0B' }, // 6 Стальная
      { fill: '#334155', trim: '#38BDF8' }, // 7 Бронедверь
      { fill: '#CBD5E1', trim: '#475569' }, // 8 Серебряная
      { fill: '#F59E0B', trim: '#FEF08A' }, // 9 Золотая
      { fill: '#818CF8', trim: '#E0E7FF' }, // 10 Кристальная
      { fill: '#38BDF8', trim: '#E0F2FE' }, // 11 Алмазная
      { fill: '#4C1D95', trim: '#C084FC' }, // 12 Обсидиановая
      { fill: '#EC4899', trim: '#FBCFE8' }, // 13 Плазма-щит
      { fill: '#6366F1', trim: '#67E8F9' }, // 14 Квантовая
      { fill: '#06B6D4', trim: '#FEF08A' }, // 15 Титановая
      { fill: '#E11D48', trim: '#FEF08A' }, // 16 Омега-барьер
    ];
    const pal = doorColors[Math.max(0, Math.min(15, room.doorLevel - 1))];

    fillStrokeRounded(ctx, cx - w / 2, cy - h / 2, w, h, 4, pal.fill, INK, 2);

    ctx.fillStyle = pal.trim;
    if (horizontal) {
      ctx.fillRect(cx - w / 2 + 5, cy - 2, w - 10, 4);
    } else {
      ctx.fillRect(cx - 2, cy - h / 2 + 5, 4, h - 10);
    }
  }

  const hpRatio = room.doorMaxHp > 0 ? room.doorHp / room.doorMaxHp : 1;
  if (hpRatio < 0.7) {
    ctx.strokeStyle = hpRatio < 0.3 ? '#FB7185' : '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 4);
    ctx.lineTo(cx + 1, cy + 1);
    ctx.lineTo(cx + 6, cy - 3);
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

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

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

  const isWeapon = building.type === 'turret' || building.type === 'tesla';
  if (isEmpd && isWeapon) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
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
      const kick = recoil * 3.5;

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
      }

      if (customGun) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(customGun, -16 - kick, -16, 32, 32);
        ctx.restore();
        return;
      }

      // 16 этапов эволюции турели
      const palette = [
        '#38BDF8', // 1
        '#0EA5E9', // 2
        '#22D3EE', // 3
        '#34D399', // 4
        '#10B981', // 5
        '#A3E635', // 6
        '#FACC15', // 7
        '#F59E0B', // 8
        '#FB923C', // 9
        '#F472B6', // 10
        '#E879F9', // 11
        '#C084FC', // 12
        '#F43F5E', // 13
        '#818CF8', // 14
        '#FEF08A', // 15
        '#FFFFFF', // 16
      ];
      const col = palette[Math.max(0, Math.min(15, level - 1))];

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      // Эволюция стволов: 1 -> 2 -> 3 ствола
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

      ctx.fillStyle = col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, level >= 10 ? 10 : 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Энергоядро на высоких уровнях (13-16)
      if (level >= 13) {
        ctx.fillStyle =
          level >= 16
            ? '#22D3EE'
            : `rgba(254, 240, 138, ${0.7 + Math.sin(timeSec * 10) * 0.3})`;
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(-3, -3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    case 'tesla': {
      // 6 этапов Тесла-вышки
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
      fillStrokeRounded(ctx, x - 8, y + 2, 16, 6, 3, '#B45309', INK, 1.4);
      fillStrokeRounded(ctx, x - 6, y - 5, 12, 6, 3, '#D97706', INK, 1.4);

      const pulse = 0.8 + Math.sin(timeSec * 12) * 0.2;
      ctx.fillStyle = `rgba(56, 189, 248, ${0.42 * pulse})`;
      ctx.beginPath();
      ctx.arc(x, y - 9, level >= 4 ? 11.5 : 10, 0, Math.PI * 2);
      ctx.fill();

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
      // 4 этапа Клевера удачи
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
        ctx.arc(x + ox, y + oy, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    case 'barricade': {
      // 10 этапов Баррикады
      const cols = [
        '#92400E', // 1 Тумба
        '#A16207', // 2 Шкаф-баррикада
        '#78350F', // 3 Дубовый щит
        '#64748B', // 4 Стальной блок
        '#475569', // 5 Бетонный дот
        '#334155', // 6 Бронестена
        '#1E293B', // 7 Композит-блок
        '#0EA5E9', // 8 Титан-щит
        '#22D3EE', // 9 Силовой куб
        '#7C3AED', // 10 Монолит
      ];
      const fill = cols[Math.max(0, Math.min(9, level - 1))];
      fillStrokeRounded(ctx, x - 16, y - 15, 32, 30, 6, fill, INK, 2.2);
      ctx.strokeStyle =
        level >= 9 ? '#FEF08A' : 'rgba(255,255,255,0.35)';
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
      // 10 этапов Приставки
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
      // 8 этапов Шахты
      const oreColors = [
        '#64748B', // 1 Уголь
        '#D97706', // 2 Медь
        '#94A3B8', // 3 Железо
        '#E2E8F0', // 4 Серебро
        '#FACC15', // 5 Золото
        '#34D399', // 6 Изумруд
        '#38BDF8', // 7 Алмаз
        '#E879F9', // 8 Неон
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

  if (isMe) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 14 + bob, 14, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.38)';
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
  isBloodMoon: boolean,
  nowMs: number,
  timeSec: number
): void {
  const customGhost = getDormAsset('ghost');
  const mId = ghost.monsterId ?? 'reaper';
  const isRaging = nowMs < ghost.rageUntil || isBloodMoon;
  const isPhaseShift = nowMs < (ghost.phaseShiftUntil ?? 0);
  const isSlowed = nowMs < ghost.slowUntil;
  const isStunned = nowMs < ghost.stunUntil;
  const isHealing = ghost.aiState === 'healing';
  const isRetreating = ghost.aiState === 'retreating';

  const hitElapsed = nowMs - ghost.lastAttackAt;
  const lunge =
    hitElapsed >= 0 && hitElapsed < 220
      ? Math.sin((hitElapsed / 220) * Math.PI) * 9
      : 0;

  const dir = ghost.facing === 'left' ? -1 : 1;
  const bob = Math.sin(timeSec * 6) * 3;
  const mx = x + dir * lunge;
  const my = y + bob;

  ctx.save();
  ctx.translate(mx, my);

  if (isPhaseShift) {
    ctx.globalAlpha = 0.52;
  }

  if (isRaging || isHealing || isSlowed || isPhaseShift) {
    const auraColor = isPhaseShift
      ? 'rgba(34, 211, 238, 0.45)'
      : isRaging
        ? 'rgba(244, 63, 94, 0.45)'
        : isHealing
          ? 'rgba(52, 211, 153, 0.38)'
          : 'rgba(56, 189, 248, 0.36)';
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(0, 0, 31 + Math.sin(timeSec * 10) * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 24 - bob * 0.5, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (customGhost) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.drawImage(customGhost, -22, -24, 44, 44);
    ctx.restore();
  } else {
    const scale = (mId === 'berserker' ? 1.1 : 1) + Math.min(0.14, (ghost.level - 1) * 0.008);
    ctx.save();
    ctx.scale(scale, scale);

    if (mId === 'vampire') {
      const flap = Math.sin(timeSec * 11) * 4;
      ctx.fillStyle = '#4C0519';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-29, -12 + flap);
      ctx.lineTo(-24, 6 + flap * 0.5);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(14, -4);
      ctx.lineTo(29, -12 + flap);
      ctx.lineTo(24, 6 + flap * 0.5);
      ctx.lineTo(14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const paletteMap = {
      reaper: { body: '#7C3AED', hi: '#C084FC', eye: '#FFFFFF', pupil: '#0F172A' },
      vampire: { body: '#9F1239', hi: '#FB7185', eye: '#FEF08A', pupil: '#DC2626' },
      phantom: { body: '#0891B2', hi: '#67E8F9', eye: '#ECFEFF', pupil: '#0284C7' },
      berserker: { body: '#C2410C', hi: '#FDBA74', eye: '#FEF08A', pupil: '#7F1D1D' },
      lich: { body: '#1D4ED8', hi: '#7DD3FC', eye: '#E0F2FE', pupil: '#0284C7' },
    } as const;

    const pal = paletteMap[mId];
    const bodyColor = isRaging && mId !== 'lich' ? '#E11D48' : pal.body;
    const sway = Math.sin(timeSec * 8) * 2.5;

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

    ctx.fillStyle = pal.hi;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(-5, -10, 7, 4, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = isPhaseShift ? 0.52 : 1;

    // Плавный рост рогов по 18 уровням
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

      for (let i = 0; i < 2; i += 1) {
        const ang = timeSec * 3.5 + i * Math.PI;
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 23, Math.sin(ang) * 14, 3.2, 0, Math.PI * 2);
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
      ctx.arc(0, -20 + Math.sin(timeSec * 8) * 2, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const thick = mId === 'berserker' ? 1.32 : 1;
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

    if (mId === 'reaper') {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(dir * 16, 12);
      ctx.lineTo(dir * 21, -14);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dir * 21, -14);
      ctx.quadraticCurveTo(dir * 32, -16, dir * 28, -5);
      ctx.lineTo(dir * 20, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const eyeShift = dir * 2.5;
    ctx.fillStyle = isRaging ? '#FEF08A' : pal.eye;
    ctx.beginPath();
    ctx.ellipse(-6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isRaging ? '#DC2626' : pal.pupil;
    ctx.beginPath();
    ctx.arc(-5.5 + eyeShift + dir, -2.5, 2, 0, Math.PI * 2);
    ctx.arc(6.5 + eyeShift + dir, -2.5, 2, 0, Math.PI * 2);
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

  // Полоса HP, уровень (до УР.18) и статус отступления/лечения
  const barW = 54;
  const barH = 6;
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

  if (isRetreating || isHealing) {
    const stText = isHealing ? 'ЛЕЧИТСЯ' : 'ОТСТУПАЕТ';
    ctx.font = '800 8px Inter, sans-serif';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.strokeText(stText, mx, by - 18);
    ctx.fillStyle = '#6EE7B7';
    ctx.fillText(stText, mx, by - 18);
  }
}

export function renderDormWorld(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  cam: CameraView,
  state: HauntedDormState,
  currentUid: string,
  myRoomIndex: number | null,
  myRunnerRoomIdx: number | null,
  selection: DormSelection | null,
  interpSurvivors: Record<string, WorldPos>,
  interpGhost: WorldPos,
  doorShakes: Record<number, number>,
  turretRecoils: Record<string, number>,
  projectiles: LocalProjectile[],
  lightningBolts: LightningBoltFx[],
  particles: LocalParticle[],
  floatingTexts: LocalFloatingText[],
  specialRings: SpecialRingFx[],
  joystick: JoystickVisual,
  nowMs: number,
  timeSec: number
): void {
  const isBloodMoon = nowMs < state.bloodMoonUntil;
  const isGoldRush = nowMs < (state.goldRushUntil ?? 0);

  ctx.clearRect(0, 0, viewW, viewH);
  ctx.fillStyle = '#0C0F1A';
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

  drawMapBase(ctx, minCol, maxCol, minRow, maxRow, timeSec);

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
      timeSec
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

  const survivors = state.survivors ?? {};
  Object.values(survivors).forEach((actor) => {
    if (!actor || actor.state !== 'running') return;
    const pos = interpSurvivors[actor.uid] ?? { x: actor.x, y: actor.y };
    drawRunningSurvivor(ctx, actor, pos.x, pos.y, actor.uid === currentUid, timeSec);
  });

  for (const ring of specialRings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - ring.progress);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 20 + ring.progress * 215, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawCartoonGhost(
    ctx,
    state.ghost,
    interpGhost.x,
    interpGhost.y,
    isBloodMoon,
    nowMs,
    timeSec
  );

  for (const bolt of lightningBolts) {
    const alpha = Math.max(0, bolt.life / bolt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = bolt.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(bolt.x1, bolt.y1);
    const segments = 5;
    for (let i = 1; i < segments; i += 1) {
      const t = i / segments;
      const mx =
        bolt.x1 + (bolt.x2 - bolt.x1) * t + (Math.random() - 0.5) * 14;
      const my =
        bolt.y1 + (bolt.y2 - bolt.y1) * t + (Math.random() - 0.5) * 14;
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(bolt.x2, bolt.y2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of projectiles) {
    const px = p.x + (p.tx - p.x) * p.progress;
    const py = p.y + (p.ty - p.y) * p.progress;

    ctx.save();
    ctx.fillStyle = p.glow;
    ctx.beginPath();
    ctx.arc(px, py, p.radius + 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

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

  if (isBloodMoon || isGoldRush) {
    ctx.save();
    const edgeGrad = ctx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      Math.min(viewW, viewH) * 0.3,
      viewW / 2,
      viewH / 2,
      Math.max(viewW, viewH) * 0.72
    );
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(
      1,
      isBloodMoon ? 'rgba(225, 29, 72, 0.24)' : 'rgba(250, 204, 21, 0.16)'
    );
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  if (joystick.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joystick.originX, joystick.originY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(139, 92, 246, 0.85)';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joystick.knobX, joystick.knobY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}