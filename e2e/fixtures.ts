import { test as base, expect, type Page } from '@playwright/test';

/** Every test fails if the page logs an error or asks another site for something. */
export const test = base.extend<{ clean: { errors: string[]; foreign: string[] } }>({
  clean: [async ({ page, context, baseURL }, use) => {
    const own = new URL(baseURL!).origin;
    const errors: string[] = [], foreign: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    context.on('request', (r) => { const u = new URL(r.url()); if (/^(https?|wss?):$/.test(u.protocol) && u.origin !== own) foreign.push(r.url()); });
    await use({ errors, foreign });
    expect(errors, 'console errors').toEqual([]);
    expect(foreign, 'requests to other sites').toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function openGame(page: Page, save?: Record<string, unknown>): Promise<void> {
  if (save) await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('bee-stinger-save-v1', JSON.stringify(s)); sessionStorage.setItem('seeded', '1'); } }, save);
  await page.goto('/?test');
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
}
