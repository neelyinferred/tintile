import { describe, expect, it } from "vitest";
import { bestOpening, evaluateMove, hasAnyMove, legalCells, lineProblem, toBoardMap, type Placement } from "./rules";
import { applyPass, applyPlay, applySwap, startGame, winners, type GameState } from "./engine";
import { colorOf, shapeOf, TOTAL_TILES } from "./tiles";

/** Tile id for a color/shape (0..5 each) and copy (0..2). */
const T = (color: number, shape: number, copy = 0) => copy * 36 + color * 6 + shape;
const at = (x: number, y: number, tile: number): Placement => ({ x, y, tile });
const board = (...ps: Placement[]) => toBoardMap(ps);

describe("tiles", () => {
  it("encodes color and shape", () => {
    expect(colorOf(T(4, 2, 1))).toBe(4);
    expect(shapeOf(T(4, 2, 1))).toBe(2);
    expect(TOTAL_TILES).toBe(108);
  });
});

describe("lineProblem", () => {
  it("accepts same color, different shapes", () => {
    expect(lineProblem([T(0, 0), T(0, 1), T(0, 2)])).toBeNull();
  });
  it("accepts same shape, different colors", () => {
    expect(lineProblem([T(0, 3), T(1, 3), T(5, 3)])).toBeNull();
  });
  it("rejects duplicates", () => {
    expect(lineProblem([T(0, 0), T(0, 0, 1)])).toMatch(/same tile twice/);
  });
  it("rejects mixed attributes", () => {
    expect(lineProblem([T(0, 0), T(1, 1)])).toMatch(/share a color or a shape/);
  });
  it("rejects lines longer than 6", () => {
    const seven = [0, 1, 2, 3, 4, 5].map((s) => T(0, s)).concat(T(0, 0, 1));
    expect(lineProblem(seven)).toMatch(/longer than 6/);
  });
});

describe("evaluateMove", () => {
  it("scores a single opening tile as 1", () => {
    expect(evaluateMove(board(), [at(0, 0, T(0, 0))])).toMatchObject({ ok: true, score: 1 });
  });

  it("scores an opening line by its length", () => {
    const r = evaluateMove(board(), [at(0, 0, T(0, 0)), at(1, 0, T(0, 1)), at(2, 0, T(0, 2))]);
    expect(r).toMatchObject({ ok: true, score: 3 });
  });

  it("gives a 6-point bonus for completing a line of six", () => {
    const b = board(...[0, 1, 2, 3, 4].map((s) => at(s, 0, T(2, s))));
    expect(evaluateMove(b, [at(5, 0, T(2, 5))])).toMatchObject({ ok: true, score: 12 });
  });

  it("counts both lines a tile joins", () => {
    // Row: red crescent, red drop at (0,0),(1,0). Column below (1,0): blue drop at (1,1).
    // Placing blue mountain at (0,1) makes row (0,1)-(1,1) [blue, 2] and column (0,0)-(0,1)? No: (0,0) is red crescent vs blue mountain -> invalid.
    const b = board(at(0, 0, T(0, 0)), at(1, 0, T(0, 1)), at(1, 1, T(4, 1)));
    expect(evaluateMove(b, [at(0, 1, T(4, 2))]).ok).toBe(false);
    // Blue crescent at (0,1): row with blue drop (blue, 2 tiles) + column with red crescent (crescent, 2 tiles) = 4.
    expect(evaluateMove(b, [at(0, 1, T(4, 0))])).toMatchObject({ ok: true, score: 4 });
  });

  it("requires a single row or column", () => {
    const r = evaluateMove(board(), [at(0, 0, T(0, 0)), at(1, 1, T(0, 1))]);
    expect(r).toMatchObject({ ok: false });
  });

  it("rejects gaps", () => {
    const r = evaluateMove(board(), [at(0, 0, T(0, 0)), at(2, 0, T(0, 1))]);
    expect(r).toMatchObject({ ok: false, reason: expect.stringMatching(/no gaps/) });
  });

  it("allows bridging across existing tiles", () => {
    const b = board(at(1, 0, T(0, 1)));
    expect(evaluateMove(b, [at(0, 0, T(0, 0)), at(2, 0, T(0, 2))])).toMatchObject({ ok: true, score: 3 });
  });

  it("must connect to the board", () => {
    const b = board(at(0, 0, T(0, 0)));
    expect(evaluateMove(b, [at(5, 5, T(0, 1))])).toMatchObject({ ok: false, reason: expect.stringMatching(/connect/) });
  });

  it("rejects occupied cells", () => {
    const b = board(at(0, 0, T(0, 0)));
    expect(evaluateMove(b, [at(0, 0, T(0, 1))])).toMatchObject({ ok: false });
  });

  it("checks cross lines formed by every placed tile", () => {
    // Existing column: green sun (0,0) above green leaf (0,1)? use shapes: green(3) shape 4 and shape 3.
    const b = board(at(0, 0, T(3, 4)), at(0, 1, T(3, 3)));
    // Place a row at y=2 going right from x=0: green drop(3,1) under the column (valid: green, 3 distinct), then green crescent(3,0).
    expect(evaluateMove(b, [at(0, 2, T(3, 1)), at(1, 2, T(3, 0))])).toMatchObject({ ok: true, score: 3 + 2 });
    // A red drop at (0,2) breaks the column.
    expect(evaluateMove(b, [at(0, 2, T(0, 1)), at(1, 2, T(0, 0))]).ok).toBe(false);
  });
});

