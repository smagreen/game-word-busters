// Prints how wordy random boards are, to set the board check (spec §3.3). Run: node scripts/measure-boards.ts
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { Dictionary } = await server.ssrLoadModule('/src/game/dictionary.ts');
const { dealTiles, vowelShare } = await server.ssrLoadModule('/src/game/generate.ts');
const { makeGrid, SIZE_IDS } = await server.ssrLoadModule('/src/game/hex.ts');
const { makeRng } = await server.ssrLoadModule('/src/game/rng.ts');
const { solve } = await server.ssrLoadModule('/src/game/solver.ts');
const { wordScore } = await server.ssrLoadModule('/src/game/scoring.ts');
let t = performance.now();
const dict = new Dictionary(readFileSync('src/data/words.txt', 'utf8'));
console.log(`dictionary: ${Math.round(performance.now() - t)} ms`);
const pct = (a: number[], p: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
for (const size of SIZE_IDS) {
  const grid = makeGrid(size);
  const words: number[] = [], points: number[] = [], longest: number[] = [], ms: number[] = [];
  let skipped = 0;
  for (let seed = 0; words.length < 1000; seed++) {
    const tiles = dealTiles(makeRng(seed), grid.cells.length);
    const v = vowelShare(tiles);
    if (v < 0.3 || v > 0.5) { skipped++; continue; }
    t = performance.now();
    const all = [...solve(grid, tiles, dict).values()].filter((s: any) => s.everyday).map((s: any) => s.word as string);
    ms.push(performance.now() - t);
    words.push(all.length);
    points.push(all.reduce((s, w) => s + wordScore(w), 0));
    longest.push(Math.max(...all.map((w) => w.length)));
  }
  const show = (a: number[]) => [0.05, 0.25, 0.5, 0.75, 0.95].map((p) => Math.round(pct(a, p)!)).join(' / ');
  console.log(`${grid.cells.length} tiles (5/25/50/75/95%), vowel rejects ${skipped}: words ${show(words)}; points ${show(points)}; longest ${show(longest)}; solve ms ${show(ms)}`);
}
await server.close();
