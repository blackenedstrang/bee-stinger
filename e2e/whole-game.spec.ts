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
  await page.getByTestId('done-home').tap({ timeout: 15_000 });
  await expect(page.getByTestId('levels')).toBeVisible();
  expect(await state(page)).toBe(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => (window as any).__bee.store.data.finished)).toBe(n);
});

test('the open world: all lands of a trip fit the iPad, and the record stays', async ({ page }) => {
  test.setTimeout(200_000);
  await openGame(page, { v: 2, finished: 10, honey: 40 });
  /* eslint-disable @typescript-eslint/no-explicit-any */
  await page.evaluate(() => (window as any).__bee.wild(0));
  for (let land = 0; land < 6; land++) {
    await expect.poll(() => page.evaluate(() => { const w = (window as any).__bee.world(); return w.time > 0.1 ? w.def.wild.land : -1; }), { timeout: 40_000 }).toBe(land);
    let calls = 0, triangles = 0;
    for (let k = 0; k < 12; k++) {
      await page.evaluate((i) => { const w = (window as any).__bee.world(), b = w.bee; b.safe = 9; b.x = ((i % 3) - 1) * 40; b.z = -25 - i * 21; b.yaw = i * 1.3; b.y = w.ground(b.x, b.z) + (i % 4) * 4; }, k);
      await page.waitForTimeout(200);
      const i = await page.evaluate(() => { const r = (window as any).__bee.info(); return [r.calls as number, r.triangles as number]; });
      calls = Math.max(calls, i[0]!); triangles = Math.max(triangles, i[1]!);
    }
    console.log('land', land, 'draw calls', calls, 'triangles', triangles);
    expect(calls).toBeLessThanOrEqual(150); expect(triangles).toBeLessThanOrEqual(200_000);
    await page.evaluate(() => { const w = (window as any).__bee.world(), g = w.gates[0], b = w.bee; w.score += 10; b.x = g.x; b.z = g.z + 2; b.y = w.ground(b.x, b.z); });
  }
  await expect.poll(() => page.evaluate(() => (window as any).__bee.world().def.wild.land), { timeout: 40_000 }).toBe(6);
  expect(await page.evaluate(() => (window as any).__bee.store.data.endlessBest)).toBeGreaterThanOrEqual(60);
});
