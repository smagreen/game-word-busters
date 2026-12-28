import { expect, test, type Page } from '@playwright/test';

const hook = <T>(page: Page, fn: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([f, a]) => ((window as any).__wordbusters[f as string])(...(a as unknown[])), [fn, args] as const);
const state = (page: Page) => hook<{
  status: string; score: number; found: string[]; path: number[]; word: string; clock: string;
  best: number; left: number; hidden: boolean; everyday: number;
}>(page, 'state');

// Row by row: 4, 5, 6, 7, 6, 5, 4 cells. Top row spells H O U S, with E under the S.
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
  const s = await state(page);
  expect(s).toMatchObject({ status: 'playing', hidden: false });
  expect(s.everyday).toBeGreaterThanOrEqual(110);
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
  await expect(page.locator('#over-score')).toHaveText('16');
  await expect(page.locator('#new-best')).toBeVisible();
  await expect(page.locator('#over-longest')).toHaveText('house');
  await page.getByRole('button', { name: 'Play again' }).click();
  expect(await state(page)).toMatchObject({ status: 'playing', score: 0, found: [] });
  await page.reload();
  await expect(page.locator('#best')).toHaveText('16');
});

test('the board fits, with letters big enough for a finger', async ({ page }) => {
  const w = (await hook<number>(page, 'side')) * Math.sqrt(3);
  expect(w).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
