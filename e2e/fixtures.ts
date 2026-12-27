import { test as base, expect, type Page } from '@playwright/test';

/** Every test fails if the page logs an error or asks another site for something. */
export const test = base.extend<{ clean: { errors: string[]; foreign: string[]; apiMayFail: boolean } }>({
  clean: [async ({ page, context, baseURL }, use) => {
    const own = new URL(baseURL!).origin;
    const errors: string[] = [], foreign: string[] = [];
    // The browser itself writes an error for each failed call. Only a test that switches the API off permits this.
    const clean = { errors, foreign, apiMayFail: false };
    page.on('console', (m) => { if (m.type() === 'error' && !(clean.apiMayFail && m.location().url.includes('/api/'))) errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    context.on('request', (r) => { const u = new URL(r.url()); if (/^(https?|wss?):$/.test(u.protocol) && u.origin !== own) foreign.push(r.url()); });
    await use(clean);
    expect(errors, 'console errors').toEqual([]);
    expect(foreign, 'requests to other sites').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** With a save, the player also has a name already. `name` null is a player of version 2.0, who has none. */
export async function openGame(page: Page, save?: Record<string, unknown>, name: string | null = 'Test Bee'): Promise<void> {
  if (save) {
    await page.addInitScript(([s, n]) => {
      if (sessionStorage.getItem('seeded')) return;
      localStorage.setItem('bee-stinger-save-v2', JSON.stringify(s));
      if (n) localStorage.setItem('bee-stinger-online-v1', JSON.stringify({ name: n }));
      sessionStorage.setItem('seeded', '1');
    }, [save, name] as const);
  }
  await page.goto('/?test');
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
}

/** Types a name with the keyboard, as a new player does after "Play". */
export async function typeName(page: Page, name: string): Promise<void> {
  await page.getByTestId('name-field').tap();
  await page.keyboard.type(name);
  await page.getByTestId('name-ok').tap();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const state = (page: Page) => page.evaluate(() => (window as any).__bee.state() as any);
/** Starts a level with the robot as the player and waits until it is won. `times` is the speed of the game. */
export async function robotPlays(page: Page, n: number, times: number, watch?: (s: { zone: number; phase: string; time: number }) => Promise<void>): Promise<{ deaths: number; time: number }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(([k, t]) => { const b = (window as any).__bee; if (k! >= 0) b.start(k); b.robot(true, t); }, [n, times]);
  for (let last = null; ;) {
    const s = await state(page);
    if (!s || s.phase === 'done') return last ?? { deaths: 0, time: 0 };
    last = s;
    if (s.time > 600) throw new Error(`level ${n} takes too long: ${JSON.stringify(s)}`);
    await watch?.(s);
    await page.waitForTimeout(150);
  }
}
