import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const cell = v.object({ x: v.number(), y: v.number() });
export const botLevel = v.union(v.literal("easy"), v.literal("medium"), v.literal("hard"));

export default defineSchema({
  // A guest is a browser that picked a display name. `secret` is a random token
  // the browser keeps in localStorage and sends with every call; it is never
  // returned to anyone else.
  guests: defineTable({
    secret: v.string(),
    name: v.string(),
    bot: v.optional(botLevel), // set for computer players; their secret can never be used to sign in
  }).index("by_secret", ["secret"]),

  games: defineTable({
    code: v.string(), // short join code, e.g. "KQZ7M"
    status: v.union(v.literal("lobby"), v.literal("playing"), v.literal("finished")),
    hostId: v.id("guests"),
    // Seat order. Names are copied in at join time so the game reads in one fetch.
    // timeMs: total time this player has spent on their turns (optional: older games lack it).
    players: v.array(v.object({ guestId: v.id("guests"), name: v.string(), score: v.number(), timeMs: v.optional(v.number()), bot: v.optional(botLevel), hints: v.optional(v.boolean()) })),
    board: v.array(v.object({ x: v.number(), y: v.number(), tile: v.number() })),
    bag: v.array(v.number()), // hidden: never returned by queries
    turn: v.number(),
    turnNumber: v.number(),
    passesInRow: v.number(),
    lastMove: v.optional(
      v.union(
        v.object({ player: v.number(), kind: v.literal("play"), cells: v.array(cell), score: v.number() }),
        v.object({ player: v.number(), kind: v.literal("swap"), count: v.number() }),
        v.object({ player: v.number(), kind: v.literal("pass") }),
      ),
    ),
    endReason: v.optional(v.union(v.literal("out_of_tiles"), v.literal("no_moves"))),
    // When the current turn began. Optional for games started before timers existed;
    // for those, updatedAt (set on every move) is the same moment.
    turnStartedAt: v.optional(v.number()),
    // Final round: after a player uses all their tiles (bag empty), each other player gets one
    // last turn. finalTurnsLeft counts those down; wentOut is the seat that went out first.
    finalTurnsLeft: v.optional(v.number()),
    wentOut: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_code", ["code"]),

  // One row per player per game. Holds that player's hidden hand.
  seats: defineTable({
    gameId: v.id("games"),
    guestId: v.id("guests"),
    hand: v.array(v.number()),
  })
    .index("by_game", ["gameId"])
    .index("by_game_guest", ["gameId", "guestId"])
    .index("by_guest", ["guestId"]),
});
