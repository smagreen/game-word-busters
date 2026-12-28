// Wires the game to the page: loading, tracing words, the clock, and the cards.

import wordsUrl from '../data/words.txt?url';
import { Dictionary } from '../game/dictionary';
import { Game, GAME_MS, type Outcome } from '../game/game';
import { makeBoard, type Board } from '../game/generate';
import { makeGrid, type Size } from '../game/hex';
import { hasTarget, isBetter, LEVELS, POINT_TARGETS, target, WORD_TARGETS, type Choice, type Mode } from '../game/modes';
import { missedWords } from '../game/missed';
import { Tracer } from '../game/path';
import { solve } from '../game/solver';
import { burstDone, makeBurst } from '../render/burst';
import { animating, clearSpriteCache, draw, FLASH_MS, type Scene } from '../render/draw';
import { cellAt, cellsAlong, computeLayout } from '../render/layout';
import {
  installUnlock, setSoundEnabled, sfxCount, sfxEnd, sfxLetter, sfxMiss, sfxRepeat, sfxSparkle, sfxTick, sfxWin, sfxWord, soundEnabled, unlock,
} from '../audio/sound';
import { recordFinished } from '../state/history';
import { loadRecord, storeRecord } from '../state/records';
import { clearGame, loadGame, saveGame } from '../state/save';
import { loadSettings, saveSettings } from '../state/settings';
import { bannerFor, clearBanner, CountUp, popPoints, showBanner } from './effects';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const ctx = canvas.getContext('2d')!;
const stage = $('stage');

let dict: Dictionary | null = null;
let game: Game | null = null;
const settings = loadSettings();
let grid = makeGrid(settings.choice.size);
/** The record for the game being played: a score, a number of words, or a time in ms. */
let best: number | null = null;
setSoundEnabled(settings.sound);
installUnlock();
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let tracer = new Tracer(grid);
let pointer: { id: number; x: number; y: number } | null = null;

const sc: Scene = {
  layout: computeLayout(1, 1, grid), dpr: 1, tiles: [], hidden: true, overAt: null, calm: calm.matches, bursts: [],
  path: tracer.path, finger: null, flash: null, now: 0,
};

// ---------- drawing ----------

let raf = 0;
const request = () => { raf ||= requestAnimationFrame(frame); };

function frame(): void {
  raf = 0;
  sc.now = performance.now();
  sc.path = tracer.path;
  if (sc.flash && sc.now - sc.flash.start > FLASH_MS) sc.flash = null;
  sc.bursts = sc.bursts.filter((b) => !burstDone(b, sc.now));
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  draw(ctx, sc);
  if (animating(sc)) request();
}

function resize(): void {
  const w = stage.clientWidth, h = stage.clientHeight;
  sc.dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(w * sc.dpr);
  canvas.height = Math.round(h * sc.dpr);
  clearSpriteCache();
  sc.layout = computeLayout(w, h, grid);
  request();
}
new ResizeObserver(resize).observe(stage);

// ---------- words, score and clock ----------

const spell = (word: string) => word.toUpperCase();
let messageUntil = 0;

function showWord(): void {
  const el = $('word');
  if (tracer.path.length && game) {
    messageUntil = 0;
    el.className = 'tracing';
    el.textContent = spell(game.wordFor(tracer.path));
  } else if (!messageUntil) {
    el.className = '';
    el.textContent = '';
  }
}

function message(o: Outcome): void {
  const el = $('word');
  void el.offsetWidth;
  el.className = o.kind;
  el.textContent = o.kind === 'accepted' ? `${spell(o.word)} +${o.points}`
    : o.kind === 'repeat' ? `${spell(o.word)}: already found` : `${spell(o.word)}: not a word`;
  const until = messageUntil = performance.now() + 1300;
  window.setTimeout(() => { if (messageUntil === until) { messageUntil = 0; showWord(); } }, 1300);
}