describe("helpers", () => {
  it("legalCells only returns valid spots", () => {
    const b = board(at(0, 0, T(0, 0)));
    const cells = legalCells(b, [], T(0, 1));
    expect(cells).toHaveLength(4);
    expect(legalCells(b, [], T(1, 1))).toHaveLength(0);
  });

  it("legalCells respects pending placements", () => {
    const b = board(at(0, 0, T(0, 0)));
    const pending = [at(1, 0, T(0, 1))];
    const cells = legalCells(b, pending, T(0, 2));
    // Must stay in one line with the pending tile: extend the row, or start a column off (1,0).
    // (0,1) and (0,-1) are excluded because they aren't in line with the pending tile.
    expect(cells.map((c) => `${c.x},${c.y}`).sort()).toEqual(["-1,0", "1,-1", "1,1", "2,0"]);
  });

  it("hasAnyMove", () => {
    const b = board(at(0, 0, T(0, 0)));
    expect(hasAnyMove(b, [T(1, 1)])).toBe(false);
    expect(hasAnyMove(b, [T(1, 1), T(2, 0)])).toBe(true);
  });

  it("bestOpening finds the longest group", () => {
    expect(bestOpening([T(0, 0), T(0, 1), T(0, 2), T(1, 0), T(2, 5), T(0, 0, 1)])).toBe(3);
    expect(bestOpening([T(0, 0), T(1, 1), T(2, 2), T(3, 3), T(4, 4), T(5, 5)])).toBe(1);
  });
});

/** A seeded RNG so engine tests are repeatable. */
function rng(seed = 1) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

