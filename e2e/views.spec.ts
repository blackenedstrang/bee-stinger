import type { Browser, Page } from '@playwright/test';
import { expect, openGame, robotPlays, state, test } from './fixtures';
import { playWithThumbs } from './thumbs';

const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/shots/${name}.jpg`, type: 'jpeg', quality: 80, scale: 'css' });
const save = (view?: string) => ({ v: 2, finished: 3, honey: 40, ...(view ? { settings: { view } } : {}) });
/* eslint-disable @typescript-eslint/no-explicit-any */
const view = (page: Page) => page.evaluate(() => (window as any).__bee.stage.view as string);
const saved = (page: Page) => page.evaluate(() => (window as any).__bee.store.data.settings.view as string);
const start = async (page: Page, n = 1) => { await page.evaluate((k) => (window as any).__bee.start(k), n); await expect.poll(async () => (await state(page))?.time ?? 0, { timeout: 20_000 }).toBeGreaterThan(0.3); };

for (const v of ['behind', 'side'] as const) {
  test(`level 1 with two thumbs, view ${v}`, async ({ page }) => {
    test.setTimeout(560_000);
    await openGame(page, save(v));
    await start(page);
    const r = await playWithThumbs(page, 450_000, v === 'side');
    console.log(`level 1, ${v}, with thumbs`, JSON.stringify(r));
    expect(r.won).toBe(true);
    expect(await view(page)).toBe(v);
  });
}

test('the robot finishes level 1 in each view, and the drawing load stays small', async ({ page }) => {
  test.setTimeout(300_000);
  await openGame(page, save());
  for (const v of ['eyes', 'behind', 'side']) {
    await page.evaluate((k) => { const b = (window as any).__bee; b.store.data.settings.view = k; b.stage.show(k); }, v);
    let calls = 0, triangles = 0;
    await robotPlays(page, 1, 6, async () => { const i = await page.evaluate(() => (window as any).__bee.info()); calls = Math.max(calls, i.calls); triangles = Math.max(triangles, i.triangles); });
    console.log(`level 1, ${v}: ${calls} draw calls, ${triangles} triangles`);
    expect(calls).toBeLessThanOrEqual(85);
    expect(triangles).toBeLessThanOrEqual(220_000);
    await page.evaluate(() => (window as any).__bee.robot(false));
  }
});

test('the camera button changes the view, in the beehive and in a level, and the view stays after a restart', async ({ page }) => {
  await openGame(page, save());
  await page.getByTestId('play').tap();
  if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').tap();
  const button = page.getByTestId('btn-view'), box = (await button.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(60);
  await button.tap();
  await expect.poll(() => view(page)).toBe('behind');
  await page.waitForTimeout(700);
  await shot(page, 'view-hive-behind');
  await button.tap();
  await expect.poll(() => view(page)).toBe('side');
  await start(page);
  await page.waitForTimeout(700);
  await shot(page, 'view-side');
  // The buttons of a PC have no place on an iPad.
  await page.getByTestId('btn-pause').tap();
  await expect(page.getByTestId('resume')).toBeVisible();
  await expect(page.getByTestId('pc-keys')).toHaveCount(0);
  await page.getByTestId('quit').tap();
  await page.getByTestId('levels').tap();
  await page.getByTestId('settings').tap();
  await expect(page.getByTestId('view-side')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'view-settings');
  await page.getByTestId('view-behind').tap();
  await expect(page.getByTestId('view-side')).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.getByTestId('play')).toBeVisible({ timeout: 40_000 });
  expect([await saved(page), await view(page)]).toEqual(['behind', 'behind']);
});

test('the aim mark stands where the enemy is, in each view', async ({ page }) => {
  await openGame(page, save());
  await start(page);
  for (const v of ['eyes', 'behind', 'side']) {
    const off = await page.evaluate(async (k) => {
      const b = (window as any).__bee, w = b.world();
      b.stage.show(k); w.foes.length = 0; w.bee.z = -20; w.bee.x = w.slice(-20).cx; w.bee.y = w.ground(w.bee.x, -20); w.bee.yaw = 0; w.bee.pitch = 0;
      const f = w.addFoe('bear', { x: w.bee.x + 0.6, y: w.bee.y, z: -29 }, 1);
      f.state = 'sleep';
      await new Promise((r) => setTimeout(r, 900));
      const t = w.aim(), mark = document.querySelector('.aim')!.getBoundingClientRect(), cam = b.stage.camera;
      const p = cam.position.clone().set(t.at.x, t.at.y, t.at.z).project(cam);
      return Math.hypot((p.x / 2 + 0.5) * innerWidth - mark.x - mark.width / 2, (0.5 - p.y / 2) * innerHeight - mark.y - mark.height / 2);
    }, v);
    expect(off, v).toBeLessThan(12);
  }
});

/** A PC: no touch, and a wide window. */
async function pc(browser: Browser, baseURL: string, refuse = false): Promise<Page> {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  if (refuse) await page.addInitScript(() => { (Element.prototype as any).requestPointerLock = () => Promise.reject(new Error('refused')); });
  await openGame(page, save());
  await start(page);
  await page.evaluate(() => { const b = (window as any).__bee, w = b.world(); w.foes.length = 0; w.bee.safe = 1e9; });
  return page;
}
const bee = (page: Page) => page.evaluate(() => { const b = (window as any).__bee.world().bee; return { yaw: b.yaw as number, pitch: b.pitch as number, stung: b.stung as number, honey: b.honey as number }; });
const locked = (page: Page) => page.evaluate(() => !!document.pointerLockElement);

test('the mouse of a PC: catch, turn, sting, honey, wheel, V, and Esc', async ({ browser, baseURL }) => {
  const page = await pc(browser, baseURL!);
  await page.mouse.move(700, 300);
  await page.mouse.click(700, 300);
  await expect.poll(() => locked(page)).toBe(true);
  // The click that catches the mouse does not sting.
  await page.waitForTimeout(200);
  expect((await bee(page)).stung).toBeGreaterThan(1);
  const a = await bee(page);
  await page.mouse.move(820, 260, { steps: 6 });
  await expect.poll(async () => (await bee(page)).yaw).toBeLessThan(a.yaw - 0.1);
  expect((await bee(page)).pitch).toBeGreaterThan(a.pitch + 0.03);
  await page.mouse.down();
  await expect.poll(async () => (await bee(page)).stung).toBeLessThan(0.6);
  await page.mouse.up();
  await page.mouse.down({ button: 'right' });
  await expect.poll(async () => (await bee(page)).honey).toBeLessThan(a.honey);
  await page.mouse.up({ button: 'right' });
  await page.mouse.wheel(0, 100);
  await expect.poll(() => view(page)).toBe('behind');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'e2e/shots/view-pc.jpg', type: 'jpeg', quality: 80 });
  for (let k = 0; k < 6; k++) await page.mouse.wheel(0, -200);
  await expect.poll(() => view(page)).toBe('eyes');
  await page.keyboard.press('v'); await page.keyboard.press('v');
  await expect.poll(() => view(page)).toBe('side');
  expect(await saved(page)).toBe('side');
  // A page cannot press the real Esc key of the browser, so the browser frees the mouse in the way that Esc does.
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.getByTestId('resume')).toBeVisible();
  await expect.poll(() => locked(page)).toBe(false);
  await expect(page.getByTestId('pc-keys')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(page.getByTestId('resume')).toBeVisible();
  await page.screenshot({ path: 'e2e/shots/view-pc-pause.jpg', type: 'jpeg', quality: 80 });
  await page.context().close();
});

test('the right mouse button: a short click throws honey, and a held one opens the wheel', async ({ browser, baseURL }) => {
  const page = await pc(browser, baseURL!);
  await page.evaluate(() => { const b = (window as any).__bee, w = b.world(), x = w.slice(-72).cx; Object.assign(w.bee, { x, z: -72, y: w.ground(x, -72), yaw: 0, pitch: 0, vx: 0, vz: 0, honey: 100 }); });
  await page.mouse.move(640, 300);
  await page.mouse.click(640, 300);
  await expect.poll(() => locked(page)).toBe(true);
  await page.mouse.click(640, 300, { button: 'right', delay: 60 });
  await expect.poll(async () => (await bee(page)).honey).toBeLessThan(99);
  await page.evaluate(() => { (window as any).__bee.world().bee.honey = 100; });
  const ghost = () => page.evaluate(() => (window as any).__bee.world().ghost?.kind ?? null), shapes = () => page.evaluate(() => (window as any).__bee.world().shapes.map((s: any) => s.kind).join());
  const wheel = page.getByTestId('shape-wall');
  await page.mouse.down({ button: 'right' });
  await expect(wheel).toBeVisible();
  const before = await bee(page);
  await page.mouse.move(430, 320, { steps: 8 });
  await expect.poll(ghost).toBe('wall');
  await page.mouse.move(470, 90, { steps: 8 });
  await expect.poll(ghost).toBe('step');
  // The view stands still, and the wheel of the mouse does not move the camera.
  await page.mouse.wheel(0, 300);
  expect(await bee(page)).toMatchObject({ yaw: before.yaw, pitch: before.pitch });
  expect(await view(page)).toBe('eyes');
  await page.screenshot({ path: 'e2e/shots/view-pc-wheel.jpg', type: 'jpeg', quality: 80 });
  await page.mouse.up({ button: 'right' });
  await expect.poll(shapes).toBe('step');
  await expect(wheel).toBeHidden();
  await page.mouse.down({ button: 'right' });
  await expect(wheel).toBeVisible();
  await page.keyboard.press('3');
  await expect.poll(ghost).toBe('bear');
  await page.mouse.up({ button: 'right' });
  await expect.poll(shapes).toBe('step,bear');
  // The browser takes the mouse away while the wheel is open: nothing is made.
  await page.mouse.down({ button: 'right' });
  await expect(wheel).toBeVisible();
  await page.keyboard.press('1');
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.getByTestId('resume')).toBeVisible();
  await page.mouse.up({ button: 'right' });
  expect(await shapes()).toBe('step,bear');
  await page.context().close();
});

test('while the player types a name, the letter V and a click do nothing else', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  await openGame(page, save(), null);
  await page.getByTestId('play').click();
  if (await page.getByTestId('mode-normal').isVisible()) await page.getByTestId('mode-normal').click();
  await page.getByTestId('name-field').click();
  await page.keyboard.type('Viva');
  await page.mouse.click(60, 700);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('name-field')).toHaveValue('Viva');
  expect([await view(page), await locked(page)]).toEqual(['eyes', false]);
  await ctx.close();
});

test('without a caught mouse, a click stings and a drag turns the view', async ({ browser, baseURL }) => {
  const page = await pc(browser, baseURL!, true);
  await page.mouse.click(700, 300);
  await expect.poll(async () => (await bee(page)).stung).toBeLessThan(0.6);
  expect(await locked(page)).toBe(false);
  const a = await bee(page);
  await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(800, 300, { steps: 6 }); await page.mouse.up();
  await expect.poll(async () => (await bee(page)).yaw).toBeLessThan(a.yaw - 0.1);
  await page.context().close();
});
