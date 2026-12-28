import { expect, test, type Page } from '@playwright/test';

const hook = <T>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([f, a]) => ((window as any).__wordbusters[f as string])(...(a as unknown[])), [fn, args] as const);
const state = (page: Page) => hook<{
  status: string; score: number; found: string[]; path: number[]; word: string; clock: string;
  best: number; left: number; hidden: boolean; everyday: number;
}>(page, 'state');

// On the Medium board, row by row: 4, 5, 6, 5, 4 cells. Top row spells H O U S, with E under the S.
const LETTERS = ['h', 'o', 'u', 's', 'z', 'z', 'z', 'z', 'e'];
const HOUSE = [0, 1, 2, 3, 8];

async function drag(page: Page, cells: number[], release = true): Promise<void> {
  const pts = await Promise.all(cells.map((i) => hook<{ x: number; y: number }>(page, 'cell', i)));
  const send = (type: string, p: { x: number; y: number }) => page.evaluate(([t, x, y]) => {
    document.getElementById('board')!.dispatchEvent(new PointerEvent(t as string, {
      pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x as number, clientY: y as number, bubbles: true, cancelable: true,
    }));
  }, [type, p.x, p.y] as const);
  await send('pointerdown', pts[0]!);
  for (const p of pts.slice(1)) await send('pointermove', p);
  if (release) await send('pointerup', pts[pts.length - 1]!);
}

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start' })).toBeEnabled();
});
test.afterEach(() => expect(errors).toEqual([]));

test('starts with the letters hidden, then plays a good board', async ({ page }) => {
  expect(await state(page)).toMatchObject({ status: 'ready', hidden: true });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#countin')).toHaveText('3');
  expect(await state(page)).toMatchObject({ status: 'ready', hidden: true, clock: '3:00' });
  await expect.poll(async () => (await state(page)).status).toBe('playing');
  await expect(page.locator('#countin')).toBeHidden();
  const s = await state(page);
  expect(s.hidden).toBe(false);
  expect(s.everyday).toBeGreaterThanOrEqual(75);
  await expect(page.locator('#clock')).toHaveText('2:58');
});

test('drags a word, then rejects a repeat and a non-word', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  await drag(page, HOUSE, false);
  await expect(page.locator('#word')).toHaveText('HOUSE');
  await hook(page, 'letters', LETTERS);
  await page.evaluate(() => document.getElementById('board')!.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7 })));
  await drag(page, HOUSE);
  await expect(page.locator('#word')).toHaveText('HOUSE +16');
  await expect(page.locator('#score')).toHaveText('16');
  await expect(page.locator('#count')).toHaveText('1 word');
  await expect(page.locator('#found li')).toHaveText(['house 16']);
  await drag(page, HOUSE);
  await expect(page.locator('#word')).toHaveText('HOUSE: already found');
  await drag(page, [0, 4]);
  await expect(page.locator('#word')).toHaveText('HZ: not a word');
  expect(await state(page)).toMatchObject({ score: 16, found: ['house'], best: 16 });
});

test('works with the real mouse, and by clicking letters', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  const at = async (i: number) => hook<{ x: number; y: number }>(page, 'cell', i);
  let p = await at(0);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (const i of HOUSE.slice(1)) { p = await at(i); await page.mouse.move(p.x, p.y, { steps: 4 }); }
  await page.mouse.up();
  expect((await state(page)).found).toEqual(['house']);
  for (const i of [2, 3, 8, 8]) { p = await at(i); await page.mouse.click(p.x, p.y); }
  expect((await state(page)).found).toEqual(['house', 'use']);
});

test('pausing stops the clock and hides the letters', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  await page.getByRole('button', { name: 'Pause' }).click();
  const a = await state(page);
  expect(a).toMatchObject({ status: 'paused', hidden: true });
  await page.waitForTimeout(400);
  expect((await state(page)).left).toBe(a.left);
  await page.getByRole('button', { name: 'Carry on' }).click();
  expect(await state(page)).toMatchObject({ status: 'playing', hidden: false });
});

