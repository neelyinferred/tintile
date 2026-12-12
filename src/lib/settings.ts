import { useSyncExternalStore } from "react";
import design from "../../design/tile-design.json";

// Per-device display settings, kept in localStorage. Never sent to the server.

export type PaletteKey = keyof typeof design.palettes;
export const PALETTES = design.palettes as Record<PaletteKey, { label: string; colors: string[] }>;

// Spoken names for screen readers, per palette (index = logical color).
export const COLOR_NAMES: Record<PaletteKey, string[]> = {
  default: ["red", "orange", "yellow", "teal", "blue", "purple"],
  colorblind: ["red", "orange", "pink", "green", "sky blue", "indigo"],
};

type Settings = { palette: PaletteKey; hints: boolean; sound: boolean };
const KEY = "tintile.settings";
const DEFAULTS: Settings = { palette: "default", hints: false, sound: true };

let current: Settings = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { ...DEFAULTS, ...saved, palette: saved.palette in PALETTES ? saved.palette : "default" };
  } catch {
    return DEFAULTS;
  }
})();
const listeners = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

/** Current settings, for code outside React (e.g. playing a sound). */
export const getSettings = (): Settings => current;

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export function usePalette(): string[] {
  return PALETTES[useSettings().palette].colors;
}

export function useColorNames(): string[] {
  return COLOR_NAMES[useSettings().palette];
}
