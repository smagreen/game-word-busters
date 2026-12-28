// The game modes, their levels and what counts as a record (spec §7).

import type { Size } from './hex';
import { SIZE_IDS } from './hex';

export const MODES = ['points', 'words', 'wordTarget', 'pointsTarget', 'relax', 'daily'] as const;
export type Mode = (typeof MODES)[number];
export const LEVELS = ['Beginner', 'Easy', 'Hard', 'Expert'] as const;

/**
 * Targets by board size and level. A bigger board holds more words, so it asks for more.
 * Large Expert is the best game seen in play-testing: 50 words in 3 minutes.
 */
export const WORD_TARGETS: Record<Size, readonly number[]> = {
  small: [5, 10, 20, 30],
  medium: [5, 15, 25, 40],
  large: [10, 20, 35, 50],
};
/** About 7 points a word: what a mix of mostly 2 to 4 letter words is worth. */
export const POINT_TARGETS: Record<Size, readonly number[]> = {
  small: [30, 70, 140, 200],
  medium: [40, 100, 175, 275],
  large: [60, 130, 230, 350],
};

/** What the player chose to play. `level` only matters in the target modes. */
export interface Choice { mode: Mode; level: number; size: Size }

export const DEFAULT_CHOICE: Choice = { mode: 'points', level: 1, size: 'medium' };

export const hasTarget = (mode: Mode): boolean => mode === 'wordTarget' || mode === 'pointsTarget';

/** Relax has no clock, and so no record: with enough time, anyone could find everything. */
export const isTimed = (mode: Mode): boolean => mode !== 'relax';

export function target(c: Choice): { words?: number; points?: number } {
  if (c.mode === 'wordTarget') return { words: WORD_TARGETS[c.size][c.level]! };
  if (c.mode === 'pointsTarget') return { points: POINT_TARGETS[c.size][c.level]! };
  return {};
}

/** Target records go by the target itself, so a time never counts for a target that has since changed. */
export function recordKey(c: Choice): string {
  const t = target(c);
  return [c.mode, t.words ?? t.points, c.size].filter((x) => x !== undefined).join('.');
}

/** Target modes keep the fastest time, so there lower is better. */
export const isBetter = (c: Choice, value: number, old: number | null): boolean =>
  !isTimed(c.mode) ? false : old === null ? value > 0 : hasTarget(c.mode) ? value < old : value > old;

export function validChoice(raw: unknown): Choice {
  const c = (raw ?? {}) as Partial<Choice>;
  return {
    mode: MODES.includes(c.mode as Mode) ? c.mode! : DEFAULT_CHOICE.mode,
    level: Number.isInteger(c.level) && c.level! >= 0 && c.level! < LEVELS.length ? c.level! : DEFAULT_CHOICE.level,
    size: SIZE_IDS.includes(c.size as Size) ? c.size! : DEFAULT_CHOICE.size,
  };
}
