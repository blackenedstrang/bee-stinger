/** Plays with real touches: the left thumb holds the stick, the right thumb drags the view and taps the buttons. */
import type { CDPSession, Page } from '@playwright/test';
import { state } from './fixtures';
import { worldToPad } from '../src/view/steer';

interface Plan { x: number; z: number; lookX: number; lookY: number; up: boolean; sting: boolean; honey: boolean; grab: boolean }
type Point = { x: number; y: number; id: number };

/** `side`: the plan of the robot speaks about the bee, and the pad of the side view speaks about the screen. The right thumb only taps there. */
export async function playWithThumbs(page: Page, limitMs: number, side = false): Promise<{ won: boolean; ms: number; deaths: number }> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const middle = async (id: string) => { const b = await page.getByTestId(id).boundingBox(); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; };
  const stick = { x: 180, y: 640 }, start = { x: 780, y: 330 }, sting = (await middle('btn-sting'))!, up = (await middle('btn-up'))!;
  const down = new Map<number, Point>();
  const send = (type: 'touchStart' | 'touchMove') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down.values()] });
  const press = async (p: Point) => { const type = down.has(p.id) ? 'touchMove' : 'touchStart'; down.set(p.id, p); await send(type); };
  // "touchEnd" lifts the fingers that it names. The others stay down.
  const lift = async (id: number) => { const p = down.get(id); if (p && down.delete(id)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [p] }); };
  const began = Date.now();
  let before = began, deaths = 0, view = { ...start };
  const perPoint = (200 / 180) * Math.PI / 800;
  while (Date.now() - began < limitMs) {
    const s = await state(page);
    if (!s || s.phase === 'done') { for (const id of [...down.keys()]) await lift(id); return { won: true, ms: Date.now() - began, deaths }; }
    deaths = s.deaths;
    const now = Date.now(), dt = Math.min(0.15, (now - before) / 1000);
    before = now;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = await page.evaluate((t) => (window as any).__bee.plan(t) as Plan | null, dt);
    if (!p) continue;
    if (side) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const way = await page.evaluate(() => (window as any).__bee.stage.rig.wayYaw as number), yaw = s.yaw + p.lookX, c = Math.cos(yaw), n = Math.sin(yaw);
      const q = worldToPad({ x: c * p.x * 0.8 - n * p.z, z: -n * p.x * 0.8 - c * p.z }, way);
      p.x = q.x; p.z = q.z;
    }
    if (!down.has(1)) await press({ ...stick, id: 1 });
    await press({ x: stick.x + p.x * 72, y: stick.y - p.z * 72, id: 1 });
    if (!side) {
      if (!down.has(2) || view.x < 520 || view.x > 1060 || view.y < 120 || view.y > 520) { await lift(2); view = { ...start }; await press({ ...view, id: 2 }); }
      view = { x: view.x - (p.lookX * 0.7) / perPoint, y: view.y - (p.lookY * 0.7) / perPoint };
      await press({ ...view, id: 2 });
    }
    if (p.up) await press({ ...up, id: 3 }); else await lift(3);
    if (p.sting) { await press({ ...sting, id: 4 }); await page.waitForTimeout(35); await lift(4); }
    if (p.grab) { const g = await middle('btn-grab'); if (g) { await press({ ...g, id: 5 }); await page.waitForTimeout(35); await lift(5); } }
  }
  return { won: false, ms: Date.now() - began, deaths };
}
