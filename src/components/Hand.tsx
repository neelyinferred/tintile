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
  canDrag: boolean;
  onTap: (tile: TileId) => void;
  onDrop: (tile: TileId, cell: Cell) => void;
};

const DRAG_START = 8;

export function Hand({ tiles, selected, marked, canDrag, onTap, onDrop }: Props) {
  const colorNames = useColorNames();
  const [drag, setDrag] = useState<{ tile: TileId; x: number; y: number } | null>(null);
  const start = useRef<{ tile: TileId; x: number; y: number; id: number } | null>(null);
  const target = useRef<HTMLElement | null>(null);

  function setTarget(el: HTMLElement | null) {
    if (target.current === el) return;
    target.current?.classList.remove("drop-target");
    el?.classList.add("drop-target");
    target.current = el;
  }

  function down(e: React.PointerEvent, tile: TileId) {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { tile, x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId || !canDrag) return;
    if (!drag && Math.hypot(e.clientX - s.x, e.clientY - s.y) < DRAG_START) return;
    setDrag({ tile: s.tile, x: e.clientX, y: e.clientY });
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".cell.empty") ?? null;
    setTarget(el);
  }

  function up(e: React.PointerEvent) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    setTarget(null);
    if (drag) {
      setDrag(null);
      if (e.type === "pointercancel") return;
      const cell = cellAtPoint(e.clientX, e.clientY);
      if (cell) onDrop(s.tile, cell);
    } else if (e.type !== "pointercancel") {
      onTap(s.tile);
    }
  }

  return (
    <div className="hand" role="list" aria-label="Your tiles">
      {tiles.map((t) => (
        <button
          key={t}
          role="listitem"
          className={`hand-tile${selected === t ? " selected" : ""}${marked.has(t) ? " marked" : ""}${drag?.tile === t ? " dragging" : ""}`}
          aria-label={tileLabel(t, colorNames)}
          aria-pressed={selected === t || marked.has(t)}
          onPointerDown={(e) => down(e, t)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onTap(t);
            }
          }}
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
