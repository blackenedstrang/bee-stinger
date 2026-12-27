import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { expect, openGame, test } from './fixtures';
import { playLevel } from './robot';

mkdirSync('e2e/shots', { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/shots/${name}.jpg`, type: 'jpeg', quality: 80, scale: 'css' });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const state = (page: Page) => page.evaluate(() => (window as any).__bee.state() as any);
const save = (finished: number, more: Record<string, unknown> = {}) => ({ finished, honey: 40, ...more });

test('a new player: title, difficulty, story, level 1, map, and the game remembers it', async ({ page }) => {
  test.setTimeout(240_000);
  await openGame(page);
  await shot(page, 'page-title');
  await page.getByTestId('play').tap();
  await expect(page.getByTestId('mode-normal')).toBeVisible();
  await shot(page, 'page-mode');
  await page.getByTestId('mode-normal').tap();
  await expect(page.getByTestId('map-level-1')).toBeVisible();
  await shot(page, 'page-map-new');
  await page.getByTestId('map-level-1').tap();
  await expect(page.getByTestId('story')).toBeVisible();
  await page.waitForTimeout(700);
  await shot(page, 'page-story1');
  await page.getByTestId('story').tap();
  await page.waitForTimeout(700);
  await shot(page, 'page-story2');
  await page.getByTestId('story').tap();
  await expect(page.getByTestId('stick')).toBeVisible();
  await page.waitForTimeout(500);
  const result = await playLevel(page, { speed: 1.5 });
  expect(result.deaths).toBeLessThan(6);
  await expect(page.getByTestId('done-next')).toBeVisible({ timeout: 15_000 });
  await shot(page, 'page-done');
  await page.getByTestId('done-map').tap();
  await expect(page.getByTestId('map-level-2')).toBeVisible();
  await page.reload();
  await page.getByTestId('play').tap({ timeout: 40_000 });
  await shot(page, 'page-map-level2');
  await page.getByTestId('map-level-2').tap();
  await expect.poll(async () => (await state(page))?.n, { timeout: 15_000 }).toBe(2);
});

test('pause, go on, start again, and back to the map', async ({ page }) => {
  await openGame(page, save(3));
  await page.getByTestId('play').tap();
  await page.getByTestId('map-level-3').tap();
  await expect(page.getByTestId('btn-pause')).toBeVisible();
  await page.waitForTimeout(600);
  await page.getByTestId('btn-pause').tap();
  await expect(page.getByTestId('resume')).toBeVisible();
  await shot(page, 'page-pause');
  const t = (await state(page)).now;
  await page.waitForTimeout(500);
  expect((await state(page)).now).toBe(t);
  await page.getByTestId('resume').tap();
  await expect.poll(async () => (await state(page)).now).toBeGreaterThan(t + 200);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('restart').tap();
  await expect.poll(async () => (await state(page))?.now ?? 1e9).toBeLessThan(4000);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('quit').tap();
  await expect(page.getByTestId('map-level-3')).toBeVisible();
});

test('settings stay after a restart, and the open-all switch opens every level', async ({ page }) => {
  await openGame(page, save(0));
  await page.getByTestId('play').tap();
  if (await page.getByTestId('mode-hard').isVisible()) await page.getByTestId('mode-hard').tap();
  await page.getByTestId('settings').tap();
  await shot(page, 'page-settings');
  await page.getByTestId('set-blood').tap();
  await page.getByTestId('set-music').tap();
  await page.getByTestId('open-all').tap();
  await page.getByTestId('back').tap();
  await shot(page, 'page-map-all');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bee-stinger-save-v1')!));
  expect(saved).toMatchObject({ openAll: true, settings: { blood: false, music: false, sound: true } });
  await page.getByTestId('map-level-9').tap();
  await expect.poll(async () => (await state(page))?.n, { timeout: 15_000 }).toBe(9);
});

test('two thumbs work at the same time, and a hidden page pauses the game', async ({ page }) => {
  await openGame(page, save(8));
  await page.getByTestId('play').tap();
  await page.getByTestId('map-level-3').tap();
  await expect(page.getByTestId('stick')).toBeVisible();
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const mid = async (id: string) => { const b = (await page.getByTestId(id).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const s = await mid('stick'), up = await mid('btn-up'), sting = await mid('btn-sting');
  const before = (await state(page)).bee;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...s, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s.x + 60, y: s.y, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s.x + 60, y: s.y, id: 1 }, { ...up, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: s.x + 60, y: s.y, id: 1 }, { ...up, id: 2 }, { ...sting, id: 3 }] });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => { const c = (window as any).__bee.controls; return [c.x > 0.5, c.up, c.sting]; })).toEqual([true, true, true]);
  await page.waitForTimeout(400);
  const after = (await state(page)).bee;
  expect(after.x).toBeGreaterThan(before.x + 40);
  expect(after.y).toBeLessThan(before.y - 20);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByTestId('resume')).toBeVisible();
});

test('an upright iPad shows the page that asks to turn it', async ({ page }) => {
  await openGame(page);
  await page.setViewportSize({ width: 834, height: 1112 });
  await expect(page.getByTestId('rotate')).toBeVisible();
  await shot(page, 'page-rotate');
});

test('after the first visit the game starts and plays without a network', async ({ page, context }) => {
  await openGame(page);
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
  await page.getByTestId('play').tap();
  if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').tap();
  await page.getByTestId('map-level-1').tap();
  await page.getByTestId('story').tap();
  await page.waitForTimeout(500);
  await page.getByTestId('story').tap();
  await expect.poll(async () => (await state(page))?.n, { timeout: 15_000 }).toBe(1);
  // The pictures of the icon come from the store too.
  expect(await page.evaluate(async () => (await fetch('./icons/icon-192.png')).status)).toBe(200);
  await context.setOffline(false);
});

test('after an endless round the next one starts, and leaving keeps the record', async ({ page }) => {
  await openGame(page, save(9));
  await page.getByTestId('play').tap();
  await page.getByTestId('map-endless').tap();
  await expect.poll(async () => (await state(page))?.n, { timeout: 15_000 }).toBe(0);
  // Seven beaten enemies and a won round, without the long way.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => { const l = (window as any).__bee.level(); l.score = 7; l.win(); });
  await expect(page.getByText('Round 2')).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await state(page))?.now ?? 0).toBeGreaterThan(300);
  const t = (await state(page)).now;
  await expect.poll(async () => (await state(page)).now, { timeout: 10_000 }).toBeGreaterThan(t + 500);
  expect((await state(page)).score).toBe(7);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('quit').tap();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => (window as any).__bee.store.data.endlessBest)).toBe(7);
});

test('the version page opens the old game, which works without a network and leads back', async ({ page, context }) => {
  await openGame(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.getByTestId('versions').tap();
  await expect(page.getByTestId('version-v1.1')).toBeVisible();
  await shot(page, 'page-versions');
  await page.getByTestId('version-v1.0').tap();
  await page.waitForURL(/\/v1\.0\/$/);
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.includes('/v1.0/'), null, { timeout: 40_000 });
  await shot(page, 'page-old-version');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
  await page.locator('#newest').tap();
  await expect(page.getByTestId('versions')).toBeVisible({ timeout: 40_000 });
  expect((await page.evaluate(() => caches.keys())).length).toBe(2);
  await context.setOffline(false);
});
