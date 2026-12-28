import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCEPTED, Dictionary, EVERYDAY, NOT_WORD } from '../src/game/dictionary';
import { Game, GAME_MS } from '../src/game/game';
import { makeBoard, maxCopies, needsFor, vowelShare } from '../src/game/generate';
import { gridFromRows, makeGrid, SIZE_IDS } from '../src/game/hex';
import { isBetter, MODES, recordKey, validChoice, type Choice } from '../src/game/modes';
import { loadHistory, recordFinished } from '../src/state/history';
import { loadRecord, storeRecord } from '../src/state/records';
import { dayKey, daySeed, daysBetween } from '../src/game/daily';
import { addGame, BADGES, newProgress, rankFor, summarise, TITLES, xpFor, type Finished, type Progress } from '../src/game/progress';
import { loadDaily, saveDaily } from '../src/state/daily';
import { award, loadProgress } from '../src/state/progress';
import { clearGame, loadGame, park, parked, saveGame, unpark } from '../src/state/save';
import { loadSettings } from '../src/state/settings';
import { missedWords } from '../src/game/missed';
import { Tracer } from '../src/game/path';
import { tileValue, wordScore } from '../src/game/scoring';
import { solve } from '../src/game/solver';
import { burstDone, burstTile, makeBurst } from '../src/render/burst';
import { bannerFor } from '../src/ui/effects';
import { cellAt, cellsAlong, computeLayout, corners } from '../src/render/layout';

const text = readFileSync('src/data/words.txt', 'utf8');
const dict = new Dictionary(text);
const tiny = gridFromRows([2, 3, 2]);
const POINTS: Choice = { mode: 'points', level: 0, size: 'medium' };
const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
};

describe('grid', () => {
  it('has 19, 24 and 37 cells', () => {
    expect(SIZE_IDS.map((r) => makeGrid(r).cells.length)).toEqual([19, 24, 37]);
  });
  it('gives corners 3 neighbours, edges 4 and the rest 6, both ways round', () => {
    const { neighbours } = makeGrid('large');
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
    const words = solve(tiny, tiles, small);
    expect([...words.keys()].sort()).toEqual(['at', 'cat', 'cats']); // no "tact": only one t
    expect(words.get('cat')).toMatchObject({ everyday: true, path: [0, 1, 3] });
    expect(words.get('cats')!.everyday).toBe(false);
  });
  it('treats Qu as one tile', () => {
    expect([...solve(tiny, ['qu', 'i', 'z', 't', 'z', 'z', 'z'], small).keys()]).toEqual(['quit']);
  });
});

describe('boards', () => {
  it('gives the same board for the same seed', () => {
    expect(makeBoard(42, POINTS, dict).tiles).toEqual(makeBoard(42, POINTS, dict).tiles);
    expect(makeBoard(42, POINTS, dict).tiles).not.toEqual(makeBoard(43, POINTS, dict).tiles);
  });
  it('never floods a board with one letter', () => {
    expect(['e', 't', 'z'].map((t) => maxCopies(t, 37))).toEqual([4, 3, 1]);
    for (let seed = 0; seed < 200; seed++) {
      const { tiles } = makeBoard(seed, { ...POINTS, size: 'large' }, dict);
      for (const t of new Set(tiles)) expect(tiles.filter((x) => x === t).length).toBeLessThanOrEqual(maxCopies(t, 37));
    }
  });
  it.each(SIZE_IDS)('always passes the check on a %s board, in every mode and level', (size) => {
    for (const mode of MODES) for (const level of [0, 1, 2, 3]) {
      const choice: Choice = { mode, level, size }, needs = needsFor(choice);
      for (let seed = 0; seed < 25; seed++) {
        const b = makeBoard(seed, choice, dict);
        const every = [...b.words.values()].filter((s) => s.everyday).map((s) => s.word);
        expect(vowelShare(b.tiles)).toBeGreaterThanOrEqual(0.3);
        expect(vowelShare(b.tiles)).toBeLessThanOrEqual(0.5);
        expect(every.length).toBeGreaterThanOrEqual(needs.words);
        expect(every.reduce((n, w) => n + wordScore(w), 0)).toBeGreaterThanOrEqual(needs.points);
      }
    }
  });
  it('asks for three times the target', () => {
    expect(needsFor({ mode: 'wordTarget', level: 3, size: 'large' }).words).toBe(150);
    expect(needsFor({ mode: 'pointsTarget', level: 3, size: 'small' }).points).toBe(600);
  });
});

