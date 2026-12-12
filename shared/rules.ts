import { colorOf, shapeOf, LINE_BONUS, MAX_LINE, type TileId } from "./tiles";

export type Cell = { x: number; y: number };
export type Placement = Cell & { tile: TileId };
export type BoardMap = Map<string, TileId>;

export const cellKey = (x: number, y: number) => `${x},${y}`;

export function toBoardMap(board: readonly Placement[]): BoardMap {
  const m: BoardMap = new Map();
  for (const p of board) m.set(cellKey(p.x, p.y), p.tile);
  return m;
}

const NEIGHBORS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRECTIONS: readonly [number, number][] = [[1, 0], [0, 1]];

export type ScoredLine = { cells: Cell[]; points: number; complete: boolean };

export type MoveResult =
  | { ok: true; score: number; lines: ScoredLine[] }
  | { ok: false; reason: string };

/** Why a line of tiles is not allowed, or null if it is fine. */
export function lineProblem(tiles: readonly TileId[]): string | null {
  if (tiles.length <= 1) return null;
  if (tiles.length > MAX_LINE) return `A line can't be longer than ${MAX_LINE} tiles.`;
  const colors = new Set(tiles.map(colorOf));
  const shapes = new Set(tiles.map(shapeOf));
  if (colors.size === 1 && shapes.size === tiles.length) return null;
  if (shapes.size === 1 && colors.size === tiles.length) return null;
  if (colors.size === 1 || shapes.size === 1) return "A line can't have the same tile twice.";
  return "Every tile in a line must share a color or a shape.";
}

/**
 * Check a turn's placements against the board and score them.
 * Does not check that the player holds the tiles; the server does that.
 */
export function evaluateMove(board: BoardMap, placements: readonly Placement[]): MoveResult {
  if (placements.length === 0) return { ok: false, reason: "Place at least one tile." };

  const placed = new Set<string>();
  for (const p of placements) {
    const k = cellKey(p.x, p.y);
    if (board.has(k) || placed.has(k)) return { ok: false, reason: "That spot is already taken." };
    placed.add(k);
  }

  const first = placements[0];
  const sameRow = placements.every((p) => p.y === first.y);
  const sameCol = placements.every((p) => p.x === first.x);
  if (!sameRow && !sameCol) {
    return { ok: false, reason: "Tiles in one turn must go in a single row or column." };
  }

  const merged: BoardMap = new Map(board);
  for (const p of placements) merged.set(cellKey(p.x, p.y), p.tile);

  if (placements.length > 1) {
    const along = sameRow ? placements.map((p) => p.x) : placements.map((p) => p.y);
    const lo = Math.min(...along);
    const hi = Math.max(...along);
    for (let i = lo; i <= hi; i++) {
      const k = sameRow ? cellKey(i, first.y) : cellKey(first.x, i);
      if (!merged.has(k)) return { ok: false, reason: "Tiles in one turn must form a connected line, with no gaps." };
    }
  }

  if (board.size > 0) {
    const touches = placements.some((p) => NEIGHBORS.some(([dx, dy]) => board.has(cellKey(p.x + dx, p.y + dy))));
    if (!touches) return { ok: false, reason: "Tiles must connect to tiles already on the board." };
  }

  const seen = new Set<string>();
  const lines: ScoredLine[] = [];
  for (const p of placements) {
    for (const [dx, dy] of DIRECTIONS) {
      let sx = p.x;
      let sy = p.y;
      while (merged.has(cellKey(sx - dx, sy - dy))) {
        sx -= dx;
        sy -= dy;
      }
      const id = `${dx}:${sx},${sy}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const cells: Cell[] = [];
      const tiles: TileId[] = [];
      for (let x = sx, y = sy; merged.has(cellKey(x, y)); x += dx, y += dy) {
        cells.push({ x, y });
        tiles.push(merged.get(cellKey(x, y))!);
      }
      if (cells.length < 2) continue;
      const problem = lineProblem(tiles);
      if (problem) return { ok: false, reason: problem };
      const complete = cells.length === MAX_LINE;
      lines.push({ cells, complete, points: cells.length + (complete ? LINE_BONUS : 0) });
    }
  }

  // A lone tile that forms no line (only possible as the very first move) scores 1.
  const score = lines.length ? lines.reduce((s, l) => s + l.points, 0) : 1;
  return { ok: true, score, lines };
}

/** Empty cells next to any occupied cell; the origin if the board is empty. */
export function frontier(board: BoardMap): Cell[] {
  if (board.size === 0) return [{ x: 0, y: 0 }];
  const out = new Map<string, Cell>();
  for (const k of board.keys()) {
    const [x, y] = k.split(",").map(Number);
    for (const [dx, dy] of NEIGHBORS) {
      const nk = cellKey(x + dx, y + dy);
      if (!board.has(nk)) out.set(nk, { x: x + dx, y: y + dy });
    }
  }
  return [...out.values()];
}

/** Cells where `tile` could go, given tiles already placed (but not confirmed) this turn. */
export function legalCells(board: BoardMap, pending: readonly Placement[], tile: TileId): Cell[] {
  const merged: BoardMap = new Map(board);
  for (const p of pending) merged.set(cellKey(p.x, p.y), p.tile);
  return frontier(merged).filter((c) => evaluateMove(board, [...pending, { ...c, tile }]).ok);
}

/** Whether any tile in the hand can be played at all. */
export function hasAnyMove(board: BoardMap, hand: readonly TileId[]): boolean {
  if (hand.length === 0) return false;
  if (board.size === 0) return true;
  const cells = frontier(board);
  return hand.some((tile) => cells.some((c) => evaluateMove(board, [{ ...c, tile }]).ok));
}

/** The most tiles from this hand that could form one valid line (decides who starts). */
export function bestOpening(hand: readonly TileId[]): number {
  let best = hand.length ? 1 : 0;
  for (let i = 0; i < 6; i++) {
    const shapesOfColor = new Set(hand.filter((t) => colorOf(t) === i).map(shapeOf));
    const colorsOfShape = new Set(hand.filter((t) => shapeOf(t) === i).map(colorOf));
    best = Math.max(best, shapesOfColor.size, colorsOfShape.size);
  }
  return best;
}
