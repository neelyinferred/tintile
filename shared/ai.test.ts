import { describe, expect, it } from "vitest";
import { allMoves, chooseMove, type BotLevel } from "./ai";
import { evaluateMove, toBoardMap, type Placement } from "./rules";
import { applyPass, applyPlay, applySwap, startGame, type GameState } from "./engine";

const T = (color: number, shape: number, copy = 0) => copy * 36 + color * 6 + shape;
const at = (x: number, y: number, tile: number): Placement => ({ x, y, tile });

function rng(seed = 1) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

describe("allMoves", () => {
  it("finds the full opening line", () => {
    const hand = [T(0, 0), T(0, 1), T(0, 2), T(3, 3), T(4, 4), T(0, 0, 1)];
    const best = Math.max(...allMoves(toBoardMap([]), hand).map((m) => m.score));
    expect(best).toBe(3);
  });

  it("only returns legal moves, and finds multi-tile plays", () => {
    const board = toBoardMap([at(0, 0, T(0, 0)), at(1, 0, T(0, 1))]);
    const hand = [T(0, 2), T(0, 3), T(1, 0), T(2, 0), T(5, 5), T(0, 2, 1)];
    const moves = allMoves(board, hand);
    for (const m of moves) expect(evaluateMove(board, m.placements)).toMatchObject({ ok: true, score: m.score });
    // Extending the red row with red mountain + red leaf (shapes 2, 3) scores 4.
    expect(Math.max(...moves.map((m) => m.score))).toBeGreaterThanOrEqual(4);
    expect(moves.some((m) => m.placements.length >= 2)).toBe(true);
  });
});

describe("chooseMove", () => {
  it("swaps when nothing fits, passes when the bag is empty too", () => {
    const board = toBoardMap([at(0, 0, T(0, 0))]);
    const hand = [T(1, 1), T(2, 2)];
    expect(chooseMove(board, hand, 10, "hard")).toMatchObject({ kind: "swap" });
    expect(chooseMove(board, hand, 0, "hard")).toEqual({ kind: "pass" });
  });

  it("hard takes a line of six when it can", () => {
    const board = toBoardMap([0, 1, 2, 3, 4].map((s) => at(s, 0, T(2, s))));
    const hand = [T(2, 5), T(1, 1), T(3, 3)];
    const d = chooseMove(board, hand, 50, "hard");
    expect(d).toMatchObject({ kind: "play", score: 12 });
  });

  it("hard avoids leaving a line of five when an equal play exists", () => {
    // A row of 4 reds. Adding one more red makes 5 (bad); a blue tile elsewhere scores the same.
    const board = toBoardMap([at(0, 0, T(0, 0)), at(1, 0, T(0, 1)), at(2, 0, T(0, 2)), at(3, 0, T(0, 3))]);
    // Red sun at (4,0) scores 5 but leaves 5-in-a-row. Blue crescent under red crescent scores 2.
    // Compare: hard should prefer a play that doesn't leave 5 unless it's clearly better.
    const d = chooseMove(board, [T(0, 4), T(4, 0)], 50, "hard");
    expect(d.kind).toBe("play");
    // 5 points - 4 penalty = 1 < 2, so it takes the safer 2-pointer.
    expect(d.kind === "play" && d.score).toBe(2);
  });

  it("hard beats medium beats easy over many positions", () => {
    const totals: Record<BotLevel, number> = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 1; seed <= 25; seed++) {
      const s = startGame(2, rng(seed));
      // Play a few greedy turns to get a non-trivial board.
      let st: GameState = s;
      for (let i = 0; i < 6; i++) {
        const d = chooseMove(toBoardMap(st.board), st.players[st.turn].hand, st.bag.length, "medium");
        const r = d.kind === "play" ? applyPlay(st, st.turn, d.placements) : applySwap(st, st.turn, d.kind === "swap" ? d.tiles : [], rng(seed));
        if (r.ok) st = r.state;
      }
      const board = toBoardMap(st.board);
      const hand = st.players[st.turn].hand;
      for (const level of ["easy", "medium", "hard"] as BotLevel[]) {
        const d = chooseMove(board, hand, st.bag.length, level, rng(seed));
        if (d.kind === "play") totals[level] += d.score;
      }
    }
    expect(totals.hard).toBeGreaterThanOrEqual(totals.medium);
    expect(totals.medium).toBeGreaterThan(totals.easy);
  });
});

describe("bot vs bot", () => {
  for (const level of ["easy", "medium", "hard"] as BotLevel[]) {
    it(`${level} bots finish a 3-player game legally and quickly`, () => {
      let s = startGame(3, rng(42));
      const t0 = performance.now();
      let slowest = 0;
      for (let i = 0; i < 400 && s.status === "playing"; i++) {
        const t = performance.now();
        const d = chooseMove(toBoardMap(s.board), s.players[s.turn].hand, s.bag.length, level, rng(i + 1));
        slowest = Math.max(slowest, performance.now() - t);
        const r =
          d.kind === "play" ? applyPlay(s, s.turn, d.placements) : d.kind === "swap" ? applySwap(s, s.turn, d.tiles, rng(i)) : applyPass(s, s.turn);
        if (!r.ok) throw new Error(`${level} chose an illegal move: ${r.reason}`);
        s = r.state;
      }
      expect(s.status).toBe("finished");
      const total = performance.now() - t0;
      console.log(`${level}: scores ${s.players.map((p) => p.score).join("/")}, ${total.toFixed(0)}ms total, slowest move ${slowest.toFixed(1)}ms`);
      expect(slowest).toBeLessThan(2000);
    });
  }
});