describe('tracing', () => {
  // Radius 1: 0 1 / 2 3 4 / 5 6.
  const t = () => new Tracer(tiny);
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
  const make = () => new Game({ grid: tiny, tiles, words: solve(tiny, tiles, dict) }, dict, POINTS);
  it('scores each word once', () => {
    const g = make();
    expect(g.submit([0, 1, 3])).toEqual({ kind: 'accepted', word: 'cat', points: 5 });
    expect(g.submit([0, 1, 3]).kind).toBe('repeat');
    expect(g.submit([1, 3])).toMatchObject({ kind: 'accepted', points: 2 });
    expect(g.submit([0, 2]).kind).toBe('unknown');
    expect([g.score, g.found.length]).toEqual([7, 2]);
  });
  it('knows when a target is reached', () => {
    // Solving this board finds at, cat, cats and the like, so five words can be restored.
    const words = [...solve(tiny, ['c', 'a', 's', 't', 'e', 's', 'r'], dict).keys()];
    const after = (choice: Choice, n: number) => {
      const t = ['c', 'a', 's', 't', 'e', 's', 'r'];
      const g = new Game({ grid: tiny, tiles: t, words: solve(tiny, t, dict) }, dict, choice);
      g.restore(words.slice(0, n), 1000);
      return g;
    };
    const goal: Choice = { mode: 'wordTarget', level: 0, size: 'small' };
    expect([4, 5, 6].map((n) => after(goal, n).reached)).toEqual([false, true, true]);
    expect(after(POINTS, 6).reached).toBe(false);
    const all = after({ mode: 'pointsTarget', level: 0, size: 'small' }, words.length);
    expect(all.reached).toBe(all.score >= 30);
    expect(all.score).toBeGreaterThanOrEqual(30);
  });
  it('comes back paused, with the score worked out again', () => {
    const g = make();
    g.restore(['cat', 'notthere', 'at'], 60_000);
    expect([g.status, g.score, g.found.length, g.remaining(9e9)]).toEqual(['paused', 7, 2, 60_000]);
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
  const grid = makeGrid('large');
  it.each([[390, 480], [375, 330], [834, 900], [1280, 560], [320, 300]])('fits every tile inside the frame at %i × %i', (w, h) => {
    for (const size of SIZE_IDS) {
      const L = computeLayout(w, h, makeGrid(size));
      const xs = corners(L.frame, L.cx, L.cy).map((p) => p[0]), ys = corners(L.frame, L.cx, L.cy).map((p) => p[1]);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThanOrEqual(w);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys)).toBeLessThanOrEqual(h);
      for (const c of L.centres) {
        const x = Math.abs(c.x - L.cx), y = Math.abs(c.y - L.cy);
        expect(y + L.side).toBeLessThan(L.well.flat);
        expect(x * (Math.sqrt(3) / 2) + y / 2 + L.side).toBeLessThan(L.well.slant);
      }
    }
  });
  it('gives bigger tiles on a phone when the board is smaller', () => {
    const side = (s: 'medium' | 'large') => computeLayout(390, 480, makeGrid(s)).side;
    expect(side('medium') / side('large')).toBeGreaterThan(1.12);
  });
  it('finds the cell pressed, and none off the board', () => {
    const L = computeLayout(390, 480, grid);
    L.centres.forEach((c, i) => expect(cellAt(L, c.x + L.side * 0.4, c.y)).toBe(i));
    expect(cellAt(L, 2, 2)).toBeNull();
  });
  it('picks up every cell on a fast slide, but not one clipped at its edge', () => {
    const L = computeLayout(390, 480, grid);
    const row = grid.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.row === 0).map(({ i }) => i);
    const a = L.centres[row[0]!]!, b = L.centres[row[6]!]!;
    expect(cellsAlong(L, a.x, a.y, b.x, b.y)).toEqual(row);
    // Along the seam between two rows, only near-middles count.
    const y = a.y - L.side * 0.75;
    expect(cellsAlong(L, a.x, y, b.x, y)).toEqual([]);
  });
});

