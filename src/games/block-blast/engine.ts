import {
  BOARD_SIZE,
  EMPTY_CELL,
  STONE_CELL,
  type BlockBlastMode,
  type BlockBlastPersonalBest,
  type BlockShape,
  type BoardGrid,
  type BoardTheme,
  type CellCoord,
  type IncomingAttack,
  type MicroQuest,
  type MicroQuestType,
  type PlacementPreview,
  type PlacementResult,
  type PlayerBoardSnapshot,
} from './types';

export interface BlockColorStyle {
  base: string;
  light: string;
  dark: string;
  glow: string;
}

/** Палитра 1..8 для обычных блоков (индекс 0 зарезервирован под пустую клетку) */
export const BLOCK_COLORS: Record<number, BlockColorStyle> = {
  1: { base: '#22D3EE', light: '#67E8F9', dark: '#0E7490', glow: 'rgba(34,211,238,0.45)' },
  2: { base: '#A855F7', light: '#C084FC', dark: '#6B21A8', glow: 'rgba(168,85,247,0.45)' },
  3: { base: '#34D399', light: '#6EE7B7', dark: '#047857', glow: 'rgba(52,211,153,0.45)' },
  4: { base: '#FB7185', light: '#FDA4AF', dark: '#BE123C', glow: 'rgba(251,113,133,0.45)' },
  5: { base: '#FBBF24', light: '#FDE68A', dark: '#B45309', glow: 'rgba(251,191,36,0.45)' },
  6: { base: '#60A5FA', light: '#93C5FD', dark: '#1D4ED8', glow: 'rgba(96,165,250,0.45)' },
  7: { base: '#F97316', light: '#FDBA74', dark: '#C2410C', glow: 'rgba(249,115,22,0.45)' },
  8: { base: '#E879F9', light: '#F0ABFC', dark: '#A21CAF', glow: 'rgba(232,121,249,0.45)' },
  [STONE_CELL]: {
    base: '#475569',
    light: '#64748B',
    dark: '#1E293B',
    glow: 'rgba(148,163,184,0.3)',
  },
};

export const BOARD_THEMES: readonly BoardTheme[] = [
  {
    id: 'neon',
    name: 'Классический Неон',
    minScore: 0,
    bgFrom: '#0B1020',
    bgTo: '#161B33',
    boardBg: '#0E1324',
    cellEmpty: '#182038',
    gridBorder: 'rgba(148, 163, 184, 0.2)',
    accent: '#A855F7',
    glow: 'rgba(168, 85, 247, 0.22)',
  },
  {
    id: 'cyber',
    name: 'Кибер-Синь',
    minScore: 1000,
    bgFrom: '#071426',
    bgTo: '#0B2440',
    boardBg: '#091B31',
    cellEmpty: '#122A48',
    gridBorder: 'rgba(56, 189, 248, 0.28)',
    accent: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.26)',
  },
  {
    id: 'cosmos',
    name: 'Глубокий Космос',
    minScore: 2500,
    bgFrom: '#120A24',
    bgTo: '#241242',
    boardBg: '#160D2B',
    cellEmpty: '#241645',
    gridBorder: 'rgba(192, 132, 252, 0.3)',
    accent: '#E879F9',
    glow: 'rgba(232, 121, 249, 0.28)',
  },
  {
    id: 'gold',
    name: 'Расплавленное Золото',
    minScore: 5000,
    bgFrom: '#1F1307',
    bgTo: '#382209',
    boardBg: '#231507',
    cellEmpty: '#38230E',
    gridBorder: 'rgba(251, 191, 36, 0.34)',
    accent: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.28)',
  },
  {
    id: 'uv',
    name: 'Кристальный Ультрафиолет',
    minScore: 9000,
    bgFrom: '#1A092B',
    bgTo: '#0D243B',
    boardBg: '#140B29',
    cellEmpty: '#231542',
    gridBorder: 'rgba(103, 232, 249, 0.36)',
    accent: '#67E8F9',
    glow: 'rgba(129, 140, 248, 0.32)',
  },
];

interface ShapeTemplate {
  key: string;
  matrix: number[][];
  weight: number;
}

