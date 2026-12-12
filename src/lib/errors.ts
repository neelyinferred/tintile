import { ConvexError } from "convex/values";

/** A message fit to show the player. Server-side rule violations arrive as ConvexError strings. */
export function errorMessage(e: unknown): string {
  if (e instanceof ConvexError && typeof e.data === "string") return e.data;
  console.error(e);
  return "Something went wrong. Check your connection and try again.";
}