test('leaving the app pauses', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
});

test('counts the word being traced when time runs out, then plays again', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  await drag(page, HOUSE, false);
  await hook(page, 'time', 50);
  await expect(page.getByRole('heading', { name: "Time's up!" })).toBeVisible();
  await expect(page.locator('#over-big')).toHaveText('16');
  await expect(page.locator('#new-best')).toBeVisible();
  await expect(page.locator('#over-longest')).toHaveText('house');
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.locator('#countin')).toHaveText('3');
  expect(await state(page)).toMatchObject({ status: 'ready', score: 0, found: [] });
  await expect.poll(async () => (await state(page)).status).toBe('playing');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await expect(page.locator('#best')).toHaveText('16');
});

test('the board fits, with letters big enough for a finger', async ({ page }) => {
  const w = (await hook<number>(page, 'side')) * Math.sqrt(3);
  // The narrowest phones (320 px) get slightly smaller tiles.
  expect(w).toBeGreaterThanOrEqual(page.viewportSize()!.width < 360 ? 42 : 50);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('leaving during the 3-2-1 goes back to the start', async ({ page }) => {
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#countin')).toHaveText('3');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await state(page)).toMatchObject({ status: 'ready', hidden: true });
});

test('a long word bursts with a banner, and the next word can start at once', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  await drag(page, HOUSE);
  await expect(page.locator('.banner')).toHaveText('Great!');
  // It must not hide the top row of letters.
  const top = (await hook<{ y: number }>(page, 'cell', 0)).y;
  await expect.poll(async () => { const b = await page.locator('.banner').boundingBox(); return b ? b.y + b.height : 0; }).toBeLessThan(top - 10);
  await drag(page, [2, 3, 8]);
  expect((await state(page)).found).toEqual(['house', 'use']);
  await expect.poll(async () => (await state(page) as any).bursts).toBe(0);
});

test('shows missed words on the board after the game', async ({ page }) => {
  await hook(page, 'letters', LETTERS);
  await drag(page, [2, 3, 8]);
  await hook(page, 'time', 50);
  await expect(page.getByRole('heading', { name: 'Best words you missed' })).toBeVisible();
  await expect(page.locator('#over-missed li').first()).toHaveText('house 16');
  await expect(page.locator('#over-found li')).toHaveText(['use 3']);
  await page.locator('#over-missed button').first().click();
  await expect(page.locator('#word')).toHaveText('HOUSE');
  expect((await state(page)).path).toEqual(HOUSE);
  await page.locator('#review-words button').nth(1).click();
  await expect(page.locator('#word')).not.toHaveText('HOUSE');
  await page.getByRole('button', { name: 'Back to results' }).click();
  await expect(page.getByRole('heading', { name: "Time's up!" })).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.locator('#review')).toBeHidden();
  await expect(page.locator('#word')).toHaveText('');
});

test('remembers the sound switch', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#sound-box').uncheck();
  expect((await state(page) as any).sound).toBe(false);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#sound-box')).not.toBeChecked();
});

const WORDS = [[2, 3], [5, 6], [6, 7], [2, 3, 8], HOUSE]; // with TILES below: us, ti, in, use, house
const TILES = 'h o u s r t i n e a l d g qu i t s o m p a e r w'.split(' ');

test('a word target ends as a win, and keeps the fastest time', async ({ page }) => {
  await page.getByRole('radio', { name: 'Word target' }).click();
  await page.getByRole('radio', { name: /Beginner/ }).click();
  await expect(page.locator('#mode-best')).toHaveText('No record yet');
  await expect(page.locator('#count')).toHaveText('0 / 5 words');
  await hook(page, 'letters', TILES);
  await hook(page, 'time', 100_000);
  for (const w of WORDS.slice(0, 4)) await drag(page, w);
  await expect(page.locator('#count')).toHaveText('4 / 5 words');
  await drag(page, WORDS[4]!);
  await expect(page.getByRole('heading', { name: 'Target reached!' })).toBeVisible();
  await expect(page.locator('#over-big')).toHaveText(/^1:2[0-3]$/);
  await expect(page.locator('#new-best')).toBeVisible();
  await page.getByRole('button', { name: 'Change game' }).click();
  await expect(page.locator('#mode-best')).toHaveText(/^Fastest: 1:2[0-3]$/);
  await page.getByRole('radio', { name: /Hard/ }).click();
  await expect(page.locator('#mode-best')).toHaveText('No record yet');
});

