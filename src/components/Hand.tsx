import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TileId } from "../../shared/tiles";
import type { Cell } from "../../shared/rules";
import { cellAtPoint } from "./Board";
import { TileFace, tileLabel } from "./Tile";
import { useColorNames } from "../lib/settings";

type Props = {
  tiles: readonly TileId[];
  selected: TileId | null;
  marked: ReadonlySet<TileId>; // tiles chosen for a swap
  /** Whether a dragged tile can be dropped on the board (your turn). Rearranging the tray works any time. */
  canPlace: boolean;
  onTap: (tile: TileId) => void;
  onDrop: (tile: TileId, cell: Cell) => void;
  onReorder: (tiles: TileId[]) => void;
};

const DRAG_START = 8;
// How far above or below the tray a drag still counts as rearranging (px).
const TRAY_SLOP = 24;

type Drag = { tile: TileId; x: number; y: number; slot: number | null };

export function Hand({ tiles, selected, marked, canPlace, onTap, onDrop, onReorder }: Props) {
  const colorNames = useColorNames();
  const [drag, setDrag] = useState<Drag | null>(null);
  const start = useRef<{ tile: TileId; x: number; y: number; id: number } | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const handRef = useRef<HTMLDivElement>(null);

  function setTarget(el: HTMLElement | null) {
    if (target.current === el) return;
    target.current?.classList.remove("drop-target");
    el?.classList.add("drop-target");
    target.current = el;
  }

  /** The slot in the tray under the pointer, or null if the pointer isn't over the tray. */
  function slotAt(x: number, y: number): number | null {
    const hand = handRef.current;
    const first = hand?.querySelector<HTMLElement>(".hand-tile");
    if (!hand || !first) return null;
    const box = hand.getBoundingClientRect();
    if (y < box.top - TRAY_SLOP || y > box.bottom + TRAY_SLOP) return null;
    // Tiles are equal width and evenly spaced, so the slot follows from the first tile's position.
    const r = first.getBoundingClientRect();
    const pitch = r.width + parseFloat(getComputedStyle(hand).columnGap || "0");
    return Math.max(0, Math.min(tiles.length - 1, Math.floor((x - r.left + (pitch - r.width) / 2) / pitch)));
  }

  function down(e: React.PointerEvent, tile: TileId) {
    if (e.button !== 0) return;
    // Capture on the tray, not the tile: tiles move around in the DOM while you rearrange them.
    handRef.current?.setPointerCapture(e.pointerId);
    start.current = { tile, x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    if (!drag && Math.hypot(e.clientX - s.x, e.clientY - s.y) < DRAG_START) return;
    const slot = slotAt(e.clientX, e.clientY);
    setDrag({ tile: s.tile, x: e.clientX, y: e.clientY, slot });
    const cell =
      slot == null && canPlace
        ? (document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".cell.empty") ?? null)
        : null;
    setTarget(cell);
  }

  function up(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    setTarget(null);
    if (drag) {
      setDrag(null);
      if (e.type === "pointercancel") return;
      if (drag.slot != null) {
        onReorder(arranged(tiles, drag.tile, drag.slot));
      } else if (canPlace) {
        const cell = cellAtPoint(e.clientX, e.clientY);
        if (cell) onDrop(s.tile, cell);
      }
    } else if (e.type !== "pointercancel") {
      onTap(s.tile);
    }
  }

  function key(e: React.KeyboardEvent, tile: TileId) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onTap(tile);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const i = tiles.indexOf(tile);
      const j = i + (e.key === "ArrowLeft" ? -1 : 1);
      if (j < 0 || j >= tiles.length) return;
      onReorder(arranged(tiles, tile, j));
      // Keep focus on the moved tile after it re-renders in its new place.
      requestAnimationFrame(() => handRef.current?.querySelector<HTMLElement>(`[data-tile="${tile}"]`)?.focus());
    }
  }

  // While rearranging, show the tile in the slot it would drop into.
  const shown = drag?.slot != null ? arranged(tiles, drag.tile, drag.slot) : tiles;

  return (
    <div className="hand" role="list" aria-label="Your tiles. Drag to rearrange, or use the left and right arrow keys."
      ref={handRef}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {shown.map((t) => (
        <button
          key={t}
          data-tile={t}
          role="listitem"
          className={`hand-tile${selected === t ? " selected" : ""}${marked.has(t) ? " marked" : ""}${drag?.tile === t ? " dragging" : ""}`}
          aria-label={tileLabel(t, colorNames)}
          aria-pressed={selected === t || marked.has(t)}
          onPointerDown={(e) => down(e, t)}
          onKeyDown={(e) => key(e, t)}
        >
          <TileFace tile={t} />
        </button>
      ))}
      {drag &&
        createPortal(
          <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
            <TileFace tile={drag.tile} />
          </div>,
          document.body,
        )}
    </div>
  );
}

/** The tiles with `tile` moved to position `slot`. */
function arranged(tiles: readonly TileId[], tile: TileId, slot: number): TileId[] {
  const rest = tiles.filter((t) => t !== tile);
  rest.splice(slot, 0, tile);
  return rest;
}
