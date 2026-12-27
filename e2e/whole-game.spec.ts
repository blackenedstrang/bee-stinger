import { mkdirSync } from 'node:fs';
import { expect, openGame, robotPlays, state, test } from './fixtures';

/** The robot plays each level in the real page. PICTURES=1 also takes a picture in each zone and in the fight. */
for (let n = 1; n <= 10; n++) test(`level ${n} from the start to the way home`, async ({ page }) => {
  test.setTimeout(200_000);
  mkdirSync('e2e/shots', { recursive: true });
  await openGame(page, { v: 2, finished: n - 1, honey: 40 });
  let zone = -1, fight = 0, most = 0, triangles = 0;
  const shot = (name: string) => page.screenshot({ path: `e2e/shots/w${String(n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 78, scale: 'css' });
  const r = await robotPlays(page, n, process.env.PICTURES ? 0.8 : 2.5, async (s) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const info = await page.evaluate(() => { const i = (window as any).__bee.info(); return { calls: i.calls as number, triangles: i.triangles as number }; });
    most = Math.max(most, info.calls); triangles = Math.max(triangles, info.triangles);
    if (!process.env.PICTURES) return;
    if (s.zone !== zone) { zone = s.zone; await page.waitForTimeout(700); await shot(`zone${zone}`); }
    if (s.phase === 'fight' && fight < 5 && s.time > 0) { fight++; await page.waitForTimeout(1300); await shot(`fight${fight}`); }
  });
  console.log(`level ${n}`, JSON.stringify(r), 'draw calls', most, 'triangles', triangles);
  expect(r.deaths).toBeLessThan(5);
  if (n === 10) {
    const story = page.getByTestId('story');
    await expect(story).toBeVisible({ timeout: 10_000 });
    // The pages also turn by themselves, so on a slow computer the story can end before the last tap.
    for (let i = 0; i < 3 && await story.isVisible(); i++) { await page.waitForTimeout(500); await story.tap({ timeout: 2000 }).catch(() => {}); }
  }
  await page.getByTestId('done-map').tap({ timeout: 15_000 });
  await expect(page.getByTestId('levels')).toBeVisible();
  expect(await state(page)).toBe(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => (window as any).__bee.store.data.finished)).toBe(n);
});

test('endless: after a round the next world starts, and the record stays', async ({ page }) => {
  test.setTimeout(200_000);
  await openGame(page, { v: 2, finished: 10, honey: 40 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => { const b = (window as any).__bee; b.endless(4, 0); b.robot(true, 2.5); });
  const theme = () => page.evaluate(() => (window as any).__bee.world()?.theme as string); // eslint-disable-line @typescript-eslint/no-explicit-any
  const first = await theme();
  await expect.poll(theme, { timeout: 120_000 }).not.toBe(first);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => (window as any).__bee.store.data.endlessBest)).toBeGreaterThan(20);
});
