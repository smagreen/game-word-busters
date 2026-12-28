// Checks the live site: headers, then a real start in three browsers. Run: node scripts/check-live.mjs
import { chromium, devices, firefox, webkit } from '@playwright/test';

const SITE = 'https://wordbusters.aws-playground.net';
let failed = false;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); failed ||= !ok; };

const home = await fetch(SITE);
const html = await home.text();
check('home page', home.status === 200 && home.headers.get('cache-control') === 'no-cache', `${home.status} ${home.headers.get('cache-control')}`);
const http = await fetch(SITE.replace('https', 'http'), { redirect: 'manual' });
check('http redirects to https', http.status === 301 && http.headers.get('location')?.startsWith('https://'));
const licence = await fetch(`${SITE}/dictionary-licence.txt`);
check('dictionary licence', licence.status === 200 && (await licence.text()).includes('Kevin Atkinson'));
const js = await (await fetch(SITE + html.match(/\/assets\/[^"]+\.js/)[0])).text();
check('no test hook', !js.includes('__wordbusters'));
const words = await fetch(SITE + js.match(/\/assets\/words-[^"'`]+\.txt/)[0]);
check('word list', words.status === 200 && /immutable/.test(words.headers.get('cache-control')), `sent as ${words.headers.get('content-encoding')}`);

await Promise.all([['chromium', chromium, {}], ['firefox', firefox, {}], ['iphone', webkit, devices['iPhone 15']]].map(async ([name, type, opts]) => {
  const browser = await type.launch();
  try {
    const page = await (await browser.newContext(opts)).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(SITE);
    await page.getByRole('button', { name: 'Start' }).click({ timeout: 15000 });
    await page.waitForTimeout(4000); // the 3-2-1, then a second or so of play
    const clock = await page.locator('#clock').textContent();
    check(name, errors.length === 0 && /^2:5\d$/.test(clock), `clock ${clock} ${errors.join('; ')}`);
  } finally { await browser.close(); }
}));
process.exit(failed ? 1 : 0);