describe('records', () => {
  const target: Choice = { mode: 'wordTarget', level: 2, size: 'small' };
  it('keeps the highest score, but the fastest time', () => {
    const m = memory();
    for (const v of [50, 80, 60]) storeRecord(POINTS, v, m);
    for (const v of [90_000, 70_000, 80_000]) storeRecord(target, v, m);
    expect([loadRecord(POINTS, m), loadRecord(target, m)]).toEqual([80, 70_000]);
  });
  it('keeps modes, levels and sizes apart, but ignores the level where there is none', () => {
    const keys = [POINTS, { ...POINTS, size: 'large' as const }, { ...POINTS, mode: 'words' as const }, target, { ...target, level: 3 }].map(recordKey);
    expect(new Set(keys).size).toBe(5);
    expect(recordKey({ ...POINTS, level: 3 })).toBe(recordKey(POINTS));
  });
  it('brings over the best score from before there were modes, as a Large board', () => {
    const m = memory({ 'wordbusters.best.points.medium.v1': '186' });
    expect(loadRecord({ ...POINTS, size: 'large' }, m)).toBe(186);
    expect(loadRecord(POINTS, m)).toBeNull();
    storeRecord({ ...POINTS, size: 'large' }, 150, m);
    storeRecord({ ...POINTS, size: 'large' }, 200, m);
    expect(loadRecord({ ...POINTS, size: 'large' }, m)).toBe(200);
  });
  it('does not count nothing as a record', () => expect(isBetter(POINTS, 0, null)).toBe(false));
  it('survives rubbish', () => {
    for (const bad of ['{', 'null', '[]', '{"points.medium":"x"}']) expect(loadRecord(POINTS, memory({ 'wordbusters.records.v1': bad }))).toBeNull();
  });
});

