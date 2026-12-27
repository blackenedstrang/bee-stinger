import { expect, openGame, test } from './fixtures';

/** The Safari engine: the game starts, draws a level, and reacts to a touch. */
test('starts and plays in the Safari engine', async ({ page }) => {
  test.setTimeout(150_000);
  await openGame(page);
  await page.getByTestId('play').tap();
  await page.getByTestId('mode-normal').tap();
  await page.getByTestId('map-level-1').tap();
  await page.getByTestId('story').tap();
  await page.waitForTimeout(700);
  await page.getByTestId('story').tap();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bee = () => page.evaluate(() => (window as any).__bee.state()?.bee as { x: number; y: number } | undefined);
  await expect.poll(async () => !!(await bee()), { timeout: 20_000 }).toBe(true);
  const y = (await bee())!.y;
  await page.getByTestId('btn-up').dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: 1011, clientY: 715 });
  await expect.poll(async () => (await bee())!.y, { timeout: 10_000 }).toBeLessThan(y - 60);
  await page.getByTestId('btn-up').dispatchEvent('pointerup', { pointerId: 5, pointerType: 'touch' });
  await page.screenshot({ path: 'e2e/shots/webkit-level1.jpg', type: 'jpeg', quality: 80 });
});
