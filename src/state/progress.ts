// XP and badges on the device (spec §8). With none kept yet, or if they can't be read,
// they are worked out from the finished games kept since phase 3.

import { addGame, newProgress, type Finished, type Gain, type Progress } from '../game/progress';
import { loadHistory, recordFinished } from './history';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = 'wordbusters.progress.v1';

const count = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function loadProgress(store: Store = localStorage): Progress {
  try {
    const p = JSON.parse(store.getItem(KEY) ?? 'null') as Progress | null;
    if (p && [p.xp, p.games, p.run, p.dailies, p.dailyRun].every(count) && Array.isArray(p.modes) && Array.isArray(p.expert)
      && (p.lastDaily === null || typeof p.lastDaily === 'string') && p.badges && typeof p.badges === 'object') return p;
  } catch { /* work it out again */ }
  return loadHistory(store).reduce((p, f) => addGame(p, f).progress, newProgress());
}

/** Record a finished game and what it earned. */
export function award(f: Finished, store: Store = localStorage): Gain {
  const gain = addGame(loadProgress(store), f); // before the history grows, or it would count twice
  recordFinished(f, store);
  try { store.setItem(KEY, JSON.stringify(gain.progress)); } catch { /* private mode */ }
  return gain;
}