export const SHAPE_TEMPLATES: readonly ShapeTemplate[] = [
  { key: 'dot', matrix: [[1]], weight: 5 },
  { key: 'h2', matrix: [[1, 1]], weight: 8 },
  { key: 'v2', matrix: [[1], [1]], weight: 8 },
  { key: 'h3', matrix: [[1, 1, 1]], weight: 10 },
  { key: 'v3', matrix: [[1], [1], [1]], weight: 10 },
  { key: 'h4', matrix: [[1, 1, 1, 1]], weight: 7 },
  { key: 'v4', matrix: [[1], [1], [1], [1]], weight: 7 },
  { key: 'h5', matrix: [[1, 1, 1, 1, 1]], weight: 3 },
  { key: 'v5', matrix: [[1], [1], [1], [1], [1]], weight: 3 },
  { key: 'sq2', matrix: [[1, 1], [1, 1]], weight: 12 },
  { key: 'sq3', matrix: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], weight: 4 },
  { key: 'r23', matrix: [[1, 1, 1], [1, 1, 1]], weight: 6 },
  { key: 'r32', matrix: [[1, 1], [1, 1], [1, 1]], weight: 6 },
  { key: 'c2a', matrix: [[1, 1], [1, 0]], weight: 7 },
  { key: 'c2b', matrix: [[1, 1], [0, 1]], weight: 7 },
  { key: 'c2c', matrix: [[1, 0], [1, 1]], weight: 7 },
  { key: 'c2d', matrix: [[0, 1], [1, 1]], weight: 7 },
  { key: 'c3a', matrix: [[1, 1, 1], [1, 0, 0], [1, 0, 0]], weight: 4 },
  { key: 'c3b', matrix: [[1, 1, 1], [0, 0, 1], [0, 0, 1]], weight: 4 },
  { key: 'c3c', matrix: [[1, 0, 0], [1, 0, 0], [1, 1, 1]], weight: 4 },
  { key: 'c3d', matrix: [[0, 0, 1], [0, 0, 1], [1, 1, 1]], weight: 4 },
  { key: 'l3a', matrix: [[1, 0], [1, 0], [1, 1]], weight: 6 },
  { key: 'l3b', matrix: [[0, 1], [0, 1], [1, 1]], weight: 6 },
  { key: 'l3c', matrix: [[1, 1, 1], [1, 0, 0]], weight: 6 },
  { key: 'l3d', matrix: [[1, 1, 1], [0, 0, 1]], weight: 6 },
  { key: 't1', matrix: [[1, 1, 1], [0, 1, 0]], weight: 6 },
  { key: 't2', matrix: [[0, 1, 0], [1, 1, 1]], weight: 6 },
  { key: 't3', matrix: [[1, 0], [1, 1], [1, 0]], weight: 5 },
  { key: 't4', matrix: [[0, 1], [1, 1], [0, 1]], weight: 5 },
  { key: 'z1', matrix: [[1, 1, 0], [0, 1, 1]], weight: 5 },
  { key: 's1', matrix: [[0, 1, 1], [1, 1, 0]], weight: 5 },
  { key: 'z2', matrix: [[0, 1], [1, 1], [1, 0]], weight: 4 },
  { key: 's2', matrix: [[1, 0], [1, 1], [0, 1]], weight: 4 },
];

let shapeCounter = 1;

function nextId(prefix: string): string {
  shapeCounter += 1;
  return `${prefix}_${Date.now()}_${shapeCounter}_${Math.floor(Math.random() * 999)}`;
}

export function getModeLabel(mode: BlockBlastMode): string {
  switch (mode) {
    case 'timer-120':
      return 'Таймер 2 мин';
    case 'timer-180':
      return 'Таймер 3 мин';
    case 'attack':
      return 'Дуэль / Атака';
    default:
      return 'Выживание';
  }
}

export function createEmptyGrid(): BoardGrid {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => EMPTY_CELL)
  );
}

export function cloneGrid(grid: BoardGrid): BoardGrid {
  return grid.map((row) => [...row]);
}

export function normalizeGrid(raw: unknown): BoardGrid {
  const result = createEmptyGrid();
  if (!raw || typeof raw !== 'object') return result;

  const rowsSource = Array.isArray(raw)
    ? raw
    : Object.values(raw as Record<string, unknown>);

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    const rawRow = rowsSource[r];
    if (!rawRow || typeof rawRow !== 'object') continue;
    const colsSource = Array.isArray(rawRow)
      ? rawRow
      : Object.values(rawRow as Record<string, unknown>);
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const val = colsSource[c];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= STONE_CELL) {
        result[r][c] = Math.round(val);
      }
    }
  }

  return result;
}

