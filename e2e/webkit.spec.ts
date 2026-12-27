import { expect, openGame, state, test, typeName } from './fixtures';

/** The Safari engine: the game starts, draws the hive and a level, and reacts to a touch. */
test('starts and plays in the Safari engine', async ({ page }) => {
  test.setTimeout(150_000);
  await openGame(page, { v: 2, finished: 2, honey: 40 }, null);
  await page.getByTestId('play').tap();
  await typeName(page, 'Jake Was Bee');
  if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').tap();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e2e/shots/webkit-hive.jpg', type: 'jpeg', quality: 80 });
  // The online part also works in this engine.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await expect.poll(() => page.evaluate(() => (window as any).__bee.online.code), { timeout: 15_000 }).toMatch(/^BEE-/);
  await page.getByTestId('levels').tap();
  await page.getByTestId('level-1').tap();
  await expect.poll(async () => (await state(page))?.n, { timeout: 20_000 }).toBe(1);
  const y = (await state(page)).y as number, b = (await page.getByTestId('btn-up').boundingBox())!;
  const finger = { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, bubbles: true };
  await page.getByTestId('btn-up').dispatchEvent('pointerdown', finger);
  await expect.poll(async () => (await state(page)).y, { timeout: 20_000 }).toBeGreaterThan(y + 2);
  await page.getByTestId('btn-up').dispatchEvent('pointerup', finger);
  await page.screenshot({ path: 'e2e/shots/webkit-level1.jpg', type: 'jpeg', quality: 80 });
  // A long press opens the wheel of honey shapes, and the hats have their page.
  const pot = (await page.getByTestId('btn-honey').boundingBox())!, thumb = { ...finger, pointerId: 6, clientX: pot.x + pot.width / 2, clientY: pot.y + pot.height / 2 };
  await page.getByTestId('btn-honey').dispatchEvent('pointerdown', thumb);
  await expect(page.getByTestId('shape-wall')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('btn-honey').dispatchEvent('pointermove', { ...thumb, clientX: thumb.clientX - 110 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/webkit-wheel.jpg', type: 'jpeg', quality: 80 });
  await page.getByTestId('btn-honey').dispatchEvent('pointerup', thumb);
  await page.getByTestId('btn-pause').tap();
  await page.getByTestId('quit').tap();
  await page.getByTestId('levels').tap();
  await page.getByTestId('hats').tap();
  await expect(page.getByTestId('hat-0')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'e2e/shots/webkit-hats.jpg', type: 'jpeg', quality: 80 });
});
