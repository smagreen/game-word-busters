// Draws the board: a raised frame, a sunken well, and bevelled hexagon tiles (spec §9).
// Each look of tile is drawn once per size to an offscreen canvas, then stamped.

import { tileValue } from '../game/scoring';
import { burstTile, fragmentAt, type Burst } from './burst';
import { corners, type Layout } from './layout';
import { colours } from './themes';

const REPEAT = '#ffb21f', BAD = '#f2545b';

export type FlashKind = 'repeat' | 'unknown';
export const FLASH_MS = 420;
const FLASH_COLOURS: Record<FlashKind, string> = { repeat: REPEAT, unknown: BAD };

export interface Scene {
  layout: Layout;
  dpr: number;
  tiles: string[];
  /** Letters are shown only while playing or at the end, never when paused. */
  hidden: boolean;
  /** When time ran out: the board greys in a wave from the top. */
  overAt: number | null;
  /** The player asked for less movement. */
  calm: boolean;
  bursts: Burst[];
  path: number[];
  /** The finger, so the joining line can follow it. */
  finger: { x: number; y: number } | null;
  flash: { cells: number[]; kind: FlashKind; start: number } | null;
  now: number;
}

/** Mix a #rrggbb colour towards white (amount > 0) or black (amount < 0). */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount)));
  return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`;
}

function roundPath(g: CanvasRenderingContext2D, pts: (readonly [number, number])[], round: number): void {
  const last = pts[pts.length - 1]!;
  g.beginPath();
  g.moveTo((last[0] + pts[0]![0]) / 2, (last[1] + pts[0]![1]) / 2);
  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length]!;
    g.arcTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, round);
  });
  g.closePath();
}

/** A rounded hexagon, pointy side up, with corners `size` from (x, y). */
function hexPath(g: CanvasRenderingContext2D, x: number, y: number, size: number, round: number): void {
  roundPath(g, Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k + Math.PI / 6;
    return [x + size * Math.cos(a), y + size * Math.sin(a)] as const;
  }), round);
}

interface Sprite { canvas: HTMLCanvasElement; half: number }
const cache = new Map<string, Sprite>();
export const clearSpriteCache = () => cache.clear();

function tileSprite(colour: string, side: number, dpr: number, lifted: boolean): Sprite {
  const key = `${colour}|${side}|${dpr}|${lifted}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const half = Math.ceil(side * 1.4);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(2 * half * dpr);
  const g = canvas.getContext('2d')!;
  g.scale(dpr, dpr);
  g.translate(half, half);
  const s = side * 0.95, r = side * 0.2;

  g.save();
  g.shadowColor = `rgba(${colours().shadow}, ${lifted ? 0.42 : 0.3})`;
  g.shadowBlur = side * (lifted ? 0.35 : 0.14) * dpr;
  g.shadowOffsetX = side * 0.04 * dpr;
  g.shadowOffsetY = side * (lifted ? 0.2 : 0.08) * dpr;
  g.fillStyle = shade(colour, -0.3);
  hexPath(g, 0, 0, s, r);
  g.fill();
  g.restore();

  // Bevelled rim, lit from the top left.
  const rim = g.createLinearGradient(-s * 0.7, -s * 0.8, s * 0.7, s * 0.8);
  const shine = colour === colours().tile ? colours().gloss : 1;
  rim.addColorStop(0, shade(colour, 0.6 * shine));
  rim.addColorStop(0.45, shade(colour, -0.06));
  rim.addColorStop(1, shade(colour, -0.3));
  g.fillStyle = rim;
  hexPath(g, 0, 0, s, r);
  g.fill();

  // Gently domed top, with a gloss near the top left.
  const face = g.createLinearGradient(0, -s, 0, s);
  face.addColorStop(0, shade(colour, 0.3 * shine));
  face.addColorStop(0.55, colour);
  face.addColorStop(1, shade(colour, -0.08));
  g.fillStyle = face;
  hexPath(g, 0, -s * 0.02, s * 0.84, r * 0.8);
  g.fill();
  g.save();
  g.clip();
  const gloss = g.createRadialGradient(-s * 0.3, -s * 0.5, 0, -s * 0.3, -s * 0.5, s);
  gloss.addColorStop(0, `rgba(255, 255, 255, ${0.55 * shine})`);
  gloss.addColorStop(0.5, `rgba(255, 255, 255, ${0.1 * shine})`);
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = gloss;
  g.fillRect(-s, -s, 2 * s, 2 * s);
  g.restore();

  const sprite = { canvas, half };
  cache.set(key, sprite);
  return sprite;
}

function drawBoard(g: CanvasRenderingContext2D, sc: Scene): void {
  const { cx, cy, frame, well, side, centres } = sc.layout;
  const col = colours();
  g.save();
  g.shadowColor = col.frameShadow;
  g.shadowBlur = side * 0.5 * sc.dpr;
  g.shadowOffsetY = side * 0.15 * sc.dpr;
  const top = g.createLinearGradient(0, cy - frame.flat, 0, cy + frame.flat);
  top.addColorStop(0, col.frameTop);
  top.addColorStop(1, col.frameBottom);
  g.fillStyle = top;
  roundPath(g, corners(frame, cx, cy), side * 0.8);
  g.fill();
  g.restore();
  const sunk = g.createLinearGradient(0, cy - well.flat, 0, cy + well.flat);
  sunk.addColorStop(0, col.wellTop);
  sunk.addColorStop(0.25, col.wellMid);
  sunk.addColorStop(1, col.wellBottom);
  g.fillStyle = sunk;
  roundPath(g, corners(well, cx, cy), side * 0.6);
  g.fill();
  g.fillStyle = col.hollow;
  for (const c of centres) { hexPath(g, c.x, c.y, side * 0.95, side * 0.2); g.fill(); }
}

