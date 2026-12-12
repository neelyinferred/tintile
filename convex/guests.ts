import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";

export const MAX_NAME = 20;

export function cleanName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
  if (!name) throw new ConvexError("Please enter a name.");
  return name;
}

function checkSecret(secret: string) {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(secret)) throw new ConvexError("Invalid session. Try reloading the page.");
}

export async function guestBySecret(ctx: QueryCtx, secret: string) {
  return await ctx.db
    .query("guests")
    .withIndex("by_secret", (q) => q.eq("secret", secret))
    .unique();
}

export async function requireGuest(ctx: QueryCtx, secret: string) {
  checkSecret(secret);
  const guest = await guestBySecret(ctx, secret);
  if (!guest) throw new ConvexError("Please choose a name first.");
  return guest;
}

/** The current browser's guest profile, or null if it hasn't picked a name yet. */
export const me = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const guest = await guestBySecret(ctx, secret);
    return guest ? { id: guest._id, name: guest.name } : null;
  },
});

/** Create this browser's guest profile, or rename it. Also renames it in games that haven't finished. */
export const setName = mutation({
  args: { secret: v.string(), name: v.string() },
  handler: async (ctx, { secret, name: raw }) => {
    checkSecret(secret);
    const name = cleanName(raw);
    const existing = await guestBySecret(ctx, secret);
    if (!existing) {
      const id = await ctx.db.insert("guests", { secret, name });
      return { id, name };
    }
    await ctx.db.patch(existing._id, { name });
    const seats = await ctx.db
      .query("seats")
      .withIndex("by_guest", (q) => q.eq("guestId", existing._id))
      .collect();
    for (const seat of seats) {
      const game = await ctx.db.get(seat.gameId);
      if (!game || game.status === "finished") continue;
      await ctx.db.patch(game._id, {
        players: game.players.map((p) => (p.guestId === existing._id ? { ...p, name } : p)),
      });
    }
    return { id: existing._id, name };
  },
});
