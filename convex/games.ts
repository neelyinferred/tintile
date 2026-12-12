import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { guestBySecret, requireGuest } from "./guests";
import { applyPass, applyPlay, applySwap, startGame, type EngineResult, type GameState } from "../shared/engine";
import { MAX_PLAYERS, MIN_PLAYERS } from "../shared/tiles";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
const CODE_LENGTH = 5;

const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

async function gameByCode(ctx: QueryCtx, code: string) {
  return await ctx.db
    .query("games")
    .withIndex("by_code", (q) => q.eq("code", normalizeCode(code)))
    .unique();
}

async function seatsInOrder(ctx: QueryCtx, game: Doc<"games">) {
  const seats = await ctx.db
    .query("seats")
    .withIndex("by_game", (q) => q.eq("gameId", game._id))
    .collect();
  const byGuest = new Map(seats.map((s) => [s.guestId, s]));
  return game.players.map((p) => {
    const seat = byGuest.get(p.guestId);
    if (!seat) throw new Error(`Missing seat for ${p.guestId} in ${game._id}`);
    return seat;
  });
}

async function loadForMove(ctx: MutationCtx, secret: string, gameId: Id<"games">) {
  const guest = await requireGuest(ctx, secret);
  const game = await ctx.db.get(gameId);
  if (!game) throw new ConvexError("That game doesn't exist.");
  if (game.status !== "playing") throw new ConvexError(game.status === "lobby" ? "The game hasn't started yet." : "The game is over.");
  const seats = await seatsInOrder(ctx, game);
  const me = game.players.findIndex((p) => p.guestId === guest._id);
  if (me < 0) throw new ConvexError("You're not playing in this game.");
  const state: GameState = {
    status: "playing",
    board: game.board,
    bag: game.bag,
    players: game.players.map((p, i) => ({ score: p.score, hand: seats[i].hand })),
    turn: game.turn,
    turnNumber: game.turnNumber,
    passesInRow: game.passesInRow,
    lastMove: game.lastMove,
  };
  return { game, seats, me, state };
}

const turnStart = (game: Doc<"games">) => game.turnStartedAt ?? game.updatedAt;

/**
 * Write the engine's new state. `mover` is the seat that just took a turn (omit when
 * starting the game); the time since the turn began is added to their total.
 */
async function save(ctx: MutationCtx, game: Doc<"games">, seats: Doc<"seats">[], result: EngineResult, mover?: number) {
  if (!result.ok) throw new ConvexError(result.reason);
  const s = result.state;
  const now = Date.now();
  await ctx.db.patch(game._id, {
    status: s.status,
    board: s.board,
    bag: s.bag,
    players: game.players.map((p, i) => ({
      ...p,
      score: s.players[i].score,
      timeMs: (p.timeMs ?? 0) + (i === mover ? Math.max(0, now - turnStart(game)) : 0),
    })),
    turn: s.turn,
    turnNumber: s.turnNumber,
    passesInRow: s.passesInRow,
    lastMove: s.lastMove,
    endReason: s.endReason,
    turnStartedAt: now,
    updatedAt: now,
  });
  for (let i = 0; i < seats.length; i++) {
    const hand = s.players[i].hand;
    const old = seats[i].hand;
    if (hand.length !== old.length || hand.some((t, j) => t !== old[j])) await ctx.db.patch(seats[i]._id, { hand });
  }
}

// ---------- Queries ----------

/** Everything a player is allowed to see about a game: the board, scores, and only their own hand. */
export const get = query({
  args: { code: v.string(), secret: v.string() },
  handler: async (ctx, { code, secret }) => {
    const game = await gameByCode(ctx, code);
    if (!game) return null;
    const guest = await guestBySecret(ctx, secret);
    const seats = await seatsInOrder(ctx, game);
    const you = guest ? game.players.findIndex((p) => p.guestId === guest._id) : -1;
    const finished = game.status === "finished";
    return {
      id: game._id,
      code: game.code,
      status: game.status,
      isHost: !!guest && game.hostId === guest._id,
      players: game.players.map((p, i) => ({
        guestId: p.guestId,
        name: p.name,
        score: p.score,
        timeMs: p.timeMs ?? 0,
        handCount: seats[i].hand.length,
        isHost: p.guestId === game.hostId,
      })),
      board: game.board,
      bagCount: game.bag.length,
      turnStartedAt: turnStart(game),
      turn: game.turn,
      turnNumber: game.turnNumber,
      lastMove: game.lastMove ?? null,
      endReason: game.endReason ?? null,
      winners: finished ? winnersOf(game) : [],
      you: you >= 0 ? { seat: you, hand: seats[you].hand } : null,
    };
  },
});

function winnersOf(game: Doc<"games">): number[] {
  const top = Math.max(...game.players.map((p) => p.score));
  return game.players.flatMap((p, i) => (p.score === top ? [i] : []));
}

