// Computer player. Pure functions: given the board and a hand, choose a move.
import { cellKey, evaluateMove, frontier, legalCells, type BoardMap, type Placement } from "./rules";
import { colorOf, shapeOf, FINISH_BONUS, MAX_LINE, type TileId } from "./tiles";

export type BotLevel = "easy" | "medium" | "hard";
export const BOT_LEVELS: readonly BotLevel[] = ["easy", "medium", "hard"];

export type BotDecision =
  | { kind: "play"; placements: Placement[]; score: number }
  | { kind: "swap"; tiles: TileId[] }
  | { kind: "pass" };

type Random = () => number;
type Move = { placements: Placement[]; score: number };

const face = (t: TileId) => t % 36;

/** Hand tiles with one copy per color+shape (a second copy is never playable in the same line). */
function uniqueFaces(tiles: readonly TileId[]): TileId[] {
  const seen = new Set<number>();
  return tiles.filter((t) => (seen.has(face(t)) ? false : (seen.add(face(t)), true)));
}

/** Groups of hand tiles that could share one line: same color or same shape, no duplicates. */
function lineGroups(hand: readonly TileId[]): TileId[][] {
  const tiles = uniqueFaces(hand);
  const groups: TileId[][] = [];
  for (let i = 0; i < 6; i++) {
    const byColor = tiles.filter((t) => colorOf(t) === i);
    const byShape = tiles.filter((t) => shapeOf(t) === i);
    if (byColor.length) groups.push(byColor);
    if (byShape.length) groups.push(byShape);
  }
  return groups;
}

/**
 * Every legal play from this hand. Builds plays outward one tile at a time: a single
 * tile anywhere legal, then more tiles at either open end of the line it's in.
 * Duplicate positions reached by different orders are visited once.
 */
export function allMoves(board: BoardMap, hand: readonly TileId[]): Move[] {
  const moves: Move[] = [];
  const seen = new Set<string>();
  const stateKey = (ps: readonly Placement[]) =>
    ps.map((p) => `${p.x},${p.y}:${face(p.tile)}`).sort().join("|");

  const visit = (ps: Placement[]) => {
    const k = stateKey(ps);
    if (seen.has(k)) return;
    seen.add(k);
    const r = evaluateMove(board, ps);
    if (!r.ok) return;
    moves.push({ placements: ps, score: r.score });
    if (ps.length >= MAX_LINE) return;
    const used = new Set(ps.map((p) => p.tile));
    const usedFaces = new Set(ps.map((p) => face(p.tile)));
    const rest = uniqueFaces(hand.filter((t) => !used.has(t) && !usedFaces.has(face(t))));
    if (!rest.length) return;
    for (const cell of openEnds(board, ps)) {
      for (const tile of rest) visit([...ps, { ...cell, tile }]);
    }
  };

  if (board.size === 0) {
    // Opening: lay any prefix of a group in a row from the origin.
    for (const group of lineGroups(hand)) {
      for (let n = 1; n <= group.length; n++) visit(group.slice(0, n).map((tile, i) => ({ x: i, y: 0, tile })));
    }
    return moves;
  }
  const cells = frontier(board);
  for (const tile of uniqueFaces(hand)) {
    for (const c of cells) visit([{ ...c, tile }]);
  }
  return moves;
}

/** The empty cells at each end of the line formed by the placements (both directions if only one tile). */
function openEnds(board: BoardMap, ps: readonly Placement[]): { x: number; y: number }[] {
  const occupied = (x: number, y: number) =>
    board.has(cellKey(x, y)) || ps.some((p) => p.x === x && p.y === y);
  const dirs: [number, number][] =
    ps.length === 1 ? [[1, 0], [0, 1]] : ps[0].y === ps[1].y ? [[1, 0]] : [[0, 1]];
  const out: { x: number; y: number }[] = [];
  for (const [dx, dy] of dirs) {
    const { x, y } = ps[0];
    let fx = x;
    let fy = y;
    while (occupied(fx + dx, fy + dy)) {
      fx += dx;
      fy += dy;
    }
    let bx = x;
    let by = y;
    while (occupied(bx - dx, by - dy)) {
      bx -= dx;
      by -= dy;
    }
    out.push({ x: fx + dx, y: fy + dy }, { x: bx - dx, y: by - dy });
  }
  return out;
}

