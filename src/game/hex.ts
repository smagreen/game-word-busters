// The hexagon board: cells, neighbours and positions (spec §3.1). Pointy side up.

export interface Cell { q: number; r: number }
export interface Grid {
  radius: number;
  cells: Cell[];
  /** For each cell, the indexes of the cells it touches. */
  neighbours: number[][];
}

const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const;
const grids = new Map<number, Grid>();

/** A large hexagon of cells, row by row. Radius 2, 3 and 4 give 19, 37 and 61. */
export function makeGrid(radius: number): Grid {
  const hit = grids.get(radius);
  if (hit) return hit;
  const cells: Cell[] = [];
  for (let r = -radius; r <= radius; r++) {
    for (let q = Math.max(-radius, -r - radius); q <= Math.min(radius, -r + radius); q++) cells.push({ q, r });
  }
  const at = new Map(cells.map((c, i) => [`${c.q},${c.r}`, i]));
  const neighbours = cells.map(({ q, r }) =>
    DIRS.map(([dq, dr]) => at.get(`${q + dq},${r + dr}`)).filter((i): i is number => i !== undefined));
  const g = { radius, cells, neighbours };
  grids.set(radius, g);
  return g;
}

/** A cell's centre, from the board's middle, for hexagons of side `s`. */
export const centre = (c: Cell, s: number): { x: number; y: number } =>
  ({ x: Math.sqrt(3) * s * (c.q + c.r / 2), y: 1.5 * s * c.r });
