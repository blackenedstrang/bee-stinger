import type { Page } from '@playwright/test';
import { expect, openGame, state, test } from './fixtures';

const save = (finished: number, more: Record<string, unknown> = {}) => ({ v: 2, finished, honey: 60, ...more });
/* eslint-disable @typescript-eslint/no-explicit-any */
const toHive = async (page: Page) => { await page.getByTestId('play').tap(); await expect(page.getByTestId('levels')).toBeVisible({ timeout: 20_000 }); };
/** Starts a level with no enemies near, and puts the bee on the way at z. */
async function calmLevel(page: Page, n: number, z: number): Promise<void> {
  await page.evaluate((k) => (window as any).__bee.start(k), n);
  await expect.poll(async () => (await state(page))?.time ?? 0, { timeout: 30_000 }).toBeGreaterThan(0.2);
  await page.evaluate((at) => { const w = (window as any).__bee.world(), x = w.slice(at).cx; w.foes.length = 0; Object.assign(w.bee, { x, z: at, y: w.ground(x, at), vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, honey: 60 }); }, z);
}
async function thumb(page: Page, id: string) {
  const cdp = await page.context().newCDPSession(page), b = (await page.getByTestId(id).boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy, id: 1 }] });
  return { down: () => send('touchStart'), move: (dx: number, dy: number) => send('touchMove', dx, dy), up: () => send('touchEnd') };
}
const world = <T>(page: Page, get: string): Promise<T> => page.evaluate((code) => new Function('w', `return ${code}`)((window as any).__bee.world()), get) as Promise<T>;

test('the Build button opens the shapes, a tap on a picture builds it, and a tap beside them closes them', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await calmLevel(page, 1, -72);
  await page.getByTestId('btn-build').tap();
  await expect(page.getByTestId('shape-wall')).toBeVisible();
  // It stays open without a finger, so the player has time to look at the pictures.
  await page.waitForTimeout(700);
  await expect(page.getByTestId('shape-wall')).toBeVisible();
  // The pictures let the touch through to the layer below, so the test taps the place.
  const wall = (await page.getByTestId('shape-wall').boundingBox())!;
  await page.touchscreen.tap(wall.x + wall.width / 2, wall.y + wall.height / 2);
  await expect.poll(() => world(page, 'w.shapes.map((s) => s.kind).join()')).toBe('wall');
  await expect(page.getByTestId('shape-wall')).toBeHidden();
  expect(await world(page, 'w.shots.length')).toBe(0);
  await page.evaluate(() => { (window as any).__bee.world().bee.honey = 60; });
  await page.getByTestId('btn-build').tap();
  await expect(page.getByTestId('shape-wall')).toBeVisible();
  await page.touchscreen.tap(560, 250);
  await expect(page.getByTestId('shape-wall')).toBeHidden();
  expect(await world(page, 'w.shapes.length')).toBe(1);
});

test('a long press on Honey opens the wheel, and the bee makes a wall', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await calmLevel(page, 1, -72);
  const t = await thumb(page, 'btn-honey');
  await t.down();
  await expect(page.getByTestId('shape-wall')).toBeVisible();
  // The game goes on, but slowly.
  const before = (await state(page)).time, clock = Date.now();
  await page.waitForTimeout(600);
  const part = ((await state(page)).time - before) / ((Date.now() - clock) / 1000);
  expect(part).toBeLessThan(0.45);
  await t.move(-110, 15);
  await expect.poll(() => world(page, 'w.ghost && w.ghost.kind')).toBe('wall');
  expect(await world(page, 'w.ghost.ok')).toBe(true);
  await t.up();
  await expect(page.getByTestId('shape-wall')).toBeHidden();
  await expect.poll(() => world(page, 'w.shapes.map((s) => s.kind).join()')).toBe('wall');
  expect(await world(page, 'w.shots.length')).toBe(0);
  // Letting go in the middle makes nothing, and throws no honey.
  await page.evaluate(() => { (window as any).__bee.world().bee.honey = 60; });
  await t.down();
  await expect(page.getByTestId('shape-wall')).toBeVisible();
  await page.waitForTimeout(300);
  await t.up();
  await expect(page.getByTestId('shape-wall')).toBeHidden();
  await page.waitForTimeout(200);
  expect(await world(page, 'w.shapes.length')).toBe(1);
  expect(await world(page, 'Math.round(w.bee.honey)')).toBeGreaterThanOrEqual(60);
});

