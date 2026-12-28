// XP, levels and badges (spec §8). Everything is worked out one finished game at a time.

import { daysBetween } from './daily';
import type { Size } from './hex';
import { hasTarget, type Choice, type Mode } from './modes';
import { wordScore } from './scoring';

/** A finished game, as kept in the history. The optional parts are only known from phase 4 on. */
export interface Finished extends Choice {
  /** When it ended, in ms since 1970. */
  at: number;
  score: number;
  words: number;
  /** Letters in the longest word. */
  longest: number;
  /** Target modes: was it reached? */
  won: boolean;
  /** Points of the best word. */
  top?: number;
  /** Used the Qu tile; used J, X or Z. */
  qu?: boolean;
  rare?: boolean;
  /** Time left, in ms. */
  left?: number;
  /** The daily's date, and whether it was played to the end of the clock. */
  day?: string;
  full?: boolean;
}

export function summarise(choice: Choice, found: string[], rest: Pick<Finished, 'at' | 'won' | 'left' | 'day' | 'full'>): Finished {
  const points = found.map(wordScore);
  return {
    mode: choice.mode, level: choice.level, size: choice.size, ...rest,
    score: points.reduce((a, b) => a + b, 0), words: found.length, longest: Math.max(0, ...found.map((w) => w.length)),
    top: Math.max(0, ...points), qu: found.some((w) => w.includes('qu')), rare: found.some((w) => /[jxz]/.test(w)),
  };
}

// ---------- XP and levels ----------

/** For reaching a Beginner, Easy, Hard or Expert target. */
export const TARGET_BONUS = [5, 25, 75, 150] as const;
export const DAILY_BONUS = 100;
const wonTarget = (f: Finished) => hasTarget(f.mode) && f.won;
const playedDaily = (f: Finished) => f.mode === 'daily' && f.full === true && f.day !== undefined;

export const xpFor = (f: Finished): number =>
  f.score + (wonTarget(f) ? TARGET_BONUS[f.level] ?? 0 : 0) + (playedDaily(f) ? DAILY_BONUS : 0);

export const TITLES: readonly (readonly [string, number])[] = [
  ['Letter Spotter', 0], ['Word Finder', 200], ['Word Spinner', 600], ['Wordsmith', 1500], ['Word Hunter', 3000],
  ['Vocab Hero', 6000], ['Lexicon Legend', 10_000], ['Grand Wordsmith', 17_500], ['Dictionary Devourer', 30_000], ['Word Buster', 50_000],
];
const STAR = 10_000;

export interface Rank { level: number; title: string; stars: number; from: number; next: number; nextName: string }

/** Where an XP total stands. Past the last level, each further 10,000 XP is a star. */
export function rankFor(xp: number): Rank {
  let i = TITLES.length - 1;
  while (i > 0 && xp < TITLES[i]![1]) i--;
  const [title, from] = TITLES[i]!;
  const up = TITLES[i + 1];
  if (up) return { level: i + 1, title, stars: 0, from, next: up[1], nextName: up[0] };
  const stars = Math.floor((xp - from) / STAR);
  return { level: i + 1, title, stars, from: from + stars * STAR, next: from + (stars + 1) * STAR, nextName: `star ${stars + 1}` };
}

// ---------- badges ----------

export interface Progress {
  xp: number;
  games: number;
  /** Games played so far, for All-Rounder. */
  modes: Mode[];
  /** Boards with an Expert win. */
  expert: Size[];
  /** Target games won in a row. */
  run: number;
  dailies: number;
  dailyRun: number;
  lastDaily: string | null;
  /** Badge id to when it was earned. */
  badges: Record<string, number>;
}

export const newProgress = (): Progress =>
  ({ xp: 0, games: 0, modes: [], expert: [], run: 0, dailies: 0, dailyRun: 0, lastDaily: null, badges: {} });

export const BADGE_GROUPS = ['Words', 'Games', 'Targets', 'Daily'] as const;
export interface Badge {
  id: string;
  group: (typeof BADGE_GROUPS)[number];
  name: string;
  how: string;
  /** `p` already includes the game `f`. */
  earned: (f: Finished, p: Progress) => boolean;
}

/** With no clock these would be easy, so Relax games don't count. */
const timed = (f: Finished) => f.mode !== 'relax';