describe("engine", () => {
  it("deals 6 to each player and keeps every tile", () => {
    const s = startGame(3, rng());
    expect(s.players.every((p) => p.hand.length === 6)).toBe(true);
    const all = [...s.bag, ...s.players.flatMap((p) => p.hand)].sort((a, b) => a - b);
    expect(all).toEqual(Array.from({ length: 108 }, (_, i) => i));
  });

  it("starts with the player holding the longest opening line", () => {
    const s = startGame(4, rng(7));
    const best = Math.max(...s.players.map((p) => bestOpening(p.hand)));
    expect(bestOpening(s.players[s.turn].hand)).toBe(best);
  });

  function fixed(): GameState {
    return {
      status: "playing",
      board: [],
      bag: [T(5, 5), T(5, 4), T(5, 3)],
      players: [
        { score: 0, hand: [T(0, 0), T(0, 1), T(1, 1)] },
        { score: 0, hand: [T(0, 2), T(2, 2)] },
      ],
      turn: 0,
      turnNumber: 1,
      passesInRow: 0,
    };
  }

  it("plays, scores, refills and advances", () => {
    const r = applyPlay(fixed(), 0, [at(0, 0, T(0, 0)), at(1, 0, T(0, 1))]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.players[0].score).toBe(2);
    expect(r.state.players[0].hand).toEqual([T(1, 1), T(5, 5), T(5, 4)]);
    expect(r.state.bag).toEqual([T(5, 3)]);
    expect(r.state.turn).toBe(1);
  });

  it("rejects playing out of turn or tiles you don't have", () => {
    expect(applyPlay(fixed(), 1, [at(0, 0, T(0, 2))])).toMatchObject({ ok: false, reason: expect.stringMatching(/turn/) });
    expect(applyPlay(fixed(), 0, [at(0, 0, T(3, 3))])).toMatchObject({ ok: false, reason: expect.stringMatching(/own hand/) });
  });

  it("does not mutate the previous state", () => {
    const s = fixed();
    applyPlay(s, 0, [at(0, 0, T(0, 0))]);
    expect(s.board).toHaveLength(0);
    expect(s.players[0].hand).toHaveLength(3);
  });

  it("swaps tiles with the bag", () => {
    const r = applySwap(fixed(), 0, [T(1, 1)], rng());
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.players[0].hand).toEqual([T(0, 0), T(0, 1), T(5, 5)]);
    expect(r.state.bag.sort()).toEqual([T(1, 1), T(5, 4), T(5, 3)].sort());
    expect(r.state.turn).toBe(1);
  });

  it("can't swap more tiles than the bag holds", () => {
    const s = fixed();
    s.bag = [T(5, 5)];
    expect(applySwap(s, 0, [T(0, 0), T(0, 1)]).ok).toBe(false);
  });

  it("going out with the bag empty gives +6, then every other player gets one last turn", () => {
    const s: GameState = {
      status: "playing",
      board: [at(0, 0, T(0, 3))],
      bag: [],
      players: [
        { score: 0, hand: [T(0, 2)] }, // will go out
        { score: 0, hand: [T(1, 3), T(4, 4)] },
        { score: 0, hand: [T(0, 3, 1)] }, // a duplicate; can't play next to (0,0)
      ],
      turn: 0,
      turnNumber: 1,
      passesInRow: 0,
    };
    const r1 = applyPlay(s, 0, [at(1, 0, T(0, 2))]);
    if (!r1.ok) throw new Error(r1.reason);
    expect(r1.state.status).toBe("playing");
    expect(r1.state.players[0].score).toBe(2 + 6);
    expect(r1.state.finalTurnsLeft).toBe(2);
    expect(r1.state.wentOut).toBe(0);
    expect(r1.state.turn).toBe(1);

    // Player 1's last turn: plays blue leaf under red leaf.
    const r2 = applyPlay(r1.state, 1, [at(0, 1, T(1, 3))]);
    if (!r2.ok) throw new Error(r2.reason);
    expect(r2.state.status).toBe("playing");
    expect(r2.state.finalTurnsLeft).toBe(1);
    expect(r2.state.turn).toBe(2);

    // Player 2's last turn: nothing fits, so they pass, and the game ends.
    const r3 = applyPass(r2.state, 2);
    if (!r3.ok) throw new Error(r3.reason);
    expect(r3.state.status).toBe("finished");
    expect(r3.state.endReason).toBe("out_of_tiles");
    expect(winners(r3.state)).toEqual([0]);
  });

  it("no second bonus for going out during the final round", () => {
    const s: GameState = {
      status: "playing",
      board: [at(0, 0, T(0, 3))],
      bag: [],
      players: [
        { score: 0, hand: [T(0, 2)] },
        { score: 0, hand: [T(1, 3)] }, // can also go out
      ],
      turn: 0,
      turnNumber: 1,
      passesInRow: 0,
    };
    const r1 = applyPlay(s, 0, [at(1, 0, T(0, 2))]);
    if (!r1.ok) throw new Error(r1.reason);
    const r2 = applyPlay(r1.state, 1, [at(0, 1, T(1, 3))]);
    if (!r2.ok) throw new Error(r2.reason);
    expect(r2.state.players[1].score).toBe(2); // no +6
    expect(r2.state.status).toBe("finished");
  });

  it("a two-player game ends after the other player's single final turn", () => {
    const s = fixed();
    s.bag = [];
    s.board = [at(0, 0, T(0, 3))];
    s.players[1].hand = [T(0, 2)];
    s.turn = 1;
    const r = applyPlay(s, 1, [at(1, 0, T(0, 2))]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.status).toBe("playing");
    expect(r.state.players[1].score).toBe(2 + 6);
    expect(r.state.turn).toBe(0);
    const end = applyPass(r.state, 0);
    if (!end.ok) throw new Error(end.reason);
    expect(end.state.status).toBe("finished");
    expect(end.state.endReason).toBe("out_of_tiles");
  });

  it("only allows passing when the bag is empty, and ends when everyone passes", () => {
    expect(applyPass(fixed(), 0).ok).toBe(false);
    const s = fixed();
    s.bag = [];
    const a = applyPass(s, 0);
    if (!a.ok) throw new Error(a.reason);
    expect(a.state.status).toBe("playing");
    const b = applyPass(a.state, 1);
    if (!b.ok) throw new Error(b.reason);
    expect(b.state.status).toBe("finished");
    expect(b.state.endReason).toBe("no_moves");
  });
});