test('a short tap on Honey still throws honey', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await calmLevel(page, 1, -72);
  await page.evaluate(() => { const w = (window as any).__bee.world(); (window as any).thrown = 0; const push = w.shots.push.bind(w.shots); w.shots.push = (...s: any[]) => { (window as any).thrown += s.filter((q) => q.kind === 'honey').length; return push(...s); }; });
  await page.getByTestId('btn-honey').tap();
  await expect.poll(() => world(page, 'Math.round(w.bee.honey)')).toBeLessThan(60);
  await expect(page.getByTestId('shape-wall')).toBeHidden();
  expect(await world(page, 'w.shapes.length')).toBe(0);
});

test('a quick tap throws honey at once after the lift, also while another finger stings', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await calmLevel(page, 1, -72);
  await page.evaluate(() => {
    const g = window as any, w = g.__bee.world(); g.lifted = 0; g.waits = [];
    document.addEventListener('pointerup', () => { g.lifted = performance.now(); }, true);
    // The rules play this sound in the moment in which the honey flies.
    const sfx = w.sfx.bind(w); w.sfx = (name: string, at?: object) => { if (name === 'blob' && !at) g.waits.push(performance.now() - g.lifted); sfx(name, at); };
  });
  const cdp = await page.context().newCDPSession(page), mid = async (id: string, n: number) => { const b = (await page.getByTestId(id).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, id: n }; };
  const honey = await mid('btn-honey', 1), sting = await mid('btn-sting', 2), send = (type: string, ...touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
  const waits = () => page.evaluate(() => (window as any).waits as number[]);
  for (let i = 1; i <= 3; i++) {
    await send('touchStart', honey); await page.waitForTimeout(60); await send('touchEnd');
    await expect.poll(async () => (await waits()).length).toBe(i);
    await page.waitForTimeout(700);
  }
  console.log('honey after the lift, ms:', (await waits()).map(Math.round).join(', '));
  expect(Math.min(...await waits())).toBeLessThan(100);
  // The thumb holds Honey with an open wheel, and a second finger stings.
  await page.evaluate(() => { (window as any).__bee.world().bee.stung = 9; });
  await send('touchStart', honey);
  await expect(page.getByTestId('shape-wall')).toBeVisible();
  await send('touchStart', honey, sting);
  await expect.poll(() => world(page, 'w.bee.stung')).toBeLessThan(1);
  await send('touchMove', { ...honey, x: honey.x - 110, y: honey.y + 15 }, sting);
  await expect.poll(() => world(page, 'w.ghost && w.ghost.kind')).toBe('wall');
  await send('touchEnd');
  await expect.poll(() => world(page, 'w.shapes.length')).toBe(1);
  // One finger stays on Sting, and the other one throws honey.  "touchEnd" lifts the finger that it names.
  await page.evaluate(() => { (window as any).__bee.world().bee.honey = 60; });
  const n = (await waits()).length;
  await send('touchStart', sting); await send('touchStart', sting, honey); await page.waitForTimeout(60); await send('touchEnd', honey);
  await expect.poll(async () => (await waits()).length).toBe(n + 1);
  await expect(page.getByTestId('btn-sting')).toHaveClass(/pressed/);
  await send('touchEnd');
});

test('the wheel, the mirror, and the statue work in all three views', async ({ page }) => {
  test.setTimeout(240_000);
  await openGame(page, save(3, { hats: [1, 2], hat: 2 }));
  await toHive(page);
  const spot = (kind: string) => page.evaluate((k) => { const v = (window as any).__bee.hive(), s = v.spots.find((q: any) => q.kind === k), l = Math.hypot(s.x, s.z); Object.assign(v.bee, { x: s.x * (1 - 3.6 / l), z: s.z * (1 - 3.6 / l), vx: 0, vz: 0 }); }, kind);
  for (const v of ['behind', 'side', 'eyes']) {
    await page.getByTestId('btn-view').tap();
    await expect.poll(() => page.evaluate(() => (window as any).__bee.stage.view)).toBe(v);
    for (const [kind, id] of [['mirror', 'hat-1'], ['statue', 'color-2']] as const) {
      await spot(kind);
      await page.getByTestId('btn-grab').tap();
      await page.getByTestId(id).tap();
      await page.getByTestId('corner-back').tap();
      await expect(page.getByTestId('levels')).toBeVisible();
    }
  }
  await calmLevel(page, 1, -72);
  for (const v of ['behind', 'side', 'eyes']) {
    await page.getByTestId('btn-view').tap();
    await expect.poll(() => page.evaluate(() => (window as any).__bee.stage.view)).toBe(v);
    await page.evaluate(() => { const w = (window as any).__bee.world(); w.bee.honey = 60; w.shapes.length = 0; });
    const t = await thumb(page, 'btn-honey'), camera = (await page.getByTestId('btn-view').boundingBox())!;
    await t.down();
    await expect(page.getByTestId('shape-wall')).toBeVisible();
    for (const k of ['wall', 'step', 'bear']) expect((await page.getByTestId(`shape-${k}`).boundingBox())!.y).toBeGreaterThan(camera.y + camera.height);
    await t.move(-110, 15);
    await expect.poll(() => world(page, 'w.ghost && w.ghost.kind')).toBe('wall');
    await t.up();
    await expect.poll(() => world(page, 'w.shapes.length')).toBe(1);
    // It stands where the bee looks.
    expect(await world<number>(page, '-(w.shapes[0].x - w.bee.x) * Math.sin(w.bee.yaw) - (w.shapes[0].z - w.bee.z) * Math.cos(w.bee.yaw)'), v).toBeGreaterThan(2);
    // The light at the edge of the screen belongs to the eyes.
    await page.evaluate(() => { (window as any).__bee.world().gear.shield = true; });
    await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector('.aura.shield')!).opacity))).toBe(v === 'eyes' ? 1 : 0);
  }
});

