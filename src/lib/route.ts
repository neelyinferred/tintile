import { useSyncExternalStore } from "react";

// Tiny hash router: "#/" is home, "#/g/CODE" is a game.
export type Route = { name: "home" } | { name: "game"; code: string };

function parse(): Route {
  const m = location.hash.match(/^#\/g\/([A-Za-z0-9]+)/);
  return m ? { name: "game", code: m[1].toUpperCase() } : { name: "home" };
}

let route = parse();
window.addEventListener("hashchange", () => {
  route = parse();
});

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    () => route,
  );
}

export const goHome = () => {
  location.hash = "#/";
};
export const goToGame = (code: string) => {
  location.hash = `#/g/${code}`;
};
export const gameLink = (code: string) => `${location.origin}${location.pathname}#/g/${code}`;
