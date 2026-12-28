import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCEPTED, Dictionary, EVERYDAY, NOT_WORD } from '../src/game/dictionary';
import { Game, GAME_MS } from '../src/game/game';
import { makeBoard, maxCopies, NEEDS, vowelShare } from '../src/game/generate';
import { makeGrid } from '../src/game/hex';
import { missedWords } from '../src/game/missed';
import { Tracer } from '../src/game/path';
import { tileValue, wordScore } from '../src/game/scoring';
import { solve } from '../src/game/solver';
import { burstDone, burstTile, makeBurst } from '../src/render/burst';
import { bannerFor } from '../src/ui/effects';
import { cellAt, cellsAlong, computeLayout } from '../src/render/layout';

const text = readFileSync('src/data/words.txt', 'utf8');
const dict = new Dictionary(text);

describe('grid', () => {
  it('has 19, 37 and 61 cells', () => {
    expect([2, 3, 4].map((r) => makeGrid(r).cells.length)).toEqual([19, 37, 61]);
  });
  it('gives corners 3 neighbours, edges 4 and the rest 6, both ways round', () => {
    const { neighbours } = makeGrid(3);
    const count = (n: number) => neighbours.filter((x) => x.length === n).length;
    expect([count(3), count(4), count(6)]).toEqual([6, 12, 19]);
    neighbours.forEach((ns, i) => ns.forEach((n) => expect(neighbours[n]).toContain(i)));
  });
});

describe('scoring', () => {
  it.each([['at', 2], ['cat', 5], ['word', 12], ['game', 11], ['house', 16], ['quiz', 33], ['letter', 18], ['letters', 28]])(
    '%s scores %i', (w, n) => expect(wordScore(w)).toBe(n));
  it('is always a whole number', () => {
    for (const l of text.split('\n')) if (l) expect(Number.isInteger(wordScore(l.replace('+', '')))).toBe(true);
  });
  it('values Qu at 11', () => expect(tileValue('qu')).toBe(11));
});

describe('dictionary', () => {
  it('holds exactly the words in the list', () => {
    const kind = (w: string) => dict.kindAt(dict.walk(0, w));
    for (const l of text.split('\n')) if (l) expect(kind(l.replace('+', ''))).toBe(l.endsWith('+') ? EVERYDAY : ACCEPTED);
    for (const w of ['', 'zz', 'hous', 'qx', 'catz', 'London', 'lx']) expect(kind(w)).toBe(NOT_WORD);
  });
  it('takes British and American spellings, and modern words', () => {
    for (const w of ['colour', 'color', 'realise', 'realize', 'tyre', 'grey', 'gray', 'cafe', 'wifi', 'app', 'qi', 'za']) expect(dict.has(w), w).toBe(true);
  });
  it('suggests British or shared spellings, not American-only ones', () => {
    const kind = (w: string) => dict.kindAt(dict.walk(0, w));
    for (const w of ['colour', 'moulding', 'centre', 'house']) expect(kind(w), w).toBe(EVERYDAY);
    for (const w of ['color', 'molding', 'center']) expect(kind(w), w).toBe(ACCEPTED);
  });
  it('leaves out slurs but not innocent words that look alike', () => {
    for (const w of ['faggot', 'retard', 'spastic', 'shitty']) expect(dict.has(w), w).toBe(false);
    for (const w of ['niggle', 'spice', 'jewel', 'squawk', 'therapist', 'cumin', 'grape', 'gypsum', 'mishit']) expect(dict.has(w), w).toBe(true);
  });
});

describe('solver', () => {
  const small = new Dictionary('at+\ncat+\ncats\nquit+\ntact\n');
  it('finds words along touching cells only, never using a cell twice', () => {
    // Radius 1: 0 1 / 2 3 4 / 5 6. Cell 0 touches 1, 2, 3 only.
    const tiles = ['c', 'a', 'z', 't', 'z', 's', 'z'];
    const words = solve(makeGrid(1), tiles, small);
    expect([...words.keys()].sort()).toEqual(['at', 'cat', 'cats']); // no "tact": only one t
    expect(words.get('cat')).toMatchObject({ everyday: true, path: [0, 1, 3] });
    expect(words.get('cats')!.everyday).toBe(false);
  });
  it('treats Qu as one tile', () => {
    expect([...solve(makeGrid(1), ['qu', 'i', 'z', 't', 'z', 'z', 'z'], small).keys()]).toEqual(['quit']);
  });
});

