// Where the hexagons go on the canvas (spec §9). Pure, so it can be unit tested.

import { centre, type Grid } from '../game/hex';

export interface Layout {
  width: number;
  height: number;
  /** Side of one hexagon in CSS px. Its width is √3 × this. */
  side: number;
  /** Middle of the board. */
  cx: number;
  cy: number;
  /** The sunken board: a large hexagon with corners this far from the middle. */
  well: number;
  /** The raised frame round it. */
  frame: number;
  centres: { x: number; y: number }[];
}

const MARGIN = 8, MARGIN_Y = 18; // room for the shadow below
const MAX_SIDE = 52;
const COS30 = Math.sqrt(3) / 2;
/** How near the middle a sliding finger must come to pick a letter up, as a share of the hexagon's half-width (spec §4.1). */
export const PICK = 0.72;

export function computeLayout(width: number, height: number, grid: Grid): Layout {
  // In units of a side: the well must hold the outermost rows with a little room, and the frame adds a rim.
  const wellUnits = (1.5 * grid.radius + 1 + 0.18) / COS30;
  const frameUnits = wellUnits + 0.4;
  const side = Math.max(8, Math.min(
    (width - 2 * MARGIN) / (2 * frameUnits),
    (height - 2 * MARGIN_Y) / (2 * frameUnits * COS30),
    MAX_SIDE,
  ));
  const cx = width / 2, cy = height / 2;
  return {
    width, height, side, cx, cy, well: wellUnits * side, frame: frameUnits * side,
    centres: grid.cells.map((c) => { const p = centre(c, side); return { x: cx + p.x, y: cy + p.y }; }),
  };
}

function nearest(L: Layout, x: number, y: number): { i: number; d: number } {
  let i = -1, d = Infinity;
  L.centres.forEach((c, k) => {
    const e = Math.hypot(c.x - x, c.y - y);
    if (e < d) { d = e; i = k; }
  });
  return { i, d };
}

/** The hexagon under a press: anywhere on it counts. */
export function cellAt(L: Layout, x: number, y: number): number | null {
  const n = nearest(L, x, y);
  return n.d <= L.side ? n.i : null;
}

/** The hexagons a slide from a to b picks up, in order: only near their middles. */
export function cellsAlong(L: Layout, ax: number, ay: number, bx: number, by: number): number[] {
  const out: number[] = [];
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (L.side * 0.15)));
  const reach = L.side * COS30 * PICK;
  for (let k = 1; k <= steps; k++) {
    const n = nearest(L, ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps);
    if (n.d <= reach && out[out.length - 1] !== n.i) out.push(n.i);
  }
  return out;
}
