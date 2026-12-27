import type { CDPSession, Page } from '@playwright/test';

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
    if ([...this.down].some((id) => !ids.has(id))) { await say('touchEnd', []); this.down.clear(); }
    if (!all.length) return;
    // A thumb lands in the middle of the stick and then slides.
    if (stick && !this.down.has(1)) { await say('touchStart', [{ id: 1, x: Math.round(at.x), y: Math.round(at.y) }, ...buttons.filter((p) => this.down.has(p.id))]); this.down.add(1); }
    const fresh = all.some((p) => !this.down.has(p.id));
    await say(fresh ? 'touchStart' : 'touchMove', all);
    if (fresh && stick) await say('touchMove', all);
    this.down = ids;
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
  if (o.speed) await page.evaluate((v) => (window as any).__bee.speed(v), o.speed);
  const touch = await Touches.on(page);
  let i = 0, best = 0, bestAt = 0, deaths = 0, wasGone = false, jumpFrom = 0, waitFrom = 0, tap = 0, stickyAt = 0, boxAt = 0, pushOf = -1, pushDir = 1, foeFrom = 0, foeSkip = 0, foesLeft = 0;
  let last: State | null = null;
  const limit = o.limitMs ?? 600_000;
  try {
    for (let tick = 0; ; tick++) {
      const s = (await read(page)) as State | null;
      if (!s || s.ended) break;
      last = s;
      const b = s.bee as State['bee'];
      if (s.now > limit) throw new Error(`${JSON.stringify({ sleeper: s.sleeper, foes: s.enemies, doors: s.doors, boss: s.boss, crates: s.crates, flowers: `${s.flowerCount}/${s.flowerTotal}` })} time limit in level ${s.n} at waypoint ${i}/${route.length} ${JSON.stringify(route[i])} bee ${Math.round(b.x)},${Math.round(b.y)}`);
      if (s.beeGone && b.hearts <= 0 && !wasGone) { deaths++; if (o.log) console.log(`  died at ${Math.round(b.x)},${Math.round(b.y)} waypoint ${i} fighting ${s.fighting}`); }
      if (wasGone && !s.beeGone) { best = 0; i = relocate(route, s, i); bestAt = s.now; }
      wasGone = s.beeGone;
      await o.onTick?.(s, i);
      const w: Want = { x: 0, y: 0, up: false, sting: false, sticky: false };
      const press = (hold: number) => (tap === 0 ? ((tap = hold), true) : false);
      const go = (aim: P, slow = 60) => {
        const t = s.canFly ? wayTo(grid, s, aim) : aim;
        w.x = clamp((t.x - b.x) / slow, -1, 1);
        if (Math.abs(t.x - b.x) < 10) w.x = 0;
        if (s.canFly) { w.up = t.y < b.y - 14 || (b.vy > 40 && t.y < b.y + 6); if (t.y > b.y + 90) w.y = 1; }
      };

      if (s.beeGone || s.frozen) { /* a scene plays */ }
      else if (s.fighting && s.boss) fight(s, w, go, press, stickyAt, (t) => { stickyAt = t; });
      else {
        const t = route[Math.min(i, route.length - 1)]!;
        const foe = (s.enemies as State['enemies']).filter((q: P) => Math.hypot(q.x - b.x, (q.y - b.y) * 1.2) < 330).sort((p: P, q: P) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
        const gate = (s.doors as State['doors']).find((d: { kind: string; open: boolean; x: number }) => (d.kind === 'gate' || d.kind === 'bossdoor') && !d.open && d.x > b.x - 40 && d.x < Math.max(t.x, b.x) + 60);
        const atEnd = i >= route.length;
        // A bear behind a wall: after some time the robot goes on with its way.
        if (!foe || s.enemies.length !== foesLeft) { foeFrom = s.now; foesLeft = s.enemies.length; }
        if (s.now - foeFrom > 5500) { foeSkip = s.now + 4000; foeFrom = s.now + 4000; }
        if (foe && s.now > foeSkip && (s.canFly || (Math.abs(foe.y - b.y) < 90 && b.grounded))) {
          attack(s, foe, w, go, press);
        } else if ((gate && (gate.kind === 'gate' || s.n === 8)) || (atEnd && s.n === 8)) {
          const prey = (s.enemies as State['enemies']).filter((q: { x: number }) => !gate || q.x < gate.x + 2000).sort((p: P, q: P) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
          if (prey && s.canFly) go({ x: prey.x, y: clear(s, prey) });
          else if (prey) { i = nearest(route, prey, 0); follow(); }
          else if (!prey) go({ x: gate ? gate.x - 60 : b.x + 100, y: b.y });
        } else if ((gate && gate.kind === 'bossdoor') || (atEnd && s.exit && !s.exit.open)) {
          const f = (s.flowers as State['flowers']).filter((q: { full: boolean; arena: boolean }) => q.full && !q.arena).sort((p: P, q: P) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
          if (f && s.canFly) go({ x: f.x, y: f.y - 8 }); else if (f) { i = nearest(route, f, 0); follow(); }
        } else if (atEnd) go(s.exit ?? { x: b.x + 200, y: b.y });
        else follow();
      }

      function follow(): void {
        const t = route[Math.min(i, route.length - 1)]!;
        const next = () => { i++; waitFrom = 0; jumpFrom = 0; };
        const dx = t.x - b.x, dy = t.y - b.y;
        type Lift = { x: number; y: number; w: number; on: boolean; vx: number; vy: number };
        const lifts = s!.platforms as Lift[];
        const ride = b.grounded ? lifts.find((p) => p.on && Math.abs(p.x + p.w / 2 - b.x) < p.w / 2 + 16 && Math.abs(p.y - (b.y + 20)) < 14) : undefined;
        if (t.do === 'jump' && ride && route[i + 1]?.do === 'wait' && lifts.some((p) => Math.abs(p.x + p.w / 2 - t.x) < p.w / 2 + 420 && p === ride)) { next(); return; }
        if (t.do === 'wait') {
          waitFrom ||= s!.now;
          const n = route[i + 1];
          let ready = false;
          if (n && ride) {
            go({ x: ride.x + ride.w / 2 + Math.sign(n.x - b.x) * (ride.w / 2 - 26), y: b.y }, 30);
            const gap = Math.abs(n.x - b.x);
            ready = b.y < n.y + 40 && (gap < 170 || (gap < 300 && ride.vx * (n.x - b.x) <= 0));
          } else if (n) {
            go(t, 40);
            ready = lifts.some((p) => p.on && Math.abs(p.x + p.w / 2 - n.x) < p.w / 2 + 24 && Math.abs(p.y - (n.y + 32)) < 60);
          }
          if (ready || (s!.now - waitFrom > (t.ms ?? 1500) && !lifts.length) || s!.now - waitFrom > 16_000) next();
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
            if (!s!.canFly && over && b.grounded) w.up = true;
          } else { w.x = dir; }
          return;
        }
        if (s!.canFly) {
          go(t);
          if (Math.abs(dx) < 34 && Math.abs(dy) < 44) next();
          return;
        }
        // Cave: walk and jump.
        if (t.do === 'jump') {
          const from = route[i - 1];
          if (b.grounded && !jumpFrom) {
            const far = from ? Math.abs(b.x - from.x) : 0;
            if (from && far > 26 && far < 200 && Math.abs(from.y - b.y) < 50) { w.x = clamp((from.x - b.x) / 40, -1, 1); return; }
            jumpFrom = s!.now;
          }
          w.x = clamp(dx / 40, -1, 1);
          const age = s!.now - jumpFrom;
          w.up = age > 30 && (b.vy < 0 || Math.abs(dx) > 26) && age < 1700;
          if (b.grounded && age > 180) { if (Math.abs(dx) < 48 && Math.abs(dy) < 50) next(); else if (age > 400) { jumpFrom = 0; if (Math.abs(dy) > 60 && s!.now - bestAt > 2500) { best = 0; i = nearest(route, b, 0, s!.chunk, i); } } }
          return;
        }
        w.x = clamp(dx / 30, -1, 1);
        // Jump over spikes on the way.
        const dir = Math.sign(dx);
        if ((s!.spikes as P[]).some((k) => (k.x - b.x) * dir > 0 && (k.x - b.x) * dir < 78 && Math.abs(k.y - b.y) < 60)) w.up = true;
        else if (!b.grounded && b.vy < 0) w.up = true;
        if (Math.abs(dx) < 24) { if (b.grounded || Math.abs(dy) < 40) next(); }
        else if (b.grounded && Math.abs(b.vx) < 8 && s!.now - bestAt > 700) { w.up = true; }
        if (!b.grounded && b.vy > 0 && dy < 20) w.up = true;
      }

      if (tap > 0) { w.sting = tap === 2 || tap === 3; if (tap === 12) w.sticky = true; tap = tap === 2 ? 1 : tap === 3 ? 2 : tap === 12 ? 11 : tap === 11 ? 1 : 0; }
      if (i > best || s.fighting) { best = Math.max(best, i); bestAt = s.now; }
      if (s.now - bestAt > 9000 && !s.fighting && !s.beeGone) { bestAt = s.now - 4000; best = 0; i = relocate(route, s, i); if (o.log) console.log(`  stuck? waypoint ${i}`, Math.round(b.x), Math.round(b.y), JSON.stringify(route[i])); }
      await touch.send(w);
      await page.waitForTimeout(8);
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
  if (danger && s.canFly) { w.up = true; w.x = -dir; return; }
  if (danger) { w.x = -dir; w.up = b.grounded || b.vy < 0; return; }
  // If the way to this side is blocked, the robot tries the other side after a while.
  const side = Math.floor(s.now / 2600) % 2 ? -dir : Math.floor(s.now / 5200) % 2 ? 1 : -1;
  go({ x: foe.x + side * 62, y: foe.y + (foe.kind === 'bear' ? 6 : 0) }, 40);
  if (!s.canFly && foe.y < b.y - 40 && b.grounded) w.up = true;
  if (ax < 118 && Math.abs(foe.y - b.y) < 66) {
    if (b.facing !== dir) w.x = 0.4 * dir;
    else if (press(3)) { w.x = 0.3 * dir; }
  }
}

function fight(s: State, w: Want, go: (t: P, slow?: number) => void, press: (n: number) => boolean, stickyAt: number, setSticky: (t: number) => void): void {
  const b = s.bee, q = s.boss!, a = s.arena!;
  const dx = q.x - b.x, dir = Math.sign(dx) || 1, ax = Math.abs(dx);
  const mid = (a.x0 + a.x1) / 2;
  const busy = q.state === 'warn' || q.state === 'attack';
  const helper = (s.enemies as State['enemies']).filter((k: P) => Math.hypot(k.x - b.x, k.y - b.y) < 190)[0];
  const shot = (s.shots as (P & { kind: string; vx: number })[]).find((k) => (k.kind === 'log' || k.kind === 'blob') && Math.hypot(k.x - b.x, k.y - b.y) < 190);
  const away = q.x > mid ? a.x0 + 120 : a.x1 - 120;
  const shoot = () => { if (b.facing !== dir) w.x = 0.3 * dir; else if (b.honey >= 5) press(3); };
  if (helper && (!busy || !s.canFly)) {
    const hx = helper.x - b.x, hd = Math.sign(hx) || 1;
    if (Math.abs(hx) < 130 && Math.abs(helper.y - b.y) < 70) { if (b.facing !== hd) w.x = 0.4 * hd; else press(3); }
    else if (s.canFly) go({ x: helper.x - hd * 80, y: helper.y });
    if (!s.canFly) { w.x = -0.6 * hd; if (b.facing !== hd) w.x = 0.4 * hd; }
    return;
  }
  if (shot) { w.x = shot.x > b.x ? -1 : 1; w.up = s.canFly ? b.y > a.floor - 260 : b.grounded; return; }
  if (s.canFly) {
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
    return;
  }
  // The cave boss flies and the bee does not.
  if (busy && (q.attack === 'dive')) { w.x = ax < 330 ? (Math.min(b.x - a.x0, a.x1 - b.x) < 90 ? dir : -dir) : 0; if (ax < 170 && b.grounded) w.up = true; return; }
  if (b.honey < 5) { const f = arenaFlower(s); if (f) { w.x = clamp((f.x - b.x) / 40, -1, 1); if (f.y < b.y - 40 && Math.abs(f.x - b.x) < 150) w.up = b.grounded || b.vy < 0 || w.up; return; } }
  if (b.honey >= 30 && s.now - stickyAt > 8500 && ax > 200 && ax < 520 && b.facing === dir && q.state !== 'wait') { setSticky(s.now); press(12); return; }
  const wish = 400;
  if (ax < wish - 60) { const room = dir > 0 ? b.x - a.x0 : a.x1 - b.x; w.x = room > 110 ? -dir : q.state === 'rest' || q.stuck ? 0 : dir; }
  else if (ax > wish + 120) w.x = dir;
  if (!q.safe && Math.abs(q.y - b.y) < ax * 0.62 + 50) shoot();
}
function arenaFlower(s: State, near = 5000): P | undefined {
  return (s.flowers as (P & { full: boolean; arena: boolean })[]).filter((f) => f.full && f.arena && Math.abs(f.x - s.bee.x) < near).sort((p, q) => Math.abs(p.x - s.bee.x) - Math.abs(q.x - s.bee.x))[0];
}
