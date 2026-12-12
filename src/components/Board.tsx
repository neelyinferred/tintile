import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cellKey, type Cell, type Placement } from "../../shared/rules";
import { TileFace } from "./Tile";

export const CELL = 60; // px at zoom 1
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;
const TAP_SLOP = 8;

type Props = {
  board: readonly Placement[];
  pending: readonly Placement[];
  highlight: readonly Cell[]; // the last move
  hints: readonly Cell[];
  interactive: boolean;
  onCellTap: (cell: Cell) => void;
  onPendingTap: (index: number) => void;
  /** Dragging a tile placed this turn onto another empty cell. */
  onPendingMove: (index: number, cell: Cell) => void;
  /** Dragging a tile placed this turn back onto the hand. */
  onPendingReturn: (index: number) => void;
  /** The tile currently picked up, if it's one placed this turn. */
  selectedTile?: number | null;
  /** Changes each time the board should play its "your turn" glow; 0 = none. */
  glowKey?: number;
};

type View = { x: number; y: number; s: number }; // screen offset of world origin from viewport center, and zoom

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Find the board cell under a screen point, using the data attributes on rendered cells. */
export function cellAtPoint(clientX: number, clientY: number): Cell | null {
  const el = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-cell]");
  if (!el) return null;
  const [x, y] = el.dataset.cell!.split(",").map(Number);
  return { x, y };
}