test('a missed target says how close it was', async ({ page }) => {
  await page.getByRole('radio', { name: 'Points target' }).click();
  await page.getByRole('radio', { name: /Expert/ }).click();
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await expect(page.locator('#tally')).toHaveText('16 / 275 pts · 1 word');
  await hook(page, 'time', 20);
  await expect(page.getByRole('heading', { name: "Time's up!" })).toBeVisible();
  await expect(page.locator('#over-unit')).toHaveText('of 275 points');
  await expect(page.locator('#new-best')).toBeHidden();
  await expect(page.locator('#over-best')).toHaveText('–');
});

test('most words keeps a record of words, and the choice is remembered', async ({ page }) => {
  await page.getByRole('radio', { name: 'Most words' }).click();
  await page.getByRole('radio', { name: /Small/ }).click();
  expect((await state(page) as any).letters).toBe(19);
  await page.getByRole('radio', { name: /Large/ }).click();
  expect((await state(page) as any).letters).toBe(37);
  await hook(page, 'letters', LETTERS);
  await drag(page, HOUSE);
  await expect(page.locator('#best')).toHaveText('1');
  await hook(page, 'time', 20);
  await expect(page.locator('#over-unit')).toHaveText('word');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Most words' })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Large/ })).toBeChecked();
  await expect(page.locator('#mode-best')).toHaveText('Best: 1 word');
});

test('closing the app mid-game loses nothing', async ({ page }) => {
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await hook(page, 'time', 60_000);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  const s = await state(page);
  expect(s).toMatchObject({ status: 'paused', score: 16, found: ['house'], hidden: true });
  expect(s.left).toBeGreaterThan(55_000);
  expect(s.left).toBeLessThanOrEqual(60_000);
  await page.getByRole('button', { name: 'Carry on' }).click();
  await drag(page, HOUSE);
  await expect(page.locator('#word')).toHaveText('HOUSE: already found');
});

test('a broken save starts afresh with a notice, keeping records', async ({ page }) => {
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await page.evaluate(() => {
    // Stop the page saving over it on the way out.
    const set = Storage.prototype.setItem;
    set.call(localStorage, 'wordbusters.game.v1', '{oops');
    Storage.prototype.setItem = () => {};
  });
  await page.reload();
  await expect(page.locator('#toast')).toContainText("couldn't be loaded");
  await expect(page.locator('#mode-best')).toHaveText('Best: 16');
});

