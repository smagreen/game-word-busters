// Text effects: "+N", banners and the score counting up (spec §9). HTML over the canvas, so text stays crisp.

/** The banner for a word, if it earns one. */
export function bannerFor(length: number, newBest: boolean): string[] {
  const lines: string[] = [];
  if (length >= 8) lines.push('Word Buster!');
  else if (length === 7) lines.push('Amazing!');
  else if (length === 6) lines.push('Brilliant!');
  else if (length === 5) lines.push('Great!');
  if (newBest) lines.push('New best!');
  return lines;
}

export function popPoints(stage: HTMLElement, x: number, y: number, points: number): void {
  const el = document.createElement('div');
  el.className = points >= 30 ? 'pop big' : 'pop';
  el.textContent = `+${points}`;
  el.style.left = `${Math.min(Math.max(x, 44), stage.clientWidth - 44)}px`;
  el.style.top = `${y}px`;
  el.setAttribute('aria-hidden', 'true');
  stage.append(el);
  window.setTimeout(() => el.remove(), 900);
}

let bannerTimer = 0;
export function showBanner(stage: HTMLElement, y: number, lines: string[]): void {
  if (!lines.length) return;
  clearBanner(stage);
  const el = document.createElement('div');
  el.className = 'banner';
  el.append(...lines.map((t) => Object.assign(document.createElement('span'), { textContent: t })));
  el.style.top = `${Math.max(4, y)}px` /* clear of the top row of letters */;
  stage.append(el);
  bannerTimer = window.setTimeout(() => el.remove(), 1300);
}
export function clearBanner(stage: HTMLElement): void {
  clearTimeout(bannerTimer);
  stage.querySelector('.banner')?.remove();
}

/** Counts a number up to its target. */
export class CountUp {
  private shown = 0;
  private from = 0;
  private to = 0;
  private start = 0;
  private raf = 0;
  constructor(private el: HTMLElement) {}

  set(value: number): void {
    if (value === this.to) return;
    this.to = value;
    if (value < this.shown) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.show(value);
      return;
    }
    this.from = this.shown;
    this.start = performance.now();
    this.raf ||= requestAnimationFrame(this.tick);
  }
  private show(n: number): void { this.el.textContent = String(this.shown = n); }
  private tick = (now: number): void => {
    const t = Math.min(1, Math.max(0, (now - this.start) / 400));
    this.show(Math.round(this.from + (this.to - this.from) * (1 - (1 - t) ** 3)));
    this.raf = t < 1 ? requestAnimationFrame(this.tick) : 0;
  };
}
