import {
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  tileKey,
  type DoorSide,
  type DormRoomDef,
  type DormRoomState,
  type TilePos,
  type WorldPos,
} from './types';

export const TILE_WALL = 0;
export const TILE_CORRIDOR = 1;
export const TILE_ROOM = 2;
export const TILE_DOOR = 3;
export const TILE_GHOST_ZONE = 4;

export const GHOST_SPAWN_TILE: TilePos = { col: 14, row: 2 };
export const PLAYER_SPAWN_CENTER: TilePos = { col: 14, row: 17 };

export const PLAYER_SPAWN_TILES: readonly TilePos[] = [
  { col: 14, row: 17 },
  { col: 15, row: 17 },
  { col: 14, row: 18 },
  { col: 15, row: 18 },
  { col: 13, row: 17 },
  { col: 16, row: 18 },
];

function createRoomDef(cfg: {
  index: number;
  name: string;
  sizeTag: 'S' | 'M' | 'L' | 'XL';
  wallX: number;
  wallY: number;
  wallW: number;
  wallH: number;
  doorTile: TilePos;
  doorSide: DoorSide;
  bedTile: TilePos;
}): DormRoomDef {
  const innerX = cfg.wallX + 1;
  const innerY = cfg.wallY + 1;
  const innerW = cfg.wallW - 2;
  const innerH = cfg.wallH - 2;

  const outsideOffset: Record<DoorSide, TilePos> = {
    north: { col: 0, row: -1 },
    south: { col: 0, row: 1 },
    east: { col: 1, row: 0 },
    west: { col: -1, row: 0 },
  };
  const off = outsideOffset[cfg.doorSide];
  const outsideTile: TilePos = {
    col: cfg.doorTile.col + off.col,
    row: cfg.doorTile.row + off.row,
  };
  const insideTile: TilePos = {
    col: cfg.doorTile.col - off.col,
    row: cfg.doorTile.row - off.row,
  };

  const buildableTiles: TilePos[] = [];
  for (let r = innerY; r < innerY + innerH; r += 1) {
    for (let c = innerX; c < innerX + innerW; c += 1) {
      if (c === cfg.bedTile.col && r === cfg.bedTile.row) continue;
      buildableTiles.push({ col: c, row: r });
    }
  }

  return {
    ...cfg,
    innerX,
    innerY,
    innerW,
    innerH,
    outsideTile,
    insideTile,
    buildableTiles,
  };
}

