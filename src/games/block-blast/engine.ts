import {
  BOARD_SIZE,
  COMBO_WINDOW_MOVES,
  type BlockColorId,
  type BoardGrid,
  type PieceShape,
  type TraySlot,
} from './types';

export interface BlockColorTheme {
  code: string;
  fill: string;
  topLight: string;
  bottomDark: string;
  border: string;
  glow: string;
  miniHex: string;
}

export const BLOCK_COLORS: Record<BlockColorId, BlockColorTheme> = {
  cyan: {
    code: 'c',
    fill: '#06B6D4',
    topLight: '#67E8F9',
    bottomDark: '#0E7490',
    border: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.55)',
    miniHex: '#22D3EE',
  },
  violet: {
    code: 'v',
    fill: '#8B5CF6',
    topLight: '#C4B5FD',
    bottomDark: '#5B21B6',
    border: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.55)',
    miniHex: '#A78BFA',
  },
  amber: {
    code: 'a',
    fill: '#F59E0B',
    topLight: '#FDE68A',
    bottomDark: '#B45309',
    border: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.55)',
    miniHex: '#FBBF24',
  },
  rose: {
    code: 'r',
    fill: '#F43F5E',
    topLight: '#FDA4AF',
    bottomDark: '#BE123C',
    border: '#FB7185',
    glow: 'rgba(251, 113, 133, 0.55)',
    miniHex: '#FB7185',
  },
  emerald: {
    code: 'e',
    fill: '#10B981',
    topLight: '#6EE7B7',
    bottomDark: '#047857',
    border: '#34D399',
    glow: 'rgba(52, 211, 153, 0.55)',
    miniHex: '#34D399',
  },
  blue: {
    code: 'b',
    fill: '#3B82F6',
    topLight: '#93C5FD',
    bottomDark: '#1D4ED8',
    border: '#60A5FA',
    glow: 'rgba(96, 165, 250, 0.55)',
    miniHex: '#60A5FA',
  },
  orange: {
    code: 'o',
    fill: '#F97316',
    topLight: '#FDBA74',
    bottomDark: '#C2410C',
    border: '#FB923C',
    glow: 'rgba(251, 146, 60, 0.55)',
    miniHex: '#FB923C',
  },
};

const COLOR_KEYS: readonly BlockColorId[] = [
  'cyan',
  'violet',
  'amber',
  'rose',
  'emerald',
  'blue',
  'orange',
];

const CODE_TO_COLOR: Record<string, BlockColorId> = {
  c: 'cyan',
  v: 'violet',
  a: 'amber',
  r: 'rose',
  e: 'emerald',
  b: 'blue',
  o: 'orange',
};

interface RawShapeDef {
  id: string;
  weight: number;
  cells: readonly (readonly [number, number])[];
}

