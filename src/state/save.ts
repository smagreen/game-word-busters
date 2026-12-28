// The game in progress (spec §10). Only the letters, words and time are kept: everything else is worked out again.

import { WEIGHTS } from '../game/generate';
import { GAME_MS } from '../game/game';
import { makeGrid } from '../game/hex';
import { validChoice, type Choice } from '../game/modes';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEY = 'wordbusters.game.v1';

export interface Saved { choice: Choice; tiles: string[]; words: string[]; left: number; beaten: boolean }

export function saveGame(s: Saved, store: Store = localStorage): void {
  try { store.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: it just won't be remembered */ }
}
export function clearGame(store: Store = localStorage): void {
  try { store.removeItem(KEY); } catch { /* nothing to clear */ }
}

/** The saved game, null when there is none, or 'broken' when it can't be read. */
export function loadGame(store: Store = localStorage): Saved | null | 'broken' {
  let text: string | null = null;
  try { text = store.getItem(KEY); } catch { return null; }
  if (text === null) return null;
  try {
    const s = JSON.parse(text) as Saved;
    const choice = validChoice(s.choice);
    const ok = JSON.stringify(choice) === JSON.stringify({ mode: s.choice.mode, level: s.choice.level, size: s.choice.size })
      && Array.isArray(s.tiles) && s.tiles.length === makeGrid(choice.size).cells.length && s.tiles.every((t) => Object.hasOwn(WEIGHTS, t))
      && Array.isArray(s.words) && s.words.every((w) => typeof w === 'string')
      && typeof s.left === 'number' && s.left > 0 && s.left <= GAME_MS;
    return ok ? { choice, tiles: s.tiles, words: s.words, left: s.left, beaten: s.beaten === true } : 'broken';
  } catch { return 'broken'; }
}
