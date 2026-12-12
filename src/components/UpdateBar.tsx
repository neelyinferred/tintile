import { useEffect, useState } from "react";

const CHECK_EVERY_MS = 60_000;
const SCRIPT_RE = /\/assets\/index-[\w-]+\.js/;

/** The main script this page loaded, e.g. "/assets/index-CG3Pdsrs.js". Null in development. */
function loadedScript(): string | null {
  for (const s of document.querySelectorAll<HTMLScriptElement>("script[type=module][src]")) {
    const m = new URL(s.src).pathname.match(SCRIPT_RE);
    if (m) return m[0];
  }
  return null;
}

/** The main script the site serves now, or null if it couldn't be checked (offline, etc.). */
async function liveScript(): Promise<string | null> {
  try {
    const res = await fetch("/", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.text()).match(SCRIPT_RE)?.[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * After a deploy, pages that were already open keep running the old code. This notices the new
 * version and offers a reload. It never reloads by itself, so tiles placed but not yet confirmed
 * are only lost if the player chooses to update.
 */
export function UpdateBar() {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const mine = loadedScript();
    if (!mine) return; // dev server: no built script to compare
    let stopped = false;
    async function check() {
      if (stopped || document.hidden) return;
      const live = await liveScript();
      if (!stopped && live && live !== mine) setAvailable(true);
    }
    const timer = setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => !document.hidden && check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  if (!available) return null;
  return (
    <div className="update-bar" role="status">
      <span>A new version of Tintile is available.</span>
      <button className="btn primary" onClick={() => location.reload()}>
        Update
      </button>
      <button className="update-later" onClick={() => setAvailable(false)} aria-label="Not now">
        ✕
      </button>
    </div>
  );
}