export const DORM_ROOMS: readonly DormRoomDef[] = [
  // 0: Северо-западный угол — VIP 4×4 (15 слотов)
  createRoomDef({
    index: 0,
    name: 'VIP-Люкс СЗ',
    sizeTag: 'L',
    wallX: 1,
    wallY: 2,
    wallW: 6,
    wallH: 6,
    doorTile: { col: 4, row: 7 },
    doorSide: 'south',
    bedTile: { col: 2, row: 3 },
  }),
  // 1: Северо-восточный угол — Средняя 4×3 (11 слотов)
  createRoomDef({
    index: 1,
    name: 'Комната СВ',
    sizeTag: 'M',
    wallX: 22,
    wallY: 3,
    wallW: 6,
    wallH: 5,
    doorTile: { col: 24, row: 7 },
    doorSide: 'south',
    bedTile: { col: 26, row: 4 },
  }),
  // 2: Западное крыло — Маленькая 3×3 (8 слотов)
  createRoomDef({
    index: 2,
    name: 'Ближняя З',
    sizeTag: 'S',
    wallX: 3,
    wallY: 11,
    wallW: 5,
    wallH: 5,
    doorTile: { col: 7, row: 13 },
    doorSide: 'east',
    bedTile: { col: 4, row: 12 },
  }),
  // 3: Восточное крыло — Средняя 4×3 (11 слотов)
  createRoomDef({
    index: 3,
    name: 'Восточная',
    sizeTag: 'M',
    wallX: 22,
    wallY: 11,
    wallW: 6,
    wallH: 5,
    doorTile: { col: 22, row: 13 },
    doorSide: 'west',
    bedTile: { col: 26, row: 12 },
  }),
  // 4: Нижний запад — Маленькая 3×3 (8 слотов)
  createRoomDef({
    index: 4,
    name: 'Тихая З',
    sizeTag: 'S',
    wallX: 2,
    wallY: 19,
    wallW: 5,
    wallH: 5,
    doorTile: { col: 4, row: 19 },
    doorSide: 'north',
    bedTile: { col: 3, row: 22 },
  }),
  // 5: Нижний восток — Каморка 3×2 (5 слотов)
  createRoomDef({
    index: 5,
    name: 'Каморка В',
    sizeTag: 'S',
    wallX: 23,
    wallY: 19,
    wallW: 5,
    wallH: 4,
    doorTile: { col: 25, row: 19 },
    doorSide: 'north',
    bedTile: { col: 26, row: 21 },
  }),
  // 6: Юго-западный угол — Средняя 3×4 (11 слотов)
  createRoomDef({
    index: 6,
    name: 'Угловая ЮЗ',
    sizeTag: 'M',
    wallX: 2,
    wallY: 27,
    wallW: 5,
    wallH: 6,
    doorTile: { col: 4, row: 27 },
    doorSide: 'north',
    bedTile: { col: 3, row: 31 },
  }),
  // 7: Южный центр — Средняя 4×3 (11 слотов)
  createRoomDef({
    index: 7,
    name: 'Южная',
    sizeTag: 'M',
    wallX: 12,
    wallY: 27,
    wallW: 6,
    wallH: 5,
    doorTile: { col: 14, row: 27 },
    doorSide: 'north',
    bedTile: { col: 16, row: 30 },
  }),
  // 8: Юго-восточный угол — ОГРОМНАЯ 5×4 (19 слотов)
  createRoomDef({
    index: 8,
    name: 'Пентхаус ЮВ',
    sizeTag: 'XL',
    wallX: 21,
    wallY: 27,
    wallW: 7,
    wallH: 6,
    doorTile: { col: 23, row: 27 },
    doorSide: 'north',
    bedTile: { col: 26, row: 31 },
  }),
];

function buildTileGrid(): {
  grid: Uint8Array;
  roomOfTile: Int8Array;
  doorRoomOfTile: Int8Array;
} {
  const size = GRID_COLS * GRID_ROWS;
  const grid = new Uint8Array(size);
  const roomOfTile = new Int8Array(size).fill(-1);
  const doorRoomOfTile = new Int8Array(size).fill(-1);

  const fillRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    val: number,
    roomIdx = -1
  ) => {
    for (let r = y; r < y + h; r += 1) {
      for (let c = x; c < x + w; c += 1) {
        if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) continue;
        const idx = r * GRID_COLS + c;
        grid[idx] = val;
        if (roomIdx >= 0) roomOfTile[idx] = roomIdx;
      }
    }
  };

  fillRect(2, 8, 26, 2, TILE_CORRIDOR);
  fillRect(2, 17, 26, 2, TILE_CORRIDOR);
  fillRect(2, 25, 26, 2, TILE_CORRIDOR);
  fillRect(8, 8, 2, 19, TILE_CORRIDOR);
  fillRect(14, 5, 2, 22, TILE_CORRIDOR);
  fillRect(20, 8, 2, 19, TILE_CORRIDOR);

  fillRect(13, 1, 4, 3, TILE_GHOST_ZONE);
  fillRect(14, 4, 2, 1, TILE_GHOST_ZONE);

  for (const room of DORM_ROOMS) {
    fillRect(
      room.innerX,
      room.innerY,
      room.innerW,
      room.innerH,
      TILE_ROOM,
      room.index
    );
    const dIdx = room.doorTile.row * GRID_COLS + room.doorTile.col;
    grid[dIdx] = TILE_DOOR;
    roomOfTile[dIdx] = room.index;
    doorRoomOfTile[dIdx] = room.index;
  }

  return { grid, roomOfTile, doorRoomOfTile };
}

const BUILT_MAP = buildTileGrid();

