import { useEffect, useRef, useState } from "react";
import { getSettings } from "./settings";

// ---------- Sound ----------
// Browsers block audio until the page has had a user gesture, so we create the
// AudioContext on the first tap/click/keypress and reuse it afterwards.

let audio: AudioContext | null = null;

function unlock() {
  if (!audio) {
    try {
      audio = new AudioContext();
    } catch {
      return;
    }
  }
  if (audio.state === "suspended") void audio.resume();
}

export function installAudioUnlock() {
  for (const ev of ["pointerdown", "keydown"] as const) window.addEventListener(ev, unlock, { capture: true, passive: true });
}

/** A short rising two-note chime, synthesized so there's no file to load. */
export function playTurnChime() {
  if (!getSettings().sound || !audio || audio.state !== "running") return;
  const now = audio.currentTime;
  const out = audio.createGain();
  out.gain.value = 0.18;
  out.connect(audio.destination);
  [
    { freq: 659.25, start: 0 }, // E5
    { freq: 987.77, start: 0.11 }, // B5
  ].forEach(({ freq, start }) => {
    const osc = audio!.createOscillator();
    const env = audio!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, now + start);
    env.gain.linearRampToValueAtTime(1, now + start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, now + start + 0.32);
    osc.connect(env).connect(out);
    osc.start(now + start);
    osc.stop(now + start + 0.34);
  });
}

// ---------- Tab title ----------
// While the tab is hidden, alternate the title so the tab itself catches the eye.

let flashTimer: number | null = null;
let restoreTitle = "";

function stopTitleFlash() {
  if (flashTimer == null) return;
  clearInterval(flashTimer);
  flashTimer = null;
  document.title = restoreTitle;
}

function flashTitle() {
  // Wait a tick so any title the screen sets for this render lands first.
  setTimeout(startTitleFlash, 0);
}

function startTitleFlash() {
  if (!document.hidden || flashTimer != null) return;
  restoreTitle = document.title;
  let on = false;
  flashTimer = window.setInterval(() => {
    on = !on;
    document.title = on ? "🔔 Your turn!" : restoreTitle;
  }, 1000);
  document.addEventListener("visibilitychange", stopTitleFlash, { once: true });
}

/** Chime and (if the tab is hidden) flash the title. */
export function alertTurn() {
  playTurnChime();
  flashTitle();
}

/** Fires the alert when a new key joins `keys` (e.g. a game that just became your turn). */
export function useNewKeyAlert(keys: readonly string[] | undefined): Set<string> {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!keys) return;
    const now = new Set(keys);
    const before = seen.current;
    seen.current = now;
    if (!before) return; // first load: nothing is "new"
    const added = keys.filter((k) => !before.has(k));
    if (added.length) {
      alertTurn();
      setFresh(new Set(added));
    }
  }, [keys]);
  return fresh;
}

// ---------- Hook ----------

/**
 * Fires the turn alert (chime + title flash) whenever `active` flips from false
 * to true, and returns a counter that increments each time so components can
 * replay their visual cue. `alertOnMount` also fires if `active` is already
 * true on the first render (e.g. a game that just started on your turn).
 * `quiet` only alerts when the tab is in the background, with no visual cue.
 */
export function useTurnAlert(active: boolean, alertOnMount = false, quiet = false): number {
  const prev = useRef<boolean | null>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const was = prev.current;
    prev.current = active;
    if (!active) return;
    if (was === false || (was === null && alertOnMount)) {
      if (quiet) {
        if (document.hidden) alertTurn();
        return;
      }
      alertTurn();
      setCount((c) => c + 1);
    }
  }, [active, alertOnMount, quiet]);
  return count;
}
