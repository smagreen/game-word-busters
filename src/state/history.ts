// Finished games, kept so that XP and badges (phase 4) can count earlier play (spec §8).

import type { Choice } from '../game/modes';

const KEY = 'wordbusters.history.v1';
const KEEP = 1000;

export interface Finished extends Choice {
  /** When it ended, in ms since 1970. */
  at: number;
  score: number;
  words: number;
  /** Letters in the longest word. */
  longest: number;
  /** Target modes: was it reached? */
  won: boolean;
}

export function loadHistory(store: Pick<Storage, 'getItem'> = localStorage): Finished[] {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw as Finished[] : [];
  } catch { return []; }
}

export function recordFinished(f: Finished, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): void {
  try { store.setItem(KEY, JSON.stringify([...loadHistory(store), f].slice(-KEEP))); } catch { /* private mode */ }
}
