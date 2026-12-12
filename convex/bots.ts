import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { save, seatsInOrder, stateOf } from "./games";
import { chooseMove } from "../shared/ai";
import { applyPass, applyPlay, applySwap, type EngineResult } from "../shared/engine";
import { toBoardMap } from "../shared/rules";

/**
 * Make a computer player's move. Scheduled by `save` whenever a bot is up next.
 * `turnNumber` guards against acting twice or on a stale turn.
 */
export const takeTurn = internalMutation({
  args: { gameId: v.id("games"), turnNumber: v.number() },
  handler: async (ctx, { gameId, turnNumber }): Promise<void> => {
    const game = await ctx.db.get(gameId);
    if (!game || game.status !== "playing" || game.turnNumber !== turnNumber) return;
    const level = game.players[game.turn].bot;
    if (!level) return;
    const seats = await seatsInOrder(ctx, game);
    const state = stateOf(game, seats);
    const me = game.turn;
    const decision = chooseMove(toBoardMap(game.board), seats[me].hand, game.bag.length, level, Math.random, game.finalTurnsLeft != null);
    let result: EngineResult =
      decision.kind === "play"
        ? applyPlay(state, me, decision.placements)
        : decision.kind === "swap"
          ? applySwap(state, me, decision.tiles)
          : applyPass(state, me);
    // The AI only proposes moves the rules accept, but never let a bot stall the game.
    if (!result.ok) {
      console.error(`Bot move rejected in ${gameId}: ${result.reason}`);
      result = game.bag.length > 0 ? applySwap(state, me, seats[me].hand.slice(0, Math.min(seats[me].hand.length, game.bag.length))) : applyPass(state, me);
    }
    await save(ctx, game, seats, result, me);
  },
});
