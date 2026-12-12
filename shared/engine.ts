import { bestOpening, evaluateMove, toBoardMap, type Cell, type Placement } from "./rules";
import { allTiles, shuffle, FINISH_BONUS, HAND_SIZE, MAX_PLAYERS, MIN_PLAYERS, type TileId } from "./tiles";

export type LastMove =
  | { player: number; kind: "play"; cells: Cell[]; score: number }
  | { player: number; kind: "swap"; count: number }
  | { player: number; kind: "pass" };

export type PlayerState = { score: number; hand: TileId[] };

export type GameState = {
  status: "playing" | "finished";
  board: Placement[];
  bag: TileId[];
  players: PlayerState[];
  turn: number; // index of the player whose turn it is
  turnNumber: number;
  passesInRow: number;
  lastMove?: LastMove;
  endReason?: "out_of_tiles" | "no_moves";
  /**
   * Set once a player uses all their tiles with the bag empty: the number of
   * final turns the other players still get. The game ends when it reaches 0.
   */
  finalTurnsLeft?: number;
  /** Seat of the player who went out first (and earned the bonus). */
  wentOut?: number;
};

export type EngineResult = { ok: true; state: GameState } | { ok: false; reason: string };

type Random = () => number;

export function startGame(playerCount: number, random: Random = Math.random): GameState {
  if (playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error(`Need ${MIN_PLAYERS}-${MAX_PLAYERS} players.`);
  }
  const bag = shuffle(allTiles(), random);
  const players: PlayerState[] = [];
  for (let i = 0; i < playerCount; i++) players.push({ score: 0, hand: bag.splice(0, HAND_SIZE) });
  // The player who can lay the longest opening line goes first; ties go to the earlier seat.
  let turn = 0;
  players.forEach((p, i) => {
    if (bestOpening(p.hand) > bestOpening(players[turn].hand)) turn = i;
  });
  return { status: "playing", board: [], bag, players, turn, turnNumber: 1, passesInRow: 0 };
}

function checkTurn(state: GameState, player: number): string | null {
  if (state.status !== "playing") return "The game is over.";
  if (player !== state.turn) return "It's not your turn.";
  return null;
}

/** Remove `tiles` from `hand`, matching exact tile ids. Returns null if any is missing. */
function takeFromHand(hand: TileId[], tiles: readonly TileId[]): TileId[] | null {
  const rest = hand.slice();
  for (const t of tiles) {
    const i = rest.indexOf(t);
    if (i < 0) return null;
    rest.splice(i, 1);
  }
  return rest;
}

function advance(state: GameState): void {
  state.turn = (state.turn + 1) % state.players.length;
  state.turnNumber += 1;
}

/**
 * After a move during the final round: use up one final turn, and end the game
 * when everyone has had theirs. Returns true if the game ended.
 */
function spendFinalTurn(state: GameState): boolean {
  if (state.finalTurnsLeft == null) return false;
  state.finalTurnsLeft -= 1;
  if (state.finalTurnsLeft > 0) return false;
  state.status = "finished";
  state.endReason = "out_of_tiles";
  return true;
}

export function winners(state: GameState): number[] {
  const top = Math.max(...state.players.map((p) => p.score));
  return state.players.flatMap((p, i) => (p.score === top ? [i] : []));
}

export function applyPlay(prev: GameState, player: number, placements: readonly Placement[]): EngineResult {
  const err = checkTurn(prev, player);
  if (err) return { ok: false, reason: err };
  const hand = takeFromHand(prev.players[player].hand, placements.map((p) => p.tile));
  if (!hand) return { ok: false, reason: "You can only play tiles from your own hand." };
  const result = evaluateMove(toBoardMap(prev.board), placements);
  if (!result.ok) return result;

  const state = structuredClone(prev);
  const me = state.players[player];
  state.board.push(...placements.map((p) => ({ x: p.x, y: p.y, tile: p.tile })));
  me.hand = hand.concat(state.bag.splice(0, Math.min(placements.length, state.bag.length)));
  me.score += result.score;
  state.passesInRow = 0;
  state.lastMove = { player, kind: "play", cells: placements.map(({ x, y }) => ({ x, y })), score: result.score };

  if (state.finalTurnsLeft != null) {
    // Final round: no more bonuses; the game ends after the last player's turn.
    if (!spendFinalTurn(state)) advance(state);
  } else if (me.hand.length === 0) {
    // First to go out with the bag empty: +6, then everyone else gets one last turn.
    me.score += FINISH_BONUS;
    state.lastMove.score += FINISH_BONUS;
    state.wentOut = player;
    state.finalTurnsLeft = state.players.length - 1;
    advance(state);
  } else {
    advance(state);
  }
  return { ok: true, state };
}

export function applySwap(prev: GameState, player: number, tiles: readonly TileId[], random: Random = Math.random): EngineResult {
  const err = checkTurn(prev, player);
  if (err) return { ok: false, reason: err };
  if (tiles.length === 0) return { ok: false, reason: "Choose at least one tile to swap." };
  if (tiles.length > prev.bag.length) {
    return { ok: false, reason: `There ${prev.bag.length === 1 ? "is" : "are"} only ${prev.bag.length} tile${prev.bag.length === 1 ? "" : "s"} left in the bag.` };
  }
  const hand = takeFromHand(prev.players[player].hand, tiles);
  if (!hand) return { ok: false, reason: "You can only swap tiles from your own hand." };

  const state = structuredClone(prev);
  // Draw replacements first, then mix the returned tiles back into the bag.
  const drawn = state.bag.splice(0, tiles.length);
  state.players[player].hand = hand.concat(drawn);
  state.bag = shuffle(state.bag.concat(tiles), random);
  state.passesInRow = 0;
  state.lastMove = { player, kind: "swap", count: tiles.length };
  advance(state);
  return { ok: true, state };
}

/** Passing is only allowed once the bag is empty (before that, you can always swap). */
export function applyPass(prev: GameState, player: number): EngineResult {
  const err = checkTurn(prev, player);
  if (err) return { ok: false, reason: err };
  if (prev.bag.length > 0) return { ok: false, reason: "You can't pass while there are tiles to swap." };
  const state = structuredClone(prev);
  state.passesInRow += 1;
  state.lastMove = { player, kind: "pass" };
  if (state.finalTurnsLeft != null) {
    if (!spendFinalTurn(state)) advance(state);
  } else if (state.passesInRow >= state.players.length) {
    state.status = "finished";
    state.endReason = "no_moves";
  } else {
    advance(state);
  }
  return { ok: true, state };
}
