import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

// Each browser gets a random secret the first time it loads. The server maps it
// to a guest profile; it's how we recognize you without an account.
const KEY = "tintile.secret";

function makeSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const secret: string = (() => {
  let s = localStorage.getItem(KEY);
  if (!s || !/^[A-Za-z0-9_-]{32,64}$/.test(s)) {
    s = makeSecret();
    localStorage.setItem(KEY, s);
  }
  return s;
})();

/** undefined while loading, null if this browser hasn't picked a name yet. */
export function useMe() {
  return useQuery(api.guests.me, { secret });
}