export function countEmptyCells(grid: BoardGrid): number {
  let empty = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (grid[r][c] === EMPTY_CELL) empty += 1;
    }
  }
  return empty;
}

function pickWeightedShape(): BlockShape {
  const totalWeight = SHAPE_TEMPLATES.reduce((sum, s) => sum + s.weight, 0);
  let roll = Math.random() * totalWeight;
  let chosen = SHAPE_TEMPLATES[0];
  for (const tpl of SHAPE_TEMPLATES) {
    roll -= tpl.weight;
    if (roll <= 0) {
      chosen = tpl;
      break;
    }
  }
  const colorId = 1 + Math.floor(Math.random() * 8);
  return {
    id: nextId(chosen.key),
    matrix: chosen.matrix.map((row) => [...row]),
    colorId,
  };
}

export function canPlaceShape(
  grid: BoardGrid,
  shape: BlockShape,
  startRow: number,
  startCol: number
): boolean {
  for (let r = 0; r < shape.matrix.length; r += 1) {
    for (let c = 0; c < shape.matrix[r].length; c += 1) {
      if (!shape.matrix[r][c]) continue;
      const tr = startRow + r;
      const tc = startCol + c;
      if (tr < 0 || tr >= BOARD_SIZE || tc < 0 || tc >= BOARD_SIZE) {
        return false;
      }
      if (grid[tr][tc] !== EMPTY_CELL) {
        return false;
      }
    }
  }
  return true;
}

