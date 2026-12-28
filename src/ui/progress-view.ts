// Shows levels and badges: the menu's level bar, the Badges card, and what a game earned (spec §8).

import { BADGE_GROUPS, BADGES, rankFor, type Gain, type Progress, type Rank } from '../game/progress';

const $ = (id: string) => document.getElementById(id)!;
const num = (n: number) => n.toLocaleString('en-GB');
export const titleOf = (r: Rank) => `${r.title}${r.stars > 5 ? ` ★${r.stars}` : r.stars ? ` ${'★'.repeat(r.stars)}` : ''}`;

function el(tag: string, className: string, text = ''): HTMLElement {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

/** Fill a bar with how far `xp` is through its level. */
function fill(bar: HTMLElement, xp: number, r: Rank): void {
  bar.style.width = `${Math.round((100 * (xp - r.from)) / (r.next - r.from))}%`;
}

export function showLevel(p: Progress): void {
  const r = rankFor(p.xp);
  $('level-name').textContent = `Level ${r.level} · ${titleOf(r)}`;
  $('level-xp').textContent = `${num(p.xp)} XP`;
  fill($('level-fill'), p.xp, r);
}

export function showBadges(p: Progress): void {
  const r = rankFor(p.xp);
  $('rank').textContent = `Level ${r.level} · ${titleOf(r)}`;
  $('rank-next').textContent = `${num(p.xp)} XP. ${num(r.next - p.xp)} more for ${r.nextName}.`;
  fill($('rank-fill'), p.xp, r);
  const have = BADGES.filter((b) => b.id in p.badges).length;
  $('badge-count').textContent = `Badges: ${have} of ${BADGES.length}`;
  $('badge-list').replaceChildren(...BADGE_GROUPS.flatMap((group) => {
    const list = el('ul', 'badges');
    list.append(...BADGES.filter((b) => b.group === group).map((b) => {
      const got = b.id in p.badges;
      const li = el('li', got ? 'got' : '');
      const text = el('div', '');
      text.append(el('b', '', b.name), el('span', '', b.how));
      const mark = el('i', 'hex', got ? '★' : '');
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', got ? 'Earned' : 'Not earned yet');
      li.append(mark, text);
      return li;
    }));
    return [el('h2', '', group), list];
  }));
}

export const levelledUp = (g: Gain) => g.after.level > g.before.level || g.after.stars > g.before.stars;

/** The end card's part, or nothing when the game earned nothing. */
export function showGain(g: Gain | null): void {
  $('gain').hidden = !g;
  if (!g) return;
  const up = levelledUp(g);
  $('gain-level').hidden = !up;
  $('gain-level').textContent = `Level ${g.after.level}: ${titleOf(g.after)}!`;
  $('gain-xp').textContent = `+${num(g.xp)} XP`;
  $('gain-next').textContent = `${num(g.after.next - g.progress.xp)} to ${g.after.nextName}`;
  fill($('gain-fill'), g.progress.xp, g.after);
  $('gain-badges').replaceChildren(...g.badges.map((b) => {
    const li = el('li', '');
    li.append(el('i', 'hex', '★'), el('span', '', `New badge: ${b.name}`));
    return li;
  }));
}

/** One line for a game left without seeing the end card. */
export function gainText(g: Gain): string {
  return [`+${num(g.xp)} XP`, ...(levelledUp(g) ? [`Level ${g.after.level}: ${titleOf(g.after)}!`] : []), ...g.badges.map((b) => `New badge: ${b.name}`)].join(' · ');
}
