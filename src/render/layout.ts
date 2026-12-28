// Where the hexagons go on the canvas (spec §9). Pure, so it can be unit tested.

import { centre, type Grid } from '../game/hex';

/** The board's outline: a hexagon, flat side up, by how far its sides are from the middle. */
export interface Outline {
  /** To the top and bottom sides. */
  flat: number;
  /** To the four slanting sides. */
  slant: number;
}

export interface Layout {
  width: number;
  height: number;
  /** Side of one hexagon in CSS px. Its width is √3 × this. */
  side: number;
  /** Middle of the board. */
  cx: number;
  cy: number;
  /** The sunken board. */
  well: Outline;
  /** The raised frame round it. */
  frame: Outline;
  centres: { x: number; y: number }[];
}

const MARGIN = 8, MARGIN_Y = 18; // room for the shadow below
const MAX_SIDE = 58;
const COS30 = Math.sqrt(3) / 2;
/** How near the middle a sliding finger must come to pick a letter up, as a share of the hexagon's half-width (spec §4.1). */
export const PICK = 0.72;

/** Corners of an outline, clockwise from the right. */
export function corners(o: Outline, cx: number, cy: number): [number, number][] {
  const wide = o.slant / COS30, top = (o.slant - o.flat / 2) / COS30;
  return [[cx + wide, cy], [cx + top, cy + o.flat], [cx - top, cy + o.flat], [cx - wide, cy], [cx - top, cy - o.flat], [cx + top, cy - o.flat]];
}

export function computeLayout(width: number, height: number, grid: Grid): Layout {
  // In units of a side: how far the outermost tiles reach towards the flat and slanting sides.
  const at = grid.cells.map((c) => centre(c, 1));
  const flat = Math.max(...at.map((p) => p.y)) + 1, slant = Math.max(...at.map((p) => p.x * COS30 + p.y / 2)) + 1;
  const WELL = 0.18, FRAME = 0.53;
  const side = Math.max(8, Math.min(
    ((width - 2 * MARGIN) * COS30) / (2 * (slant + FRAME)),
    (height - 2 * MARGIN_Y) / (2 * (flat + FRAME)),
    MAX_SIDE,
  ));
  const cx = width / 2, cy = height / 2;
  const outline = (room: number): Outline => ({ flat: (flat + room) * side, slant: (slant + room) * side });
  return {
    width, height, side, cx, cy, well: outline(WELL), frame: outline(FRAME),
    centres: at.map((p) => ({ x: cx + p.x * side, y: cy + p.y * side })),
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
