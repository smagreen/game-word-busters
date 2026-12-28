// Finished games. XP and badges start from these (spec §8).

import type { Finished } from '../game/progress';

const KEY = 'wordbusters.history.v1';
const KEEP = 1000;

export function loadHistory(store: Pick<Storage, 'getItem'> = localStorage): Finished[] {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? (raw as Finished[]).filter((f) => f && Number.isFinite(f.score) && typeof f.mode === 'string') : [];
  } catch { return []; }
}

export function recordFinished(f: Finished, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): void {
  try { store.setItem(KEY, JSON.stringify([...loadHistory(store), f].slice(-KEEP))); } catch { /* private mode */ }
}
