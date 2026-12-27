import type { CDPSession, Page } from '@playwright/test';
import { Mind, type Seen } from './mind';

/**
 * A robot that plays the game with real touches: one thumb on the stick, the other on the buttons.
 * It reads the state of the game through the "?test" view and never changes it.
 */
interface Want { x: number; y: number; up: boolean; sting: boolean; sticky: boolean }
interface P { x: number; y: number }
type State = NonNullable<Awaited<ReturnType<typeof read>>>;
interface Way extends P { do?: string; ms?: number; chunk: number; place: string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const read = (page: Page) => page.evaluate(() => (window as any).__bee.state() as any);

export class Touches {
  private cdp!: CDPSession;
  private centre: Record<string, P> = {};
  private last = '';
  static async on(page: Page): Promise<Touches> {
    const t = new Touches();
    t.cdp = await page.context().newCDPSession(page);
    for (const id of ['stick', 'btn-up', 'btn-sting', 'btn-sticky']) {
      const b = await page.getByTestId(id).boundingBox();
      if (b) t.centre[id] = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }
    return t;
  }
  private down = new Set<number>();
  /** The browser protocol cannot lift one finger of many. So the robot lifts all and puts the others down again. */
  async send(w: Want): Promise<void> {
    type T = { x: number; y: number; id: number };
    const c = this.centre;
    const buttons: T[] = [];
    const add = (id: number, name: string) => { const p = c[name]; if (p) buttons.push({ id, x: Math.round(p.x), y: Math.round(p.y) }); };
    if (w.up) add(2, 'btn-up');
    if (w.sting) add(3, 'btn-sting');
    if (w.sticky) add(4, 'btn-sticky');
    const stick = Math.abs(w.x) > 0.1 || Math.abs(w.y) > 0.1 || (this.down.has(1) && buttons.length > 0);
    const at = c.stick!;
    const thumb: T = { id: 1, x: Math.round(at.x + w.x * 66), y: Math.round(at.y + w.y * 66) };
    const all = stick ? [thumb, ...buttons] : buttons;
    const key = JSON.stringify(all);
    if (key === this.last) return;
    this.last = key;
    const say = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: T[]) => this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const ids = new Set(all.map((p) => p.id));
    // The messages keep their order, so the robot sends them at once and waits only at the end.
    const sent: Promise<unknown>[] = [];
    if ([...this.down].some((id) => !ids.has(id))) { sent.push(say('touchEnd', [])); this.down.clear(); }
    if (!all.length) { await Promise.all(sent); return; }
    // A thumb lands in the middle of the stick and then slides.
    if (stick && !this.down.has(1)) { sent.push(say('touchStart', [{ id: 1, x: Math.round(at.x), y: Math.round(at.y) }, ...buttons.filter((p) => this.down.has(p.id))])); this.down.add(1); }
    const fresh = all.some((p) => !this.down.has(p.id));
    sent.push(say(fresh ? 'touchStart' : 'touchMove', all));
    if (fresh && stick) sent.push(say('touchMove', all));
    this.down = ids;
    await Promise.all(sent);
  }
  async close(): Promise<void> { await this.send({ x: 0, y: 0, up: false, sting: false, sticky: false }); await this.cdp.detach(); }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export interface PlayOptions { speed?: number; limitMs?: number; onTick?: (s: State, i: number) => Promise<void> | void; log?: boolean }
export interface PlayResult { gameMs: number; deaths: number; falls: number; flowers: number; hearts: number }

/** Plays the level that is on the screen until it ends. Throws if the robot gets stuck. */
export async function playLevel(page: Page, o: PlayOptions = {}): Promise<PlayResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const route = (await page.evaluate(() => (window as any).__bee.route())) as Way[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const grid = (await page.evaluate(() => (window as any).__bee.grid())) as string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const setSpeed = (v: number) => page.evaluate((k) => (window as any).__bee.speed(k), v);
  // On a busy computer the robot reacts late, so the game runs less fast, but never slower than for a player.
  let speed = o.speed ?? 1, slow = 0, spedAt = 0, tickAt = performance.now(), late0 = 0;
  await setSpeed(speed);
  const touch = await Touches.on(page);
  let i = 0, best = 0, bestAt = 0, deaths = 0, wasGone = false, waitFrom = 0, tap = 0, boxAt = 0, pushOf = -1, pushDir = 1, foeFrom = 0, foeSkip = 0, foesLeft = 0;
  let last: State | null = null;
  const mind = new Mind(route, (m) => { if (o.log) console.log(`    ${Math.round((last?.now ?? 0) / 1000)}s ${Math.round(last?.bee.x ?? 0)},${Math.round(last?.bee.y ?? 0)} ${m}`); });
  const limit = o.limitMs ?? 600_000;
  try {
    for (let tick = 0; ; tick++) {
      const t0 = performance.now(), took = t0 - tickAt - late0;
      late0 = 0; tickAt = t0;
      slow = Math.max(took, slow + (took - slow) * 0.02);
      const want = clamp(Math.round((90 / Math.max(slow, 1)) * 2) / 2, 1, o.speed ?? 1);
      if (want < speed || (want > speed && t0 > spedAt + 1500)) { speed = want; spedAt = t0; await setSpeed(speed); }
      const s = (await read(page)) as State | null;
      if (!s || s.ended) break;
      last = s;
      const b = s.bee as State['bee'];
      if (s.now > limit) throw new Error(`${JSON.stringify({ sleeper: s.sleeper, foes: s.enemies, doors: s.doors, boss: s.boss, crates: s.crates, flowers: `${s.flowerCount}/${s.flowerTotal}` })} time limit in level ${s.n} goal "${mind.goal}" at waypoint ${i}/${route.length} ${JSON.stringify(route[i])} bee ${Math.round(b.x)},${Math.round(b.y)}`);
      if (s.beeGone && b.hearts <= 0 && !wasGone) { deaths++; if (o.log) console.log(`  died at ${Math.round(b.x)},${Math.round(b.y)} waypoint ${i} fighting ${s.fighting} ${Math.round(s.now / 1000)}s`); }
      if (wasGone && !s.beeGone) { best = 0; i = relocate(route, s, i); bestAt = s.now; mind.forget(); }
      wasGone = s.beeGone;
      const t4 = performance.now();
      // A picture takes time, so the robot takes it only on firm ground, and then it looks again.
      if (s.canFly || b.grounded || s.beeGone) await o.onTick?.(s, i);
      late0 += performance.now() - t4;
      if (!s.canFly && performance.now() - t4 > 40) continue;
      const w: Want = { x: 0, y: 0, up: false, sting: false, sticky: false };
      const press = (hold: number) => (tap === 0 ? ((tap = hold), true) : false);
      const go = (aim: P, slow = 60) => {
        const t = wayTo(grid, s, aim);
        w.x = clamp((t.x - b.x) / slow, -1, 1);
        if (Math.abs(t.x - b.x) < 10) w.x = 0;
        w.up = t.y < b.y - 14 || (b.vy > 40 && t.y < b.y + 6);
        if (t.y > b.y + 90) w.y = 1;
      };

      if (s.beeGone || s.frozen) { /* a scene plays */ }
      else if (!s.canFly) {
        const t = mind.tick({ ...s, grid } as unknown as Seen);
        // The stick has a small dead zone, so the thumb goes a bit further than the wish.
        w.x = Math.abs(t.x) < 0.02 ? 0 : (Math.sign(t.x) * (Math.abs(t.x) * 0.88 + 0.12) * 72) / 66;
        w.up = t.up;
        if (t.sting) press(3); else if (t.sticky) press(12);
        bestAt = s.now;
      }
      else if (s.fighting && s.boss) fight(s, w, go, press);
      else {
        const t = route[Math.min(i, route.length - 1)]!;
        const foe = (s.enemies as State['enemies']).filter((q: P) => Math.hypot(q.x - b.x, (q.y - b.y) * 1.2) < 330).sort((p: P, q: P) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
        const gate = (s.doors as State['doors']).find((d: { kind: string; open: boolean; x: number }) => (d.kind === 'gate' || d.kind === 'bossdoor') && !d.open && d.x > b.x - 40 && d.x < Math.max(t.x, b.x) + 60);
        const atEnd = i >= route.length;
        // A bear behind a wall: after some time the robot goes on with its way.
        if (!foe || s.enemies.length !== foesLeft) { foeFrom = s.now; foesLeft = s.enemies.length; }
        if (s.now - foeFrom > 5500) { foeSkip = s.now + 4000; foeFrom = s.now + 4000; }
        if (foe && s.now > foeSkip) {
          attack(s, foe, w, go, press);
        } else if ((gate && (gate.kind === 'gate' || s.n === 8)) || (atEnd && s.n === 8)) {
          const prey = (s.enemies as State['enemies']).filter((q: { x: number }) => !gate || q.x < gate.x + 2000).sort((p: P, q: P) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
          if (prey) go({ x: prey.x, y: clear(s, prey) });
          else go({ x: gate ? gate.x - 60 : b.x + 100, y: b.y });
        } else if ((gate && gate.kind === 'bossdoor') || (atEnd && s.exit && !s.exit.open)) {
          const f = (s.flowers as State['flowers']).filter((q: { full: boolean; arena: boolean }) => q.full && !q.arena).sort((p: P, q: P) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
          if (f) go({ x: f.x, y: f.y - 8 });
        } else if (atEnd) go(s.exit ?? { x: b.x + 200, y: b.y });
        else follow();
      }

      function follow(): void {
        const t = route[Math.min(i, route.length - 1)]!;
        const next = () => { i++; waitFrom = 0; };
        const dx = t.x - b.x, dy = t.y - b.y;
        if (t.do === 'wait') {
          waitFrom ||= s!.now;
          if (s!.now - waitFrom > (t.ms ?? 1500)) next();
          else bestAt = s!.now;
          return;
        }
        if (t.do === 'push') {
          const box = (s!.crates as P[]).slice().sort((p, q) => Math.abs(p.x - t.x) + Math.abs(p.y - t.y) - Math.abs(q.x - t.x) - Math.abs(q.y - t.y))[0];
          if (box && pushOf !== i) { pushOf = i; pushDir = Math.sign(t.x - box.x) || 1; }
          if (!box || (box.x - t.x) * pushDir > -20) { next(); return; }
          if (Math.abs(box.x - boxAt) > 6) { boxAt = box.x; bestAt = s!.now; }
          const dir = Math.sign(t.x - box.x), side = box.x - dir * 52;
          if ((b.x - box.x) * dir > -44 || Math.abs(b.y - box.y) > 46) {
            const over = (b.x - box.x) * dir > -46;
            go({ x: side - dir * 14, y: over ? box.y - 100 : box.y });
          } else { w.x = dir; }
          return;
        }
        go(t);
        if (Math.abs(dx) < 34 && Math.abs(dy) < 44) next();
      }

      if (tap > 0) { w.sting = tap === 2 || tap === 3; if (tap >= 11) w.sticky = true; tap = tap === 2 ? 1 : tap === 3 ? 2 : tap === 12 ? 11 : tap === 11 ? 1 : 0; }
      if (i > best || s.fighting) { best = Math.max(best, i); bestAt = s.now; }
      if (s.now - bestAt > 9000 && !s.fighting && !s.beeGone) { bestAt = s.now - 4000; best = 0; i = relocate(route, s, i); if (o.log) console.log(`  stuck? waypoint ${i}`, Math.round(b.x), Math.round(b.y), JSON.stringify(route[i])); }
      await touch.send(w);
      if (s.canFly) await page.waitForTimeout(8);
    }
  } finally {
    await touch.close();
  }
  return { gameMs: last?.now ?? 0, deaths, falls: last?.falls ?? 0, flowers: last?.flowerCount ?? 0, hearts: last?.bee.hearts ?? 0 };
}

/** The next point on the way through the air to a goal. A search over the map, one cell at a time. */
function wayTo(grid: string[], s: State, t: P): P {
  const T = 64, b = s.bee as P, W = grid[0]!.length;
  const cell = (p: P): [number, number] => [Math.floor(p.x / T), Math.min(11, Math.max(0, Math.floor(p.y / T)))];
  const [sc, sr] = cell(b), [tc, tr] = cell(t);
  if (Math.abs(sc - tc) > 45) return t;
  const shut = new Set((s.doors as { x: number; open: boolean; top: number; rows: number }[]).filter((d) => !d.open).flatMap((d) => Array.from({ length: d.rows }, (_, k) => `${Math.floor(d.x / T)},${d.top + k}`)));
  const boxes = new Set((s.crates as P[]).map((c) => cell(c).join(',')));
  const free = (c: number, r: number) => c >= 0 && c < W && r >= 0 && r < 12 && !'#=^'.includes(grid[r]![c]!) && !shut.has(`${c},${r}`) && (!boxes.has(`${c},${r}`) || (c === tc && r === tr));
  const line = (p: P, q: P) => {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 12);
    for (let k = 1; k <= n; k++) for (const [ox, oy] of [[-19, -19], [19, -19], [-19, 19], [19, 19]] as const) {
      const x = p.x + ((q.x - p.x) * k) / n + ox, y = p.y + ((q.y - p.y) * k) / n + oy;
      const [c, r] = cell({ x, y });
      if (!free(c, r) && !(c === tc && r === tr)) return false;
    }
    return true;
  };
  if (line(b, t)) return t;
  const from = new Map<string, string>([[`${sc},${sr}`, '']]);
  const queue: [number, number][] = [[sc, sr]];
  let end = '';
  while (queue.length) {
    const [c, r] = queue.shift()!;
    if (c === tc && r === tr) { end = `${c},${r}`; break; }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, -1], [0, 1]] as const) {
      const k = `${c + dc},${r + dr}`;
      if (!from.has(k) && (free(c + dc, r + dr) || (c + dc === tc && r + dr === tr)) && Math.abs(c + dc - sc) < 50) { from.set(k, `${c},${r}`); queue.push([c + dc, r + dr]); }
    }
  }
  if (!end) return t;
  const path: P[] = [];
  for (let k = end; k; k = from.get(k)!) { const [c, r] = k.split(',').map(Number) as [number, number]; path.unshift({ x: c * T + 32, y: r * T + 32 }); }
  let best = path[1] ?? t;
  for (const p of path.slice(1, 14)) if (line(b, p)) best = p;
  return best;
}
/** Finds the place on the route again after a fall or a restart. Goes back, never forward past a box puzzle. */
function nearest(route: Way[], p: P, from = 0, chunk?: number, to = 1e9): number {
  let bi = -1, bd = 1e9;
  for (const strict of [true, false]) {
    route.forEach((r, k) => {
      if (k < from || k > to || r.do === 'push' || r.do === 'wait') return;
      if (strict && Math.abs(r.y - p.y) > 60) return;
      const d = Math.hypot(r.x - p.x, (r.y - p.y) * 2) + (chunk !== undefined && r.chunk !== chunk ? 600 : 0);
      if (d < bd - 1) { bd = d; bi = k; }
    });
    if (bi >= 0 && bd < 900) break;
  }
  return Math.max(bi, 0);
}
/** Like nearest, but starts a box puzzle again from its beginning while its door is closed. */
function relocate(route: Way[], s: State, i: number): number {
  const first = route.findIndex((r) => r.chunk === s.chunk);
  const puzzle = route.some((r) => r.chunk === s.chunk && r.do === 'push') && (s.doors as { kind: string; open: boolean; chunk: number }[]).some((d) => d.chunk === s.chunk && d.kind === 'door' && !d.open);
  return puzzle && first >= 0 && first <= i ? first : nearest(route, s.bee, 0, s.chunk, i);
}
/** A height from which the robot can reach a bear without touching spikes. */
function clear(s: State, prey: P): number { return Math.abs(prey.x - s.bee.x) > 260 ? Math.min(prey.y - 150, 520) : prey.y - 10; }