const WAVE_MS = 450, GREY_MS = 250;
/** How far a tile has gone grey since time ran out, 0 to 1. */
function greyed(sc: Scene, i: number): number {
  const { cy, well, centres } = sc.layout;
  const down = (centres[i]!.y - cy + well.flat) / (2 * well.flat);
  return Math.min(1, Math.max(0, (sc.now - sc.overAt! - down * WAVE_MS) / GREY_MS));
}

/** Is anything still moving? */
export const animating = (sc: Scene): boolean =>
  sc.flash !== null || sc.bursts.length > 0 || (sc.overAt !== null && sc.now - sc.overAt < WAVE_MS + GREY_MS);

export function draw(g: CanvasRenderingContext2D, sc: Scene): void {
  const { width, height, side, centres } = sc.layout;
  g.clearRect(0, 0, width, height);
  drawBoard(g, sc);
  const { tile: TILE, ink: TILE_INK, picked: PICKED, grey: GREY } = colours();

  const picked = new Set(sc.path);
  const age = sc.flash ? (sc.now - sc.flash.start) / FLASH_MS : 1;
  const flash = sc.flash && age < 1 ? sc.flash : null;
  const flashed = new Set(flash?.cells);
  const shake = flash?.kind === 'unknown' && !sc.calm ? Math.sin(age * Math.PI * 6) * side * 0.09 * (1 - age) : 0;

  const looks = centres.map((c, i) => {
    if (picked.has(i)) return { x: c.x, y: c.y - side * 0.08, k: 1.05, colour: PICKED, alpha: 1, light: true };
    let burst = null, colour = '';
    for (const b of sc.bursts) { const t = burstTile(b, i, sc.now); if (t) { burst = t; colour = b.colour; } }
    if (burst) return { x: c.x, y: c.y, k: sc.calm ? 1 : burst.scale, colour: burst.lit ? colour : '', alpha: 1, light: burst.lit };
    if (flashed.has(i)) return { x: c.x + shake, y: c.y, k: 1, colour: FLASH_COLOURS[flash!.kind], alpha: age < 0.5 ? 1 : 2 - 2 * age, light: age < 0.6 };
    return { x: c.x, y: c.y, k: 1, colour: '', alpha: 0, light: false };
  });
  const stamp = (i: number, colour: string, alpha = 1) => {
    const p = looks[i]!;
    if (p.k <= 0 || alpha <= 0) return;
    const s = tileSprite(colour, side, sc.dpr, picked.has(i));
    const h = s.half * p.k;
    g.globalAlpha = alpha;
    g.drawImage(s.canvas, p.x - h, p.y - h, 2 * h, 2 * h);
    g.globalAlpha = 1;
  };
  // Resting tiles first, so lifted and bursting ones sit on top of them.
  looks.forEach((p, i) => {
    if (picked.has(i)) return;
    if (p.colour === '' || p.alpha < 1) stamp(i, TILE);
    if (sc.overAt !== null) stamp(i, GREY, greyed(sc, i));
  });
  looks.forEach((p, i) => { if (p.colour && !picked.has(i)) stamp(i, p.colour, p.alpha); });
  for (const i of picked) stamp(i, PICKED);

  if (sc.hidden) return;

  if (sc.path.length) {
    g.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    g.lineWidth = side * 0.26;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    sc.path.forEach((i, k) => { const p = looks[i]!; if (k) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    if (sc.finger) g.lineTo(sc.finger.x, sc.finger.y);
    g.stroke();
  }

  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  sc.tiles.forEach((tile, i) => {
    const p = looks[i]!;
    if (p.k <= 0) return;
    g.fillStyle = p.light ? '#ffffff' : TILE_INK;
    g.font = `800 ${side * (tile.length > 1 ? 0.68 : 0.86) * p.k}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    g.fillText(tile.length > 1 ? 'Qu' : tile.toUpperCase(), p.x, p.y + side * 0.22 * p.k);
    g.font = `700 ${side * 0.3 * p.k}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    g.globalAlpha = 0.65;
    g.fillText(String(tileValue(tile)), p.x, p.y + side * 0.66 * p.k);
    g.globalAlpha = 1;
  });

  for (const b of sc.bursts) {
    g.fillStyle = b.colour;
    for (const f of b.fragments) {
      const at = fragmentAt(b, f, sc.now);
      if (!at) continue;
      const c = centres[f.cell]!;
      g.save();
      g.globalAlpha = at.alpha;
      g.translate(c.x + at.x * side, c.y + at.y * side);
      g.rotate(at.rot);
      hexPath(g, 0, 0, f.size * side, f.size * side * 0.2);
      g.fill();
      g.restore();
    }
  }
}