const gameName = (c: Choice) => {
  const size = c.size[0]!.toUpperCase() + c.size.slice(1);
  const goal = target(c);
  const what = goal.words ? `${LEVELS[c.level]}: ${goal.words} words` : goal.points ? `${LEVELS[c.level]}: ${goal.points} points` : c.mode === 'words' ? 'Most words' : 'Most points';
  return `${what} · ${size}`;
};
const wordCount = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`;

const time = (ms: number) => {
  const secs = Math.ceil(ms / 1000);
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
};
/** A record or result, the way its mode shows it. */
const showValue = (c: Choice, v: number | null): string => (v === null ? '–' : hasTarget(c.mode) ? time(v) : String(v));
/** What this game would put in the records now. */
const value = (g: Game): number =>
  hasTarget(g.choice.mode) ? GAME_MS - g.remaining(performance.now()) : g.choice.mode === 'words' ? g.found.length : g.score;

const scoreCounter = new CountUp($('score'));
function hud(): void {
  if (!game) return;
  const goal = target(game.choice);
  scoreCounter.set(game.score);
  $('score-goal').textContent = goal.points ? ` / ${goal.points}` : '';
  $('count').textContent = goal.words ? `${game.found.length} / ${goal.words} words` : wordCount(game.found.length);
  $('best').textContent = showValue(game.choice, best);
  $('best-chip').title = hasTarget(game.choice.mode) ? 'Fastest time' : game.choice.mode === 'words' ? 'Most words' : 'Best score';
  $('best-chip').classList.toggle('beaten', bestBeaten);
  $('found').replaceChildren(...[...game.found].reverse().map(chip));
}

function chip(f: { word: string; points: number }): HTMLElement {
  const li = document.createElement('li');
  const pts = document.createElement('b');
  pts.textContent = String(f.points);
  li.append(f.word, ' ', pts);
  return li;
}

/** `last` is for the word being traced when time runs out. */
function submit(path: number[], last = false): void {
  if (!game) return;
  const L = sc.layout;
  const tail = L.centres[path[path.length - 1]!]!;
  const o = game.submit(path);
  const now = performance.now();
  message(o);
  if (o.kind === 'accepted') {
    sc.flash = null;
    sc.bursts.push(makeBurst(path, o.word.length, now, calm.matches));
    popPoints(stage, tail.x, tail.y - L.side, o.points);
    // In the open-ended modes the record moves as you play, and is kept at once so it can't be lost.
    // "New best!" is announced once a game, and not for a first ever score.
    let beaten = false;
    if (!hasTarget(game.choice.mode) && isBetter(game.choice, value(game), best)) {
      beaten = !bestBeaten && best !== null;
      bestBeaten = true;
      storeRecord(game.choice, best = value(game));
    }
    save();
    showBanner(stage, L.cy - L.frame.flat - 20, bannerFor(o.word.length, beaten));
    sfxWord(o.word.length);
    if (beaten) sfxSparkle();
  } else {
    sc.flash = { cells: path, kind: o.kind, start: now };
    if (o.kind === 'repeat') sfxRepeat(); else sfxMiss();
  }
  hud();
  request();
  if (game.reached && !last) end();
}
let bestBeaten = false;

/** Keep the game in progress, so closing the app loses nothing (spec §10). */
function save(): void {
  if (game?.status !== 'playing' && game?.status !== 'paused') return;
  saveGame({ choice: game.choice, tiles: game.board.tiles, words: game.found.map((f) => f.word), left: game.remaining(performance.now()), beaten: bestBeaten });
}

let lastSecs = 0;
function clock(): void {
  if (!game) return;
  const left = game.remaining(performance.now());
  const secs = Math.ceil(left / 1000);
  $('clock').textContent = time(left);
  $('clock').classList.toggle('low', game.status === 'playing' && secs <= 10);
  if (game.status === 'playing' && secs !== lastSecs && secs > 0 && secs <= 10) sfxTick(secs);
  if (game.status === 'playing' && secs !== lastSecs && left > 0) save();
  lastSecs = secs;
  if (game.status === 'playing' && left <= 0) end();
}
window.setInterval(clock, 100);

// ---------- cards ----------

const cards = ['start', 'howto', 'paused', 'confirm', 'over'] as const;
type CardId = (typeof cards)[number];
function card(id: CardId | null): void {
  for (const c of cards) $(c).hidden = c !== id;
  if (id) ($(id).querySelector('.primary') as HTMLElement).focus({ preventScroll: true });
}

let toastTimer = 0;
function toast(text: string): void {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $('toast').hidden = true; }, 5000);
}

/** Put a game on screen, with its letters hidden until play starts. */
function install(board: Board, choice: Choice): void {
  if (board.grid !== grid) {
    grid = board.grid;
    tracer = new Tracer(grid);
    sc.layout = computeLayout(stage.clientWidth, stage.clientHeight, grid);
    clearSpriteCache();
  }
  game = new Game(board, dict!, { ...choice });
  best = loadRecord(choice);
  bestBeaten = false;
  tracer.reset();
  Object.assign(sc, { tiles: board.tiles, hidden: true, overAt: null, calm: calm.matches, bursts: [], flash: null, finger: null });
  review(null);
  clearBanner(stage);
  messageUntil = 0;
  showWord();
  hud();
  clock();
  request();
}

const deal = () => install(makeBoard((Math.random() * 2 ** 32) >>> 0, settings.choice, dict!), settings.choice);

/** Carry on the saved game, if there is one. It opens paused. */
function resumeSaved(): boolean {
  const s = loadGame();
  if (s === null) return false;
  if (s === 'broken') {
    clearGame();
    toast("Your last game couldn't be loaded. Your records are safe.");
    return false;
  }
  const g = makeGrid(s.choice.size);
  settings.choice = { ...s.choice };
  install({ grid: g, tiles: s.tiles, words: solve(g, s.tiles, dict!) }, s.choice);
  game!.restore(s.words, s.left);
  bestBeaten = s.beaten;
  hud();
  clock();
  $('paused-game').textContent = gameName(s.choice);
  card('paused');
  return true;
}

// ---------- the menu ----------

const MODE_NOTES: Record<Mode, string> = {
  points: 'Score as many points as you can in 3 minutes.',
  words: 'Find as many words as you can in 3 minutes.',
  wordTarget: 'Find enough words before the 3 minutes run out.',
  pointsTarget: 'Score enough points before the 3 minutes run out.',
};

function radios(id: string, options: { value: string | number; label: string; small?: string }[], current: string | number, pick: (v: string) => void): void {
  $(id).replaceChildren(...options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(o.value === current));
    b.append(o.label);
    if (o.small) b.append(Object.assign(document.createElement('small'), { textContent: o.small }));
    b.addEventListener('click', () => { pick(String(o.value)); saveSettings(settings); menu(); });
    return b;
  }));
}

/** Open the menu, or bring it up to date. The header behind it shows the game chosen. */
function menu(): void {
  const c = settings.choice;
  radios('modes', [
    { value: 'points', label: 'Most points' }, { value: 'words', label: 'Most words' },
    { value: 'wordTarget', label: 'Word target' }, { value: 'pointsTarget', label: 'Points target' },
  ], c.mode, (v) => { c.mode = v as Mode; });
  const targets = (c.mode === 'pointsTarget' ? POINT_TARGETS : WORD_TARGETS)[c.size];
  $('level-field').hidden = !hasTarget(c.mode);
  radios('levels', LEVELS.map((label, i) => ({ value: i, label, small: `${targets[i]} ${c.mode === 'pointsTarget' ? 'pts' : 'words'}` })), c.level, (v) => { c.level = Number(v); });
  radios('sizes', [
    { value: 'small', label: 'Small', small: '19 letters' }, { value: 'medium', label: 'Medium', small: '24 letters' }, { value: 'large', label: 'Large', small: '37 letters' },
  ], c.size, (v) => { c.size = v as Size; });
  $('mode-note').textContent = MODE_NOTES[c.mode];
  const record = loadRecord(c);
  $('mode-best').textContent = record === null ? 'No record yet' : `${hasTarget(c.mode) ? 'Fastest' : 'Best'}: ${c.mode === 'words' ? wordCount(record) : showValue(c, record)}`;
  deal();
  card('start');
}

function play(): void {
  stopCountIn();
  game?.start(performance.now());
  sc.hidden = false;
  card(null);
  clock();
  save();
  request();
}

// ---------- 3-2-1 ----------

const COUNT_MS = 750;
let countTimer = 0;
function stopCountIn(): void {
  clearTimeout(countTimer);
  countTimer = 0;
  $('countin').hidden = true;
}

/** Count 3-2-1 over the hidden board, then start the clock (spec §4.3). */
function countIn(n = 3): void {
  card(null);
  if (n === 0) { sfxCount(true); return play(); }
  const el = $('countin');
  el.hidden = false;
  el.textContent = String(n);
  el.classList.remove('beat');
  void el.offsetWidth; // restart the animation
  el.classList.add('beat');
  sfxCount(false);
  countTimer = window.setTimeout(() => countIn(n - 1), COUNT_MS);
}

function pause(): void {
  if (countTimer) { // left during the 3-2-1: nothing has been seen yet, so start again
    stopCountIn();
    card('start');
    return;
  }
  if (game?.status !== 'playing') return;
  $('paused-game').textContent = gameName(game.choice);
  game.pause(performance.now());
  // The clock may have run out while the page was too busy to notice.
  if (game.remaining(0) <= 0) return end();
  tracer.reset();
  sc.finger = null;
  sc.hidden = true;
  save();
  showWord();
  card('paused');
  request();
}

/** Time ran out, the target was reached, or the player stopped (`early`). */
function end(early = false): void {
  if (!game || game.status === 'over') return;
  const path = tracer.finish(); // a word being traced counts as it stands (spec §4.3)
  sc.finger = null;
  if (path && !early) submit(path, true);
  game.finish(performance.now());
  clearGame();
  clock();
  sc.hidden = false;
  sc.overAt = performance.now();
  pointer = null;
  const { found, score, choice, reached } = game;
  if (reached) {
    const took = value(game);
    bestBeaten = isBetter(choice, took, best);
    if (bestBeaten) storeRecord(choice, best = took);
    sfxWin();
  } else sfxEnd();
  hud();
  const longest = found.reduce((a, f) => (f.word.length > a.length ? f.word : a), '');
  const top = found.reduce((a, f) => (f.points > a.points ? f : a), { word: '', points: 0 });
  if (found.length) recordFinished({ ...choice, at: Date.now(), score, words: found.length, longest: longest.length, won: reached });

  const everyday = [...game.board.words.values()].filter((s) => s.everyday).length;
  const goal = target(choice);
  $('over-title').textContent = reached ? 'Target reached!' : early ? 'Game ended' : "Time's up!";
  $('over-game').textContent = gameName(choice);
  $('over-big').textContent = reached ? time(value(game)) : choice.mode === 'words' || goal.words ? String(found.length) : String(score);
  $('over-unit').textContent = reached ? 'your time' : goal.words ? `of ${goal.words} words` : goal.points ? `of ${goal.points} points` : choice.mode === 'words' ? (found.length === 1 ? 'word' : 'words') : 'points';
  $('new-best').hidden = !bestBeaten;
  $('over-other-label').textContent = choice.mode === 'words' || goal.words ? 'Points' : 'Words';
  $('over-other').textContent = String(choice.mode === 'words' || goal.words ? score : found.length);
  $('over-best-label').textContent = hasTarget(choice.mode) ? 'Fastest' : choice.mode === 'words' ? 'Most words' : 'Best score';
  $('over-best').textContent = showValue(choice, best);
  $('over-longest').textContent = longest || '–';
  $('over-top').textContent = top.word ? `${top.word} ${top.points}` : '–';
  $('over-total').textContent = `This board held ${everyday} everyday words.`;
  const missed = missedWords(game.board.words, found.map((f) => f.word));
  $('missed-part').hidden = missed.length === 0;
  $('found-part').hidden = found.length === 0;
  $('over-missed').replaceChildren(...missed.map(pathChip));
  $('review-words').replaceChildren(...missed.map(pathChip));
  $('over-found').replaceChildren(...[...found].sort((a, b) => b.points - a.points || a.word.localeCompare(b.word)).map(pathChip));
  request();
  window.setTimeout(() => { if (game?.status === 'over') card('over'); $('over').querySelector('.card')!.scrollTop = 0; }, 1000);
}

// ---------- seeing a word on the board after the game (spec §4.4) ----------

function pathChip(f: { word: string; points: number }): HTMLElement {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.word = f.word;
  b.append(...chip(f).childNodes);
  b.addEventListener('click', () => review(f.word));
  li.append(b);
  return li;
}

/** Show a word's path on the board, or null to stop. */
function review(word: string | null): void {
  const s = word === null ? undefined : game?.board.words.get(word);
  $('review').hidden = !s;
  $('found').hidden = !!s;
  if (!s) return;
  card(null);
  tracer.path = [...s.path];
  showWord();
  for (const b of document.querySelectorAll<HTMLElement>('#review-words button')) {
    b.setAttribute('aria-pressed', String(b.dataset.word === word));
    if (b.dataset.word === word) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  request();
}
$('review-back').addEventListener('click', () => {
  review(null);
  tracer.reset();
  showWord();
  card('over');
  request();
});

// ---------- buttons ----------

const soundBoxes = document.querySelectorAll<HTMLInputElement>('.sound-box');
for (const box of soundBoxes) {
  box.checked = settings.sound;
  box.addEventListener('change', () => {
    settings.sound = box.checked;
    for (const other of soundBoxes) other.checked = box.checked;
    setSoundEnabled(box.checked);
    saveSettings(settings);
    unlock();
    if (box.checked) sfxLetter(3);
  });
}

$('start-btn').addEventListener('click', () => countIn());
$('resume-btn').addEventListener('click', play);
$('again-btn').addEventListener('click', () => { deal(); countIn(); });
$('menu-btn').addEventListener('click', menu);
$('pause-btn').addEventListener('click', pause);
$('end-btn').addEventListener('click', () => card('confirm'));
$('keep-btn').addEventListener('click', play);
$('end-go-btn').addEventListener('click', () => end(true));
let howtoFrom: CardId = 'start';
for (const b of document.querySelectorAll<HTMLElement>('.howto-btn')) {
  b.addEventListener('click', () => {
    howtoFrom = b.closest('.overlay')!.id as CardId;
    card('howto');
    $('howto').querySelector('.card')!.scrollTop = 0;
  });
}
$('howto-close').addEventListener('click', () => card(howtoFrom));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', pause);

// ---------- tracing ----------

function point(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

canvas.addEventListener('pointerdown', (e) => {
  if (pointer || game?.status !== 'playing' || e.button > 0) return;
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer (tests) */ }
  const p = point(e);
  pointer = { id: e.pointerId, ...p };
  const before = tracer.path.length;
  tracer.press(cellAt(sc.layout, p.x, p.y));
  if (tracer.path.length && tracer.path.length !== before) sfxLetter(tracer.path.length);
  showWord();
  request();
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointer || e.pointerId !== pointer.id || game?.status !== 'playing') return;
  // A fast slide reports few points, so follow the line between them.
  const p = point(e);
  let changed = false;
  for (const cell of cellsAlong(sc.layout, pointer.x, pointer.y, p.x, p.y)) changed = tracer.move(cell) || changed;
  pointer.x = p.x;
  pointer.y = p.y;
  sc.finger = tracer.active ? p : null;
  if (changed) { showWord(); sfxLetter(tracer.path.length); }
  request();
});

function lift(e: PointerEvent, cancelled: boolean): void {
  if (!pointer || e.pointerId !== pointer.id) return;
  pointer = null;
  sc.finger = null;
  const path = tracer.release();
  if (cancelled) tracer.reset();
  else if (path && game?.status === 'playing') submit(path);
  showWord();
  request();
}
canvas.addEventListener('pointerup', (e) => lift(e, false));
canvas.addEventListener('pointercancel', (e) => lift(e, true));

// ---------- start ----------

async function load(): Promise<void> {
  const b = $<HTMLButtonElement>('start-btn');
  b.disabled = true;
  b.textContent = 'Loading words…';
  $('load-error').hidden = true;
  try {
    const r = await fetch(wordsUrl);
    if (!r.ok) throw new Error(String(r.status));
    dict = new Dictionary(await r.text());
    b.disabled = false;
    b.textContent = 'Start';
    if (!resumeSaved()) menu();
  } catch {
    $('load-error').hidden = false;
    b.hidden = true;
  }
}
$('retry-btn').addEventListener('click', () => { $('start-btn').hidden = false; void load(); });
resize();
void load();

// Test hook: development and test builds only (spec §11).
if (import.meta.env.MODE !== 'production') {
  (window as unknown as Record<string, unknown>).__wordbusters = {
    choose: (c: Partial<Choice>) => { Object.assign(settings.choice, c); saveSettings(settings); menu(); },
    state: () => ({
      choice: { ...game?.choice }, letters: sc.tiles.length,
      status: game?.status ?? 'loading', score: game?.score ?? 0, found: game?.found.map((f) => f.word) ?? [],
      path: [...tracer.path], sound: soundEnabled(), bursts: sc.bursts.length, word: $('word').textContent, clock: $('clock').textContent, best,
      left: game?.remaining(performance.now()) ?? 0, hidden: sc.hidden, everyday: game ? [...game.board.words.values()].filter((s) => s.everyday).length : 0,
    }),
    /** Put known letters on the board; any not given are z. */
    letters: (tiles: string[]) => {
      const all = grid.cells.map((_, i) => tiles[i] ?? 'z');
      install({ grid, tiles: all, words: solve(grid, all, dict!) }, settings.choice);
      play();
    },
    time: (ms: number) => game?.setRemaining(ms, performance.now()),
    cell: (i: number) => {
      const r = canvas.getBoundingClientRect(), c = sc.layout.centres[i]!;
      return { x: r.left + c.x, y: r.top + c.y };
    },
    side: () => sc.layout.side,
  };
}