export const MAP_GRID = BUILT_MAP.grid;
export const ROOM_OF_TILE = BUILT_MAP.roomOfTile;
export const DOOR_ROOM_OF_TILE = BUILT_MAP.doorRoomOfTile;

export function getTileType(col: number, row: number): number {
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) {
    return TILE_WALL;
  }
  return MAP_GRID[row * GRID_COLS + col];
}

export function getRoomIndexAtTile(col: number, row: number): number {
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return -1;
  return ROOM_OF_TILE[row * GRID_COLS + col];
}

export function tileToWorldCenter(tile: TilePos): WorldPos {
  return {
    x: (tile.col + 0.5) * TILE_SIZE,
    y: (tile.row + 0.5) * TILE_SIZE,
  };
}

export function worldToTile(x: number, y: number): TilePos {
  return {
    col: Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / TILE_SIZE))),
    row: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / TILE_SIZE))),
  };
}

/**
 * Проверка проходимости тайла с учётом:
 * - запертых дверей (непроходимы),
 * - пробитых дверей (`doorBroken = true` -> Охотник заходит внутрь!),
 * - твёрдых построек внутри пробитой комнаты (Охотник должен обойти или сломать их!).
 */
export function isTileWalkable(
  col: number,
  row: number,
  dormRooms: Record<string, DormRoomState>,
  isGhost: boolean,
  ghostAwake: boolean,
  ignoreBuildingsInRoomIndex = -1
): boolean {
  const t = getTileType(col, row);
  if (t === TILE_WALL) return false;

  if (t === TILE_GHOST_ZONE) {
    return isGhost;
  }

  if (t === TILE_CORRIDOR) {
    if (isGhost && !ghostAwake) return false;
    return true;
  }

  if (t === TILE_DOOR) {
    const roomIdx = DOOR_ROOM_OF_TILE[row * GRID_COLS + col];
    const rm = dormRooms[String(roomIdx)];
    if (!rm) return false;
    if (!rm.locked) return true;
    if (!rm.alive) return true;
    // Пробитая дверь пропускает Охотника внутрь комнаты
    if (rm.doorBroken && isGhost) return true;
    return false;
  }

  if (t === TILE_ROOM) {
    const roomIdx = ROOM_OF_TILE[row * GRID_COLS + col];
    const rm = dormRooms[String(roomIdx)];
    if (!rm) return false;
    if (!rm.locked) return true;
    if (!rm.alive) return true;
    if (!rm.doorBroken || !isGhost) return false;

    // Внутри пробитой комнаты постройки и сама живая кровать блокируют движение Охотника
    if (ignoreBuildingsInRoomIndex !== roomIdx) {
      const def = DORM_ROOMS[roomIdx];
      if (col === def.bedTile.col && row === def.bedTile.row) {
        return false;
      }
      const b = rm.tiles?.[tileKey(col, row)];
      if (b && b.hp > 0) {
        return false;
      }
    }
    return true;
  }

  return false;
}

export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number,
  dormRooms: Record<string, DormRoomState>,
  isGhost: boolean,
  ghostAwake: boolean
): WorldPos {
  const canStand = (px: number, py: number): boolean => {
    const minC = Math.floor((px - radius) / TILE_SIZE);
    const maxC = Math.floor((px + radius) / TILE_SIZE);
    const minR = Math.floor((py - radius) / TILE_SIZE);
    const maxR = Math.floor((py + radius) / TILE_SIZE);

    for (let r = minR; r <= maxR; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        if (!isTileWalkable(c, r, dormRooms, isGhost, ghostAwake)) {
          return false;
        }
      }
    }
    return true;
  };

  let nx = x;
  let ny = y;

  if (dx !== 0 && canStand(nx + dx, ny)) {
    nx += dx;
  }
  if (dy !== 0 && canStand(nx, ny + dy)) {
    ny += dy;
  }

  return { x: nx, y: ny };
}

/**
 * BFS-поиск пути с возвратом полной цепочки тайлов до цели.
 */
