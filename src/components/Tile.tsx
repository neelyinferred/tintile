import { memo, type ReactNode } from "react";
import design from "../../design/tile-design.json";
import { colorOf, shapeOf, type TileId } from "../../shared/tiles";
import { usePalette } from "../lib/settings";

// Shape artwork, keyed by the names in design/tile-design.json. 100×100 box, drawn in currentColor.
const ART: Record<string, ReactNode> = {
  crescent: <path d="M64,15 A36,36 0 1,0 64,85 A40,40 0 0,1 64,15Z" />,
  drop: <path d="M50,10 C56,22 78,44 78,60 A28,28 0 0,1 22,60 C22,44 44,22 50,10Z" />,
  mountain: <polygon points="8,80 38,26 54,52 66,38 92,80" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />,
  leaf: <path transform="rotate(45 50 50)" d="M50,10 C80,30 80,70 50,90 C20,70 20,30 50,10Z" />,
  sun: (
    <g stroke="currentColor" strokeWidth="8" strokeLinecap="round">
      <circle cx="50" cy="50" r="18" stroke="none" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
        const r = (Math.PI * a) / 180;
        return <line key={a} x1={50 + 29 * Math.cos(r)} y1={50 + 29 * Math.sin(r)} x2={50 + 40 * Math.cos(r)} y2={50 + 40 * Math.sin(r)} />;
      })}
    </g>
  ),
  flower: (
    <g>
      {[0, 72, 144, 216, 288].map((a) => {
        const r = (Math.PI * (a - 90)) / 180;
        return <circle key={a} cx={50 + 21 * Math.cos(r)} cy={52 + 21 * Math.sin(r)} r="16" />;
      })}
      <circle cx="50" cy="52" r="15" />
    </g>
  ),
};

export const SHAPE_NAMES: string[] = design.shapes;
const SHAPE_SCALE = design.shapeSize / 100;

/** Just the colored shape, sized to fill its container. */
export const TileFace = memo(function TileFace({ tile, colors: override }: { tile: TileId; colors?: readonly string[] }) {
  const current = usePalette();
  const colors = override ?? current;
  const pad = (1 - SHAPE_SCALE) * 50;
  return (
    <svg viewBox={`${-pad} ${-pad} ${100 + 2 * pad} ${100 + 2 * pad}`} fill="currentColor" style={{ color: colors[colorOf(tile)] }} aria-hidden>
      {ART[SHAPE_NAMES[shapeOf(tile)]]}
    </svg>
  );
});

export function tileLabel(tile: TileId, colorNames: readonly string[]): string {
  return `${colorNames[colorOf(tile)]} ${SHAPE_NAMES[shapeOf(tile)]}`;
}