describe('boards', () => {
  it('gives the same board for the same seed', () => {
    expect(makeBoard(42, 3, dict).tiles).toEqual(makeBoard(42, 3, dict).tiles);
    expect(makeBoard(42, 3, dict).tiles).not.toEqual(makeBoard(43, 3, dict).tiles);
  });
  it('never floods a board with one letter', () => {
    expect(['e', 't', 'z'].map((t) => maxCopies(t, 37))).toEqual([4, 3, 1]);
    for (let seed = 0; seed < 200; seed++) {
      const { tiles } = makeBoard(seed, 3, dict);
      for (const t of new Set(tiles)) expect(tiles.filter((x) => x === t).length).toBeLessThanOrEqual(maxCopies(t, 37));
    }
  });
  it.each([2, 3, 4])('passes the check at radius %i', (radius) => {
    for (let seed = 0; seed < 100; seed++) {
      const b = makeBoard(seed, radius, dict);
      const v = vowelShare(b.tiles);
      expect(v).toBeGreaterThanOrEqual(0.3);
      expect(v).toBeLessThanOrEqual(0.5);
      expect([...b.words.values()].filter((s) => s.everyday).length).toBeGreaterThanOrEqual(NEEDS[radius]!.words);
    }
  });
});

describe('tracing', () => {
  // Radius 1: 0 1 / 2 3 4 / 5 6.
  const t = () => new Tracer(makeGrid(1));
  const tap = (x: Tracer, i: number) => { x.press(i); return x.release(); };
  it('drags a word and submits on release', () => {
    const x = t();
    x.press(0); x.move(1); x.move(4);
    expect(x.release()).toEqual([0, 1, 4]);
    expect(x.path).toEqual([]);
  });
  it('slides back to remove the last letter', () => {
    const x = t();
    x.press(0); x.move(1); x.move(4); x.move(1); x.move(3);
    expect(x.release()).toEqual([0, 1, 3]);
  });
  it('ignores cells that do not touch or are already used', () => {
    const x = t();
    x.press(0); x.move(6); x.move(1); x.move(3); x.move(0);
    expect(x.release()).toEqual([0, 1, 3]);
  });
  it('taps a word, submitting on a second tap of the last letter', () => {
    const x = t();
    expect([tap(x, 0), tap(x, 1), tap(x, 4)]).toEqual([null, null, null]);
    expect(tap(x, 4)).toEqual([0, 1, 4]);
  });
  it('cuts back to an earlier letter, and starts again on one that does not touch', () => {
    const x = t();
    tap(x, 0); tap(x, 1); tap(x, 4); tap(x, 1);
    expect(x.path).toEqual([0, 1]);
    tap(x, 5);
    expect(x.path).toEqual([5]);
  });
  it('does not add a stray tapped letter to the next drag', () => {
    const x = t();
    tap(x, 0);
    x.press(1); x.move(4);
    expect(x.release()).toEqual([1, 4]);
  });
  it('clears a lone letter tapped twice, and a word when tapping off the board', () => {
    const x = t();
    tap(x, 0);
    expect(tap(x, 0)).toBeNull();
    expect(x.path).toEqual([]);
    tap(x, 0); tap(x, 1); x.press(null);
    expect(x.path).toEqual([]);
  });
});