/** This browser's games, with ones waiting on you first. */
export const mine = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const guest = await guestBySecret(ctx, secret);
    if (!guest) return [];
    const seats = await ctx.db
      .query("seats")
      .withIndex("by_guest", (q) => q.eq("guestId", guest._id))
      .order("desc")
      .take(50);
    const games = (await Promise.all(seats.map((s) => ctx.db.get(s.gameId)))).filter((g): g is Doc<"games"> => !!g);
    return games
      .map((g) => {
        const seat = g.players.findIndex((p) => p.guestId === guest._id);
        return {
          code: g.code,
          status: g.status,
          players: g.players.map((p) => ({ name: p.name, score: p.score })),
          you: seat,
          yourTurn: g.status === "playing" && g.turn === seat,
          winners: g.status === "finished" ? winnersOf(g) : [],
          updatedAt: g.updatedAt,
          turnStartedAt: turnStart(g),
        };
      })
      .sort((a, b) => {
        const rank = (x: typeof a) => (x.yourTurn ? 0 : x.status === "finished" ? 2 : 1);
        return rank(a) - rank(b) || b.updatedAt - a.updatedAt;
      });
  },
});

// ---------- Lobby ----------

export const create = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const guest = await requireGuest(ctx, secret);
    let code = "";
    for (let attempt = 0; attempt < 20; attempt++) {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
      if (!(await gameByCode(ctx, code))) break;
      if (attempt === 19) throw new Error("Could not generate a unique game code.");
    }
    const gameId = await ctx.db.insert("games", {
      code,
      status: "lobby",
      hostId: guest._id,
      players: [{ guestId: guest._id, name: guest.name, score: 0 }],
      board: [],
      bag: [],
      turn: 0,
      turnNumber: 0,
      passesInRow: 0,
      updatedAt: Date.now(),
    });
    await ctx.db.insert("seats", { gameId, guestId: guest._id, hand: [] });
    return code;
  },
});

export const join = mutation({
  args: { secret: v.string(), code: v.string() },
  handler: async (ctx, { secret, code }) => {
    const guest = await requireGuest(ctx, secret);
    const game = await gameByCode(ctx, code);
    if (!game) throw new ConvexError("No game found with that code.");
    if (game.players.some((p) => p.guestId === guest._id)) return game.code;
    if (game.status !== "lobby") throw new ConvexError("That game has already started.");
    if (game.players.length >= MAX_PLAYERS) throw new ConvexError(`That game is full (${MAX_PLAYERS} players).`);
    await ctx.db.patch(game._id, {
      players: [...game.players, { guestId: guest._id, name: guest.name, score: 0 }],
      updatedAt: Date.now(),
    });
    await ctx.db.insert("seats", { gameId: game._id, guestId: guest._id, hand: [] });
    return game.code;
  },
});

/** Leave a game that hasn't started. If the host leaves, the next player becomes host; an empty game is deleted. */
export const leave = mutation({
  args: { secret: v.string(), gameId: v.id("games") },
  handler: async (ctx, { secret, gameId }) => {
    const guest = await requireGuest(ctx, secret);
    const game = await ctx.db.get(gameId);
    if (!game) return;
    if (game.status !== "lobby") throw new ConvexError("You can only leave before the game starts.");
    const seat = await ctx.db
      .query("seats")
      .withIndex("by_game_guest", (q) => q.eq("gameId", gameId).eq("guestId", guest._id))
      .unique();
    if (seat) await ctx.db.delete(seat._id);
    const players = game.players.filter((p) => p.guestId !== guest._id);
    if (players.length === 0) {
      await ctx.db.delete(gameId);
      return;
    }
    await ctx.db.patch(gameId, {
      players,
      hostId: game.hostId === guest._id ? players[0].guestId : game.hostId,
      updatedAt: Date.now(),
    });
  },
});

export const start = mutation({
  args: { secret: v.string(), gameId: v.id("games") },
  handler: async (ctx, { secret, gameId }) => {
    const guest = await requireGuest(ctx, secret);
    const game = await ctx.db.get(gameId);
    if (!game) throw new ConvexError("That game doesn't exist.");
    if (game.hostId !== guest._id) throw new ConvexError("Only the host can start the game.");
    if (game.status !== "lobby") throw new ConvexError("The game has already started.");
    if (game.players.length < MIN_PLAYERS) throw new ConvexError(`You need at least ${MIN_PLAYERS} players to start.`);
    const seats = await seatsInOrder(ctx, game);
    const state = startGame(game.players.length);
    await save(ctx, game, seats, { ok: true, state });
  },
});

// ---------- Turns ----------

const placement = v.object({ x: v.number(), y: v.number(), tile: v.number() });

export const play = mutation({
  args: { secret: v.string(), gameId: v.id("games"), placements: v.array(placement) },
  handler: async (ctx, { secret, gameId, placements }) => {
    if (placements.some((p) => !Number.isInteger(p.x) || !Number.isInteger(p.y) || Math.abs(p.x) > 200 || Math.abs(p.y) > 200)) {
      throw new ConvexError("Invalid position.");
    }
    const { game, seats, me, state } = await loadForMove(ctx, secret, gameId);
    await save(ctx, game, seats, applyPlay(state, me, placements), me);
  },
});

export const swap = mutation({
  args: { secret: v.string(), gameId: v.id("games"), tiles: v.array(v.number()) },
  handler: async (ctx, { secret, gameId, tiles }) => {
    const { game, seats, me, state } = await loadForMove(ctx, secret, gameId);
    await save(ctx, game, seats, applySwap(state, me, tiles), me);
  },
});

export const pass = mutation({
  args: { secret: v.string(), gameId: v.id("games") },
  handler: async (ctx, { secret, gameId }) => {
    const { game, seats, me, state } = await loadForMove(ctx, secret, gameId);
    await save(ctx, game, seats, applyPass(state, me), me);
  },
});
