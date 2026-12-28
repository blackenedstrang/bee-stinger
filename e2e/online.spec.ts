import type { Page } from '@playwright/test';
import { IPAD_AIR_3 } from '../playwright.config';
import { expect, openGame, state, test, typeName } from './fixtures';

/* eslint-disable @typescript-eslint/no-explicit-any */

const save = (finished: number, more: Record<string, unknown> = {}) => ({ v: 2, finished, honey: 40, ...more });
/** From the title page, or from the page after the name, to the hive. */
const toHive = async (page: Page) => {
  if (await page.getByTestId('play').isVisible()) await page.getByTestId('play').tap();
  if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').tap();
  for (let i = 0; i < 2; i++) if (await page.getByTestId('story').isVisible()) { await page.waitForTimeout(600); await page.getByTestId('story').tap(); }
};
const toLevels = async (page: Page) => { await toHive(page); await page.getByTestId('levels').tap(); };
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/shots/${name}.jpg`, type: 'jpeg', quality: 80, scale: 'css' });
const finished = (page: Page) => page.evaluate(() => (window as any).__bee.store.data.finished as number);
/** Wins the running level at once. */
const win = async (page: Page, n: number) => {
  await page.evaluate((k) => (window as any).__bee.start(k), n);
  await expect.poll(async () => (await state(page))?.time ?? 0, { timeout: 20_000 }).toBeGreaterThan(0.2);
  await page.evaluate(() => (window as any).__bee.world().news.push({ type: 'won' }));
  await page.getByTestId('done-home').tap({ timeout: 15_000 });
  await expect(page.getByTestId('levels')).toBeVisible();
};

test('a new player types a name, and it stands on the title page and in the list of the best bees', async ({ page }) => {
  test.setTimeout(120_000);
  // A player of version 2.0 has a save and no name yet. The game asks for it one time.
  await openGame(page, save(10), null);
  await page.getByTestId('play').tap();
  const field = page.getByTestId('name-field'), ok = page.getByTestId('name-ok'), hint = page.getByText('Do not use your real name.');
  await expect(hint).toBeVisible();
  await expect(ok).toBeDisabled();
  // The keyboard of the iPad covers the lower half: everything that the player needs stands above it.
  for (const id of ['name-field', 'name-dice', 'name-ok', 'have-code']) { const b = (await page.getByTestId(id).boundingBox())!; expect(b.y + b.height, id).toBeLessThan(345); expect(b.height, id).toBeGreaterThanOrEqual(60); }
  expect(await field.evaluate((e: HTMLInputElement) => [parseFloat(getComputedStyle(e).fontSize) >= 16, getComputedStyle(e).userSelect, e.autocomplete, e.autocapitalize, e.spellcheck, e.getAttribute('autocorrect')]))
    .toEqual([true, 'text', 'off', 'words', false, 'off']);
  await field.tap();
  await page.keyboard.type('5tupid');
  await expect(page.getByText('Please pick another name.')).toBeVisible();
  await expect(ok).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(field).toBeVisible();
  await field.fill('');
  // The dice fills in a name that is good.
  await page.getByTestId('name-dice').tap();
  expect(await field.inputValue()).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+$/);
  await expect(ok).toBeEnabled();
  await field.fill('');
  await field.tap();
  // Each of these letters is also a key of the game.
  await page.keyboard.type('Jade  PWas Keks');
  expect(await field.inputValue()).toBe('Jade  PWas Keks');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('levels')).toBeVisible();
  expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollTop, document.body.scrollTop])).toEqual([0, 0, 0, 0]);
  await expect.poll(() => page.evaluate(() => (window as any).__bee.online.code)).toMatch(/^BEE-/);
  await page.evaluate(() => (window as any).__bee.online.score('normal', 432, 1));
  await page.reload();
  await expect(page.getByText('Hello, Jade PWas Keks!')).toBeVisible({ timeout: 40_000 });
  await page.getByTestId('play').tap();
  await page.getByTestId('levels').tap();
  await page.getByTestId('best-bees').tap();
  await expect(page.getByTestId('best-me')).toContainText('Jade PWas Keks', { timeout: 15_000 });
});

test('after a change of the height, as with the open keyboard, a typed name still works', async ({ page }) => {
  await openGame(page);
  await page.getByTestId('play').tap();
  await page.setViewportSize({ width: 1112, height: 420 });
  await shot(page, 'name-420');
  await page.setViewportSize({ width: 1112, height: 834 });
  await typeName(page, 'Max');
  await expect(page.getByTestId('mode-normal')).toBeVisible();
});

test('a second iPad gets the progress with the code, and both share it', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await openGame(page, save(4));
  await toLevels(page);
  await page.getByTestId('settings').tap();
  await expect(page.getByTestId('my-code')).toHaveText(/^BEE(-[A-Z2-9]{4}){3}$/, { timeout: 10_000 });
  const code = await page.getByTestId('my-code').innerText();
  await shot(page, 'online-settings');

  const second = await (await browser.newContext({ ...IPAD_AIR_3, baseURL: new URL(page.url()).origin })).newPage();
  await openGame(second);
  // A new iPad asks for a name. The code brings the name and the progress instead.
  await second.getByTestId('play').tap();
  await second.getByTestId('have-code').tap();
  const signs = code.slice(4).replaceAll('-', '');
  // A wrong last sign first: the page says it in plain words.
  for (const s of signs.slice(0, 11) + (signs[11] === 'A' ? 'B' : 'A')) await second.getByTestId(`key-${s}`).tap();
  await second.getByTestId('code-use').tap();
  await expect(second.getByText('No bee has this code')).toBeVisible();
  await shot(second, 'online-code');
  await second.getByTestId('code-drop').tap();
  await second.getByTestId(`key-${signs[11]}`).tap();
  await second.getByTestId('code-use').tap();
  await expect(second.getByTestId('levels')).toBeVisible({ timeout: 10_000 });
  await second.getByTestId('levels').tap();
  await expect(second.getByTestId('level-5')).toBeEnabled();
  expect(await second.evaluate(() => (window as any).__bee.online.name)).toBe('Test Bee');

  // The second iPad finishes a level, and the first one has it after its next start.
  await second.getByTestId('hive').tap();
  await win(second, 5);
  await expect.poll(() => second.evaluate(() => (window as any).__bee.online.s.dirty)).toBe(false);
  await page.reload();
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
  await expect.poll(() => finished(page), { timeout: 10_000 }).toBe(5);
  // The first iPad won nothing itself, so this win comes from the second one.
  expect(await page.evaluate(() => { const b = (window as any).__bee; return [b.store.stats.won, b.online.stats.won]; })).toEqual([0, 1]);

  // Deleted online data does not come back from the other iPad, and the progress stays on both.
  await toLevels(page);
  await page.getByTestId('settings').tap();
  await page.getByTestId('online-delete').tap();
  await page.getByTestId('online-delete-yes').tap();
  await expect(page.getByText('Your online data is deleted.')).toBeVisible({ timeout: 10_000 });
  await second.reload();
  await expect.poll(() => second.evaluate(() => (window as any).__bee?.online.on), { timeout: 40_000 }).toBe(false);
  expect([await finished(page), await finished(second)]).toEqual([5, 5]);
  await second.context().close();
});

test('a score of the open world stands in the list of the best bees, and the player can change the name', async ({ page }) => {
  test.setTimeout(120_000);
  await openGame(page, save(10));
  await page.evaluate(() => (window as any).__bee.wild(0));
  await expect.poll(async () => (await state(page))?.time ?? 0, { timeout: 20_000 }).toBeGreaterThan(0.2);
  await page.evaluate(() => { (window as any).__bee.world().score = 540; });
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('quit').tap();
  await page.getByTestId('levels').tap();
  await page.getByTestId('best-bees').tap();
  const me = page.getByTestId('best-me');
  await expect(me).toContainText('540', { timeout: 15_000 });
  await expect(me).toContainText('You');
  await page.getByTestId('rename').tap();
  await expect(page.getByTestId('name-field')).toHaveValue('Test Bee');
  await page.getByTestId('name-dice').tap();
  const name = await page.getByTestId('name-field').inputValue();
  await shot(page, 'online-name');
  await page.getByTestId('name-ok').tap();
  await expect(page.getByTestId('best-me')).toContainText(name, { timeout: 15_000 });
  await shot(page, 'online-best');
  await page.getByTestId('mode-hard').tap();
  await expect(page.getByText('Play in the Open World')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('best-me')).toHaveCount(0);
  await page.getByTestId('my-stats').tap();
  await expect(page.getByTestId('stat-normal')).toHaveText('540');
  await expect(page.getByTestId('stat-hard')).toHaveText('–');
  await shot(page, 'online-stats');
  // All buttons of the page are large enough for a finger.
  for (const b of await page.locator('.pages button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(60);
  await page.getByTestId('board-back').tap();
  await expect(page.getByTestId('level-1')).toBeVisible();
});

test('a visitor sends nothing, and the store of the service worker never holds an answer of the API', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/')) calls.push(r.method()); });
  // This visitor has left the beehive before, but has no name yet.
  await openGame(page, save(0, { began: true }), null);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.getByTestId('play').tap();
  await expect(page.getByTestId('name-field')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(calls).toEqual([]);
  await typeName(page, 'Max');
  await expect.poll(() => calls).toEqual(['POST']);
  await toHive(page);
  await page.getByTestId('levels').tap();
  await page.getByTestId('best-bees').tap();
  await expect.poll(() => calls).toContain('GET');
  const stored = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat());
  expect(stored.length).toBeGreaterThan(5);
  expect(stored.filter((u) => u.includes('/api/'))).toEqual([]);
});

for (const [how, name] of [['error', 'answers with an error'], ['hangs', 'never answers']] as const) {
  test(`the game plays and saves while the API ${name}`, async ({ page, clean }) => {
    test.setTimeout(120_000);
    clean.apiMayFail = true;
    let calls = 0;
    await page.route('**/api/**', async (route) => { calls++; if (how === 'error') await route.fulfill({ status: 500, contentType: 'text/html', body: '<h1>Error 1101</h1>' }); });
    await openGame(page, save(1));
    await toLevels(page);
    await page.getByTestId('hive').tap();
    await win(page, 2);
    expect(calls).toBeGreaterThan(0);
    await page.getByTestId('levels').tap();
    await expect(page.getByTestId('level-3')).toBeEnabled();
    await page.getByTestId('best-bees').tap();
    await expect(page.getByText('The list is on the internet')).toBeVisible({ timeout: 20_000 });
    await shot(page, `online-away-${how}`);
    await page.getByTestId('board-back').tap();
    await page.getByTestId('settings').tap();
    await expect(page.getByText('You get a secret code here as soon as the internet is on.')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
    expect(await finished(page)).toBe(2);
    // The API is back: the progress goes out at the next start.
    await page.unroute('**/api/**');
    clean.apiMayFail = false;
    await page.reload();
    await expect.poll(() => page.evaluate(() => (window as any).__bee?.online.code), { timeout: 40_000 }).toMatch(/^BEE-/);
  });
}