describe('game', () => {
  const tiles = ['c', 'a', 'z', 't', 'z', 's', 'z'];
  const make = () => new Game({ grid: makeGrid(1), tiles, seed: 0, words: new Map() }, dict);
  it('scores each word once', () => {
    const g = make();
    expect(g.submit([0, 1, 3])).toEqual({ kind: 'accepted', word: 'cat', points: 5 });
    expect(g.submit([0, 1, 3]).kind).toBe('repeat');
    expect(g.submit([1, 3])).toMatchObject({ kind: 'accepted', points: 2 });
    expect(g.submit([0, 2]).kind).toBe('unknown');
    expect([g.score, g.found.length]).toEqual([7, 2]);
  });
  it('stops the clock while paused', () => {
    const g = make();
    expect(g.remaining(5000)).toBe(GAME_MS);
    g.start(1000);
    g.pause(11_000);
    expect(g.remaining(500_000)).toBe(GAME_MS - 10_000);
    g.start(500_000);
    expect(g.remaining(501_000)).toBe(GAME_MS - 11_000);
    expect(g.remaining(9e9)).toBe(0);
  });
});

describe('layout', () => {
  const grid = makeGrid(3);
  it.each([[390, 480], [375, 330], [834, 900], [1280, 560], [320, 300]])('fits %i × %i', (w, h) => {
    const L = computeLayout(w, h, grid);
    expect(L.cx - L.frame).toBeGreaterThanOrEqual(0);
    expect(L.cy - L.frame * (Math.sqrt(3) / 2)).toBeGreaterThanOrEqual(0);
  });
  it('finds the cell pressed, and none off the board', () => {
    const L = computeLayout(390, 480, grid);
    L.centres.forEach((c, i) => expect(cellAt(L, c.x + L.side * 0.4, c.y)).toBe(i));
    expect(cellAt(L, 2, 2)).toBeNull();
  });
  it('picks up every cell on a fast slide, but not one clipped at its edge', () => {
    const L = computeLayout(390, 480, grid);
    const row = grid.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.r === 0).map(({ i }) => i);
    const a = L.centres[row[0]!]!, b = L.centres[row[6]!]!;
    expect(cellsAlong(L, a.x, a.y, b.x, b.y)).toEqual(row);
    // Along the seam between two rows, only near-middles count.
    const y = a.y - L.side * 0.75;
    expect(cellsAlong(L, a.x, y, b.x, y)).toEqual([]);
  });
});

describe('missed words', () => {
  const words = new Map(['at', 'house', 'cat', 'xebec'].map((word) => [word, { word, everyday: word !== 'xebec', path: [] }]));
  it('lists the best everyday words not found, highest first', () => {
    expect(missedWords(words, ['cat'])).toEqual([{ word: 'house', points: 16 }, { word: 'at', points: 2 }]);
    expect(missedWords(words, [], 1).map((m) => m.word)).toEqual(['house']);
  });
});

describe('bursts', () => {
  it('swells, breaks and springs back along the word, then ends', () => {
    const b = makeBurst([5, 6, 7], 3, 1000, false);
    expect(burstTile(b, 5, 1080)).toMatchObject({ lit: true });
    expect(burstTile(b, 5, 1120)!.scale).toBe(0);
    expect(burstTile(b, 7, 1120)!.lit).toBe(true); // the ripple hasn't reached the last tile
    expect(burstTile(b, 5, 1600)).toBeNull();
    expect(burstTile(b, 9, 1080)).toBeNull();
    for (let ms = 0; ms < 600; ms += 5) expect(burstTile(b, 6, 1000 + ms)?.scale ?? 1).toBeGreaterThanOrEqual(0);
    expect([burstDone(b, 1500), burstDone(b, 2000)]).toEqual([false, true]);
  });
  it('is bigger for longer words, and has no fragments with reduced motion', () => {
    const per = (n: number) => makeBurst([0], n, 0, false).fragments.length;
    expect(per(3)).toBeLessThan(per(5));
    expect(per(5)).toBeLessThan(per(7));
    expect(makeBurst([0, 1], 7, 0, true).fragments).toEqual([]);
  });
  it('gives banners from five letters up', () => {
    expect([4, 5, 6, 7, 8].map((n) => bannerFor(n, false)[0])).toEqual([undefined, 'Great!', 'Brilliant!', 'Amazing!', 'Word Buster!']);
    expect(bannerFor(3, true)).toEqual(['New best!']);
  });
});
