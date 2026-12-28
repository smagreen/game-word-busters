// The game in progress (spec §10). Only the letters, words and time are kept: everything else is worked out again.
// Quitting a daily or Relax game parks it, so it can be carried on from the menu.

import { isDayKey } from '../game/daily';
import { WEIGHTS } from '../game/generate';
import { GAME_MS } from '../game/game';
import { makeGrid } from '../game/hex';
import { validChoice, type Choice } from '../game/modes';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEY = 'wordbusters.game.v1';
const PARKED = 'wordbusters.parked.v1.';

/** `day` is the daily's date. */
export interface Saved { choice: Choice; tiles: string[]; words: string[]; left: number; beaten: boolean; day?: string }

function write(key: string, s: Saved, store: Store): void {
  try { store.setItem(key, JSON.stringify(s)); } catch { /* private mode: it just won't be remembered */ }
}
function clear(key: string, store: Store): void {
  try { store.removeItem(key); } catch { /* nothing to clear */ }
}

function read(key: string, store: Store): Saved | null | 'broken' {
  let text: string | null = null;
  try { text = store.getItem(key); } catch { return null; }
  if (text === null) return null;
  try {
    const s = JSON.parse(text) as Saved;
    const choice = validChoice(s.choice);
    const ok = JSON.stringify(choice) === JSON.stringify({ mode: s.choice.mode, level: s.choice.level, size: s.choice.size })
      && Array.isArray(s.tiles) && s.tiles.length === makeGrid(choice.size).cells.length && s.tiles.every((t) => Object.hasOwn(WEIGHTS, t))
      && Array.isArray(s.words) && s.words.every((w) => typeof w === 'string')
      && typeof s.left === 'number' && s.left > 0 && s.left <= GAME_MS
      && (choice.mode === 'daily' ? isDayKey(s.day) : true);
    if (!ok) return 'broken';
    return { choice, tiles: s.tiles, words: s.words, left: s.left, beaten: s.beaten === true, ...(choice.mode === 'daily' ? { day: s.day } : {}) };
  } catch { return 'broken'; }
}

export const saveGame = (s: Saved, store: Store = localStorage): void => write(KEY, s, store);
export const clearGame = (store: Store = localStorage): void => clear(KEY, store);
/** The saved game, null when there is none, or 'broken' when it can't be read. */
export const loadGame = (store: Store = localStorage): Saved | null | 'broken' => read(KEY, store);

/** Can this game be left and carried on later? The other games end when you quit. */
export const canPark = (c: Choice): boolean => c.mode === 'daily' || c.mode === 'relax';
/** One daily, and one Relax game for each board. */
const slot = (c: Choice) => PARKED + (c.mode === 'relax' ? `relax.${c.size}` : c.mode);

export const park = (s: Saved, store: Store = localStorage): void => write(slot(s.choice), s, store);
export const unpark = (c: Choice, store: Store = localStorage): void => clear(slot(c), store);
export function parked(c: Choice, store: Store = localStorage): Saved | null {
  const s = canPark(c) ? read(slot(c), store) : null;
  return s === 'broken' ? null : s;
}
