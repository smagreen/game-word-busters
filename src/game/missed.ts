// The best everyday words the player didn't find (spec §4.4). Pass Infinity for all of them.

import { wordScore } from './scoring';
import type { Solution } from './solver';

export function missedWords(words: Map<string, Solution>, found: Iterable<string>, count = 12): { word: string; points: number }[] {
  const have = new Set(found);
  return [...words.values()]
    .filter((s) => s.everyday && !have.has(s.word))
    .map((s) => ({ word: s.word, points: wordScore(s.word) }))
    .sort((a, b) => b.points - a.points || a.word.localeCompare(b.word))
    .slice(0, count);
}
