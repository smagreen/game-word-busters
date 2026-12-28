// Records, kept apart for each mode, level and board size (spec §7).

import { isBetter, recordKey, type Choice } from '../game/modes';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = 'wordbusters.records.v1';
/** The one best score kept before there were modes. It was for the 37-letter board. */
const OLD_KEY = 'wordbusters.best.points.medium.v1';

function all(store: Store): Record<string, number> {
  let out: Record<string, number> = {};
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? '{}') as unknown;
    if (raw && typeof raw === 'object') {
      out = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0));
    }
  } catch { /* unreadable: start again */ }
  try {
    const old = Number(store.getItem(OLD_KEY));
    if (old > (out['points.large'] ?? 0)) out['points.large'] = old;
  } catch { /* no storage */ }
  return out;
}

export const loadRecord = (c: Choice, store: Store = localStorage): number | null => all(store)[recordKey(c)] ?? null;

/** Keep `value` if it beats the record. */
export function storeRecord(c: Choice, value: number, store: Store = localStorage): void {
  const records = all(store);
  if (!isBetter(c, value, records[recordKey(c)] ?? null)) return;
  records[recordKey(c)] = value;
  try { store.setItem(KEY, JSON.stringify(records)); } catch { /* private mode: it just won't be remembered */ }
}
