// The last daily played, so its result can be seen again that day (spec §7.1).

import { isDayKey } from '../game/daily';

const KEY = 'wordbusters.daily.v1';
export interface DailyResult { day: string; words: string[] }

export function loadDaily(store: Pick<Storage, 'getItem'> = localStorage): DailyResult | null {
  try {
    const r = JSON.parse(store.getItem(KEY) ?? 'null') as DailyResult | null;
    return r && isDayKey(r.day) && Array.isArray(r.words) && r.words.every((w) => typeof w === 'string') ? r : null;
  } catch { return null; }
}

export function saveDaily(r: DailyResult, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(KEY, JSON.stringify(r)); } catch { /* private mode */ }
}
