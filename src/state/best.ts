// The best score, kept on the device.

const KEY = 'wordbusters.best.points.medium.v1';

export function loadBest(store: Pick<Storage, 'getItem'> = localStorage): number {
  try {
    const n = Number(store.getItem(KEY));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch { return 0; }
}

export function storeBest(score: number, store: Pick<Storage, 'setItem'> = localStorage): void {
  try { store.setItem(KEY, String(score)); } catch { /* private mode: it just won't be remembered */ }
}