test('finishing a game early asks first, then shows the results', async ({ page }) => {
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'How to play' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.locator('#end-btn').click();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  expect((await state(page)).status).toBe('playing');
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: 'Finish and see the words' }).click();
  await expect(page.getByRole('heading', { name: 'Game ended' })).toBeVisible();
  await expect(page.locator('#gain-xp')).toHaveText('+16 XP');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('quitting a timed game goes to the menu, and still counts', async ({ page }) => {
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await page.getByRole('button', { name: 'Quit game' }).click();
  expect((await state(page)).status).toBe('paused');
  await page.getByRole('button', { name: 'Quit to menu' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(page.locator('#toast')).toHaveText('+16 XP · New badge: First Bust');
  await expect(page.locator('#level-xp')).toHaveText('16 XP');
  await page.reload();
  await expect(page.locator('#mode-best')).toHaveText('Best: 16');
});

test('quitting during the 3-2-1 goes to the menu', async ({ page }) => {
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.waitForTimeout(2500);
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  expect((await state(page)).status).toBe('ready');
});

test('Relax has no clock, waits for you, and finishes with every word', async ({ page }) => {
  await page.getByRole('radio', { name: 'Relax' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  expect((await state(page)).status).toBe('playing'); // no 3-2-1
  await expect(page.locator('#clock')).toHaveText('Relax');
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: 'Quit to menu' }).click();
  await expect(page.locator('#mode-best')).toHaveText('Your game is waiting: 1 word so far.');
  await page.getByRole('radio', { name: 'Most points' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await page.reload();
  await page.getByRole('radio', { name: 'Relax' }).click();
  await page.getByRole('button', { name: 'Carry on' }).click();
  expect(await state(page)).toMatchObject({ status: 'playing', found: ['house'], hidden: false });
  await page.reload(); // closing the app mid-game
  await expect(page.locator('#paused-text')).toContainText('no clock');
  await page.locator('#resume-btn').click();
  const { everyday } = await state(page);
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('button', { name: 'Quit to menu' })).toBeHidden();
  await page.getByRole('button', { name: 'Finish and see the words' }).click();
  await expect(page.getByRole('heading', { name: 'Game finished' })).toBeVisible();
  expect(everyday).toBeGreaterThan(12);
  await expect(page.locator('#over-missed li')).toHaveCount(everyday - 1);
  await expect(page.locator('#over-best')).toHaveText(`1 of ${everyday}`);
  await page.getByRole('button', { name: 'Play again' }).click();
  expect(await state(page)).toMatchObject({ status: 'playing', found: [] });
});

test('the daily is the same board, once a day, and can be left and shared', async ({ page }) => {
  await page.getByRole('radio', { name: /Large/ }).click();
  await page.getByRole('radio', { name: 'Daily' }).click();
  await expect(page.locator('#size-field')).toBeHidden();
  const { tiles } = await state(page) as any;
  expect(tiles).toHaveLength(24);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start' })).toBeEnabled();
  expect((await state(page) as any).tiles).toEqual(tiles);
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await hook(page, 'time', 60_000);
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: 'Quit to menu' }).click();
  await page.getByRole('button', { name: 'Carry on' }).click();
  const s = await state(page);
  expect(s).toMatchObject({ status: 'playing', found: ['house'] });
  expect(s.left).toBeLessThanOrEqual(60_000);
  await hook(page, 'time', 20);
  await expect(page.getByRole('heading', { name: "Time's up!" })).toBeVisible();
  await expect(page.locator('#gain-xp')).toHaveText('+116 XP');
  await expect(page.locator('#gain-badges li')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Play again' })).toBeHidden();
  await page.evaluate(() => { (navigator as any).share = async (d: unknown) => { (window as any).shared = d; }; });
  await page.getByRole('button', { name: 'Share' }).click();
  expect((await page.evaluate(() => (window as any).shared)).text).toMatch(/^Word Busters daily, \d+ \w+ \d{4}: 16 points from 1 word\. Longest: 5 letters\.$/);
  await page.getByRole('button', { name: 'Change game' }).click();
  await page.getByRole('button', { name: "See today's result" }).click();
  await expect(page.getByRole('heading', { name: "Today's daily" })).toBeVisible();
  await expect(page.locator('#gain')).toBeHidden();
  await page.getByRole('button', { name: 'Change game' }).click();
  await expect(page.locator('#level-xp')).toHaveText('116 XP'); // looking again earns nothing
  await page.getByRole('radio', { name: 'Most points' }).click();
  await expect(page.getByRole('radio', { name: /Large/ })).toBeChecked();
});

test('an unfinished daily from another day is closed, and a new one is ready', async ({ page }) => {
  await page.getByRole('radio', { name: 'Daily' }).click();
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: 'Quit to menu' }).click();
  await page.evaluate(() => {
    const k = 'wordbusters.parked.v1.daily';
    localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)!), day: '2026-01-05' }));
  });
  await page.reload();
  await expect(page.locator('#toast')).toHaveText('The daily for 5 Jan has closed. Its points still count.');
  await expect(page.getByRole('button', { name: 'Start' })).toBeEnabled();
  await page.reload();
  await expect(page.locator('#level-xp')).toHaveText('16 XP');
});