function attack(s: State, foe: P & { kind: string; state: string; stuck: boolean }, w: Want, go: (t: P, slow?: number) => void, press: (n: number) => boolean): void {
  const b = s.bee, dx = foe.x - b.x, ax = Math.abs(dx), dir = Math.sign(dx) || 1;
  const danger = foe.kind === 'bear' && (foe.state === 'hop' || (foe.state === 'crouch' && ax < 60)) && !foe.stuck;
  if (danger) { w.up = true; w.x = -dir; return; }
  // If the way to this side is blocked, the robot tries the other side after a while.
  const side = Math.floor(s.now / 2600) % 2 ? -dir : Math.floor(s.now / 5200) % 2 ? 1 : -1;
  go({ x: foe.x + side * 62, y: foe.y + (foe.kind === 'bear' ? 6 : 0) }, 40);
  if (ax < 118 && Math.abs(foe.y - b.y) < 66) {
    if (b.facing !== dir) w.x = 0.4 * dir;
    else if (press(3)) { w.x = 0.3 * dir; }
  }
}

function fight(s: State, w: Want, go: (t: P, slow?: number) => void, press: (n: number) => boolean): void {
  const b = s.bee, q = s.boss!, a = s.arena!;
  const dx = q.x - b.x, dir = Math.sign(dx) || 1, ax = Math.abs(dx);
  const mid = (a.x0 + a.x1) / 2;
  const busy = q.state === 'warn' || q.state === 'attack';
  const helper = (s.enemies as State['enemies']).filter((k: P) => Math.hypot(k.x - b.x, k.y - b.y) < 190)[0];
  const shot = (s.shots as (P & { kind: string; vx: number })[]).find((k) => (k.kind === 'log' || k.kind === 'blob') && Math.hypot(k.x - b.x, k.y - b.y) < 190);
  const away = q.x > mid ? a.x0 + 120 : a.x1 - 120;
  const shoot = () => { if (b.facing !== dir) w.x = 0.3 * dir; else if (b.honey >= 5) press(3); };
  if (helper && !busy) {
    const hx = helper.x - b.x, hd = Math.sign(hx) || 1;
    if (Math.abs(hx) < 130 && Math.abs(helper.y - b.y) < 70) { if (b.facing !== hd) w.x = 0.4 * hd; else press(3); }
    else go({ x: helper.x - hd * 80, y: helper.y });
    return;
  }
  if (shot) { w.x = shot.x > b.x ? -1 : 1; w.up = b.y > a.floor - 260; return; }
  if (busy && q.attack === 'charge') { go({ x: b.x + dir * 40, y: Math.max(a.top + 60, a.floor - 430) }); w.up = true; return; }
  if (busy && q.attack !== 'throw') {
    // Leave the ground and stay to the side of the jump.
    if (ax < 300) { const side = b.x < q.x ? -1 : 1; const room = side < 0 ? b.x - a.x0 : a.x1 - b.x; go({ x: b.x + (room > 130 ? side : -side) * 200, y: a.floor - (room > 130 ? 190 : 400) }, 40); }
    else go({ x: b.x, y: a.floor - 170 });
    return;
  }
  if (b.honey < 5) { const f = arenaFlower(s); if (f) { go({ x: f.x, y: f.y - 6 }); return; } }
  if (b.honey < 25 && !busy) { const f = arenaFlower(s, 300); if (f) { go({ x: f.x, y: f.y - 6 }); if (ax > 200 && !q.safe) shoot(); return; } }
  go({ x: ax < 260 ? away : q.x - dir * 340, y: clamp(q.y, a.top + 60, a.floor - 60) }, 80);
  if (!q.safe && ax < 640 && Math.abs(q.y - b.y) < Math.max(60, ax * 0.5)) shoot();
}
function arenaFlower(s: State, near = 5000): P | undefined {
  return (s.flowers as (P & { full: boolean; arena: boolean })[]).filter((f) => f.full && f.arena && Math.abs(f.x - s.bee.x) < near).sort((p, q) => Math.abs(p.x - s.bee.x) - Math.abs(q.x - s.bee.x))[0];
}
