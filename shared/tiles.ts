// A tile is an integer id 0..107. Ids encode copy * 36 + color * 6 + shape, so
// color and shape are both 0..5. Game logic only ever deals in these indexes;
// what a color or shape looks like is decided by each player's client.

export type TileId = number;

export const NUM_COLORS = 6;
export const NUM_SHAPES = 6;
export const COPIES = 3;
export const TOTAL_TILES = NUM_COLORS * NUM_SHAPES * COPIES; // 108
export const HAND_SIZE = 6;
export const MAX_LINE = 6;
export const LINE_BONUS = 6; // completing a line of six
export const FINISH_BONUS = 6; // first to empty their hand once the bag is empty
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export const colorOf = (t: TileId) => Math.floor((t % 36) / 6);
export const shapeOf = (t: TileId) => t % 6;

/** Two tiles with the same color and shape (different copies). */
export const sameFace = (a: TileId, b: TileId) => a % 36 === b % 36;

export const allTiles = (): TileId[] => Array.from({ length: TOTAL_TILES }, (_, i) => i);

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