test('shows a new level, and the badges', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('wordbusters.history.v1',
    JSON.stringify([{ mode: 'points', level: 1, size: 'medium', at: 1, score: 190, words: 28, longest: 7, won: false }])));
  await page.reload();
  await expect(page.locator('#level-name')).toHaveText('Level 1 · Letter Spotter');
  await hook(page, 'letters', TILES);
  await drag(page, HOUSE);
  await hook(page, 'time', 20);
  await expect(page.locator('#gain-level')).toHaveText('Level 2: Word Finder!');
  await page.getByRole('button', { name: 'Change game' }).click();
  await page.locator('#level-btn').click();
  await expect(page.locator('#rank')).toHaveText('Level 2 · Word Finder');
  await expect(page.locator('#badge-count')).toHaveText('Badges: 3 of 18');
  await expect(page.locator('.badges .got b')).toHaveText(['Lucky Seven', 'First Bust', 'Quarter Century']);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('About fits, links to the source code and shows the version', async ({ page }) => {
  await hook(page, 'letters', TILES);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.locator('#paused .settings-btn').click();
  // No colour name spills out of its box, and the row stays inside the card.
  expect(await page.locator('#themes, #themes button').evaluateAll((els) => els.every((e) => e.scrollWidth <= e.clientWidth))).toBe(true);
  await page.getByRole('button', { name: 'About Word Busters' }).click();
  const link = page.getByRole('link', { name: 'Source code on GitHub' });
  await expect(link).toHaveAttribute('href', 'https://github.com/smagreen/game-word-busters');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(page.locator('#version')).toHaveText(/^Version ([0-9a-f]{7,}|dev) · built \d+ \w{3} \d{4}$/);
  expect(await page.locator('#about .card').evaluate((c) => c.scrollHeight <= c.clientHeight)).toBe(true);
  await page.getByRole('button', { name: 'Back' , exact: true }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible(); // back where it started
});

test('remembers the colours', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Night' }).click();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#181a2e');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(page.getByRole('radio', { name: 'Night' , includeHidden: true })).toHaveAttribute('aria-checked', 'true');
});

test('the header fits, in timed and Relax games', async ({ page }) => {
  for (const mode of ['Most points', 'Relax']) {
    await page.getByRole('radio', { name: mode }).click();
    await hook(page, 'letters', TILES);
    const boxes = await Promise.all(['#quit-btn', '#pause-btn', '#clock', mode === 'Relax' ? '#finish-btn' : '#best-chip'].map((s) => page.locator(s).boundingBox()));
    boxes.forEach((b, i) => expect(b!.x).toBeGreaterThanOrEqual(i ? boxes[i - 1]!.x + boxes[i - 1]!.width : 0));
    expect(boxes[3]!.x + boxes[3]!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.getByRole('button', { name: 'Quit game' }).click();
    await page.getByRole('button', { name: 'Quit to menu' }).click();
  }
});

test('can be added to the home screen', async ({ page, request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m).toMatchObject({ name: 'Word Busters', display: 'standalone' });
  for (const src of ['/icon-180.png', ...m.icons.map((i: { src: string }) => i.src)]) {
    expect((await request.get(src)).headers()['content-type']).toBe('image/png');
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icon-180.png');
});

test('the whole menu fits, with How to play in reach', async ({ page }) => {
  await page.getByRole('radio', { name: 'Word target' }).click(); // the tallest it gets
  const [howto, start] = await Promise.all([page.locator('#start .howto-btn').boundingBox(), page.locator('#start-btn').boundingBox()]);
  expect(howto!.y + howto!.height).toBeLessThanOrEqual(start!.y);
});