describe('saving', () => {
  const saved = { choice: POINTS, tiles: makeBoard(1, POINTS, dict).tiles, words: ['at'], left: 42_000, beaten: true };
  it('round trips, and clears', () => {
    const m = memory();
    expect(loadGame(m)).toBeNull();
    saveGame(saved, m);
    expect(loadGame(m)).toEqual(saved);
    clearGame(m);
    expect(loadGame(m)).toBeNull();
  });
  it('spots a save it cannot use', () => {
    const load = (v: unknown) => loadGame(memory({ 'wordbusters.game.v1': typeof v === 'string' ? v : JSON.stringify(v) }));
    for (const bad of ['{', 'null', {}, { ...saved, tiles: ['a'] }, { ...saved, tiles: saved.tiles.map(() => '?') }, { ...saved, left: 0 },
      { ...saved, left: 1e9 }, { ...saved, words: 3 }, { ...saved, choice: { ...POINTS, size: 'huge' } }]) expect(load(bad), JSON.stringify(bad)).toBe('broken');
  });
  it('falls back to default settings one by one', () => {
    expect(loadSettings(memory({ 'wordbusters.settings.v1': '{"sound":false}' }))).toEqual({ sound: false, theme: 'lavender', choice: { mode: 'points', level: 1, size: 'medium' } });
    expect(validChoice({ mode: 'words', level: 9, size: 'large' })).toEqual({ mode: 'words', level: 1, size: 'large' });
  });
  it('keeps finished games', () => {
    const m = memory();
    const f = { ...POINTS, at: 1, score: 5, words: 1, longest: 3, won: false };
    recordFinished(f, m); recordFinished({ ...f, at: 2 }, m);
    expect(loadHistory(m).map((x) => x.at)).toEqual([1, 2]);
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

describe('daily', () => {
  const daily: Choice = { mode: 'daily', level: 1, size: 'medium' };
  it('gives everyone the same good board that day, and another the next', () => {
    const tiles = (d: string) => makeBoard(daySeed(d), daily, dict).tiles.join();
    expect(tiles('2026-12-28')).toBe(tiles('2026-12-28'));
    expect(tiles('2026-12-28')).not.toBe(tiles('2026-12-29'));
  });
  it('goes by the local date, and counts days over a year end and a clock change', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect([daysBetween('2026-12-31', '2027-01-01'), daysBetween('2026-03-28', '2026-03-30')]).toEqual([1, 2]);
  });
  it('keeps the result, and ignores rubbish', () => {
    const m = memory();
    saveDaily({ day: '2026-12-28', words: ['at'] }, m);
    expect(loadDaily(m)).toEqual({ day: '2026-12-28', words: ['at'] });
    for (const bad of ['{', 'null', '{"day":"x","words":[]}', '{"day":"2026-12-28","words":3}']) expect(loadDaily(memory({ 'wordbusters.daily.v1': bad }))).toBeNull();
  });
});

describe('relax', () => {
  const relax: Choice = { mode: 'relax', level: 1, size: 'small' };
  it('has no clock and no record', () => {
    const g = new Game(makeBoard(1, relax, dict), dict, relax);
    g.start(0);
    expect(g.remaining(1e9)).toBe(GAME_MS);
    expect(isBetter(relax, 500, null)).toBe(false);
  });
  it('is parked separately for each board, and from the game in progress', () => {
    const m = memory();
    const s = { choice: relax, tiles: makeBoard(1, relax, dict).tiles, words: ['at'], left: GAME_MS, beaten: false };
    park(s, m);
    expect(parked(relax, m)).toEqual(s);
    expect([parked({ ...relax, size: 'large' }, m), parked(POINTS, m), loadGame(m)]).toEqual([null, null, null]);
    unpark(relax, m);
    expect(parked(relax, m)).toBeNull();
  });
});

describe('XP and badges', () => {
  const f = (o: Partial<Finished> = {}): Finished => ({ ...POINTS, at: 1, score: 100, words: 12, longest: 5, won: false, ...o });
  const day = (d: string, o: Partial<Finished> = {}) => f({ mode: 'daily', day: d, full: true, ...o });
  const play = (games: Finished[], from: Progress = newProgress()) => games.reduce((p, g) => addGame(p, g).progress, from);
  const has = (p: Progress, id: string) => id in p.badges;

  it('gives points, plus bonuses for targets reached and dailies finished', () => {
    expect(xpFor(f({ level: 3 }))).toBe(100);
    expect([0, 1, 2, 3].map((level) => xpFor(f({ mode: 'wordTarget', level, won: true })))).toEqual([105, 125, 175, 250]);
    expect(xpFor(f({ mode: 'wordTarget', level: 3 }))).toBe(100);
    expect([xpFor(day('2026-12-28')), xpFor(day('2026-12-28', { full: false }))]).toEqual([200, 100]);
  });
  it('climbs ten levels, then earns stars', () => {
    TITLES.forEach(([title, xp], i) => {
      expect(rankFor(xp)).toMatchObject({ level: i + 1, title, stars: 0 });
      if (i) expect(rankFor(xp - 1).level).toBe(i);
    });
    expect(rankFor(59_999)).toMatchObject({ level: 10, stars: 0, next: 60_000 });
    expect(rankFor(71_000)).toMatchObject({ level: 10, stars: 2, from: 70_000, next: 80_000 });
  });
  it('sums up a game from its words', () => {
    expect(summarise(POINTS, ['quiz', 'at'], { at: 1, won: false })).toMatchObject({ words: 2, longest: 4, qu: true, rare: true, top: wordScore('quiz'), score: wordScore('quiz') + 2 });
    expect(summarise(POINTS, ['house'], { at: 1, won: false })).toMatchObject({ qu: false, rare: false });
  });
  it('earns each badge at its limit and not before', () => {
    const cases: [string, Finished[], Finished[]][] = [
      ['seven', [f({ longest: 7 })], [f({ longest: 6 })]],
      ['eight', [f({ longest: 8 })], [f({ longest: 7 })]],
      ['qu', [f({ qu: true })], [f()]],
      ['rare', [f({ rare: true })], [f()]],
      ['heavy', [f({ top: 50 })], [f({ top: 49 })]],
      ['first', [f()], []],
      ['words25', [f({ words: 25 })], [f({ words: 24 }), f({ mode: 'relax', words: 80 })]],
      ['words50', [f({ words: 50 })], [f({ words: 49 }), f({ mode: 'relax', words: 80 })]],
      ['points300', [f({ score: 300 })], [f({ score: 299 }), f({ mode: 'relax', score: 900 })]],
      ['all', [f(), f({ mode: 'words' }), f({ mode: 'wordTarget' }), f({ mode: 'pointsTarget' })], [f(), f({ mode: 'words' }), f({ mode: 'wordTarget' }), f({ mode: 'relax' })]],
      ['games100', Array(100).fill(f()), Array(99).fill(f())],
      ['hattrick', [1, 2, 3].flatMap(() => [f({ mode: 'wordTarget', won: true }), f()]), [true, true, false, true].map((won) => f({ mode: 'wordTarget', won }))],
      ['photo', [f({ mode: 'wordTarget', won: true, left: 5000 })], [f({ mode: 'wordTarget', won: true, left: 5001 }), f({ mode: 'wordTarget', won: true }), f({ left: 0 })]],
      ['expert', [f({ mode: 'pointsTarget', level: 3, won: true })], [f({ mode: 'pointsTarget', level: 2, won: true }), f({ level: 3 })]],
      ['expert3', SIZE_IDS.map((size) => f({ mode: 'wordTarget', level: 3, won: true, size })), [1, 2, 3].map(() => f({ mode: 'wordTarget', level: 3, won: true }))],
      ['daily1', [day('2026-12-28')], [day('2026-12-28', { full: false })]],
      ['daily7', [28, 29, 30, 31].map((d) => day(`2026-12-${d}`)).concat([1, 2, 3].map((d) => day(`2027-01-0${d}`))), [1, 2, 3, 5, 6, 7, 8].map((d) => day(`2027-01-0${d}`))],
      ['daily30', Array.from({ length: 30 }, (_, i) => day(`2026-01-${String(i + 1).padStart(2, '0')}`)), Array(40).fill(day('2026-01-01'))],
    ];
    expect(cases.map(([id]) => id)).toEqual(BADGES.map((b) => b.id));
    for (const [id, yes, no] of cases) {
      expect(has(play(yes), id), `${id} earned`).toBe(true);
      expect(has(play(no), id), `${id} not earned`).toBe(false);
    }
  });
  it('announces a badge once', () => {
    const a = addGame(newProgress(), f({ longest: 7 }));
    expect(a.badges.map((b) => b.id)).toEqual(['seven', 'first']);
    expect(addGame(a.progress, f({ longest: 7 })).badges).toEqual([]);
  });
  it('counts games from before there was XP, once each', () => {
    const old = { ...POINTS, at: 1, score: 5, words: 1, longest: 3, won: false };
    const m = memory({ 'wordbusters.history.v1': JSON.stringify([old, old]) });
    expect(loadProgress(m)).toMatchObject({ xp: 10, games: 2 });
    expect(award(old, m).progress).toMatchObject({ xp: 15, games: 3 });
    expect(loadProgress(m)).toMatchObject({ xp: 15, games: 3 });
    m.setItem('wordbusters.progress.v1', '{oops');
    expect(loadProgress(m)).toMatchObject({ xp: 15, games: 3 });
  });
});