export const BADGES: readonly Badge[] = [
  { id: 'seven', group: 'Words', name: 'Lucky Seven', how: 'Find a 7-letter word', earned: (f) => f.longest >= 7 },
  { id: 'eight', group: 'Words', name: 'Big Buster', how: 'Find a word of 8 letters or more', earned: (f) => f.longest >= 8 },
  { id: 'qu', group: 'Words', name: 'Queue Jumper', how: 'Use the Qu tile in a word', earned: (f) => f.qu === true },
  { id: 'rare', group: 'Words', name: 'Rare Find', how: 'Find a word with J, X or Z', earned: (f) => f.rare === true },
  { id: 'heavy', group: 'Words', name: 'Heavyweight', how: 'Score 50 points with one word', earned: (f) => (f.top ?? 0) >= 50 },
  { id: 'first', group: 'Games', name: 'First Bust', how: 'Finish your first game', earned: () => true },
  { id: 'words25', group: 'Games', name: 'Quarter Century', how: '25 words in one timed game', earned: (f) => timed(f) && f.words >= 25 },
  { id: 'words50', group: 'Games', name: 'Half Century', how: '50 words in one timed game', earned: (f) => timed(f) && f.words >= 50 },
  { id: 'points300', group: 'Games', name: 'Triple Century', how: '300 points in one timed game', earned: (f) => timed(f) && f.score >= 300 },
  {
    id: 'all', group: 'Games', name: 'All-Rounder', how: 'Play Most points, Most words, Word target and Points target',
    earned: (_, p) => (['points', 'words', 'wordTarget', 'pointsTarget'] as const).every((m) => p.modes.includes(m)),
  },
  { id: 'games100', group: 'Games', name: 'Centurion', how: 'Play 100 games', earned: (_, p) => p.games >= 100 },
  { id: 'hattrick', group: 'Targets', name: 'Hat-Trick', how: 'Win three target games in a row', earned: (_, p) => p.run >= 3 },
  { id: 'photo', group: 'Targets', name: 'Photo Finish', how: 'Reach a target with 5 seconds or less left', earned: (f) => wonTarget(f) && f.left !== undefined && f.left <= 5000 },
  { id: 'expert', group: 'Targets', name: 'Expert', how: 'Reach any Expert target', earned: (_, p) => p.expert.length >= 1 },
  { id: 'expert3', group: 'Targets', name: 'Triple Expert', how: 'Reach an Expert target on all three boards', earned: (_, p) => p.expert.length >= 3 },
  { id: 'daily1', group: 'Daily', name: 'Daily Buster', how: 'Finish your first daily', earned: (_, p) => p.dailies >= 1 },
  { id: 'daily7', group: 'Daily', name: 'Full Week', how: 'Finish the daily 7 days running', earned: (_, p) => p.dailyRun >= 7 },
  { id: 'daily30', group: 'Daily', name: 'Daily Devotee', how: 'Finish 30 dailies', earned: (_, p) => p.dailies >= 30 },
];

export interface Gain { progress: Progress; xp: number; badges: Badge[]; before: Rank; after: Rank }

const plus = <T>(list: T[], item: T): T[] => (list.includes(item) ? list : [...list, item]);

/** Add one finished game. */
export function addGame(old: Progress, f: Finished): Gain {
  const xp = xpFor(f);
  const p: Progress = { ...old, xp: old.xp + xp, games: old.games + 1, modes: plus(old.modes, f.mode), badges: { ...old.badges } };
  if (hasTarget(f.mode)) p.run = f.won ? old.run + 1 : 0;
  if (wonTarget(f) && f.level === 3) p.expert = plus(old.expert, f.size);
  if (playedDaily(f) && f.day !== old.lastDaily) {
    p.dailies++;
    p.dailyRun = old.lastDaily !== null && daysBetween(old.lastDaily, f.day!) === 1 ? old.dailyRun + 1 : 1;
    p.lastDaily = f.day!;
  }
  const badges = BADGES.filter((b) => !(b.id in p.badges) && b.earned(f, p));
  for (const b of badges) p.badges[b.id] = f.at;
  return { progress: p, xp, badges, before: rankFor(old.xp), after: rankFor(p.xp) };
}
