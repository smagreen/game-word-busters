// The game modes, their levels and what counts as a record (spec §7).

import type { Size } from './hex';
import { SIZE_IDS } from './hex';

export const MODES = ['points', 'words', 'wordTarget', 'pointsTarget'] as const;
export type Mode = (typeof MODES)[number];
export const LEVELS = ['Beginner', 'Easy', 'Hard', 'Expert'] as const;

/** Raised from 20 and 25 after Steve found 28 words in a game. */
export const WORD_TARGETS = [5, 10, 25, 35] as const;
/** Provisional, until there are real scores to set them from. */
export const POINT_TARGETS = [40, 80, 160, 250] as const;

/** What the player chose to play. `level` only matters in the target modes. */
export interface Choice { mode: Mode; level: number; size: Size }

export const DEFAULT_CHOICE: Choice = { mode: 'points', level: 1, size: 'medium' };

export const hasTarget = (mode: Mode): boolean => mode === 'wordTarget' || mode === 'pointsTarget';

export function target(c: Choice): { words?: number; points?: number } {
  if (c.mode === 'wordTarget') return { words: WORD_TARGETS[c.level]! };
  if (c.mode === 'pointsTarget') return { points: POINT_TARGETS[c.level]! };
  return {};
}

export const recordKey = (c: Choice): string => (hasTarget(c.mode) ? `${c.mode}.${c.level}.${c.size}` : `${c.mode}.${c.size}`);

/** Target modes keep the fastest time, so there lower is better. */
export const isBetter = (c: Choice, value: number, old: number | null): boolean =>
  old === null ? value > 0 : hasTarget(c.mode) ? value < old : value > old;

export function validChoice(raw: unknown): Choice {
  const c = (raw ?? {}) as Partial<Choice>;
  return {
    mode: MODES.includes(c.mode as Mode) ? c.mode! : DEFAULT_CHOICE.mode,
    level: Number.isInteger(c.level) && c.level! >= 0 && c.level! < LEVELS.length ? c.level! : DEFAULT_CHOICE.level,
    size: SIZE_IDS.includes(c.size as Size) ? c.size! : DEFAULT_CHOICE.size,
  };
}
