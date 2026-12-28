// Finds every word on a board (spec §3.3).

import type { Dictionary } from './dictionary';
import { EVERYDAY } from './dictionary';
import type { Grid } from './hex';

export interface Solution { word: string; everyday: boolean; path: number[] }

export function solve(grid: Grid, tiles: string[], dict: Dictionary): Map<string, Solution> {
  const found = new Map<string, Solution>();
  const used = new Array<boolean>(tiles.length).fill(false);
  const path: number[] = [];
  const visit = (cell: number, node: number, word: string) => {
    const next = dict.walk(node, tiles[cell]!);
    if (next < 0) return;
    const w = word + tiles[cell]!;
    used[cell] = true;
    path.push(cell);
    const kind = dict.kindAt(next);
    if (kind && !found.has(w)) found.set(w, { word: w, everyday: kind === EVERYDAY, path: [...path] });
    for (const n of grid.neighbours[cell]!) if (!used[n]) visit(n, next, w);
    path.pop();
    used[cell] = false;
  };
  for (let i = 0; i < tiles.length; i++) visit(i, 0, '');
  return found;
}
