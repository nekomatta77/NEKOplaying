import { getAvatarMeta } from '../../components/Avatars';
import {
  ALTAR_POS,
  DOOR_LEVELS,
  MAP_HEIGHT,
  MAP_WIDTH,
  ROOM_LAYOUTS,
  type BuildingType,
  type DormRoomState,
  type HauntedDormState,
  type MonsterState,
  type RoomLayoutDef,
  type SlotBuilding,
} from './types';

export interface LocalProjectile {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  color: string;
  glow: string;
  isCryo: boolean;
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

export type MapSelection =
  | { kind: 'bed'; roomIndex: number }
  | { kind: 'door'; roomIndex: number }
  | { kind: 'slot'; roomIndex: number; slotIndex: number };

export type MapHitResult =
  | { kind: 'room'; roomIndex: number }
  | { kind: 'bed'; roomIndex: number }
  | { kind: 'door'; roomIndex: number }
  | { kind: 'slot'; roomIndex: number; slotIndex: number }
  | { kind: 'altar' }
  | null;

const INK = '#131724';

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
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

/**
 * Определяет, по какому элементу карты тапнул игрок.
 */
export function hitTestDormMap(
  x: number,
  y: number,
  phase: 'prep' | 'playing' | 'finished',
  myRoomIndex: number | null,
  isHunter: boolean
): MapHitResult {
  if (isHunter && phase === 'playing') {
    const dxA = x - ALTAR_POS.x;
    const dyA = y - ALTAR_POS.y;
    if (dxA * dxA + dyA * dyA <= 34 * 34) {
      return { kind: 'altar' };
    }
    for (const layout of ROOM_LAYOUTS) {
      if (
        x >= layout.x - 10 &&
        x <= layout.x + layout.w + 10 &&
        y >= layout.y &&
        y <= layout.y + layout.h
      ) {
        return { kind: 'door', roomIndex: layout.index };
      }
    }
    return null;
  }

  if (phase === 'prep') {
    for (const layout of ROOM_LAYOUTS) {
      if (
        x >= layout.x &&
        x <= layout.x + layout.w &&
        y >= layout.y &&
        y <= layout.y + layout.h
      ) {
        return { kind: 'room', roomIndex: layout.index };
      }
    }
    return null;
  }

  if (myRoomIndex === null) return null;
  const layout = ROOM_LAYOUTS[myRoomIndex];
  if (!layout) return null;

  // 1. Проверка двери (щедрый тач-хитбокс)
  if (
    Math.abs(x - layout.doorPos.x) <= 22 &&
    Math.abs(y - layout.doorPos.y) <= 28
  ) {
    return { kind: 'door', roomIndex: myRoomIndex };
  }

  // 2. Проверка кровати
  if (
    Math.abs(x - layout.bedPos.x) <= 28 &&
    Math.abs(y - layout.bedPos.y) <= 30
  ) {
    return { kind: 'bed', roomIndex: myRoomIndex };
  }

  // 3. Проверка 4 слотов постройки
  for (let i = 0; i < layout.slots.length; i += 1) {
    const s = layout.slots[i];
    if (Math.abs(x - s.x) <= 24 && Math.abs(y - s.y) <= 22) {
      return { kind: 'slot', roomIndex: myRoomIndex, slotIndex: i };
    }
  }

  return null;
}

/**
 * Центральный коридор со сланцевой плиткой, факелами и алтарём призрака.
 */
function drawCorridorAndAltar(ctx: CanvasRenderingContext2D, timeSec: number): void {
  // Тёмный пол коридора
  ctx.fillStyle = '#181E30';
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  // Шахматная плитка в центральном коридоре
  const tileSize = 26;
  for (let gx = 156; gx < 264; gx += tileSize) {
    for (let gy = 12; gy < MAP_HEIGHT - 12; gy += tileSize) {
      const alt = ((Math.floor(gx / tileSize) + Math.floor(gy / tileSize)) & 1) === 0;
      ctx.fillStyle = alt ? '#1F2740' : '#1A2136';
      ctx.fillRect(gx + 1, gy + 1, tileSize - 2, tileSize - 2);
    }
  }

  // Ковровая дорожка по центру коридора
  fillStrokeRounded(ctx, 196, 84, 28, 504, 10, '#2B2246', '#3E3168', 1.5);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(202, 92);
  ctx.lineTo(202, 580);
  ctx.moveTo(218, 92);
  ctx.lineTo(218, 580);
  ctx.stroke();

  // Алтарь лечения Охотника наверху коридора
  const pulse = 0.85 + Math.sin(timeSec * 3.2) * 0.15;
  const altarGrad = ctx.createRadialGradient(
    ALTAR_POS.x,
    ALTAR_POS.y,
    4,
    ALTAR_POS.x,
    ALTAR_POS.y,
    36 * pulse
  );
  altarGrad.addColorStop(0, 'rgba(192, 132, 252, 0.65)');
  altarGrad.addColorStop(0.55, 'rgba(124, 58, 237, 0.28)');
  altarGrad.addColorStop(1, 'rgba(124, 58, 237, 0)');
  ctx.fillStyle = altarGrad;
  ctx.beginPath();
  ctx.arc(ALTAR_POS.x, ALTAR_POS.y, 38, 0, Math.PI * 2);
  ctx.fill();

  // Каменный круг алтаря + вращающиеся руны
  ctx.save();
  ctx.translate(ALTAR_POS.x, ALTAR_POS.y);
  ctx.fillStyle = '#251D3D';
  ctx.strokeStyle = '#A855F7';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.rotate(timeSec * 0.6);
  ctx.strokeStyle = 'rgba(233, 213, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Кристалл в центре
  ctx.fillStyle = '#E879F9';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, 8);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Уютная комната с деревянным полом, стенами, ковриком и дверным проёмом.
 */
function drawRoomShell(
  ctx: CanvasRenderingContext2D,
  layout: RoomLayoutDef,
  room: DormRoomState,
  isMine: boolean,
  isPrep: boolean,
  timeSec: number
): void {
  const { x, y, w, h, side } = layout;
  const isOccupied = Boolean(room.ownerUid);
  const isBroken = isOccupied && !room.alive;

  // Внешняя тень комнаты
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  roundedRectPath(ctx, x + 2, y + 4, w, h, 14);
  ctx.fill();

  // Тёплый деревянный пол (или потемневший, если комнату сломали)
  fillStrokeRounded(
    ctx,
    x + 6,
    y + 6,
    w - 12,
    h - 12,
    10,
    isBroken ? '#221C29' : '#3C2D2B',
    'transparent',
    0
  );

  // Доски деревянного пола
  ctx.save();
  roundedRectPath(ctx, x + 7, y + 7, w - 14, h - 14, 9);
  ctx.clip();

  const plankH = 18;
  for (let py = y + 6; py < y + h - 6; py += plankH) {
    const idx = Math.floor((py - y) / plankH);
    ctx.fillStyle = isBroken
      ? idx % 2 === 0
        ? '#261E2E'
        : '#1E1826'
      : idx % 2 === 0
        ? '#4D3831'
        : '#43302B';
    ctx.fillRect(x + 6, py, w - 12, plankH - 1);
  }

  // Тёплый овальный коврик по центру комнаты
  ctx.fillStyle = isBroken
    ? 'rgba(71, 85, 105, 0.25)'
    : isMine
      ? 'rgba(139, 92, 246, 0.34)'
      : 'rgba(56, 189, 248, 0.2)';
  ctx.strokeStyle = isMine ? 'rgba(196, 181, 253, 0.45)' : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h / 2 + 2, 34, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Мягкий тёплый свет лампы в живой комнате
  if (!isBroken && isOccupied) {
    const light = ctx.createRadialGradient(
      x + w / 2,
      y + h / 2,
      8,
      x + w / 2,
      y + h / 2,
      86
    );
    light.addColorStop(0, 'rgba(254, 240, 138, 0.13)');
    light.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = light;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();

  // Мультяшные толстые стены комнаты
  ctx.lineWidth = 7;
  ctx.strokeStyle = isMine ? '#6D4AFF' : isBroken ? '#3B2838' : '#33415C';
  roundedRectPath(ctx, x + 3, y + 3, w - 6, h - 6, 13);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  roundedRectPath(ctx, x, y, w, h, 15);
  ctx.stroke();

  // Вырез под дверной проём на стене к коридору
  const doorWallX = side === 'left' ? x + w - 9 : x - 2;
  ctx.fillStyle = '#1E253B';
  ctx.fillRect(doorWallX, layout.doorPos.y - 22, 12, 44);

  // Во время выбора комнаты — пульсирующая подсказка на свободных комнатах
  if (isPrep && !isOccupied) {
    const glowAlpha = 0.25 + Math.sin(timeSec * 4 + layout.index) * 0.14;
    ctx.fillStyle = `rgba(52, 211, 153, ${glowAlpha})`;
    roundedRectPath(ctx, x + 8, y + 8, w - 16, h - 16, 10);
    ctx.fill();

    ctx.font = '800 12px Rubik, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#A7F3D0';
    ctx.fillText('СВОБОДНО', x + w / 2, y + h / 2 + 4);
  }

  // Бейдж имени владельца внизу комнаты
  if (isOccupied) {
    const label = room.ownerName.slice(0, 11);
    ctx.font = '700 10px Inter, sans-serif';
    const textW = Math.min(112, ctx.measureText(label).width + 14);
    const bx = x + w / 2 - textW / 2;
    const by = y + h - 12;

    fillStrokeRounded(
      ctx,
      bx,
      by,
      textW,
      16,
      8,
      isMine ? '#6D28D9' : isBroken ? '#3F1D2E' : '#1E293B',
      INK,
      1.5
    );
    ctx.fillStyle = isBroken ? '#FDA4AF' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, by + 11.5);
  }
}

/**
 * Мультяшная кровать (эволюционирует от 1 до 6 уровня) + милый спящий персонаж под одеялом.
 */
function drawCartoonBed(
  ctx: CanvasRenderingContext2D,
  layout: RoomLayoutDef,
  room: DormRoomState,
  isSelected: boolean,
  timeSec: number
): void {
  const { x, y } = layout.bedPos;
  const lv = room.bedLevel;
  const isSleeping = Boolean(room.ownerUid) && room.alive;

  const frameColors = [
    '#925B3A', // Lv1 дерево
    '#B45309', // Lv2 дуб
    '#0F766E', // Lv3 бирюза
    '#6D28D9', // Lv4 фиолетовый
    '#D97706', // Lv5 золото
    '#0284C7', // Lv6 кибер
  ];
  const blanketColors = [
    '#3B82F6',
    '#10B981',
    '#EC4899',
    '#8B5CF6',
    '#F59E0B',
    '#22D3EE',
  ];

  const frameColor = frameColors[Math.min(5, lv - 1)];
  const blanketColor = blanketColors[Math.min(5, lv - 1)];

  // Подсветка выбранной кровати
  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, x - 25, y - 27, 50, 54, 12);
    ctx.stroke();
  }

  // Тень под кроватью
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundedRectPath(ctx, x - 20, y - 21, 42, 48, 9);
  ctx.fill();

  // Каркас кровати + изголовье
  fillStrokeRounded(ctx, x - 21, y - 24, 42, 48, 9, frameColor, INK, 2);
  // Матрас
  fillStrokeRounded(ctx, x - 17, y - 18, 34, 38, 6, '#F8FAFC', INK, 1.5);
  // Пушистая подушка
  fillStrokeRounded(ctx, x - 13, y - 16, 26, 13, 5, '#FFFFFF', '#CBD5E1', 1.2);

  // Анимация дыхания одеяла
  const breathe = isSleeping ? Math.sin(timeSec * 3.2 + layout.index) * 1.3 : 0;

  // Одеяло с отворотом
  fillStrokeRounded(
    ctx,
    x - 17,
    y - 3 - breathe * 0.4,
    34,
    24 + breathe * 0.4,
    6,
    blanketColor,
    INK,
    1.8
  );
  // Белый отворот одеяла
  fillStrokeRounded(
    ctx,
    x - 16,
    y - 4 - breathe * 0.4,
    32,
    6,
    3,
    'rgba(255,255,255,0.85)',
    INK,
    1.2
  );

  // Милый спящий персонаж на подушке!
  if (isSleeping) {
    const avatarMeta = getAvatarMeta(room.ownerAvatar);

    // Голова
    ctx.fillStyle = '#FDE68A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y - 10, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Шапочка / волосы в цвете аватара
    ctx.fillStyle = avatarMeta.accent;
    ctx.beginPath();
    ctx.arc(x, y - 12.5, 9.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Милые закрытые спящие глазки (U U)
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x - 3.3, y - 9.5, 2, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 3.3, y - 9.5, 2, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // Румянец на щёчках
    ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
    ctx.beginPath();
    ctx.arc(x - 5.5, y - 7.5, 1.8, 0, Math.PI * 2);
    ctx.arc(x + 5.5, y - 7.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Плывущие Zzz
    const zPhase = (timeSec * 0.8 + layout.index * 0.4) % 1;
    ctx.save();
    ctx.globalAlpha = Math.sin(zPhase * Math.PI);
    ctx.font = '900 10px Rubik, sans-serif';
    ctx.fillStyle = '#BAE6FD';
    ctx.textAlign = 'center';
    ctx.fillText('Z', x + 14 + zPhase * 7, y - 14 - zPhase * 15);
    ctx.restore();
  }

  // Мини-бейдж уровня кровати
  fillStrokeRounded(ctx, x - 11, y + 14, 22, 12, 5, '#0F172A', '#FBBF24', 1.2);
  ctx.font = '800 8.5px Inter, sans-serif';
  ctx.fillStyle = '#FDE68A';
  ctx.textAlign = 'center';
  ctx.fillText(`У${lv}`, x, y + 23);
}

/**
 * Мультяшная дверь (эволюция 6 уровней + динамические трещины + полоска HP).
 */
function drawCartoonDoor(
  ctx: CanvasRenderingContext2D,
  layout: RoomLayoutDef,
  room: DormRoomState,
  isSelected: boolean,
  shakeAmount: number,
  timeSec: number
): void {
  const { x, y } = layout.doorPos;
  const occupied = Boolean(room.ownerUid);

  if (occupied && !room.alive) {
    // Выбитая дверь — тёмный проём с обломками
    ctx.fillStyle = '#0F111A';
    ctx.fillRect(x - 6, y - 20, 12, 40);
    return;
  }

  const shakeX = shakeAmount > 0 ? Math.sin(timeSec * 55) * shakeAmount * 3 : 0;
  const dx = x - 7 + shakeX;
  const dy = y - 21;
  const dw = 14;
  const dh = 42;

  const lv = room.doorLevel;
  const styles = [
    { fill: '#B4693E', trim: '#78350F' }, // Lv1 Дерево
    { fill: '#9A5B2C', trim: '#94A3B8' }, // Lv2 Дуб с ковкой
    { fill: '#64748B', trim: '#CBD5E1' }, // Lv3 Железо
    { fill: '#334155', trim: '#F59E0B' }, // Lv4 Сталь
    { fill: '#1E293B', trim: '#38BDF8' }, // Lv5 Титан
    { fill: '#06B6D4', trim: '#FEF08A' }, // Lv6 Энергобарьер
  ];
  const st = styles[Math.min(5, lv - 1)];

  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, dx - 4, dy - 4, dw + 8, dh + 8, 7);
    ctx.stroke();
  }

  // Свечение энергобарьера на 6 уровне
  if (lv >= 6) {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
    roundedRectPath(ctx, dx - 4, dy - 3, dw + 8, dh + 6, 6);
    ctx.fill();
  }

  fillStrokeRounded(ctx, dx, dy, dw, dh, 4, st.fill, INK, 2);

  // Поперечные планки / ребра жёсткости
  ctx.fillStyle = st.trim;
  ctx.fillRect(dx + 2, dy + 8, dw - 4, 4);
  ctx.fillRect(dx + 2, dy + dh - 12, dw - 4, 4);

  // Дверная ручка или энергоядро
  ctx.fillStyle = lv >= 5 ? '#67E8F9' : '#FDE047';
  ctx.beginPath();
  ctx.arc(dx + dw / 2, dy + dh / 2, lv >= 5 ? 3.2 : 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Динамические трещины при уроне
  const hpRatio = room.doorMaxHp > 0 ? room.doorHp / room.doorMaxHp : 1;
  if (hpRatio < 0.65) {
    ctx.strokeStyle = hpRatio < 0.3 ? '#FB7185' : '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(dx + 2, dy + 14);
    ctx.lineTo(dx + 9, dy + 20);
    ctx.lineTo(dx + 5, dy + 28);
    ctx.stroke();
  }

  // Полоска HP двери (всегда видна, если дверь повреждена или уровень > 1)
  if (occupied && (hpRatio < 0.99 || lv > 1)) {
    const barW = 36;
    const barH = 5;
    const barX = layout.side === 'left' ? x - barW - 10 : x + 10;
    const barY = y - 28;

    fillStrokeRounded(ctx, barX, barY, barW, barH, 3, '#0F172A', INK, 1.2);
    const fillW = Math.max(0, (barW - 2) * Math.min(1, hpRatio));
    ctx.fillStyle =
      hpRatio > 0.55 ? '#34D399' : hpRatio > 0.25 ? '#FBBF24' : '#F43F5E';
    roundedRectPath(ctx, barX + 1, barY + 1, fillW, barH - 2, 2);
    ctx.fill();
  }
}