// Набор классических фигур Block Blast с весами выпадения
const SHAPE_DEFS: readonly RawShapeDef[] = [
  // Единичный и короткие линии
  { id: 'dot-1', weight: 4, cells: [[0, 0]] },
  { id: 'line-2h', weight: 8, cells: [[0, 0], [0, 1]] },
  { id: 'line-2v', weight: 8, cells: [[0, 0], [1, 0]] },
  { id: 'line-3h', weight: 10, cells: [[0, 0], [0, 1], [0, 2]] },
  { id: 'line-3v', weight: 10, cells: [[0, 0], [1, 0], [2, 0]] },
  { id: 'line-4h', weight: 7, cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { id: 'line-4v', weight: 7, cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: 'line-5h', weight: 4, cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  { id: 'line-5v', weight: 4, cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },

  // Квадраты и прямоугольники
  { id: 'sq-2', weight: 11, cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { id: 'rect-2x3', weight: 5, cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { id: 'rect-3x2', weight: 5, cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]] },
  {
    id: 'sq-3',
    weight: 4,
    cells: [
      [0, 0], [0, 1], [0, 2],
      [1, 0], [1, 1], [1, 2],
      [2, 0], [2, 1], [2, 2],
    ],
  },

  // Малые уголки (3 клетки)
  { id: 'corner-tl', weight: 7, cells: [[0, 0], [0, 1], [1, 0]] },
  { id: 'corner-tr', weight: 7, cells: [[0, 0], [0, 1], [1, 1]] },
  { id: 'corner-bl', weight: 7, cells: [[0, 0], [1, 0], [1, 1]] },
  { id: 'corner-br', weight: 7, cells: [[0, 1], [1, 0], [1, 1]] },

  // Большие уголки 3x3 (5 клеток)
  { id: 'big-l-1', weight: 4, cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { id: 'big-l-2', weight: 4, cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]] },
  { id: 'big-l-3', weight: 4, cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  { id: 'big-l-4', weight: 4, cells: [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]] },

  // Классические тетромино L, T, Z
  { id: 'l4-1', weight: 6, cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { id: 'l4-2', weight: 6, cells: [[0, 1], [1, 1], [2, 0], [2, 1]] },
  { id: 'l4-3', weight: 6, cells: [[0, 0], [0, 1], [0, 2], [1, 0]] },
  { id: 'l4-4', weight: 6, cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
  { id: 't4-1', weight: 6, cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { id: 't4-2', weight: 6, cells: [[0, 1], [1, 0], [1, 1], [1, 2]] },
  { id: 't4-3', weight: 5, cells: [[0, 0], [1, 0], [1, 1], [2, 0]] },
  { id: 't4-4', weight: 5, cells: [[0, 1], [1, 0], [1, 1], [2, 1]] },
  { id: 'z4-1', weight: 4, cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
  { id: 'z4-2', weight: 4, cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
  { id: 's4-1', weight: 4, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { id: 's4-2', weight: 4, cells: [[0, 1], [1, 0], [1, 1], [2, 0]] },

  // Диагональные мини-фигуры (как в оригинальном Block Blast)
  { id: 'diag-2a', weight: 3, cells: [[0, 0], [1, 1]] },
  { id: 'diag-2b', weight: 3, cells: [[0, 1], [1, 0]] },
];

const TOTAL_WEIGHT = SHAPE_DEFS.reduce((acc, item) => acc + item.weight, 0);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPieceShape(def: RawShapeDef, color: BlockColorId): PieceShape {
  let maxRow = 0;
  let maxCol = 0;
  for (const [r, c] of def.cells) {
    if (r > maxRow) maxRow = r;
    if (c > maxCol) maxCol = c;
  }
  return {
    id: def.id,
    cells: def.cells,
    width: maxCol + 1,
    height: maxRow + 1,
    color,
  };
}

/**
 * Генерирует детерминированный лоток из 3 фигур для заданного номера волны.
 * Все игроки с одним seed получают одинаковые фигуры в одинаковом порядке.
 */
export function generateTrayForIndex(
  seed: number,
  trayIndex: number
): (TraySlot | null)[] {
  const waveSeed = (seed ^ Math.imul(trayIndex + 1, 2654435761)) >>> 0;
  const rng = mulberry32(waveSeed);

  const result: TraySlot[] = [];
  const usedColors = new Set<BlockColorId>();

  for (let i = 0; i < 3; i += 1) {
    let pick = rng() * TOTAL_WEIGHT;
    let chosen = SHAPE_DEFS[0];

    for (const def of SHAPE_DEFS) {
      pick -= def.weight;
      if (pick <= 0) {
        chosen = def;
        break;
      }
    }

    // Стараемся подбирать 3 разных ярких цвета в одном лотке
    let color = COLOR_KEYS[Math.floor(rng() * COLOR_KEYS.length)];
    for (let retry = 0; retry < 5 && usedColors.has(color); retry += 1) {
      color = COLOR_KEYS[Math.floor(rng() * COLOR_KEYS.length)];
    }
    usedColors.add(color);

    result.push({
      slotKey: `${trayIndex}-${i}-${chosen.id}`,
      piece: buildPieceShape(chosen, color),
    });
  }

  return result;
}

export function createEmptyBoard(): BoardGrid {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null)
  );
}

export function encodeBoard(board: BoardGrid): string {
  let out = '';
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const cell = board[r][c];
      out += cell ? BLOCK_COLORS[cell].code : '.';
    }
  }
  return out;
}

export function decodeBoard(compact: string | undefined): BoardGrid {
  const grid = createEmptyBoard();
  if (!compact || compact.length !== BOARD_SIZE * BOARD_SIZE) {
    return grid;
  }
  for (let i = 0; i < compact.length; i += 1) {
    const ch = compact[i];
    if (ch !== '.' && CODE_TO_COLOR[ch]) {
      const r = Math.floor(i / BOARD_SIZE);
      const c = i % BOARD_SIZE;
      grid[r][c] = CODE_TO_COLOR[ch];
    }
  }
  return grid;
}

export function canPlacePiece(
  board: BoardGrid,
  piece: PieceShape,
  anchorRow: number,
  anchorCol: number
): boolean {
  for (const [dr, dc] of piece.cells) {
    const r = anchorRow + dr;
    const c = anchorCol + dc;
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) {
      return false;
    }
    if (board[r][c] !== null) {
      return false;
    }
  }
  return true;
}

export function canPlaceAnywhere(board: BoardGrid, piece: PieceShape): boolean {
  const maxR = BOARD_SIZE - piece.height;
  const maxC = BOARD_SIZE - piece.width;
  for (let r = 0; r <= maxR; r += 1) {
    for (let c = 0; c <= maxC; c += 1) {
      if (canPlacePiece(board, piece, r, c)) {
        return true;
      }
    }
  }
  return false;
}

export function hasAnyValidMove(
  board: BoardGrid,
  tray: (TraySlot | null)[]
): boolean {
  for (const slot of tray) {
    if (slot && canPlaceAnywhere(board, slot.piece)) {
      return true;
    }
  }
  return false;
}

/**
 * Предварительно вычисляет строки и столбцы, которые схлопнутся при сбросе фигуры сюда.
 */
export function getPreviewClears(
  board: BoardGrid,
  piece: PieceShape,
  anchorRow: number,
  anchorCol: number
): { rows: number[]; cols: number[] } {
  if (!canPlacePiece(board, piece, anchorRow, anchorCol)) {
    return { rows: [], cols: [] };
  }

  const placedSet = new Set<string>();
  for (const [dr, dc] of piece.cells) {
    placedSet.add(`${anchorRow + dr},${anchorCol + dc}`);
  }

  const rows: number[] = [];
  const cols: number[] = [];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    let full = true;
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] === null && !placedSet.has(`${r},${c}`)) {
        full = false;
        break;
      }
    }
    if (full) rows.push(r);
  }

  for (let c = 0; c < BOARD_SIZE; c += 1) {
    let full = true;
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      if (board[r][c] === null && !placedSet.has(`${r},${c}`)) {
        full = false;
        break;
      }
    }
    if (full) cols.push(c);
  }

  return { rows, cols };
}

