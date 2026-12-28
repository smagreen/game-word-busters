// Wires the game to the page: loading, tracing words, the clock, and the cards.

import wordsUrl from '../data/words.txt?url';
import { Dictionary } from '../game/dictionary';
import { Game, type Outcome } from '../game/game';
import { makeBoard, type Board } from '../game/generate';
import { makeGrid } from '../game/hex';
import { Tracer } from '../game/path';
import { solve } from '../game/solver';
import { clearSpriteCache, draw, FLASH_MS, type Scene } from '../render/draw';
import { cellAt, cellsAlong, computeLayout } from '../render/layout';
import { loadBest, storeBest } from '../state/best';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('board');
const ctx = canvas.getContext('2d')!;
const stage = $('stage');
const RADIUS = 3;
const grid = makeGrid(RADIUS);

let dict: Dictionary | null = null;
let game: Game | null = null;
let best = loadBest();
const tracer = new Tracer(grid);

const sc: Scene = {
  layout: computeLayout(1, 1, grid), dpr: 1, tiles: [], hidden: true, over: false,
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
  ctx.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
  draw(ctx, sc);
  if (sc.flash) request();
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

function popPoints(x: number, y: number, points: number): void {
  const el = document.createElement('div');
  el.className = points >= 30 ? 'pop big' : 'pop';
  el.textContent = `+${points}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.setAttribute('aria-hidden', 'true');
  stage.append(el);
  window.setTimeout(() => el.remove(), 900);
}

const wordCount = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`;

function hud(): void {
  $('score').textContent = String(game?.score ?? 0);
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
  const last = sc.layout.centres[path[path.length - 1]!]!;
  const o = game.submit(path);
  sc.flash = { cells: path, kind: o.kind, start: performance.now() };
  message(o);
  if (o.kind === 'accepted') {
    popPoints(last.x, last.y - sc.layout.side, o.points);
    bestBeaten ||= game.score > best;
    if (game.score > best) storeBest(best = game.score); // saved at once, so it can't be lost
  }
  hud();
  request();
}
let bestBeaten = false;

function clock(): void {
  if (!game) return;
  const left = game.remaining(performance.now());
  const secs = Math.ceil(left / 1000);
  $('clock').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('clock').classList.toggle('low', game.status === 'playing' && secs <= 10);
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
  Object.assign(sc, { tiles: board.tiles, hidden: true, over: false, flash: null, finger: null });
  messageUntil = 0;
  showWord();
  hud();
  clock();
  request();
}

const deal = () => install(makeBoard((Math.random() * 2 ** 32) >>> 0, RADIUS, dict!));

function play(): void {
  game?.start(performance.now());
  sc.hidden = false;
  card(null);
  clock();
  request();
}

function pause(): void {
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
  sc.over = true;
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
  $('over-found').replaceChildren(...[...found].sort((a, b) => b.points - a.points || a.word.localeCompare(b.word)).map(chip));
  request();
  window.setTimeout(() => { if (game?.status === 'over') card('over'); }, 700);
}

$('start-btn').addEventListener('click', play);
$('resume-btn').addEventListener('click', play);
$('again-btn').addEventListener('click', () => { deal(); play(); });
$('pause-btn').addEventListener('click', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', pause);

// ---------- tracing ----------

let pointer: { id: number; x: number; y: number } | null = null;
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
  tracer.press(cellAt(sc.layout, p.x, p.y));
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
  if (changed) showWord();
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
      path: [...tracer.path], word: $('word').textContent, clock: $('clock').textContent, best,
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