export function hasAnyValidMove(
  grid: BoardGrid,
  tray: readonly (BlockShape | null)[]
): boolean {
  for (const shape of tray) {
    if (!shape) continue;
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        if (canPlaceShape(grid, shape, r, c)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Генерирует лоток из 3 фигур. Если поле ещё просторное (>= 20 пустых клеток),
 * выполняет до 3 перебросов, чтобы хотя бы одна фигура помещалась.
 */
export function generateRandomTray(
  grid?: BoardGrid,
  allowAssist = true
): BlockShape[] {
  const attempts = allowAssist && grid && countEmptyCells(grid) >= 20 ? 4 : 1;
  let lastTray: BlockShape[] = [];

  for (let i = 0; i < attempts; i += 1) {
    const tray = [pickWeightedShape(), pickWeightedShape(), pickWeightedShape()];
    lastTray = tray;
    if (!grid || hasAnyValidMove(grid, tray)) {
      return tray;
    }
  }
  return lastTray;
}

/**
 * Мягкий «магнит» к ближайшей допустимой позиции при небольшом промахе пальцем.
 */
export function findBestSnapPosition(
  grid: BoardGrid,
  shape: BlockShape,
  targetRow: number,
  targetCol: number,
  maxRadius = 1
): CellCoord | null {
  const r0 = Math.round(targetRow);
  const c0 = Math.round(targetCol);
  if (canPlaceShape(grid, shape, r0, c0)) {
    return { row: r0, col: c0 };
  }

  let best: CellCoord | null = null;
  let bestDist = Infinity;

  for (let dr = -maxRadius; dr <= maxRadius; dr += 1) {
    for (let dc = -maxRadius; dc <= maxRadius; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = r0 + dr;
      const nc = c0 + dc;
      if (!canPlaceShape(grid, shape, nr, nc)) continue;
      const dist = Math.hypot(nr - targetRow, nc - targetCol);
      if (dist < bestDist) {
        bestDist = dist;
        best = { row: nr, col: nc };
      }
    }
  }

  return best;
}

/**
 * Вычисляет в реальном времени, какие строки/столбцы сгорят до отпускания фигуры.
 */
export function previewPlacementClears(
  grid: BoardGrid,
  shape: BlockShape,
  startRow: number,
  startCol: number
): PlacementPreview {
  if (!canPlaceShape(grid, shape, startRow, startCol)) {
    return {
      valid: false,
      placedCells: [],
      fullRows: [],
      fullCols: [],
      cellsToClear: [],
      stoneCellsInClear: [],
    };
  }

  const temp = cloneGrid(grid);
  const placedCells: CellCoord[] = [];

  for (let r = 0; r < shape.matrix.length; r += 1) {
    for (let c = 0; c < shape.matrix[r].length; c += 1) {
      if (!shape.matrix[r][c]) continue;
      const tr = startRow + r;
      const tc = startCol + c;
      temp[tr][tc] = shape.colorId;
      placedCells.push({ row: tr, col: tc });
    }
  }

  const fullRows: number[] = [];
  const fullCols: number[] = [];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    if (temp[r].every((cell) => cell !== EMPTY_CELL)) {
      fullRows.push(r);
    }
  }

  for (let c = 0; c < BOARD_SIZE; c += 1) {
    let full = true;
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      if (temp[r][c] === EMPTY_CELL) {
        full = false;
        break;
      }
    }
    if (full) fullCols.push(c);
  }

  const clearSet = new Set<string>();
  const cellsToClear: CellCoord[] = [];
  const stoneCellsInClear: CellCoord[] = [];

  const pushClear = (r: number, c: number) => {
    const key = `${r}_${c}`;
    if (clearSet.has(key)) return;
    clearSet.add(key);
    cellsToClear.push({ row: r, col: c });
    if (grid[r][c] === STONE_CELL) {
      stoneCellsInClear.push({ row: r, col: c });
    }
  };

  for (const r of fullRows) {
    for (let c = 0; c < BOARD_SIZE; c += 1) pushClear(r, c);
  }
  for (const c of fullCols) {
    for (let r = 0; r < BOARD_SIZE; r += 1) pushClear(r, c);
  }

  return {
    valid: true,
    placedCells,
    fullRows,
    fullCols,
    cellsToClear,
    stoneCellsInClear,
  };
}

export function applyPlacement(
  grid: BoardGrid,
  shape: BlockShape,
  startRow: number,
  startCol: number,
  currentCombo: number
): PlacementResult {
  const preview = previewPlacementClears(grid, shape, startRow, startCol);
  if (!preview.valid) {
    return {
      nextGrid: cloneGrid(grid),
      placedCells: [],
      clearedRows: [],
      clearedCols: [],
      clearedCells: [],
      linesCleared: 0,
      stoneCleared: 0,
      allClear: false,
      moveScore: 0,
      nextCombo: currentCombo,
    };
  }

  const nextGrid = cloneGrid(grid);
  for (const cell of preview.placedCells) {
    nextGrid[cell.row][cell.col] = shape.colorId;
  }

  for (const cell of preview.cellsToClear) {
    nextGrid[cell.row][cell.col] = EMPTY_CELL;
  }

  const linesCleared = preview.fullRows.length + preview.fullCols.length;
  const stoneCleared = preview.stoneCellsInClear.length;
  const nextCombo = linesCleared > 0 ? currentCombo + 1 : 0;

  let allClear = false;
  if (linesCleared > 0) {
    allClear = countEmptyCells(nextGrid) === BOARD_SIZE * BOARD_SIZE;
  }

  const placedPts = preview.placedCells.length * 4;
  let linePts = 0;
  if (linesCleared === 1) linePts = 80;
  else if (linesCleared === 2) linePts = 200;
  else if (linesCleared === 3) linePts = 360;
  else if (linesCleared === 4) linePts = 560;
  else if (linesCleared >= 5) linePts = linesCleared * 160;

  const comboMult = linesCleared > 0 ? 1 + (nextCombo - 1) * 0.35 : 1;
  const stoneBonus = stoneCleared * 45;
  const allClearBonus = allClear ? 320 : 0;
  const moveScore = Math.round(placedPts + linePts * comboMult + stoneBonus + allClearBonus);

  return {
    nextGrid,
    placedCells: preview.placedCells,
    clearedRows: preview.fullRows,
    clearedCols: preview.fullCols,
    clearedCells: preview.cellsToClear,
    linesCleared,
    stoneCleared,
    allClear,
    moveScore,
    nextCombo,
  };
}

export function getThemeIndexForScore(score: number, combo: number): number {
  let idx = 0;
  for (let i = 0; i < BOARD_THEMES.length; i += 1) {
    if (score >= BOARD_THEMES[i].minScore) {
      idx = i;
    }
  }
  if (combo >= 5 && idx < BOARD_THEMES.length - 1) {
    idx += 1;
  }
  return idx;
}

export function getThemeByIndex(index: number): BoardTheme {
  const safe = Math.max(0, Math.min(BOARD_THEMES.length - 1, index));
  return BOARD_THEMES[safe];
}

// =====================================================================
// РЕЖИМ «ДУЭЛЬ / АТАКА»
// =====================================================================

export function calculateOutgoingAttack(
  linesCleared: number,
  nextCombo: number
): number {
  if (linesCleared >= 4) return 3;
  if (linesCleared === 3 || nextCombo >= 5) return 2;
  if (nextCombo >= 3) return 1;
  return 0;
}

/**
 * Разрешение входящей атаки на текущем ходе:
 * - 2+ линии полностью блокируют и отражают атаку;
 * - 1 линия с комбо x2+ гасит до 2 каменных клеток;
 * - 1 линия гасит 1 каменную клетку;
 * - пустой ход приводит к падению камней на поле.
 */
export function resolveIncomingAttackDefense(
  incoming: IncomingAttack,
  linesCleared: number,
  nextCombo: number
): {
  remaining: number;
  blocked: number;
  reflected: number;
  landed: number;
} {
  if (incoming.turnsLeft > 1) {
    return {
      remaining: incoming.count,
      blocked: 0,
      reflected: 0,
      landed: 0,
    };
  }

  if (linesCleared >= 2) {
    const reflected =
      linesCleared >= 3 ? incoming.count : Math.max(1, incoming.count - 1);
    return {
      remaining: 0,
      blocked: incoming.count,
      reflected,
      landed: 0,
    };
  }

  if (linesCleared === 1 && nextCombo >= 2) {
    const blocked = Math.min(2, incoming.count);
    return {
      remaining: 0,
      blocked,
      reflected: 0,
      landed: Math.max(0, incoming.count - blocked),
    };
  }

  if (linesCleared === 1) {
    const blocked = 1;
    return {
      remaining: 0,
      blocked,
      reflected: 0,
      landed: Math.max(0, incoming.count - blocked),
    };
  }

  return {
    remaining: 0,
    blocked: 0,
    reflected: 0,
    landed: incoming.count,
  };
}

export function injectStoneCells(
  grid: BoardGrid,
  count: number
): { nextGrid: BoardGrid; addedCells: CellCoord[] } {
  const nextGrid = cloneGrid(grid);
  const emptyCells: CellCoord[] = [];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (nextGrid[r][c] === EMPTY_CELL) {
        emptyCells.push({ row: r, col: c });
      }
    }
  }

  const addedCells: CellCoord[] = [];
  const take = Math.min(count, emptyCells.length);
  for (let i = 0; i < take; i += 1) {
    const idx = Math.floor(Math.random() * emptyCells.length);
    const chosen = emptyCells.splice(idx, 1)[0];
    nextGrid[chosen.row][chosen.col] = STONE_CELL;
    addedCells.push(chosen);
  }

  return { nextGrid, addedCells };
}

