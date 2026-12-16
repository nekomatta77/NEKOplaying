import { getAvatarMeta } from '../../components/Avatars';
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

export interface EmpRingFx {
  x: number;
  y: number;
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

/**
 * Отрисовка базовой тайловой сетки (стены, коридоры, красный зал Призрака, стартовый холл).
 */
function drawMapBase(
  ctx: CanvasRenderingContext2D,
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  timeSec: number
): void {
  ctx.fillStyle = '#0D101B';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  for (let r = minRow; r <= maxRow; r += 1) {
    for (let c = minCol; c <= maxCol; c += 1) {
      const t = MAP_GRID[r * GRID_COLS + c];
      const wx = c * TILE_SIZE;
      const wy = r * TILE_SIZE;

      if (t === TILE_WALL) {
        // Тёмные объёмные стены общежития
        const hasFloorBelow =
          r + 1 < GRID_ROWS && MAP_GRID[(r + 1) * GRID_COLS + c] !== TILE_WALL;
        ctx.fillStyle = '#181E31';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
        if (hasFloorBelow) {
          // Фронтальная грань стены (даёт сочный псевдо-3D вид сверху как в оригинале)
          ctx.fillStyle = '#26304D';
          ctx.fillRect(wx, wy + TILE_SIZE - 14, TILE_SIZE, 14);
          ctx.fillStyle = '#334166';
          ctx.fillRect(wx, wy + TILE_SIZE - 16, TILE_SIZE, 3);
        }
        continue;
      }

      if (t === TILE_CORRIDOR) {
        const checker = ((c + r) & 1) === 0;
        ctx.fillStyle = checker ? '#232B42' : '#1E253A';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx + 0.5, wy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
        continue;
      }

      if (t === TILE_GHOST_ZONE) {
        const checker = ((c + r) & 1) === 0;
        ctx.fillStyle = checker ? '#341526' : '#2B1120';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
        continue;
      }

      if (t === TILE_ROOM) {
        ctx.fillStyle = '#4A3630';
        ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  // Центральный стартовый коврик в холле спавна игроков
  const spawnCenter = tileToWorldCenter(PLAYER_SPAWN_CENTER);
  ctx.save();
  ctx.fillStyle = 'rgba(139, 92, 246, 0.16)';
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
  ctx.lineWidth = 2;
  roundedRectPath(
    ctx,
    spawnCenter.x - 42,
    spawnCenter.y - 22,
    126,
    86,
    14
  );
  ctx.fill();
  ctx.stroke();
  ctx.font = '800 10px Rubik, Inter, sans-serif';
  ctx.fillStyle = 'rgba(221, 214, 254, 0.65)';
  ctx.textAlign = 'center';
  ctx.fillText('ХОЛЛ', spawnCenter.x + 21, spawnCenter.y + 24);
  ctx.restore();

  // Красный магический алтарь пробуждения и лечения Призрака наверху карты
  const altar = tileToWorldCenter(GHOST_SPAWN_TILE);
  const pulse = 0.88 + Math.sin(timeSec * 3.5) * 0.12;
  const grad = ctx.createRadialGradient(
    altar.x + 22,
    altar.y,
    6,
    altar.x + 22,
    altar.y,
    54 * pulse
  );
  grad.addColorStop(0, 'rgba(244, 63, 94, 0.55)');
  grad.addColorStop(0.6, 'rgba(168, 85, 247, 0.22)');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(altar.x + 22, altar.y, 56, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(altar.x + 22, altar.y);
  ctx.rotate(timeSec * 0.7);
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Рисует деревянный пол комнаты, коврик, слоты-клетки, бейдж размера и статус.
 */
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

  const isBroken = room.locked && !room.alive;
  const isEmpd = nowMs < room.empUntil;

  // Деревянные доски пола
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();

  const plankH = 14;
  for (let py = iy; py < iy + ih; py += plankH) {
    const idx = Math.floor((py - iy) / plankH);
    ctx.fillStyle = isBroken
      ? idx % 2 === 0
        ? '#261E2C'
        : '#1E1724'
      : idx % 2 === 0
        ? '#584137'
        : '#4E3930';
    ctx.fillRect(ix, py, iw, plankH - 1);
  }

  // Тёплая лампа в заселённой комнате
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
    lg.addColorStop(0, isMine ? 'rgba(254, 240, 138, 0.17)' : 'rgba(254, 240, 138, 0.1)');
    lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(ix, iy, iw, ih);
  }
  ctx.restore();

  // Внутренняя рамка комнаты (подсветка своей комнаты)
  ctx.strokeStyle = isMine
    ? '#8B5CF6'
    : isMyRunnerInside && !room.locked
      ? '#34D399'
      : isBroken
        ? '#4C1D2F'
        : '#374569';
  ctx.lineWidth = isMine ? 3 : 2;
  ctx.strokeRect(ix + 1, iy + 1, iw - 2, ih - 2);

  // Сетка доступных слотов под постройки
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

    if (!building) {
      // Пустая клетка пола — для хозяина комнаты показываем мягкую плитку с плюсиком
      if (isMine && room.alive) {
        fillStrokeRounded(
          ctx,
          tx + 5,
          ty + 5,
          TILE_SIZE - 10,
          TILE_SIZE - 10,
          7,
          isSelected ? 'rgba(253, 224, 71, 0.22)' : 'rgba(15, 23, 42, 0.28)',
          isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.18)',
          isSelected ? 2 : 1
        );
        ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.22)';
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
        // Чужие комнаты — еле заметная плитка, чтобы визуально читался размер комнаты!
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

  // Плашка размера комнаты, пока она свободна (чтобы игроки в забеге сразу видели VIP 15 / XL 19!)
  if (!room.locked) {
    const slotsCount = def.buildableTiles.length;
    const tagText = `${def.sizeTag} · ${slotsCount} мест`;
    ctx.font = '800 10px Rubik, Inter, sans-serif';
    const w = ctx.measureText(tagText).width + 14;
    const bx = ix + iw / 2 - w / 2;
    const by = iy + ih / 2 - 9;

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
  } else {
    // Табличка с именем хозяина на верхней стене комнаты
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
      isMine ? '#6D28D9' : isBroken ? '#3F1D2E' : '#1E293B',
      INK,
      1.4
    );
    ctx.fillStyle = isBroken ? '#FDA4AF' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(label, ix + iw / 2, by + 10.8);
  }

  // ЭМИ-эффект (синие искры на комнате, если Охотник отключил турели)
  if (isEmpd && room.alive) {
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + Math.sin(timeSec * 16) * 0.3})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(ix + 2, iy + 2, iw - 4, ih - 4);
    ctx.restore();
  }
}

/**
 * Мультяшная кровать (10 уровней эволюции) + спящий человечек под одеялом.
 */
function drawCartoonBed(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  room: DormRoomState,
  isSelected: boolean,
  timeSec: number
): void {
  const lv = room.bedLevel;
  const sleeping = room.locked && room.alive;

  const framePalette = [
    '#8B5A3C',
    '#A16207',
    '#0F766E',
    '#2563EB',
    '#7C3AED',
    '#DB2777',
    '#D97706',
    '#06B6D4',
    '#6366F1',
    '#E11D48',
  ];
  const blanketPalette = [
    '#3B82F6',
    '#10B981',
    '#F59E0B',
    '#EC4899',
    '#8B5CF6',
    '#EF4444',
    '#FBBF24',
    '#38BDF8',
    '#A855F7',
    '#22D3EE',
  ];

  const frame = framePalette[Math.min(9, lv - 1)];
  const blanket = blanketPalette[Math.min(9, lv - 1)];

  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, x - 21, y - 21, 42, 42, 9);
    ctx.stroke();
  }

  // Тень
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundedRectPath(ctx, x - 16, y - 16, 34, 36, 7);
  ctx.fill();

  // Каркас + матрас + подушка
  fillStrokeRounded(ctx, x - 18, y - 19, 36, 38, 7, frame, INK, 2);
  fillStrokeRounded(ctx, x - 14, y - 14, 28, 30, 5, '#F8FAFC', INK, 1.2);
  fillStrokeRounded(ctx, x - 11, y - 13, 22, 10, 4, '#FFFFFF', '#CBD5E1', 1);

  const breathe = sleeping ? Math.sin(timeSec * 3.4 + room.index) * 1.1 : 0;

  // Одеяло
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
    'rgba(255,255,255,0.85)',
    INK,
    1
  );

  // Спящий персонаж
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

    // Закрытые глазки
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x - 2.6, y - 7.5, 1.6, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 2.6, y - 7.5, 1.6, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // Летящие Zzz
    const zp = (timeSec * 0.85 + room.index * 0.37) % 1;
    ctx.save();
    ctx.globalAlpha = Math.sin(zp * Math.PI);
    ctx.font = '900 9.5px Rubik, sans-serif';
    ctx.fillStyle = '#BAE6FD';
    ctx.textAlign = 'center';
    ctx.fillText('Z', x + 12 + zp * 6, y - 11 - zp * 13);
    ctx.restore();
  }

  // Бейдж уровня кровати
  fillStrokeRounded(ctx, x - 11, y + 10, 22, 11, 5, '#0F172A', '#FBBF24', 1.1);
  ctx.font = '800 8px Inter, sans-serif';
  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'center';
  ctx.fillText(`У${lv}`, x, y + 18.2);
}