export function Board({ board, pending, highlight, hints, interactive, onCellTap, onPendingTap, onPendingMove, onPendingReturn, selectedTile = null, glowKey = 0 }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: -CELL / 2, y: -CELL / 2, s: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = viewportRef.current!;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const occupied = useMemo(() => {
    const m = new Map<string, { tile: number; pendingIndex?: number }>();
    for (const p of board) m.set(cellKey(p.x, p.y), { tile: p.tile });
    pending.forEach((p, i) => m.set(cellKey(p.x, p.y), { tile: p.tile, pendingIndex: i }));
    return m;
  }, [board, pending]);

  const bounds = useMemo(() => {
    const all = [...board, ...pending];
    if (all.length === 0) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  }, [board, pending]);

  // Fit the whole board in view.
  const fit = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const w = (bounds.maxX - bounds.minX + 3) * CELL;
    const h = (bounds.maxY - bounds.minY + 3) * CELL;
    const s = clamp(Math.min(el.clientWidth / w, el.clientHeight / h), MIN_ZOOM, 1.15);
    const cx = ((bounds.minX + bounds.maxX + 1) / 2) * CELL;
    const cy = ((bounds.minY + bounds.maxY + 1) / 2) * CELL;
    setView({ x: -cx * s, y: -cy * s, s });
  }, [bounds]);

  // When tiles are added (by anyone), refit only if some of them are now off-screen.
  const boardSize = board.length;
  const ensureVisible = useRef(() => {});
  ensureVisible.current = () => {
    const el = viewportRef.current;
    if (!el || !el.clientWidth) return;
    const v = viewRef.current;
    const toScreen = (gx: number, gy: number) => ({
      x: el.clientWidth / 2 + v.x + gx * CELL * v.s,
      y: el.clientHeight / 2 + v.y + gy * CELL * v.s,
    });
    const tl = toScreen(bounds.minX - 0.5, bounds.minY - 0.5);
    const br = toScreen(bounds.maxX + 1.5, bounds.maxY + 1.5);
    if (tl.x < 0 || tl.y < 0 || br.x > el.clientWidth || br.y > el.clientHeight) fit();
  };
  const fitted = useRef(false);
  useLayoutEffect(() => {
    if (!size.w) return;
    if (!fitted.current) {
      fitted.current = true;
      fit();
    } else {
      ensureVisible.current();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardSize, size.w > 0]);

  // ----- Pan, pinch and tap -----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    moved: number;
    startView: View;
    startDist?: number;
    startMid?: { x: number; y: number };
    tileIndex?: number; // set when the gesture started on a tile placed this turn
  }>(null);
  const [dragging, setDragging] = useState<{ index: number; x: number; y: number } | null>(null);
  const dropTarget = useRef<HTMLElement | null>(null);
  const setDropTarget = (el: HTMLElement | null) => {
    if (dropTarget.current === el) return;
    dropTarget.current?.classList.remove("drop-target");
    el?.classList.add("drop-target");
    dropTarget.current = el;
  };

  const local = (clientX: number, clientY: number) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  };

  function onPointerDown(e: React.PointerEvent) {
    viewportRef.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 1) {
      const pendingEl = interactive ? (e.target as HTMLElement).closest<HTMLElement>("[data-pending]") : null;
      gesture.current = {
        moved: 0,
        startView: viewRef.current,
        tileIndex: pendingEl ? Number(pendingEl.dataset.pending) : undefined,
      };
    } else if (pts.length === 2) {
      setDragging(null);
      setDropTarget(null);
      const [a, b] = pts;
      gesture.current = {
        moved: TAP_SLOP + 1, // a pinch is never a tap
        startView: viewRef.current,
        startDist: Math.hypot(a.x - b.x, a.y - b.y),
        startMid: local((a.x + b.x) / 2, (a.y + b.y) / 2),
      };
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    const g = gesture.current;
    if (!prev || !g) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      g.moved += Math.abs(dx) + Math.abs(dy);
      if (g.moved <= TAP_SLOP) return;
      if (g.tileIndex != null) {
        // Dragging a placed tile: show it under the finger and mark where it would land.
        setDragging({ index: g.tileIndex, x: e.clientX, y: e.clientY });
        setDropTarget(document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".cell.empty, .hand") ?? null);
        return;
      }
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pts.length === 2 && g.startDist && g.startMid) {
      const [a, b] = pts;
      const v0 = g.startView;
      const s = clamp((v0.s * Math.hypot(a.x - b.x, a.y - b.y)) / g.startDist, MIN_ZOOM, MAX_ZOOM);
      const mid = local((a.x + b.x) / 2, (a.y + b.y) / 2);
      // Keep the world point under the starting midpoint under the current midpoint.
      const wx = (g.startMid.x - v0.x) / v0.s;
      const wy = (g.startMid.y - v0.y) / v0.s;
      setView({ s, x: mid.x - wx * s, y: mid.y - wy * s });
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const g = gesture.current;
    const wasSingle = pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    else if (pointers.current.size === 1) {
      // Lifting one finger of a pinch: continue as a pan from here, never a tap.
      gesture.current = { moved: TAP_SLOP + 1, startView: viewRef.current };
    }
    if (g?.tileIndex != null && wasSingle && g.moved > TAP_SLOP) {
      setDragging(null);
      setDropTarget(null);
      if (e.type === "pointercancel") return;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const cell = cellAtPoint(e.clientX, e.clientY);
      if (cell) onPendingMove(g.tileIndex, cell);
      else if (under?.closest(".hand, .tray")) onPendingReturn(g.tileIndex);
      return;
    }
    if (!g || !wasSingle || g.moved > TAP_SLOP || e.type === "pointercancel" || !interactive) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-pending],[data-cell]");
    if (!el) return;
    if (el.dataset.pending != null) onPendingTap(Number(el.dataset.pending));
    else if (el.dataset.cell) {
      const [x, y] = el.dataset.cell.split(",").map(Number);
      onCellTap({ x, y });
    }
  }

  // Mouse wheel / trackpad zoom around the cursor. Needs a non-passive listener to block page scroll.
  useEffect(() => {
    const el = viewportRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      setView((v) => {
        const s = clamp(v.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), MIN_ZOOM, MAX_ZOOM);
        return { s, x: p.x - ((p.x - v.x) * s) / v.s, y: p.y - ((p.y - v.y) * s) / v.s };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (f: number) => setView((v) => {
    const s = clamp(v.s * f, MIN_ZOOM, MAX_ZOOM);
    return { s, x: (v.x * s) / v.s, y: (v.y * s) / v.s };
  });

  // Empty cells are drawn around the tiles so there's somewhere to tap or drop.
  const pad = 2;
  const empties: Cell[] = [];
  for (let y = bounds.minY - pad; y <= bounds.maxY + pad; y++) {
    for (let x = bounds.minX - pad; x <= bounds.maxX + pad; x++) {
      if (!occupied.has(cellKey(x, y))) empties.push({ x, y });
    }
  }
  const hintSet = new Set(hints.map((c) => cellKey(c.x, c.y)));
  const lastSet = new Set(highlight.map((c) => cellKey(c.x, c.y)));
  const W = size.w;
  const H = size.h;

  return (
    <div className="board-wrap">
      <div
        ref={viewportRef}
        className={`board-viewport${interactive ? " interactive" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="board-world" style={{ transform: `translate(${W / 2 + view.x}px, ${H / 2 + view.y}px) scale(${view.s})` }}>
          {empties.map((c) => {
            const k = cellKey(c.x, c.y);
            return (
              <div
                key={k}
                data-cell={k}
                className={`cell empty${hintSet.has(k) ? " hint" : ""}`}
                style={{ left: c.x * CELL, top: c.y * CELL }}
              />
            );
          })}
          {[...occupied.entries()].map(([k, o]) => {
            const [x, y] = k.split(",").map(Number);
            const isPending = o.pendingIndex != null;
            return (
              <div
                key={k}
                data-pending={isPending ? o.pendingIndex : undefined}
                className={`cell tile${isPending ? " pending" : ""}${isPending && o.tile === selectedTile ? " selected" : ""}${
                  dragging && dragging.index === o.pendingIndex ? " dragging" : ""
                }${lastSet.has(k) ? " last" : ""}`}
                style={{ left: x * CELL, top: y * CELL }}
              >
                <TileFace tile={o.tile} />
              </div>
            );
          })}
        </div>
      </div>
      {glowKey > 0 && <div key={glowKey} className="board-glow" aria-hidden />}
      {dragging &&
        pending[dragging.index] &&
        createPortal(
          <div className="drag-ghost" style={{ left: dragging.x, top: dragging.y, width: CELL * view.s, height: CELL * view.s }}>
            <TileFace tile={pending[dragging.index].tile} />
          </div>,
          document.body,
        )}
      <div className="board-tools">
        <button onClick={() => zoomBy(1.25)} aria-label="Zoom in">+</button>
        <button onClick={() => zoomBy(0.8)} aria-label="Zoom out">−</button>
        <button onClick={fit} aria-label="Fit board to screen">⤢</button>
      </div>
    </div>
  );
}
