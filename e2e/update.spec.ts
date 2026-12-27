import { readFileSync, writeFileSync } from 'node:fs';

import { expect, openGame, state, test } from './fixtures';

/** A new version on the server: only the service worker file changes. */
const FILE = 'dist/sw.js';
const original = readFileSync(FILE, 'utf8');
const publish = (n: number) => writeFileSync(FILE, original.replace("const CACHE = 'bee-stinger@new-", `const CACHE = 'bee-stinger@new-${n}-`));
test.afterEach(() => writeFileSync(FILE, original));

/* eslint-disable @typescript-eslint/no-explicit-any */

test('a new version loads by itself, but not in the middle of a level', async ({ page }) => {
  await openGame(page, { v: 2, finished: 3, honey: 40 });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true);
  const mark = () => page.evaluate(() => { (window as any).__old = true; });
  const isOld = () => page.evaluate(() => (window as any).__old === true).catch(() => true);
  const back = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });

  // On the title page the game loads again at once.
  await mark();
  publish(1);
  await back();
  await expect.poll(isOld, { timeout: 20_000 }).toBe(false);

  // In a level it waits until the player is back in the hive.
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('play').tap();
  if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').tap();
  await page.getByTestId('levels').tap();
  await page.getByTestId('level-1').tap();
  await expect.poll(async () => (await state(page))?.n, { timeout: 15_000 }).toBe(1);
  await mark();
  publish(2);
  await back();
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).join()), { timeout: 20_000 }).toMatch(/^bee-stinger@new-2-/);
  await page.waitForTimeout(1000);
  expect(await isOld()).toBe(true);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('quit').tap();
  await expect.poll(isOld, { timeout: 20_000 }).toBe(false);
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 20_000 });
});