function bfsPathTiles(
  start: TilePos,
  goal: TilePos,
  dormRooms: Record<string, DormRoomState>,
  isGhost: boolean,
  ghostAwake: boolean,
  ignoreBuildingsInRoomIndex = -1
): TilePos[] | null {
  if (start.col === goal.col && start.row === goal.row) {
    return [goal];
  }

  const total = GRID_COLS * GRID_ROWS;
  const visited = new Uint8Array(total);
  const parent = new Int16Array(total).fill(-1);
  const queue = new Int16Array(total);

  const startIdx = start.row * GRID_COLS + start.col;
  const goalIdx = goal.row * GRID_COLS + goal.col;

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  visited[startIdx] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;

  while (head < tail) {
    const curr = queue[head++];
    if (curr === goalIdx) {
      found = true;
      break;
    }

    const cc = curr % GRID_COLS;
    const cr = (curr - cc) / GRID_COLS;

    for (let i = 0; i < 4; i += 1) {
      const nc = cc + dirs[i][0];
      const nr = cr + dirs[i][1];
      if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
      const nIdx = nr * GRID_COLS + nc;
      if (visited[nIdx]) continue;

      if (
        nIdx === goalIdx ||
        isTileWalkable(
          nc,
          nr,
          dormRooms,
          isGhost,
          ghostAwake,
          ignoreBuildingsInRoomIndex
        )
      ) {
        visited[nIdx] = 1;
        parent[nIdx] = curr;
        queue[tail++] = nIdx;
      }
    }
  }

  if (!found) return null;

  const path: TilePos[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const c = cur % GRID_COLS;
    const r = (cur - c) / GRID_COLS;
    path.push({ col: c, row: r });
    cur = parent[cur];
  }
  path.reverse();
  return path;
}

export function findNextWaypoint(
  fromPos: WorldPos,
  goalTile: TilePos,
  dormRooms: Record<string, DormRoomState>,
  isGhost: boolean,
  ghostAwake: boolean
): WorldPos | null {
  const start = worldToTile(fromPos.x, fromPos.y);
  const path = bfsPathTiles(start, goalTile, dormRooms, isGhost, ghostAwake);
  if (!path || path.length === 0) return null;
  return tileToWorldCenter(path[0]);
}

export interface BreachStepPlan {
  /** Следующая точка для движения */
  waypoint: WorldPos;
  /** Препятствие, которое Охотник должен сломать, чтобы пройти дальше (null если путь чист до кровати) */
  blockingBuildingTile: TilePos | null;
}

/**
 * Умная навигация Охотника при прорыве комнаты с выбитой дверью:
 * 1) Если к кровати можно пройти в обход построек — ведёт в обход.
 * 2) Если игрок застроил проход турелями/баррикадами — находит кратчайший путь и указывает,
 *    какую именно постройку Охотнику нужно сломать первой!
 */
export function planGhostBreachStep(
  fromPos: WorldPos,
  roomDef: DormRoomDef,
  roomState: DormRoomState,
  dormRooms: Record<string, DormRoomState>
): BreachStepPlan | null {
  const start = worldToTile(fromPos.x, fromPos.y);

  // Сначала пробуем пройти к кровати без ломания построек
  const clearPath = bfsPathTiles(
    start,
    roomDef.bedTile,
    dormRooms,
    true,
    true,
    -1
  );

  if (clearPath && clearPath.length > 0) {
    return {
      waypoint: tileToWorldCenter(clearPath[0]),
      blockingBuildingTile: null,
    };
  }

  // Проход полностью перекрыт застройкой: строим кратчайший путь сквозь постройки этой комнаты
  const smashPath = bfsPathTiles(
    start,
    roomDef.bedTile,
    dormRooms,
    true,
    true,
    roomDef.index
  );

  if (!smashPath || smashPath.length === 0) return null;

  const tiles = roomState.tiles ?? {};
  let firstBlocker: TilePos | null = null;
  for (const step of smashPath) {
    const b = tiles[tileKey(step.col, step.row)];
    if (b && b.hp > 0) {
      firstBlocker = step;
      break;
    }
  }

  return {
    waypoint: tileToWorldCenter(smashPath[0]),
    blockingBuildingTile: firstBlocker,
  };
}