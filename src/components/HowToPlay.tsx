import { useEffect } from "react";
import { TileFace } from "./Tile";

// Tile id for a color/shape (0..5 each), matching shared/tiles.ts.
const T = (color: number, shape: number) => color * 6 + shape;

function Example({ tiles, ok, caption }: { tiles: number[]; ok: boolean; caption: string }) {
  return (
    <div className={`example ${ok ? "ok" : "bad"}`}>
      <div className="example-tiles">
        {tiles.map((t, i) => (
          <span key={i} className="mini-tile">
            <TileFace tile={t} />
          </span>
        ))}
      </div>
      <span className="example-caption">
        <b aria-hidden>{ok ? "✓" : "✗"}</b> {caption}
      </span>
    </div>
  );
}

/** The rules, with examples. Used on the home page and in the in-game help panel. */
export function RulesContent() {
  return (
    <div className="rules-content">
      <p>
        Score the most points by building lines of tiles. There are 108 tiles: 6 colors × 6 shapes, with 3 copies of
        each. Everyone holds 6.
      </p>

      <h3>Lines</h3>
      <p>Every row or column of 2 or more tiles must match in one way:</p>
      <Example tiles={[T(0, 0), T(0, 1), T(0, 2), T(0, 3)]} ok caption="Same color, all different shapes" />
      <Example tiles={[T(1, 4), T(3, 4), T(4, 4)]} ok caption="Same shape, all different colors" />
      <Example tiles={[T(4, 1), T(4, 2), T(4, 1)]} ok={false} caption="No tile can appear twice in a line" />
      <Example tiles={[T(0, 0), T(1, 1)]} ok={false} caption="Mixed colors and shapes don't make a line" />
      <p className="small muted">A line can't be longer than 6 tiles.</p>

      <h3>On your turn</h3>
      <ul>
        <li>
          <b>Play:</b> place one or more tiles in a single row or column. They must touch tiles already on the board,
          with no gaps. Then you draw back up to 6.
        </li>
        <li>
          <b>Or swap:</b> trade any of your tiles for new ones from the bag. This uses your turn.
        </li>
        <li>
          <b>Pass</b> only when the bag is empty and none of your tiles fit.
        </li>
      </ul>

      <h3>Scoring</h3>
      <ul>
        <li>1 point for every tile in each line you make or add to. A tile that's in two lines counts in both.</li>
        <li>Completing a line of 6 earns a 6-point bonus (12 points for that line).</li>
      </ul>

      <h3>Ending the game</h3>
      <ul>
        <li>Once the bag is empty, the first player to use all their tiles gets a 6-point bonus.</li>
        <li>Then every other player gets one last turn, and the highest score wins.</li>
        <li>The game also ends if no one can play.</li>
      </ul>

      <h3>Controls</h3>
      <ul>
        <li>Tap a tile, then tap a spot on the board. You can also drag it there.</li>
        <li>
          Tap a tile you've placed to pick it up, then tap a new spot to move it. You can also drag it. Tap it again, or
          drag it back to your hand, to take it back.
        </li>
        <li>Drag tiles within your tray to rearrange them, any time, even during someone else's turn.</li>
        <li>Turn on Hints to see where the selected tile can go. While hints are on, everyone sees a lightbulb on your score card.</li>
        <li>Drag the board to move around. Pinch or scroll to zoom.</li>
      </ul>
    </div>
  );
}

/** The rules in a panel over the game, so the board and any tiles you've placed stay as they are. */
export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal rules-modal" role="dialog" aria-label="How to play" onClick={(e) => e.stopPropagation()}>
        <div className="rules-head">
          <h2>How to play</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <RulesContent />
        <button className="btn primary" onClick={onClose}>Back to the game</button>
      </div>
    </div>
  );
}