test('the keys K and 1, 2, 3 make shapes too', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await calmLevel(page, 1, -72);
  await page.keyboard.down('KeyK');
  await page.keyboard.press('Digit3');
  await expect.poll(() => world(page, 'w.ghost && w.ghost.kind')).toBe('bear');
  await page.keyboard.up('KeyK');
  await expect.poll(() => world(page, 'w.shapes.map((s) => s.kind).join()')).toBe('bear');
});

test('the bee finds a key and a chest, and wears the hat after a restart', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  await calmLevel(page, 2, -20);
  await page.evaluate(() => { const w = (window as any).__bee.world(), k = w.items.find((i: any) => i.kind === 'key'); Object.assign(w.bee, { x: k.x, y: k.y, z: k.z }); });
  await expect(page.getByTestId('power-key')).toBeVisible();
  await page.evaluate(() => { const w = (window as any).__bee.world(), c = w.chest; Object.assign(w.bee, { x: c.x, y: c.y, z: c.z + 1 }); });
  await expect.poll(() => page.evaluate(() => (window as any).__bee.store.data.hats.join()), { timeout: 10_000 }).toBe('2');
  await expect(page.getByTestId('power-key')).toBeHidden();
  // This test skips the network, so a normal restart must read it from the device.
  await page.reload();
  await toHive(page);
  await page.getByTestId('levels').tap();
  await page.getByTestId('hats').tap();
  await expect(page.getByTestId('hat-2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('hat-3')).toBeDisabled();
  await page.getByTestId('hat-0').tap();
  await expect.poll(() => page.evaluate(() => (window as any).__bee.store.data.hat)).toBe(0);
  await page.getByTestId('hat-2').tap();
  await page.getByTestId('corner-back').tap();
  await expect(page.getByTestId('level-1')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__bee.store.data.hat)).toBe(2);
});

test('the player builds a honey statue, and it is still there after a restart', async ({ page }) => {
  await openGame(page, save(3));
  await toHive(page);
  const near = (kind: string) => page.evaluate((k) => { const v = (window as any).__bee.hive(), s = v.spots.find((q: any) => q.kind === k), l = Math.hypot(s.x, s.z); Object.assign(v.bee, { x: s.x * (1 - 3.4 / l), z: s.z * (1 - 3.4 / l), vx: 0, vz: 0 }); }, kind);
  const count = () => page.evaluate(() => (window as any).__bee.corners.statue.blocks.length);
  await near('statue');
  await page.getByTestId('btn-grab').tap();
  const room = page.getByTestId('room');
  await page.getByTestId('color-3').tap();
  const mid = (await room.boundingBox())!, x = mid.width / 2, y = mid.height * 0.62;
  await room.tap({ position: { x, y } });
  await expect.poll(count).toBe(1);
  await room.tap({ position: { x: x + 90, y } });
  await expect.poll(count).toBe(2);
  // A finger that slides turns the statue and puts nothing.
  const cdp = await page.context().newCDPSession(page), at = (dx: number) => [{ x: x + dx, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i * 20) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await count()).toBe(2);
  await page.reload();
  await toHive(page);
  expect(await count()).toBe(2);
  await near('statue');
  await page.getByTestId('btn-grab').tap();
  await page.getByTestId('statue-clear').tap();
  await page.getByTestId('clear-no').tap();
  expect(await count()).toBe(2);
  await page.getByTestId('statue-clear').tap();
  await page.getByTestId('clear-yes').tap();
  await expect.poll(count).toBe(0);
  await page.getByTestId('corner-back').tap();
  await expect(page.getByTestId('levels')).toBeVisible();
});