/**
 * Слот внутри комнаты + мультяшная постройка (Турель, Генератор, Рем-дрон, Крио).
 */
function drawRoomSlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  building: SlotBuilding | null,
  isMine: boolean,
  isSelected: boolean,
  isAlive: boolean,
  turretAngle: number,
  recoil: number,
  timeSec: number
): void {
  const half = 17;

  // Основание плитки
  if (!building) {
    if (isMine && isAlive) {
      ctx.save();
      ctx.fillStyle = isSelected
        ? 'rgba(253, 224, 71, 0.16)'
        : 'rgba(15, 23, 42, 0.32)';
      ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = isSelected ? 2.2 : 1.3;
      ctx.setLineDash(isSelected ? [] : [4, 4]);
      roundedRectPath(ctx, x - half, y - half, half * 2, half * 2, 8);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Мягкий плюсик
      ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + 5, y);
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x, y + 5);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // Подсветка выделенной постройки
  if (isSelected) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.4;
    roundedRectPath(ctx, x - half - 3, y - half - 3, (half + 3) * 2, (half + 3) * 2, 10);
    ctx.stroke();
  }

  ctx.save();
  if (!isAlive) {
    ctx.globalAlpha = 0.45;
  }

  // Тень под постройкой
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  drawBuildingArt(ctx, x, y, building.type, building.level, turretAngle, recoil, timeSec);

  // Маленький кружок уровня в правом нижнем углу постройки
  fillStrokeRounded(ctx, x + 5, y + 6, 13, 12, 4, '#0F172A', '#94A3B8', 1.1);
  ctx.font = '800 8px Inter, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(String(building.level), x + 11.5, y + 14.5);

  ctx.restore();
}