export interface ClearedCellInfo {
  row: number;
  col: number;
  color: BlockColorId;
}

export interface PlacementResolution {
  nextBoard: BoardGrid;
  clearedRows: number[];
  clearedCols: number[];
  clearedCells: ClearedCellInfo[];
  linesCount: number;
  pointsEarned: number;
  nextCombo: number;
  nextComboFuse: number;
  callout: string | null;
  isAllClear: boolean;
}

function getCalloutText(
  linesCount: number,
  combo: number,
  isAllClear: boolean
): string | null {
  if (isAllClear) return 'ALL CLEAR!';
  if (linesCount >= 5) return 'UNBELIEVABLE!';
  if (linesCount === 4) return 'EXCELLENT!';
  if (linesCount === 3) return 'AMAZING!';
  if (linesCount === 2) return 'GREAT!';
  if (combo >= 5) return 'UNBELIEVABLE!';
  if (combo >= 3) return 'AMAZING!';
  if (linesCount === 1) return 'GOOD!';
  return null;
}

export function placePieceAndResolve(
  board: BoardGrid,
  piece: PieceShape,
  anchorRow: number,
  anchorCol: number,
  currentCombo: number,
  currentComboFuse: number
): PlacementResolution {
  const nextBoard: BoardGrid = board.map((row) => [...row]);

  for (const [dr, dc] of piece.cells) {
    nextBoard[anchorRow + dr][anchorCol + dc] = piece.color;
  }

  const clearedRows: number[] = [];
  const clearedCols: number[] = [];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    if (nextBoard[r].every((cell) => cell !== null)) {
      clearedRows.push(r);
    }
  }

  for (let c = 0; c < BOARD_SIZE; c += 1) {
    let full = true;
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      if (nextBoard[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) clearedCols.push(c);
  }

  const linesCount = clearedRows.length + clearedCols.length;
  const clearedCells: ClearedCellInfo[] = [];
  const clearedMap = new Set<string>();

  for (const r of clearedRows) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const key = `${r},${c}`;
      if (!clearedMap.has(key)) {
        clearedMap.add(key);
        const color = nextBoard[r][c] ?? piece.color;
        clearedCells.push({ row: r, col: c, color });
      }
    }
  }

  for (const c of clearedCols) {
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      const key = `${r},${c}`;
      if (!clearedMap.has(key)) {
        clearedMap.add(key);
        const color = nextBoard[r][c] ?? piece.color;
        clearedCells.push({ row: r, col: c, color });
      }
    }
  }

  for (const cell of clearedCells) {
    nextBoard[cell.row][cell.col] = null;
  }

  // Проверка на полную очистку поля (All Clear)
  const isAllClear =
    linesCount > 0 &&
    nextBoard.every((row) => row.every((cell) => cell === null));

  // Подсчёт комбо (окно в 3 хода как в оригинальном Block Blast)
  let nextCombo = currentCombo;
  let nextComboFuse = currentComboFuse;

  if (linesCount > 0) {
    nextCombo = currentComboFuse > 0 ? currentCombo + 1 : 1;
    nextComboFuse = COMBO_WINDOW_MOVES;
  } else {
    nextComboFuse = Math.max(0, currentComboFuse - 1);
    if (nextComboFuse === 0) {
      nextCombo = 0;
    }
  }

  // Формула очков в духе Block Blast: клетки + мульти-линии + комбо + All Clear
  const placementPoints = piece.cells.length;
  let clearPoints = 0;
  if (linesCount > 0) {
    const multiMultiplier = linesCount === 1 ? 1 : linesCount === 2 ? 2.5 : linesCount === 3 ? 4.5 : linesCount * 2;
    const baseClear = Math.round(linesCount * 10 * multiMultiplier);
    const comboBonus = nextCombo > 1 ? (nextCombo - 1) * 15 * linesCount : 0;
    clearPoints = baseClear + comboBonus + (isAllClear ? 300 : 0);
  }

  const pointsEarned = placementPoints + clearPoints;
  const callout = getCalloutText(linesCount, nextCombo, isAllClear);

  return {
    nextBoard,
    clearedRows,
    clearedCols,
    clearedCells,
    linesCount,
    pointsEarned,
    nextCombo,
    nextComboFuse,
    callout,
    isAllClear,
  };
}