export function pickAttackTargetUid(
  boards: Record<string, PlayerBoardSnapshot>,
  selfUid: string
): string | null {
  const rivals = Object.values(boards).filter(
    (b) => Boolean(b) && b.uid !== selfUid && !b.eliminated
  );
  if (rivals.length === 0) return null;
  if (rivals.length === 1) return rivals[0].uid;

  const sortedByScore = [...rivals].sort((a, b) => b.score - a.score);
  if (Math.random() < 0.6) {
    return sortedByScore[0].uid;
  }
  return rivals[Math.floor(Math.random() * rivals.length)].uid;
}

// =====================================================================
// ДИНАМИЧЕСКИЕ МИКРО-ЗАДАНИЯ
// =====================================================================

const QUEST_TYPES: readonly MicroQuestType[] = [
  'clear_lines_move',
  'reach_combo',
  'streak_no_drop',
  'score_burst',
];

export function createMicroQuest(currentScore: number, nowMs: number): MicroQuest {
  const type = QUEST_TYPES[Math.floor(Math.random() * QUEST_TYPES.length)];

  if (type === 'clear_lines_move') {
    return {
      id: nextId('q_lines'),
      type,
      title: 'Очисти 2 линии одним ходом',
      target: 2,
      progress: 0,
      startScore: currentScore,
      bonusPoints: 220,
      startedAt: nowMs,
      endsAt: nowMs + 22_000,
    };
  }
  if (type === 'reach_combo') {
    return {
      id: nextId('q_combo'),
      type,
      title: 'Достигни комбо x3',
      target: 3,
      progress: 0,
      startScore: currentScore,
      bonusPoints: 260,
      startedAt: nowMs,
      endsAt: nowMs + 24_000,
    };
  }
  if (type === 'streak_no_drop') {
    return {
      id: nextId('q_streak'),
      type,
      title: '3 фигуры подряд с очисткой линий',
      target: 3,
      progress: 0,
      startScore: currentScore,
      bonusPoints: 300,
      startedAt: nowMs,
      endsAt: nowMs + 25_000,
    };
  }

  return {
    id: nextId('q_score'),
    type: 'score_burst',
    title: 'Набери +250 очков за 20 сек',
    target: 250,
    progress: 0,
    startScore: currentScore,
    bonusPoints: 200,
    startedAt: nowMs,
    endsAt: nowMs + 20_000,
  };
}

