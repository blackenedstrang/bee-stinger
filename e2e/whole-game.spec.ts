import { mkdirSync } from 'node:fs';
import { expect, openGame, test } from './fixtures';
import { playLevel } from './robot';

/**
 * The robot plays the whole story with touches, from the title to the ending.
 * It takes about 20 minutes, so it has its own command: `npm run e2e:whole`.
 */
test('the whole story: nine levels, four bosses, and the ending', async ({ page }) => {
  test.setTimeout(60 * 60_000);
  mkdirSync('e2e/shots', { recursive: true });
  await openGame(page);
  await page.getByTestId('play').tap();
  await page.getByTestId('mode-normal').tap();
  await page.getByTestId('map-level-1').tap();
  const skipStory = async () => {
    const story = page.getByTestId('story');
    await story.waitFor({ timeout: 20_000 });
    for (let i = 0; i < 12 && (await story.isVisible()); i++) { await story.tap({ timeout: 3000 }).catch(() => undefined); await page.waitForTimeout(700); }
  };
  await skipStory();
  for (let n = 1; n <= 9; n++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect.poll(() => page.evaluate(() => (window as any).__bee.state()?.n), { timeout: 20_000 }).toBe(n);
    await page.waitForTimeout(500);
    let shot = 0, at = 5000, fight = false;
    const r = await playLevel(page, {
      speed: 2, limitMs: 900_000, log: true,
      onTick: async (s) => {
        if (s.now < at && s.fighting === fight) return;
        at = s.now + 25_000;
        if (s.fighting && !fight) at = s.now + 4000;
        fight = s.fighting;
        await page.screenshot({ path: `e2e/shots/whole-${n}-${String(shot++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 75, scale: 'css' });
      },
    });
    console.log(`level ${n}: ${Math.round(r.gameMs / 1000)} s, ${r.deaths} restarts, ${r.flowers} flowers, ${r.hearts} hearts`);
    if (n >= 8) await skipStory();
    if (n < 9) await page.getByTestId('done-next').tap({ timeout: 20_000 });
  }
  await page.getByTestId('done-map').waitFor({ timeout: 20_000 });
  await page.screenshot({ path: 'e2e/shots/whole-end.jpg', type: 'jpeg', quality: 80, scale: 'css' });
  await page.getByTestId('done-map').tap();
  await page.getByTestId('map-endless').tap();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await expect.poll(() => page.evaluate(() => (window as any).__bee.state()?.n), { timeout: 20_000 }).toBe(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e2e/shots/whole-endless.jpg', type: 'jpeg', quality: 80, scale: 'css' });
});
