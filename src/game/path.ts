// Tracing a word through touching hexagons (spec §4.1). Pure, so every rule can be tested.
//
// A path is built by dragging, tapping, or both. `Tracer` turns presses, moves
// and releases (already matched to cells) into a path, and says when to submit.

import type { Grid } from './hex';

export class Tracer {
  path: number[] = [];
  private pressed: number | null = null;
  /** The path changed since the press, so this is a drag and not a tap. */
  private dragged = false;
  private pressedLast = false;

  constructor(private grid: Grid) {}

  get active(): boolean { return this.pressed !== null; }

  reset(): void {
    this.path = [];
    this.pressed = null;
    this.dragged = this.pressedLast = false;
  }

  private touches(a: number, b: number): boolean { return this.grid.neighbours[a]!.includes(b); }

  /** Finger or button down on a cell, or on none (null), which clears a tapped word. */
  press(cell: number | null): void {
    if (cell === null) return this.reset();
    this.pressed = cell;
    this.dragged = this.pressedLast = false;
    const at = this.path.indexOf(cell);
    const last = this.path[this.path.length - 1];
    if (last === undefined) this.path = [cell];
    else if (cell === last) this.pressedLast = true;
    else if (at >= 0) this.path.length = at + 1; // back to an earlier letter
    else if (this.touches(last, cell)) this.path.push(cell);
    else this.path = [cell];
  }

  /** The finger is near the middle of `cell`. True if the path changed. */
  move(cell: number): boolean {
    if (this.pressed === null) return false;
    if (cell === this.path[this.path.length - 1]) return false;
    if (!this.dragged && this.path.length === 2 && this.path[1] === this.pressed) {
      // A drag began next to one stray tapped letter: the word starts where the drag did.
      this.path = [this.pressed];
    }
    const last = this.path[this.path.length - 1]!;
    if (this.path.length > 1 && cell === this.path[this.path.length - 2]) this.path.pop();
    else if (!this.path.includes(cell) && this.touches(last, cell)) this.path.push(cell);
    else return false;
    this.dragged = true;
    return true;
  }

  /** Finger up. Returns the path to submit, or null if there's nothing to submit yet. */
  release(): number[] | null {
    if (this.pressed === null) return null;
    this.pressed = null;
    if (!this.dragged && !this.pressedLast) return null; // a tap: wait for more letters
    const done = this.path;
    this.reset();
    return done.length > 1 ? done : null;
  }

  /** Time's up: whatever has been traced so far. */
  finish(): number[] | null {
    const done = this.path;
    this.reset();
    return done.length > 1 ? done : null;
  }
}
