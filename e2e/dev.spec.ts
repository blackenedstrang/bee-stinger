import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { playLevel } from './robot';

/** For work on single levels: LEVELS=1,2 SPEED=3 npx playwright test dev. LEVELS=endless SEED=1 LAP=0 plays one lap of the endless mode. */
const list = (process.env.LEVELS ?? '').split(',').filter(Boolean).map((k) => (k === 'endless' ? 0 : Number(k)));
const seed = Number(process.env.SEED ?? 1), lap = Number(process.env.LAP ?? 0);
const speed = Number(process.env.SPEED ?? 3);
test.skip(list.length === 0, 'only for development');
for (const n of list) test(n ? `level ${n}` : `endless lap ${lap} seed ${seed}`, async ({ page }) => {
  test.setTimeout(900_000);
  mkdirSync('e2e/shots', { recursive: true });
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.stack ?? String(e)));
  await page.goto('/?test');
  await page.getByTestId('play').waitFor({ timeout: 40_000 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate((k) => { (window as any).__bee.store.data.finished = 8; (window as any).__bee.store.data.honey = 40; if (k.n) (window as any).__bee.start(k.n); else (window as any).__bee.endless(k.lap, k.seed); }, { n, lap, seed });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (!n) console.log('pieces', await page.evaluate(() => (window as any).__bee.level().map.spans.map((s: any) => s.chunk.id).filter((id: string) => !id.startsWith('gate')).join(' ')));
  await page.waitForTimeout(500);
  let shot = 0, at = 0;
  try {
    const r = await playLevel(page, { speed, log: true, limitMs: Number(process.env.LIMIT ?? 420) * 1000, onTick: async (s) => { if (s.now > at) { at = s.now + Number(process.env.EVERY ?? 9000); await page.screenshot({ path: `e2e/shots/l${n}-${String(shot++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 70, scale: 'css' }); } } });
    console.log(`level ${n}`, JSON.stringify(r));
    // The end of a lap starts the next one.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (!n) await page.waitForFunction((k) => { const s = (window as any).__bee.state(); return s && !s.ended && s.n === 0 && s.now < 5000 && (window as any).__bee.level().run.endless.lap === k; }, lap + 1, { timeout: 15_000 });
  } finally {
    await page.screenshot({ path: `e2e/shots/l${n}-end.jpg`, type: 'jpeg', quality: 70, scale: 'css' });
    if (errors.length) console.log('ERRORS', errors.slice(0, 5).join('\n'));
  }
});
