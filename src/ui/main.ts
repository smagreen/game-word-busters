// Wires the game to the page: loading, tracing words, the clock, and the cards.

import wordsUrl from '../data/words.txt?url';
import { Dictionary } from '../game/dictionary';
import { Game, type Outcome } from '../game/game';
import { makeBoard, type Board } from '../game/generate';
import { makeGrid } from '../game/hex';
import { missedWords } from '../game/missed';
import { Tracer } from '../game/path';
import { solve } from '../game/solver';
import { burstDone, makeBurst } from '../render/burst';
import { animating, clearSpriteCache, draw, FLASH_MS, type Scene } from '../render/draw';
import { cellAt, cellsAlong, computeLayout } from '../render/layout';
import {
  installUnlock, setSoundEnabled, sfxCount, sfxEnd, sfxLetter, sfxMiss, sfxRepeat, sfxSparkle, sfxTick, sfxWord, soundEnabled, unlock,
} from '../audio/sound';
import { loadBest, storeBest } from '../state/best';
import { loadSettings, saveSettings } from '../state/settings';
import { bannerFor, clearBanner, CountUp, popPoints, showBanner } from './effects';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const ctx = canvas.getContext('2d')!;
const stage = $('stage');
const RADIUS = 3;
const grid = makeGrid(RADIUS);

let dict: Dictionary | null = null;
let game: Game | null = null;
let best = loadBest();
const settings = loadSettings();
setSoundEnabled(settings.sound);
installUnlock();
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const tracer = new Tracer(grid);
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

const wordCount = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`;

const scoreCounter = new CountUp($('score'));
function hud(): void {
  scoreCounter.set(game?.score ?? 0);
  $('count').textContent = wordCount(game?.found.length ?? 0);
  $('best').textContent = String(best);
  $('best-chip').classList.toggle('beaten', !!game && best > 0 && game.score >= best && game.status !== 'ready');
  $('found').replaceChildren(...[...(game?.found ?? [])].reverse().map(chip));
}

function chip(f: { word: string; points: number }): HTMLElement {
  const li = document.createElement('li');
  const pts = document.createElement('b');
  pts.textContent = String(f.points);
  li.append(f.word, ' ', pts);
  return li;
}

function submit(path: number[]): void {
  if (!game) return;
  const L = sc.layout;
  const last = L.centres[path[path.length - 1]!]!;
  const o = game.submit(path);
  const now = performance.now();
  message(o);
  if (o.kind === 'accepted') {
    sc.flash = null;
    sc.bursts.push(makeBurst(path, o.word.length, now, calm.matches));
    popPoints(stage, last.x, last.y - L.side, o.points);
    // "New best!" is announced once a game, and not for a first ever score.
    const beaten = !bestBeaten && best > 0 && game.score > best;
    bestBeaten ||= game.score > best;
    if (game.score > best) storeBest(best = game.score); // saved at once, so it can't be lost
    showBanner(stage, L.cy - L.frame * 0.866 - 20, bannerFor(o.word.length, beaten));
    sfxWord(o.word.length);
    if (beaten) sfxSparkle();
  } else {
    sc.flash = { cells: path, kind: o.kind, start: now };
    if (o.kind === 'repeat') sfxRepeat(); else sfxMiss();
  }
  hud();
  request();
}
let bestBeaten = false;

let lastSecs = 0;
function clock(): void {
  if (!game) return;
  const left = game.remaining(performance.now());
  const secs = Math.ceil(left / 1000);
  $('clock').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('clock').classList.toggle('low', game.status === 'playing' && secs <= 10);
  if (game.status === 'playing' && secs !== lastSecs && secs > 0 && secs <= 10) sfxTick(secs);
  lastSecs = secs;
  if (game.status === 'playing' && left <= 0) end();
}
window.setInterval(clock, 100);

// ---------- cards ----------

const cards = ['start', 'paused', 'over'] as const;
function card(id: (typeof cards)[number] | null): void {
  for (const c of cards) $(c).hidden = c !== id;
  if (id) ($(id).querySelector('.primary') as HTMLElement).focus({ preventScroll: true });
}

function install(board: Board): void {
  game = new Game(board, dict!);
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

const deal = () => install(makeBoard((Math.random() * 2 ** 32) >>> 0, RADIUS, dict!));

function play(): void {
  stopCountIn();
  game?.start(performance.now());
  sc.hidden = false;
  card(null);
  clock();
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
  game.pause(performance.now());
  // The clock may have run out while the page was too busy to notice.
  if (game.remaining(0) <= 0) return end();
  tracer.reset();
  sc.finger = null;
  sc.hidden = true;
  showWord();
  card('paused');
  request();
}

function end(): void {
  if (!game) return;
  const path = tracer.finish(); // a word being traced counts as it stands (spec §4.3)
  sc.finger = null;
  if (path) submit(path);
  game.finish();
  sc.overAt = performance.now();
  pointer = null;
  sfxEnd();
  const { found, score } = game;
  const longest = found.reduce((a, f) => (f.word.length > a.length ? f.word : a), '');
  const top = found.reduce((a, f) => (f.points > a.points ? f : a), { word: '', points: 0 });
  const everyday = [...game.board.words.values()].filter((s) => s.everyday).length;
  $('over-score').textContent = String(score);
  $('new-best').hidden = !bestBeaten;
  $('over-count').textContent = String(found.length);
  $('over-best').textContent = String(best);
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
$('pause-btn').addEventListener('click', pause);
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
    deal();
    b.disabled = false;
    b.textContent = 'Start';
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
    state: () => ({
      status: game?.status ?? 'loading', score: game?.score ?? 0, found: game?.found.map((f) => f.word) ?? [],
      path: [...tracer.path], sound: soundEnabled(), bursts: sc.bursts.length, word: $('word').textContent, clock: $('clock').textContent, best,
      left: game?.remaining(performance.now()) ?? 0, hidden: sc.hidden, everyday: game ? [...game.board.words.values()].filter((s) => s.everyday).length : 0,
    }),
    /** Put known letters on the board; any not given are z. */
    letters: (tiles: string[]) => {
      const all = grid.cells.map((_, i) => tiles[i] ?? 'z');
      install({ grid, tiles: all, seed: 0, words: solve(grid, all, dict!) });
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