export function evaluateMicroQuestProgress(
  quest: MicroQuest,
  moveResult: PlacementResult,
  nextScore: number,
  nowMs: number
): { nextQuest: MicroQuest; completed: boolean; expired: boolean } {
  if (nowMs >= quest.endsAt) {
    return { nextQuest: quest, completed: false, expired: true };
  }

  let progress = quest.progress;
  if (quest.type === 'clear_lines_move') {
    progress = Math.max(progress, moveResult.linesCleared);
  } else if (quest.type === 'reach_combo') {
    progress = Math.max(progress, moveResult.nextCombo);
  } else if (quest.type === 'streak_no_drop') {
    progress = moveResult.linesCleared > 0 ? progress + 1 : 0;
  } else if (quest.type === 'score_burst') {
    progress = Math.max(0, nextScore - quest.startScore);
  }

  const nextQuest: MicroQuest = { ...quest, progress };
  return {
    nextQuest,
    completed: progress >= quest.target,
    expired: false,
  };
}

// =====================================================================
// АНАЛИТИКА И ЛИЧНЫЕ РЕКОРДЫ (localStorage)
// =====================================================================

export function calculateApm(
  movesCount: number,
  startedAtMs: number,
  nowMs: number
): number {
  const minutes = Math.max(1 / 12, (nowMs - startedAtMs) / 60_000);
  return Math.round(movesCount / minutes);
}

const BEST_STORAGE_PREFIX = 'neko_block_blast_best_v2_';

function createEmptyBest(): BlockBlastPersonalBest {
  return {
    bestScore: 0,
    bestCombo: 0,
    bestMoveScore: 0,
    bestApm: 0,
    mostLines: 0,
    mostAllClears: 0,
  };
}

export function loadPersonalBest(mode: BlockBlastMode): BlockBlastPersonalBest {
  if (typeof window === 'undefined') return createEmptyBest();
  try {
    const raw = window.localStorage.getItem(`${BEST_STORAGE_PREFIX}${mode}`);
    if (!raw) return createEmptyBest();
    const parsed = JSON.parse(raw) as Partial<BlockBlastPersonalBest>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
      bestMoveScore:
        typeof parsed.bestMoveScore === 'number' ? parsed.bestMoveScore : 0,
      bestApm: typeof parsed.bestApm === 'number' ? parsed.bestApm : 0,
      mostLines: typeof parsed.mostLines === 'number' ? parsed.mostLines : 0,
      mostAllClears:
        typeof parsed.mostAllClears === 'number' ? parsed.mostAllClears : 0,
    };
  } catch {
    return createEmptyBest();
  }
}

export function savePersonalBest(
  mode: BlockBlastMode,
  stats: {
    score: number;
    maxCombo: number;
    bestMoveScore: number;
    apm: number;
    linesCleared: number;
    allClears: number;
  }
): { best: BlockBlastPersonalBest; isNewScoreRecord: boolean } {
  const prev = loadPersonalBest(mode);
  const isNewScoreRecord = stats.score > prev.bestScore && stats.score > 0;
  const best: BlockBlastPersonalBest = {
    bestScore: Math.max(prev.bestScore, stats.score),
    bestCombo: Math.max(prev.bestCombo, stats.maxCombo),
    bestMoveScore: Math.max(prev.bestMoveScore, stats.bestMoveScore),
    bestApm: Math.max(prev.bestApm, stats.apm),
    mostLines: Math.max(prev.mostLines, stats.linesCleared),
    mostAllClears: Math.max(prev.mostAllClears, stats.allClears),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${BEST_STORAGE_PREFIX}${mode}`,
        JSON.stringify(best)
      );
    } catch {
      // Игнорируем ограничения квоты хранилища
    }
  }

  return { best, isNewScoreRecord };
}