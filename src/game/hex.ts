// The hexagon board: cells, neighbours and positions (spec §3.1). Pointy side up.

/** A cell's place: `x` in hexagon widths and `row` in rows, both from the board's middle. */
export interface Cell { x: number; row: number }
export interface Grid {
  cells: Cell[];
  /** For each cell, the indexes of the cells it touches. */
  neighbours: number[][];
}

export const SIZE_IDS = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZE_IDS)[number];
/** Letters in each row, top to bottom. */
const ROWS: Record<Size, number[]> = {
  small: [3, 4, 5, 4, 3], // 19
  medium: [4, 5, 6, 5, 4], // 24
  large: [4, 5, 6, 7, 6, 5, 4], // 37
};

export function gridFromRows(rows: number[]): Grid {
  const cells = rows.flatMap((n, r) => Array.from({ length: n }, (_, k) => ({ x: k - (n - 1) / 2, row: r - (rows.length - 1) / 2 })));
  const touch = (a: Cell, b: Cell) => {
    const dx = Math.abs(a.x - b.x), dr = Math.abs(a.row - b.row);
    return (dr === 0 && dx === 1) || (dr === 1 && dx === 0.5);
  };
  return { cells, neighbours: cells.map((a) => cells.flatMap((b, j) => (touch(a, b) ? [j] : []))) };
}

const grids = Object.fromEntries(SIZE_IDS.map((s) => [s, gridFromRows(ROWS[s])])) as Record<Size, Grid>;
export const makeGrid = (size: Size): Grid => grids[size];

/** A cell's centre, from the board's middle, for hexagons of side `s`. */
export const centre = (c: Cell, s: number): { x: number; y: number } => ({ x: Math.sqrt(3) * s * c.x, y: 1.5 * s * c.row });
