import type { BotLevel } from "../../shared/ai";

export const BOT_LEVEL_LABEL: Record<BotLevel, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

/** A computer player's picture: a waving robot (Easy), a housekeeper robot (Medium) or a menacing robot (Hard). */
export function BotIcon({ level, size = 24, title }: { level: BotLevel; size?: number; title?: string }) {
  // Pass title="" when the icon sits next to text that already says the level; it's then hidden from screen readers.
  const label = title ?? `${BOT_LEVEL_LABEL[level]} computer player`;
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <svg className={`bot-icon ${level}`} viewBox="0 0 64 64" width={size} height={size} {...a11y}>
      {label && <title>{label}</title>}
      {level === "easy" ? <Easy /> : level === "medium" ? <Medium /> : <Hard />}
    </svg>
  );
}

function Easy() {
  return (
    <>
      <circle cx="32" cy="7" r="3.5" fill="#ff8fab" />
      <line x1="32" y1="10" x2="32" y2="15" stroke="#5a6b8c" strokeWidth="2.5" />
      <rect x="17" y="15" width="30" height="22" rx="10" fill="#ffe08a" stroke="#5a6b8c" strokeWidth="2.5" />
      <path d="M23 25 q2.5 -3 5 0 M36 25 q2.5 -3 5 0" stroke="#33334d" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M27 30 Q32 34 37 30" stroke="#33334d" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <rect x="20" y="39" width="24" height="16" rx="6" fill="#ffd166" stroke="#5a6b8c" strokeWidth="2.5" />
      <circle cx="32" cy="46" r="3" fill="#ff8fab" />
      <path d="M20 43 L10 34" stroke="#5a6b8c" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="9" cy="32" r="3.5" fill="#ffe08a" stroke="#5a6b8c" strokeWidth="2" />
      <path d="M44 43 L52 50" stroke="#5a6b8c" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="23" y="55" width="6" height="5" rx="2" fill="#5a6b8c" />
      <rect x="35" y="55" width="6" height="5" rx="2" fill="#5a6b8c" />
    </>
  );
}

function Medium() {
  return (
    <>
      <path d="M10 28 C10 12 54 12 54 28 L54 48 C54 54 50 58 44 58 L20 58 C14 58 10 54 10 48 Z" fill="#9ad1c4" stroke="#2f5d57" strokeWidth="2.5" />
      <path d="M14 20 C20 8 44 8 50 20 C44 17 20 17 14 20 Z" fill="#fff" stroke="#2f5d57" strokeWidth="2" />
      <circle cx="20" cy="14" r="2" fill="#fff" stroke="#2f5d57" strokeWidth="1.5" />
      <circle cx="32" cy="10.5" r="2" fill="#fff" stroke="#2f5d57" strokeWidth="1.5" />
      <circle cx="44" cy="14" r="2" fill="#fff" stroke="#2f5d57" strokeWidth="1.5" />
      <rect x="16" y="25" width="32" height="16" rx="8" fill="#1f3a3a" />
      <ellipse cx="25" cy="31" rx="3.2" ry="2.8" fill="#ffe08a" />
      <ellipse cx="39" cy="31" rx="3.2" ry="2.8" fill="#ffe08a" />
      <path d="M28 37 h8" stroke="#ffe08a" strokeWidth="2" strokeLinecap="round" />
      <path d="M10 45 H54" stroke="#2f5d57" strokeWidth="2" />
      <path d="M22 45 H42 V58 H22 Z" fill="#fff" stroke="#2f5d57" strokeWidth="2" />
      <path d="M28 50 h8" stroke="#e57a9a" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="50" r="2" fill="#2f5d57" />
      <circle cx="48" cy="50" r="2" fill="#2f5d57" />
    </>
  );
}

function Hard() {
  return (
    <>
      <path d="M10 22 L16 8 L24 18 Z M54 22 L48 8 L40 18 Z" fill="#3a3f47" stroke="#111" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 26 C12 14 52 14 52 26 L52 44 L44 56 L20 56 L12 44 Z" fill="#4a5059" stroke="#111" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16 28 L30 32 L30 36 L16 34 Z M48 28 L34 32 L34 36 L48 34 Z" fill="#ff2d2d" />
      <rect x="22" y="42" width="20" height="9" rx="1.5" fill="#1a1d22" />
      <path d="M25 42 v9 M29 42 v9 M33 42 v9 M37 42 v9" stroke="#6b737e" strokeWidth="1.6" />
      <path d="M32 18 v8" stroke="#111" strokeWidth="2" />
      <circle cx="32" cy="16" r="2.2" fill="#ff2d2d" />
    </>
  );
}
