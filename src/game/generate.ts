// Deals the letters, and checks that a board is worth playing (spec §3.2, §3.3).

import type { Dictionary } from './dictionary';
import { makeGrid, type Grid, type Size } from './hex';
import { target, type Choice } from './modes';
import { makeRng, next, type Rng } from './rng';
import { wordScore } from './scoring';
import { solve, type Solution } from './solver';

/** How often each tile comes up, per 100 or so: roughly its share of letters in English words. */
export const WEIGHTS: Record<string, number> = {
  e: 11, a: 8.5, i: 7.5, o: 7, t: 7, r: 7, s: 7, n: 6.5, l: 5.5, c: 3.5, u: 3.5, d: 3.8, p: 3, m: 3, h: 2.8, g: 2.5,
  b: 2.2, f: 1.6, y: 1.8, w: 1.5, k: 1.3, v: 1.1, x: 0.4, z: 0.4, j: 0.4, qu: 0.4,
};
const TILES = Object.entries(WEIGHTS);
const TOTAL = TILES.reduce((s, [, w]) => s + w, 0);

/** The most copies of a tile a board may hold: about its fair share, so no letter floods the board. */
export const maxCopies = (tile: string, count: number): number =>
  Math.max(1, Math.round((WEIGHTS[tile]! / TOTAL) * count + 0.2));

export function dealTiles(rng: Rng, count: number): string[] {
  const tiles: string[] = [];
  const copies: Record<string, number> = {};
  while (tiles.length < count) {
    let at = next(rng) * TOTAL;
    const tile = (TILES.find(([, w]) => (at -= w) < 0) ?? TILES[0]!)[0];
    const n = (copies[tile] ?? 0) + 1;
    if (n > maxCopies(tile, count)) continue; // enough of those: draw again
    copies[tile] = n;
    tiles.push(tile);
  }
  return tiles;
}

export const vowelShare = (tiles: string[]): number => tiles.filter((t) => 'aeiou'.includes(t)).length / tiles.length;

export interface Needs {
  /** At least this many everyday words. */
  words: number;
  /** At least one everyday word this long. */
  longest: number;
  /** Everyday words worth at least this many points in all. */
  points: number;
}

/** What any board must hold: a little above the average for its size (measured with scripts/measure-boards.ts). */
const BASE: Record<Size, Needs> = {
  small: { words: 55, longest: 5, points: 0 },
  medium: { words: 75, longest: 6, points: 0 },
  large: { words: 120, longest: 6, points: 0 },
};

/** A target needs a board with at least three times as much to find (spec §3.3). */
export function needsFor(c: Choice): Needs {
  const base = BASE[c.size], t = target(c);
  return { ...base, words: Math.max(base.words, 3 * (t.words ?? 0)), points: 3 * (t.points ?? 0) };
}

export interface Board { grid: Grid; tiles: string[]; words: Map<string, Solution> }

/** Enough for the hardest case, an Expert word target on a Small board: about 1 deal in 100 passes. */
const MAX_TRIES = 4000;

/** The first board from this seed that passes the check, or the wordiest one tried. */
export function makeBoard(seed: number, choice: Choice, dict: Dictionary): Board {
  const grid = makeGrid(choice.size);
  const needs = needsFor(choice);
  const rng = makeRng(seed);
  let best: Board | null = null, bestCount = -1;
  for (let t = 0; t < MAX_TRIES || !best; t++) {
    const tiles = dealTiles(rng, grid.cells.length);
    const v = vowelShare(tiles);
    if (v < 0.3 || v > 0.5) continue;
    const words = solve(grid, tiles, dict);
    let count = 0, longest = 0, points = 0;
    for (const s of words.values()) if (s.everyday) { count++; longest = Math.max(longest, s.word.length); points += wordScore(s.word); }
    const board = { grid, tiles, words };
    if (count >= needs.words && longest >= needs.longest && points >= needs.points) return board;
    if (count > bestCount) { best = board; bestCount = count; }
  }
  return best;
}
