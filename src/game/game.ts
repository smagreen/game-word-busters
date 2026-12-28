// One game: the board, the words found, the score and the clock (spec §4).
// Time is passed in, so tests don't have to wait.

import type { Dictionary } from './dictionary';
import type { Board } from './generate';
import { wordScore } from './scoring';

export const GAME_MS = 3 * 60 * 1000;

export type Outcome =
  | { kind: 'accepted'; word: string; points: number }
  | { kind: 'repeat'; word: string }
  | { kind: 'unknown'; word: string };

export type Status = 'ready' | 'playing' | 'paused' | 'over';

export class Game {
  status: Status = 'ready';
  score = 0;
  /** In the order found. */
  found: { word: string; points: number }[] = [];
  private left = GAME_MS;
  private since = 0;

  constructor(readonly board: Board, private dict: Dictionary) {}

  /** Start, or carry on after a pause. */
  start(now: number): void {
    if (this.status !== 'ready' && this.status !== 'paused') return;
    this.since = now;
    this.status = 'playing';
  }

  pause(now: number): void {
    if (this.status !== 'playing') return;
    this.left = this.remaining(now);
    this.status = 'paused';
  }

  remaining(now: number): number {
    return this.status === 'playing' ? Math.max(0, this.left - (now - this.since)) : this.left;
  }

  finish(): void {
    this.left = 0;
    this.status = 'over';
  }

  wordFor(path: number[]): string {
    return path.map((i) => this.board.tiles[i]).join('');
  }

  submit(path: number[]): Outcome {
    const word = this.wordFor(path);
    if (this.found.some((f) => f.word === word)) return { kind: 'repeat', word };
    if (!this.dict.has(word)) return { kind: 'unknown', word };
    const points = wordScore(word);
    this.found.push({ word, points });
    this.score += points;
    return { kind: 'accepted', word, points };
  }

  /** Test builds: change the time left. */
  setRemaining(ms: number, now: number): void {
    this.left = ms;
    this.since = now;
  }
}