function drawBuildingArt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  type: BuildingType,
  level: number,
  turretAngle: number,
  recoil: number,
  timeSec: number
): void {
  if (type === 'turret') {
    const palette = [
      { body: '#38BDF8', barrel: '#0284C7' },
      { body: '#34D399', barrel: '#059669' },
      { body: '#FBBF24', barrel: '#D97706' },
      { body: '#C084FC', barrel: '#7C3AED' },
      { body: '#FB7185', barrel: '#E11D48' },
      { body: '#FEF08A', barrel: '#06B6D4' },
    ];
    const p = palette[Math.min(5, level - 1)];

    // Платформа турели
    fillStrokeRounded(ctx, x - 14, y - 14, 28, 28, 8, '#334155', INK, 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turretAngle);

    // Ствол (на Lv2+ двойной, на Lv5+ плазменный широкий)
    const kick = recoil * 3.5;
    if (level >= 2) {
      fillStrokeRounded(ctx, 2 - kick, -6.5, 16, 4.5, 2, p.barrel, INK, 1.6);
      fillStrokeRounded(ctx, 2 - kick, 2, 16, 4.5, 2, p.barrel, INK, 1.6);
    } else {
      fillStrokeRounded(ctx, 2 - kick, -3.5, 16, 7, 3, p.barrel, INK, 1.8);
    }

    // Купол турели с бликом
    ctx.fillStyle = p.body;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-3, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (type === 'generator') {
    const pulse = 0.8 + Math.sin(timeSec * 6) * 0.2;
    fillStrokeRounded(ctx, x - 14, y - 14, 28, 28, 8, '#1E293B', INK, 2);

    // Энергетическое ядро
    ctx.fillStyle = `rgba(250, 204, 21, ${0.25 * pulse})`;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = level >= 3 ? '#38BDF8' : '#FACC15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Значок молнии внутри
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x + 1, y - 5);
    ctx.lineTo(x - 4, y + 1);
    ctx.lineTo(x, y + 1);
    ctx.lineTo(x - 1, y + 5.5);
    ctx.lineTo(x + 4, y - 1);
    ctx.lineTo(x, y - 1);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (type === 'repair') {
    const hover = Math.sin(timeSec * 5) * 2;
    // База дрона
    fillStrokeRounded(ctx, x - 12, y - 10, 24, 22, 8, '#1E293B', INK, 1.8);

    // Парящий милый круглый робот-инженер
    ctx.fillStyle = '#34D399';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 2 + hover, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Визор робота с улыбчивыми глазами
    fillStrokeRounded(ctx, x - 6.5, y - 5 + hover, 13, 6, 3, '#0F172A', 'transparent', 0);
    ctx.fillStyle = '#6EE7B7';
    ctx.fillRect(x - 4, y - 3 + hover, 2.5, 2.5);
    ctx.fillRect(x + 1.5, y - 3 + hover, 2.5, 2.5);
    return;
  }

  // Крио-башня (ледяной кристалл + вращающиеся льдинки)
  fillStrokeRounded(ctx, x - 13, y - 13, 26, 26, 8, '#0C4A6E', INK, 2);

  ctx.fillStyle = '#7DD3FC';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x + 9, y);
  ctx.lineTo(x, y + 11);
  ctx.lineTo(x - 9, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Внутренний ледяной блик
  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.moveTo(x, y - 8);
  ctx.lineTo(x + 4, y - 1);
  ctx.lineTo(x, y + 2);
  ctx.lineTo(x - 4, y - 1);
  ctx.closePath();
  ctx.fill();

  // Орбитальная снежинка
  const ox = x + Math.cos(timeSec * 3.5) * 12;
  const oy = y + Math.sin(timeSec * 3.5) * 12;
  ctx.fillStyle = '#BAE6FD';
  ctx.beginPath();
  ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Выразительный мультяшный Призрак-Охотник с плащом, рогами, глазами, клыками и анимацией удара.
 */
function drawCartoonMonster(
  ctx: CanvasRenderingContext2D,
  monster: MonsterState,
  x: number,
  y: number,
  nowMs: number,
  timeSec: number
): void {
  const isRaging = nowMs < monster.rageUntil;
  const isSlowed = nowMs < monster.slowUntil;
  const isHealing = monster.aiState === 'healing';
  const hitElapsed = nowMs - monster.lastAttackAt;
  const lunge =
    hitElapsed >= 0 && hitElapsed < 220
      ? Math.sin((hitElapsed / 220) * Math.PI) * 9
      : 0;

  const dir = monster.facing === 'left' ? -1 : 1;
  const bob = Math.sin(timeSec * 6) * 3;
  const mx = x + dir * lunge;
  const my = y + bob;

  ctx.save();
  ctx.translate(mx, my);

  // Аура ярости / лечения / замедления
  if (isRaging || isHealing || isSlowed) {
    const auraColor = isRaging
      ? 'rgba(244, 63, 94, 0.42)'
      : isHealing
        ? 'rgba(52, 211, 153, 0.38)'
        : 'rgba(56, 189, 248, 0.36)';
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(0, 0, 29 + Math.sin(timeSec * 10) * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Тень на полу
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 24 - bob * 0.5, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Тело-плащ с волнистым нижним краем
  const bodyColor = isRaging
    ? '#E11D48'
    : isSlowed
      ? '#38BDF8'
      : monster.level >= 5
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

  // Верхний мультяшный блик на голове
  ctx.fillStyle = bodyHighlight;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.ellipse(-5, -10, 7, 4, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Рожки (растут с уровнем монстра!)
  const hornScale = 1 + Math.min(0.65, (monster.level - 1) * 0.11);
  ctx.fillStyle = isRaging ? '#FDE047' : '#F59E0B';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  // Левый рог
  ctx.beginPath();
  ctx.moveTo(-11, -13);
  ctx.quadraticCurveTo(-19 * hornScale, -26 * hornScale, -7, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Правый рог
  ctx.beginPath();
  ctx.moveTo(11, -13);
  ctx.quadraticCurveTo(19 * hornScale, -26 * hornScale, 7, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Светящиеся глаза + злые брови (смещаются по направлению взгляда)
  const eyeShift = dir * 2.5;
  ctx.fillStyle = isRaging ? '#FEF08A' : '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
  ctx.ellipse(6 + eyeShift, -3, 4.2, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Зрачки
  ctx.fillStyle = isRaging ? '#DC2626' : '#0F172A';
  ctx.beginPath();
  ctx.arc(-5.5 + eyeShift + dir, -2.5, 2, 0, Math.PI * 2);
  ctx.arc(6.5 + eyeShift + dir, -2.5, 2, 0, Math.PI * 2);
  ctx.fill();

  // Хмурые мультяшные брови
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11 + eyeShift, -9);
  ctx.lineTo(-2 + eyeShift, -6);
  ctx.moveTo(11 + eyeShift, -9);
  ctx.lineTo(2 + eyeShift, -6);
  ctx.stroke();

  // Зубастая улыбка с клыками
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

  // Парящий кулак-коготь при ударе по двери
  if (lunge > 1) {
    ctx.fillStyle = bodyHighlight;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dir * 20, 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // Над головой: уровень + полоса здоровья
  const barW = 48;
  const barH = 6;
  const bx = mx - barW / 2;
  const by = my - 35;

  fillStrokeRounded(ctx, bx, by, barW, barH, 3, '#0F172A', INK, 1.4);
  const ratio = monster.maxHp > 0 ? Math.max(0, Math.min(1, monster.hp / monster.maxHp)) : 0;
  ctx.fillStyle = isRaging ? '#FB7185' : '#F43F5E';
  roundedRectPath(ctx, bx + 1, by + 1, (barW - 2) * ratio, barH - 2, 2);
  ctx.fill();

  fillStrokeRounded(ctx, mx - 16, by - 14, 32, 13, 6, '#1E1B4B', '#C084FC', 1.2);
  ctx.font = '900 8.5px Inter, sans-serif';
  ctx.fillStyle = '#F5D0FE';
  ctx.textAlign = 'center';
  ctx.fillText(`УР.${monster.level}`, mx, by - 4.5);
}

/**
 * Главная функция отрисовки всей сцены «Ночной общаги» на Canvas.
 */
export function drawDormScene(
  ctx: CanvasRenderingContext2D,
  state: HauntedDormState,
  monsterPos: { x: number; y: number },
  myRoomIndex: number | null,
  selection: MapSelection | null,
  doorShakes: Record<number, number>,
  turretRecoils: Record<string, number>,
  projectiles: LocalProjectile[],
  particles: LocalParticle[],
  floatingTexts: LocalFloatingText[],
  nowMs: number,
  timeSec: number
): void {
  ctx.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  drawCorridorAndAltar(ctx, timeSec);

  // Отрисовка всех 6 комнат
  for (const layout of ROOM_LAYOUTS) {
    const room = state.dormRooms[String(layout.index)];
    if (!room) continue;

    const isMine = myRoomIndex === layout.index;
    drawRoomShell(ctx, layout, room, isMine, state.phase === 'prep', timeSec);

    const bedSelected =
      selection?.kind === 'bed' && selection.roomIndex === layout.index;
    const doorSelected =
      selection?.kind === 'door' && selection.roomIndex === layout.index;

    drawCartoonBed(ctx, layout, room, bedSelected, timeSec);
    drawCartoonDoor(
      ctx,
      layout,
      room,
      doorSelected,
      doorShakes[layout.index] ?? 0,
      timeSec
    );

    // 4 слота построек
    const slots = room.slots ?? {};
    for (let sIdx = 0; sIdx < layout.slots.length; sIdx += 1) {
      const pos = layout.slots[sIdx];
      const building = slots[String(sIdx)] ?? null;
      const slotSelected =
        selection?.kind === 'slot' &&
        selection.roomIndex === layout.index &&
        selection.slotIndex === sIdx;

      const angle = Math.atan2(monsterPos.y - pos.y, monsterPos.x - pos.x);
      const recoil = turretRecoils[`${layout.index}-${sIdx}`] ?? 0;

      // Зелёный луч лечения от Рем-дрона к двери, если дверь повреждена
      if (
        building?.type === 'repair' &&
        room.alive &&
        room.doorHp < room.doorMaxHp
      ) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -timeSec * 24;
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(layout.doorPos.x, layout.doorPos.y);
        ctx.stroke();
        ctx.restore();
      }

      drawRoomSlot(
        ctx,
        pos.x,
        pos.y,
        building,
        isMine,
        slotSelected,
        room.alive,
        angle,
        recoil,
        timeSec
      );
    }
  }

  // Монстр (появляется и двигается после prep, а во время prep парит над алтарём)
  drawCartoonMonster(
    ctx,
    state.monster,
    monsterPos.x,
    monsterPos.y,
    nowMs,
    timeSec
  );

  // Снаряды турелей и крио-башен
  for (const p of projectiles) {
    const px = p.x + (p.tx - p.x) * p.progress;
    const py = p.y + (p.ty - p.y) * p.progress;

    ctx.save();
    ctx.fillStyle = p.glow;
    ctx.beginPath();
    ctx.arc(px, py, p.isCryo ? 7 : 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, p.isCryo ? 4.2 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Мультяшные частицы (искры, щепки, звёздочки)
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
}

export function getDoorLabel(level: number): string {
  return DOOR_LEVELS[Math.max(0, Math.min(DOOR_LEVELS.length - 1, level - 1))].name;
}