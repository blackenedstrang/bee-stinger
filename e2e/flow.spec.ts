import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { expect, openGame, state, test, typeName } from './fixtures';
import { playWithThumbs } from './thumbs';

mkdirSync('e2e/shots', { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/shots/${name}.jpg`, type: 'jpeg', quality: 80, scale: 'css' });
const save = (finished: number, more: Record<string, unknown> = {}) => ({ v: 2, finished, honey: 40, ...more });
const toHive = async (page: Page) => { await page.getByTestId('play').tap(); if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').tap(); };

test('a new player: title, name, story, beehive, level 1 with two thumbs, home, and the game remembers it', async ({ page }) => {
  test.setTimeout(300_000);
  await openGame(page);
  await shot(page, 'page-title');
  await page.getByTestId('play').tap();
  await typeName(page, 'Jake Bee');
  await page.getByTestId('mode-normal').tap();
  for (let i = 0; i < 2; i++) { await expect(page.getByTestId('story')).toBeVisible(); await page.waitForTimeout(600); await page.getByTestId('story').tap({ timeout: 5000 }); }
  await expect(page.getByTestId('levels')).toBeVisible();
  await shot(page, 'hive-new');
  // The first door is right in front of the bee, so the stick alone brings it there.
  const box = (await page.getByTestId('stick').boundingBox())!, cdp = await page.context().newCDPSession(page);
  const at = (y: number) => [{ x: box.x + 160, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(640) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(560) });
  await expect.poll(async () => (await state(page))?.n, { timeout: 20_000 }).toBe(1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const r = await playWithThumbs(page, 200_000);
  console.log('level 1 with thumbs', JSON.stringify(r));
  expect(r.won).toBe(true);
  await expect(page.getByTestId('done-map')).toBeVisible({ timeout: 15_000 });
  await shot(page, 'page-done');
  await page.getByTestId('done-map').tap();
  await expect(page.getByTestId('levels')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Hello, Jake Bee!')).toBeVisible({ timeout: 40_000 });
  await page.getByTestId('play').tap();
  await page.getByTestId('levels').tap();
  await expect(page.getByTestId('level-2')).toBeEnabled();
  await expect(page.getByTestId('level-3')).toBeDisabled();
  // The game counted what happened in this level.
  await page.getByTestId('best-bees').tap();
  await page.getByTestId('my-stats').tap();
  await expect(page.getByTestId('stat-won')).toHaveText('1');
  await expect(page.getByTestId('stat-bosses')).toHaveText('1');
  expect(Number(await page.getByTestId('stat-bears').innerText())).toBeGreaterThan(0);
  await expect(page.getByTestId('stat-time')).toHaveText(/ (s|min)$/);
});

test('pause, go on, start again, and fly home', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await page.getByTestId('levels').tap();
  await shot(page, 'page-levels');
  await page.getByTestId('level-2').tap();
  await expect.poll(async () => (await state(page))?.n).toBe(2);
  await page.getByTestId('btn-pause').tap();
  const t = (await state(page)).time;
  await page.waitForTimeout(400);
  expect((await state(page)).time).toBe(t);
  await page.getByTestId('resume').tap();
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(t + 0.5);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('restart').tap();
  await expect.poll(async () => (await state(page)).time).toBeLessThan(t + 0.5);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('quit').tap();
  await expect(page.getByTestId('levels')).toBeVisible();
  expect(await state(page)).toBe(null);
});

test('settings stay after a restart, and all levels open with the switch', async ({ page }) => {
  await openGame(page, save(0));
  await toHive(page);
  for (let i = 0; i < 2; i++) if (await page.getByTestId('story').isVisible()) { await page.waitForTimeout(500); await page.getByTestId('story').tap(); }
  await page.getByTestId('levels').tap();
  await expect(page.getByTestId('level-9')).toBeDisabled();
  await page.getByTestId('settings').tap();
  await page.getByTestId('look-fast').tap();
  await page.getByTestId('open-all').tap();
  await shot(page, 'page-settings');
  await page.getByTestId('back').tap();
  await expect(page.getByTestId('level-9')).toBeEnabled();
  await page.reload();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await expect.poll(() => page.evaluate(() => (window as any).__bee?.store.data.settings.look), { timeout: 30_000 }).toBe(1.5);
});

test('a hidden page pauses the game, and an upright iPad asks to turn it', async ({ page }) => {
  await openGame(page, save(3));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => (window as any).__bee.start(1));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByTestId('resume')).toBeVisible();
  expect((await state(page)).paused).toBe(true);
  await page.setViewportSize({ width: 834, height: 1112 });
  await expect(page.getByTestId('rotate')).toBeVisible();
});

test('after the first visit the game starts and plays without a network', async ({ page, context }) => {
  await openGame(page, save(3));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
  await toHive(page);
  await page.getByTestId('levels').tap();
  await page.getByTestId('level-3').tap();
  await expect.poll(async () => (await state(page))?.time ?? 0, { timeout: 15_000 }).toBeGreaterThan(1);
  await context.setOffline(false);
});

test('the version page opens the older games, and they lead back', async ({ page, context }) => {
  test.setTimeout(150_000);
  await openGame(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  for (const [version, back] of [['1.1', 'versions'], ['1.0', '']] as const) {
    await page.getByTestId('versions').tap();
    await expect(page.getByTestId('version-v2.0')).toBeVisible();
    await shot(page, 'page-versions');
    await page.getByTestId(`version-v${version}`).tap();
    await page.waitForURL(new RegExp(`/v${version}/$`));
    await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
    await page.waitForFunction((v) => navigator.serviceWorker.controller?.scriptURL.includes(`/v${v}/`), version, { timeout: 40_000 });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
    if (back) { await page.getByTestId('versions').tap(); await page.getByTestId('version-newest').tap(); } else await page.locator('#newest').tap();
    await expect(page.getByText('You are the bee!')).toBeVisible({ timeout: 40_000 });
    await context.setOffline(false);
  }
  expect((await page.evaluate(() => caches.keys())).length).toBe(3);
});
