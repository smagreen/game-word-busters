// The daily challenge (spec §7.1): the player's local date picks the board, so everyone gets the same letters.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The player's local date as YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const isDayKey = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);

/** A 32-bit seed from the date (FNV-1a). */
export function daySeed(key: string): number {
  let h = 0x811c9dc5;
  for (const ch of `wordbusters:${key}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** "28 Dec", or "28 Dec 2026" with the year. */
export function dayLabel(key: string, year = false): string {
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${MONTHS[m! - 1]}${year ? ` ${y}` : ''}`;
}

/** Whole days from one date to another. Goes by UTC, so clock changes don't matter. */
export const daysBetween = (a: string, b: string): number => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;
