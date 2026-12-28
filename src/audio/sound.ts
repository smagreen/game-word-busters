// Sounds made in code with Web Audio, no sound files (spec §9).
// Browsers only allow audio after a touch or click, so unlock() is called
// from input handlers. Every sound is a no-op while muted or before unlock.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

export function soundEnabled(): boolean {
  return enabled;
}

/**
 * Create or resume the audio context. Must run inside a user gesture.
 * iOS is strict: it only starts audio output from gestures such as touchend
 * or click (not touchstart), and only once something actually plays inside
 * the gesture, so a one-sample silent buffer is played each time until the
 * context is running. iOS can also leave the context "interrupted" after a
 * call, a notification or the app going to the background; the next gesture
 * resumes it.
 */
export function unlock(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state !== 'running') {
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, 22050);
      silent.connect(ctx.destination);
      silent.start(0);
      void ctx.resume().catch(() => {});
    }
  } catch {
    ctx = null; // no audio on this device; play silently
  }
}

/** Unlock audio on every kind of gesture iOS and other browsers accept. */
export function installUnlock(target: Document = document): void {
  for (const type of ['touchend', 'pointerup', 'mouseup', 'click', 'keydown']) {
    target.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Frequency to slide to by the end. */
  glide?: number;
}

function tone(freq: number, at: number, dur: number, o: ToneOpts = {}): void {
  if (!ctx || !master || !enabled || ctx.state !== 'running') return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t0 + dur);
  const peak = o.gain ?? 0.2;
  const attack = o.attack ?? 0.005;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// A major pentatonic scale from C5, so any run of notes sounds sweet.
const PENTA = [0, 2, 4, 7, 9];
const note = (step: number, base = 523.25) =>
  base * 2 ** ((PENTA[((step % 5) + 5) % 5]! + 12 * Math.floor(step / 5)) / 12);

/** A letter added: the note climbs as the word grows. */
export function sfxLetter(count: number): void {
  tone(note(Math.min(count, 14) - 1, 392), 0, 0.12, { type: 'triangle', gain: 0.09 });
}

/** An accepted word: a rising chime, longer and brighter for longer words, over a soft pop. */
export function sfxWord(length: number): void {
  tone(210, 0, 0.12, { gain: 0.3, glide: 90 });
  const count = Math.min(length + 1, 9);
  for (let k = 0; k < count; k++) {
    const f = note(k + Math.max(0, length - 4));
    tone(f, 0.03 + k * 0.055, 0.45, { gain: 0.15, attack: 0.008 });
    if (length >= 5) tone(f * 2, 0.03 + k * 0.055, 0.3, { gain: 0.05, attack: 0.008 });
  }
}

/** Already found: a soft double tick. */
export function sfxRepeat(): void {
  tone(660, 0, 0.05, { type: 'triangle', gain: 0.1 });
  tone(660, 0.09, 0.05, { type: 'triangle', gain: 0.08 });
}

/** Not a word: a low, gentle bump. */
export function sfxMiss(): void {
  tone(150, 0, 0.16, { gain: 0.2, glide: 95 });
}

/** The 3-2-1, and "go". */
export function sfxCount(go: boolean): void {
  tone(go ? 1046.5 : 523.25, 0, go ? 0.4 : 0.14, { type: 'triangle', gain: 0.16 });
}

/** Each of the last ten seconds. */
export function sfxTick(secsLeft: number): void {
  tone(secsLeft <= 3 ? 1320 : 990, 0, 0.05, { type: 'triangle', gain: 0.13 });
}

/** A new best: a bright sparkle. */
export function sfxSparkle(): void {
  for (let k = 0; k < 7; k++) {
    tone(note(10 + ((k * 3) % 8)), 0.18 + k * 0.045, 0.28, { type: 'triangle', gain: 0.07 });
  }
}

/** Target reached: a rising fanfare. */
export function sfxWin(): void {
  [0, 2, 3, 5, 7].forEach((step, k) => {
    tone(note(step), k * 0.1, k === 4 ? 0.9 : 0.3, { type: 'triangle', gain: 0.17 });
    tone(note(step - 5), k * 0.1, k === 4 ? 0.9 : 0.3, { gain: 0.1 });
  });
}

/** A new level: three climbing chords. */
export function sfxLevel(): void {
  [[0, 2, 4], [3, 5, 7], [5, 7, 9]].forEach((chord, k) => {
    for (const step of chord) tone(note(step), 0.5 + k * 0.16, k === 2 ? 1.1 : 0.3, { type: 'triangle', gain: 0.09 });
  });
}

/** Time's up. */
export function sfxEnd(): void {
  tone(523.25, 0, 0.3, { type: 'triangle', gain: 0.16 });
  tone(392, 0.2, 0.3, { type: 'triangle', gain: 0.16 });
  tone(261.6, 0.4, 0.8, { type: 'triangle', gain: 0.18 });
}
