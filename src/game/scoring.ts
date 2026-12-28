// Letter values and word scores (spec §5).

const GROUPS: [string, number][] = [
  ['aeioulnstr', 1], ['dg', 2], ['bcmp', 3], ['fhvwy', 4], ['k', 5], ['jx', 8], ['qz', 10],
];
const VALUES = new Map(GROUPS.flatMap(([letters, v]) => [...letters].map((l) => [l, v] as const)));

/** A tile's value. "qu" is one tile worth 11. */
export const tileValue = (tile: string): number => [...tile].reduce((sum, l) => sum + (VALUES.get(l) ?? 0), 0);

export function multiplier(length: number): number {
  if (length >= 7) return 4;
  return length === 6 ? 3 : length === 5 ? 2 : length === 4 ? 1.5 : 1;
}

/** Halves round up, so every score is a whole number. */
export const wordScore = (word: string): number => Math.floor(tileValue(word) * multiplier(word.length) + 0.5);