/** Lines of exactly five a move would leave behind: an easy 12 points for the next player. */
function fiveLinesLeft(board: BoardMap, ps: readonly Placement[]): number {
  const merged: BoardMap = new Map(board);
  for (const p of ps) merged.set(cellKey(p.x, p.y), p.tile);
  const counted = new Set<string>();
  let n = 0;
  for (const p of ps) {
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      let sx = p.x;
      let sy = p.y;
      while (merged.has(cellKey(sx - dx, sy - dy))) {
        sx -= dx;
        sy -= dy;
      }
      const id = `${dx}:${sx},${sy}`;
      if (counted.has(id)) continue;
      counted.add(id);
      let len = 0;
      for (let x = sx, y = sy; merged.has(cellKey(x, y)); x += dx, y += dy) len++;
      if (len === MAX_LINE - 1) n++;
    }
  }
  return n;
}

/** Greedy: best single tile, then keep adding whichever tile raises the score most. */
function greedyMove(board: BoardMap, hand: readonly TileId[]): Move | null {
  let ps: Placement[] = [];
  let score = 0;
  for (;;) {
    let best: Move | null = null;
    for (const tile of uniqueFaces(hand.filter((t) => !ps.some((p) => p.tile === t)))) {
      for (const c of legalCells(board, ps, tile)) {
        const next = [...ps, { ...c, tile }];
        const r = evaluateMove(board, next);
        if (r.ok && (!best || r.score > best.score)) best = { placements: next, score: r.score };
      }
    }
    if (!best) break;
    ps = best.placements;
    score = best.score;
  }
  return ps.length ? { placements: ps, score } : null;
}

/** Which tiles to trade in when there's no good play. */
function tilesToSwap(hand: readonly TileId[], bagCount: number, level: BotLevel): TileId[] {
  const n = Math.min(hand.length, bagCount);
  if (level !== "hard") return hand.slice(0, n);
  // Keep the biggest group (and no duplicates within it); trade everything else.
  const keep = new Set(lineGroups(hand).sort((a, b) => b.length - a.length)[0] ?? []);
  const swap = hand.filter((t) => !keep.has(t));
  return (swap.length ? swap : hand.slice()).slice(0, n);
}

export function chooseMove(
  board: BoardMap,
  hand: readonly TileId[],
  bagCount: number,
  level: BotLevel,
  random: Random = Math.random,
  /** True during the final round, when going out no longer earns a bonus. */
  finalRound = false,
): BotDecision {
  let move: Move | null = null;

  if (level === "medium") {
    move = greedyMove(board, hand);
  } else {
    const moves = allMoves(board, hand);
    if (moves.length && level === "hard") {
      const value = (m: Move) =>
        m.score +
        (!finalRound && m.placements.length === hand.length && bagCount === 0 ? FINISH_BONUS : 0) -
        4 * fiveLinesLeft(board, m.placements) +
        0.1 * m.placements.length;
      move = moves.reduce((a, b) => (value(b) > value(a) ? b : a));
    } else if (moves.length) {
      // Easy: a modest play. Prefer 1–2 tiles, pick from the lower half by score.
      const small = moves.filter((m) => m.placements.length <= 2);
      const pool = (small.length ? small : moves).sort((a, b) => a.score - b.score);
      const lower = pool.slice(0, Math.max(1, Math.ceil(pool.length / 2)));
      move = lower[Math.floor(random() * lower.length)];
    }
  }

  if (move) return { kind: "play", placements: move.placements, score: move.score };
  if (bagCount > 0) return { kind: "swap", tiles: tilesToSwap(hand, bagCount, level) };
  return { kind: "pass" };
}