/**
 * Дверь комнаты (открытая при забеге, запертая с 10 уровнями эволюции, щитом и трещинами).
 */
function drawCartoonDoor(
  ctx: CanvasRenderingContext2D,
  def: DormRoomDef,
  room: DormRoomState,
  isSelected: boolean,
  shake: number,
  nowMs: number,
  timeSec: number
): void {
  const dc = tileToWorldCenter(def.doorTile);
  const horizontal = def.doorSide === 'north' || def.doorSide === 'south';

  // Пол в дверном проёме
  ctx.fillStyle = '#2B2F44';
  ctx.fillRect(
    def.doorTile.col * TILE_SIZE,
    def.doorTile.row * TILE_SIZE,
    TILE_SIZE,
    TILE_SIZE
  );

  // Если дверь не заперта или уже выбита — проход свободен
  if (!room.locked || !room.alive) {
    if (!room.locked) {
      // Створка распахнутой деревянной двери у косяка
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

  const doorColors = [
    { fill: '#B4693E', trim: '#78350F' }, // 1 дерево
    { fill: '#9A5B2C', trim: '#CBD5E1' }, // 2 дуб
    { fill: '#64748B', trim: '#E2E8F0' }, // 3 железо
    { fill: '#475569', trim: '#F59E0B' }, // 4 сталь
    { fill: '#CBD5E1', trim: '#64748B' }, // 5 серебро
    { fill: '#F59E0B', trim: '#FEF08A' }, // 6 золото
    { fill: '#38BDF8', trim: '#E0F2FE' }, // 7 алмаз
    { fill: '#4C1D95', trim: '#C084FC' }, // 8 обсидиан
    { fill: '#EC4899', trim: '#FBCFE8' }, // 9 плазма
    { fill: '#06B6D4', trim: '#FEF08A' }, // 10 титан
  ];
  const pal = doorColors[Math.min(9, room.doorLevel - 1)];

  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.6;
    roundedRectPath(ctx, cx - w / 2 - 4, cy - h / 2 - 4, w + 8, h + 8, 7);
    ctx.stroke();
  }

  // Активный Энергощит неуязвимости!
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

  fillStrokeRounded(ctx, cx - w / 2, cy - h / 2, w, h, 4, pal.fill, INK, 2);

  // Центральная полоса и замок
  ctx.fillStyle = pal.trim;
  if (horizontal) {
    ctx.fillRect(cx - w / 2 + 5, cy - 2, w - 10, 4);
  } else {
    ctx.fillRect(cx - 2, cy - h / 2 + 5, 4, h - 10);
  }

  // Трещины при повреждении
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

  // Полоса HP двери + уровень
  const barW = 42;
  const barH = 6;
  const bx = cx - barW / 2;
  const by = cy - h / 2 - 11;
  fillStrokeRounded(ctx, bx, by, barW, barH, 3, '#0F172A', INK, 1.2);
  const fw = Math.max(0, (barW - 2) * Math.min(1, hpRatio));
  ctx.fillStyle =
    hpRatio > 0.55 ? '#34D399' : hpRatio > 0.25 ? '#FBBF24' : '#F43F5E';
  roundedRectPath(ctx, bx + 1, by + 1, fw, barH - 2, 2);
  ctx.fill();
}

/**
 * Отрисовка всех 10 мультяшных зданий.
 */
function drawPlacedBuilding(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  building: PlacedBuilding,
  isSelected: boolean,
  roomAlive: boolean,
  isEmpd: boolean,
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

  // Базовая тень
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  drawBuildingSprite(ctx, x, y, building.type, building.level, ghostPos, recoil, timeSec);

  // Индикатор ЭМИ поверх отключённой турели
  if (isEmpd && building.type === 'turret') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8);
    ctx.lineTo(x + 8, y + 8);
    ctx.moveTo(x + 8, y - 8);
    ctx.lineTo(x - 8, y + 8);
    ctx.stroke();
  }

  // Уровень здания
  fillStrokeRounded(ctx, x + 5, y + 6, 14, 12, 4, '#0F172A', '#94A3B8', 1);
  ctx.font = '800 8px Inter, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(String(building.level), x + 12, y + 14.5);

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
      const palette = [
        '#38BDF8',
        '#22D3EE',
        '#34D399',
        '#A3E635',
        '#FBBF24',
        '#FB923C',
        '#F472B6',
        '#C084FC',
        '#F43F5E',
        '#FEF08A',
      ];
      const col = palette[Math.min(9, level - 1)];
      fillStrokeRounded(ctx, x - 14, y - 14, 28, 28, 7, '#334155', INK, 1.8);

      const angle = Math.atan2(ghostPos.y - y, ghostPos.x - x);
      const kick = recoil * 3.5;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (level >= 3) {
        fillStrokeRounded(ctx, 1 - kick, -6.5, 16, 4.5, 2, col, INK, 1.5);
        fillStrokeRounded(ctx, 1 - kick, 2, 16, 4.5, 2, col, INK, 1.5);
      } else {
        fillStrokeRounded(ctx, 1 - kick, -3.5, 16, 7, 3, col, INK, 1.6);
      }
      ctx.fillStyle = col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(-3, -3, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    case 'console': {
      // Игровая приставка / неоновый монитор
      fillStrokeRounded(ctx, x - 15, y - 12, 30, 24, 6, '#1E293B', INK, 1.8);
      fillStrokeRounded(
        ctx,
        x - 11,
        y - 8,
        22,
        13,
        3,
        level >= 4 ? '#38BDF8' : '#8B5CF6',
        INK,
        1.2
      );
      // Кнопки геймпада
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(x - 6, y + 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(x + 6, y + 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Молния на экране
      ctx.fillStyle = '#FEF08A';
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
      const oreColors = ['#D97706', '#CBD5E1', '#FACC15', '#38BDF8'];
      const ore = oreColors[Math.min(3, level - 1)];
      fillStrokeRounded(ctx, x - 14, y - 12, 28, 24, 6, '#44403C', INK, 1.8);
      // Кристаллы руды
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
      // Ремонтный стол с гаечным ключом и зелёным огоньком
      fillStrokeRounded(ctx, x - 14, y - 12, 28, 24, 6, '#065F46', INK, 1.8);
      ctx.fillStyle = '#34D399';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Крест ремонта
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x - 5, y - 1.8, 10, 3.6);
      ctx.fillRect(x - 1.8, y - 5, 3.6, 10);
      return;
    }

    case 'atm': {
      // Золотой банкомат
      fillStrokeRounded(ctx, x - 13, y - 15, 26, 30, 6, '#F59E0B', INK, 1.8);
      fillStrokeRounded(ctx, x - 9, y - 11, 18, 10, 3, '#0F172A', INK, 1);
      ctx.font = '900 10px Rubik, sans-serif';
      ctx.fillStyle = '#4ADE80';
      ctx.textAlign = 'center';
      ctx.fillText('$', x, y - 2.5);
      fillStrokeRounded(ctx, x - 8, y + 3, 16, 4, 2, '#FEF08A', INK, 1);
      return;
    }

    case 'thorns': {
      // Электрический разрядник
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#312E81', INK, 1.8);
      const pulse = 0.75 + Math.sin(timeSec * 8) * 0.25;
      ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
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
      // Белый ледяной холодильник
      fillStrokeRounded(ctx, x - 12, y - 15, 24, 30, 6, '#E0F2FE', INK, 1.8);
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 2);
      ctx.lineTo(x + 11, y - 2);
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(x, y + 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    case 'shield': {
      // Генератор энергощита
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#0C4A6E', INK, 1.8);
      ctx.fillStyle = '#38BDF8';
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
      // Капкан-сеть
      fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 7, '#3F2D20', INK, 1.8);
      ctx.strokeStyle = '#FDBA74';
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
      // Усилитель урона турелей
      fillStrokeRounded(ctx, x - 14, y - 14, 28, 28, 7, '#581C87', INK, 1.8);
      ctx.fillStyle = '#F43F5E';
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
  }
}

/**
 * Анимированный бегущий человечек (руки, ноги, цветная толстовка, глазки и ник сверху).
 */
function drawRunningSurvivor(
  ctx: CanvasRenderingContext2D,
  actor: SurvivorActor,
  x: number,
  y: number,
  isMe: boolean,
  timeSec: number
): void {
  const meta = getAvatarMeta(actor.avatar);
  const stride = actor.moving ? Math.sin(timeSec * 14) : 0;
  const bob = actor.moving ? Math.abs(Math.sin(timeSec * 14)) * 2.5 : 0;
  const dir = actor.facing === 'left' ? -1 : 1;

  ctx.save();
  ctx.translate(x, y - bob);

  // Подсветка под ногами текущего игрока
  if (isMe) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 14 + bob, 14, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Тень
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 14 + bob, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Бегущие ножки
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-4 + stride * 3.5, 11, 3.6, 0, Math.PI * 2);
  ctx.arc(4 - stride * 3.5, 11, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Тело / толстовка
  fillStrokeRounded(ctx, -9, -2, 18, 14, 6, meta.bgFrom, INK, 1.8);

  // Голова
  ctx.fillStyle = '#FDE68A';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, -8, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Шапочка в цвете аватара
  ctx.fillStyle = meta.accent;
  ctx.beginPath();
  ctx.arc(0, -10.5, 9.2, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Глазки (смотрят в сторону бега)
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-2.5 + dir * 2, -7.5, 1.6, 0, Math.PI * 2);
  ctx.arc(3 + dir * 2, -7.5, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Ник игрока над головой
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

/**
 * Выразительный мультяшный Призрак-Охотник.
 */
function drawCartoonGhost(
  ctx: CanvasRenderingContext2D,
  ghost: GhostState,
  x: number,
  y: number,
  nowMs: number,
  timeSec: number
): void {
  const isRaging = nowMs < ghost.rageUntil;
  const isSlowed = nowMs < ghost.slowUntil;
  const isStunned = nowMs < ghost.stunUntil;
  const isHealing = ghost.aiState === 'healing';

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

  if (isRaging || isHealing || isSlowed) {
    const auraColor = isRaging
      ? 'rgba(244, 63, 94, 0.45)'
      : isHealing
        ? 'rgba(52, 211, 153, 0.38)'
        : 'rgba(56, 189, 248, 0.36)';
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(0, 0, 30 + Math.sin(timeSec * 10) * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 24 - bob * 0.5, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyColor = isRaging
    ? '#E11D48'
    : isSlowed
      ? '#38BDF8'
      : ghost.level >= 7
        ? '#BE123C'
        : ghost.level >= 4
          ? '#9333EA'
          : '#7C3AED';
  const bodyHighlight = isRaging ? '#FB7185' : isSlowed ? '#BAE6FD' : '#C084FC';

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

  ctx.fillStyle = bodyHighlight;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.ellipse(-5, -10, 7, 4, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Рожки (растут до 12 уровня)
  const hornScale = 1 + Math.min(0.75, (ghost.level - 1) * 0.08);
  ctx.fillStyle = isRaging ? '#FDE047' : '#F59E0B';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(-11, -13);
  ctx.quadraticCurveTo(-19 * hornScale, -26 * hornScale, -7, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(11, -13);
  ctx.quadraticCurveTo(19 * hornScale, -26 * hornScale, 7, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Глаза + брови
  const eyeShift = dir * 2.5;
  ctx.fillStyle = isRaging ? '#FEF08A' : '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
  ctx.ellipse(6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isRaging ? '#DC2626' : '#0F172A';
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

  // Зубы
  ctx.fillStyle = '#1E102E';
  ctx.beginPath();
  ctx.arc(eyeShift, 5, 6.5, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-4 + eyeShift, 5);
  ctx.lineTo(-2 + eyeShift, 9);
  ctx.lineTo(0 + eyeShift, 5);
  ctx.lineTo(2 + eyeShift, 9);
  ctx.lineTo(4 + eyeShift, 5);
  ctx.closePath();
  ctx.fill();

  // Сеть капкана поверх обездвиженного Охотника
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

  // Полоска HP и уровень над головой
  const barW = 52;
  const barH = 6;
  const bx = mx - barW / 2;
  const by = my - 35;

  fillStrokeRounded(ctx, bx, by, barW, barH, 3, '#0F172A', INK, 1.4);
  const ratio =
    ghost.maxHp > 0 ? Math.max(0, Math.min(1, ghost.hp / ghost.maxHp)) : 0;
  ctx.fillStyle = isRaging ? '#FB7185' : '#F43F5E';
  roundedRectPath(ctx, bx + 1, by + 1, (barW - 2) * ratio, barH - 2, 2);
  ctx.fill();

  fillStrokeRounded(ctx, mx - 18, by - 14, 36, 13, 6, '#1E1B4B', '#C084FC', 1.2);
  ctx.font = '900 8.5px Inter, sans-serif';
  ctx.fillStyle = '#F5D0FE';
  ctx.textAlign = 'center';
  ctx.fillText(`УР.${ghost.level}`, mx, by - 4.5);
}

/**
 * Полный рендер кадра мира с камерой, фрустум-отсечением, персонажами и виртуальным джойстиком.
 */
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
  particles: LocalParticle[],
  floatingTexts: LocalFloatingText[],
  empRings: EmpRingFx[],
  joystick: JoystickVisual,
  nowMs: number,
  timeSec: number
): void {
  ctx.clearRect(0, 0, viewW, viewH);
  ctx.fillStyle = '#0D101B';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Видимые границы тайлов (оптимизация для 60 FPS на iPhone)
  const halfW = viewW / (2 * cam.zoom) + TILE_SIZE;
  const halfH = viewH / (2 * cam.zoom) + TILE_SIZE;
  const minCol = Math.max(0, Math.floor((cam.x - halfW) / TILE_SIZE));
  const maxCol = Math.min(GRID_COLS - 1, Math.ceil((cam.x + halfW) / TILE_SIZE));
  const minRow = Math.max(0, Math.floor((cam.y - halfH) / TILE_SIZE));
  const maxRow = Math.min(GRID_ROWS - 1, Math.ceil((cam.y + halfH) / TILE_SIZE));

  drawMapBase(ctx, minCol, maxCol, minRow, maxRow, timeSec);

  const dormRooms = state.dormRooms ?? {};

  // Комнаты, кровати, постройки и двери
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

  // Бегущие выжившие (люди и боты)
  const survivors = state.survivors ?? {};
  Object.values(survivors).forEach((actor) => {
    if (actor.state !== 'running') return;
    const pos = interpSurvivors[actor.uid] ?? { x: actor.x, y: actor.y };
    drawRunningSurvivor(ctx, actor, pos.x, pos.y, actor.uid === currentUid, timeSec);
  });

  // ЭМИ-волны Охотника
  for (const ring of empRings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - ring.progress);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 20 + ring.progress * 210, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Призрак-Охотник
  drawCartoonGhost(ctx, state.ghost, interpGhost.x, interpGhost.y, nowMs, timeSec);

  // Снаряды турелей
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

  // Всплывающие цифры урона / золота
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

  // Виртуальный джойстик поверх экрана (при тач-управлении на телефоне)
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