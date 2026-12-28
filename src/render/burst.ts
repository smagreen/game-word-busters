// An accepted word "busts": each tile swells, breaks into fragments and springs
// back, one after another along the word (spec §9). Everything is worked out
// from time, in units of a hexagon's side, so a resize can't throw it off.

export interface Fragment { cell: number; vx: number; vy: number; size: number; rot: number; spin: number; delay: number }
export interface Burst { cells: number[]; start: number; colour: string; fragments: Fragment[] }

export const STEP_MS = 35;
const SWELL_MS = 90, GONE_MS = 60, BACK_MS = 260;
export const FRAGMENT_MS = 620;
const GRAVITY = 1.6e-5;

/** Longer words burst bigger, and in a warmer colour. */
export const burstStyle = (length: number): { colour: string; perTile: number; speed: number } =>
  length >= 7 ? { colour: '#ff4f9a', perTile: 11, speed: 1.7 }
    : length >= 5 ? { colour: '#ff9233', perTile: 8, speed: 1.35 }
      : { colour: '#22b573', perTile: 5, speed: 1 };

export function makeBurst(cells: number[], length: number, start: number, calm: boolean, rand: () => number = Math.random): Burst {
  const { colour, perTile, speed } = burstStyle(length);
  const fragments = calm ? [] : cells.flatMap((cell, k) => Array.from({ length: perTile }, (_, n) => {
    const angle = ((n + rand()) / perTile) * Math.PI * 2;
    const v = (0.003 + rand() * 0.004) * speed;
    return {
      cell, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.002,
      size: 0.13 + rand() * 0.13, rot: rand() * Math.PI, spin: (rand() - 0.5) * 0.02, delay: k * STEP_MS + SWELL_MS,
    };
  }));
  return { cells, start, colour, fragments };
}

export const burstDone = (b: Burst, now: number): boolean =>
  now - b.start > (b.cells.length - 1) * STEP_MS + SWELL_MS + Math.max(FRAGMENT_MS, GONE_MS + BACK_MS);

/** How a tile looks part-way through: its size, and whether it is in the burst's colour. Null once it's back to normal. */
export function burstTile(b: Burst, cell: number, now: number): { scale: number; lit: boolean } | null {
  const k = b.cells.indexOf(cell);
  if (k < 0) return null;
  const t = now - b.start - k * STEP_MS;
  if (t < SWELL_MS) return { scale: 1 + 0.16 * Math.max(0, t / SWELL_MS), lit: true };
  if (t < SWELL_MS + GONE_MS) return { scale: 0, lit: false };
  const u = (t - SWELL_MS - GONE_MS) / BACK_MS;
  if (u >= 1) return null;
  return { scale: Math.max(0, 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2), lit: false }; // overshoots a little, then settles
}

/** Where a fragment is, in sides from its tile's middle. Null before it appears and after it's gone. */
export function fragmentAt(b: Burst, f: Fragment, now: number): { x: number; y: number; rot: number; alpha: number } | null {
  const t = now - b.start - f.delay;
  if (t < 0 || t > FRAGMENT_MS) return null;
  return { x: f.vx * t, y: f.vy * t + 0.5 * GRAVITY * t * t, rot: f.rot + f.spin * t, alpha: 1 - (t / FRAGMENT_MS) ** 2 };
}
