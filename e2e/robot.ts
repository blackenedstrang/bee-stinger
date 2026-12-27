import type { CDPSession, Page } from '@playwright/test';
import { Mind, type Seen } from './mind';
import { Rock, beside, canSting, shotHits, steer, type View } from './pilot';

/**
 * A robot that plays the game with real touches: one thumb on the stick, the other on the buttons.
 * It reads the state of the game through the "?test" view and never changes it.
 */
interface Want { x: number; y: number; up: boolean; sting: boolean; sticky: boolean }
interface P { x: number; y: number }
type State = NonNullable<Awaited<ReturnType<typeof read>>>;
interface Way extends P { do?: string; ms?: number; chunk: number; place: string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const read = (page: Page, speed?: number) => page.evaluate((v) => { const g = (window as any).__bee; if (v) g.speed(v); return g.state() as any; }, speed);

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
    // The middle of the stick follows a thumb that leaves the circle, so the thumb stays inside of it.
    const k = 66 / Math.max(1, Math.hypot(w.x, w.y));
    const thumb: T = { id: 1, x: Math.round(at.x + w.x * k), y: Math.round(at.y + w.y * k) };
    const all = stick ? [thumb, ...buttons] : buttons;
    const key = JSON.stringify(all);
    if (key === this.last) return;
    this.last = key;
    // The browser keeps the order, so the robot waits only once, at the end.
    const sent: Promise<unknown>[] = [];
    const say = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: T[]) => { sent.push(this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints })); };
    const ids = new Set(all.map((p) => p.id));
    if ([...this.down].some((id) => !ids.has(id))) { say('touchEnd', []); this.down.clear(); }
    if (!all.length) { await Promise.all(sent); return; }
    // A thumb lands in the middle of the stick and then slides.
    if (stick && !this.down.has(1)) { say('touchStart', [{ id: 1, x: Math.round(at.x), y: Math.round(at.y) }, ...buttons.filter((p) => this.down.has(p.id))]); this.down.add(1); }
    const fresh = all.some((p) => !this.down.has(p.id));
    say(fresh ? 'touchStart' : 'touchMove', all);
    if (fresh && stick) say('touchMove', all);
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
  if (o.speed) await page.evaluate((v) => (window as any).__bee.speed(v), o.speed);
  const touch = await Touches.on(page);
  let i = 0, best = 0, bestAt = 0, deaths = 0, wasGone = false, jumpFrom = 0, waitFrom = 0, tap = 0, stickyAt = 0, boxAt = 0, pushOf = -1, pushDir = 1, foeFrom = 0, foeSkip = 0, foesLeft = 0;
  let last: State | null = null, hearts = 3, sayAt = 0;
  let off = false, batFrom = 0, batSkip = 0, real = 30, lastTick = performance.now();
  // The planner for the caves of the story. The endless caves have closed gates, so there the robot follows the route and hunts.
  const mind = new Mind(route, (m) => { if (o.log) console.log(`    ${Math.round((last?.now ?? 0) / 1000)}s ${Math.round(last?.bee.x ?? 0)},${Math.round(last?.bee.y ?? 0)} ${m}`); });
  const noWay = new Map<string, number>();
  let ring = -1;
  const limit = o.limitMs ?? 600_000;
  try {
    for (let tick = 0; ; tick++) {
      const t0 = performance.now();
      // On a busy computer the robot thinks slowly. Then the game runs slower too, so that the robot looks at it at least every 45 ms of game time.
      if (o.speed) { real += (Math.min(400, t0 - lastTick) - real) * 0.1; lastTick = t0; }
      const s = (await read(page, o.speed ? clamp(45 / real, 0.25, o.speed) : undefined)) as State | null;
      if (!s || s.ended) break;
      last = s;
      const b = s.bee as State['bee'];
      if (s.now > limit) throw new Error(`${JSON.stringify({ sleeper: s.sleeper, foes: s.enemies, doors: s.doors, boss: s.boss, crates: s.crates, flowers: `${s.flowerCount}/${s.flowerTotal}` })} time limit in level ${s.n} goal "${mind.goal}" at waypoint ${i}/${route.length} ${JSON.stringify(route[i])} bee ${Math.round(b.x)},${Math.round(b.y)}`);
      if (s.beeGone && b.hearts <= 0 && !wasGone) { deaths++; if (o.log) console.log(`  died at ${Math.round(b.x)},${Math.round(b.y)} waypoint ${i} fighting ${s.fighting}`); }
      if (wasGone && !s.beeGone) { best = 0; i = relocate(route, s, i); bestAt = s.now; mind.forget(); }
      wasGone = s.beeGone;
      if (o.log && s.bee.hearts < hearts) console.log(`  ${Math.round(s.now / 1000)}s hit: ${s.bee.hearts} hearts at ${Math.round(b.x)},${Math.round(b.y)}`, JSON.stringify((s.enemies as State['enemies']).filter((q: P) => Math.hypot(q.x - b.x, q.y - b.y) < 250).map((q: { kind: string; state: string } & P) => `${q.kind} ${q.state} ${Math.round(q.x - b.x)},${Math.round(q.y - b.y)}`)), s.fighting && s.boss ? `boss ${s.boss.lives} ${s.boss.state} ${s.boss.attack} ${Math.round(s.boss.x - b.x)},${Math.round(s.boss.y - b.y)}` : '', JSON.stringify((s.shots as State['shots']).filter((q: P & { kind: string }) => q.kind === 'log')));
      hearts = s.bee.hearts;
      if (o.log && s.now > sayAt) { sayAt = s.now + 20_000; console.log(`  ${Math.round(s.now / 1000)}s chunk ${s.chunk} at ${Math.round(b.x)},${Math.round(b.y)} hearts ${b.hearts} honey ${b.honey} enemies ${s.enemies.length} waypoint ${i} tick ${tick}${s.fighting && s.boss ? ` boss ${s.boss.lives}` : ''}`); }
      const plan = !s.canFly && s.n !== 0, shot = performance.now();
      // A picture takes time. In a cave the robot takes it only on firm ground, and then it looks again.
      if (!plan || b.grounded || s.beeGone) await o.onTick?.(s, i);
      const late = performance.now() - shot;
      lastTick += late;
      if (plan && late > 40) continue;
      const w: Want = { x: 0, y: 0, up: false, sting: false, sticky: false };
      const press = (hold: number) => (tap === 0 ? ((tap = hold), true) : false);
      const go = (aim: P, slow = 60) => {
        if (s.canFly) { fly(wayTo(grid, s, aim) ?? aim); return; }
        w.x = clamp((aim.x - b.x) / slow, -1, 1);
        if (Math.abs(aim.x - b.x) < 10) w.x = 0;
      };
      const rock = new Rock(grid, s as View), world = s.place === 'moon' ? 'moon' as const : 'other' as const;
      let risk = 0;
      const fly = (aim: P, off = false) => { const m = steer(s as View, rock, aim, world, { off }); w.x = m.x; w.y = m.y; w.up = m.up; risk = m.risk; };
      /** Stings each enemy that is near enough. */
      const stingNear = () => {
        for (const q of s.enemies as State['enemies']) {
          const c = canSting(q, s as View);
          if (c === 2) { press(3); return; }
          if (c === 1) { w.x = q.x > b.x ? 0.4 : -0.4; return; }
        }
      };
      const hunt = (q: State['enemies'][number]) => { go(beside(q, s as View, rock, world)); stingNear(); };
      // A search through the whole level takes time, so the robot remembers for a moment which enemies it cannot reach.
      const canReach = (q: P) => {
        const key = `${Math.floor(q.x / 64)},${Math.floor(q.y / 64)}`;
        if ((noWay.get(key) ?? 0) > s.now) return false;
        const ok = wayTo(grid, s, beside(q as State['enemies'][number], s as View, rock, world)) !== null;
        if (!ok) noWay.set(key, s.now + 1200);
        return ok;
      };

      if (s.beeGone || s.frozen) { /* a scene plays */ }
      else if (plan) {
        const t = mind.tick({ ...s, grid } as unknown as Seen);
        // The stick has a small dead zone, so the thumb goes a bit further than the wish.
        w.x = Math.abs(t.x) < 0.02 ? 0 : (Math.sign(t.x) * (Math.abs(t.x) * 0.88 + 0.12) * 72) / 66;
        w.up = t.up;
        if (t.sting) press(3); else if (t.sticky) press(12);
        bestAt = s.now;
      }
      else if (s.fighting && s.boss && s.canFly) fightInTheAir();
      else if (s.fighting && s.boss) fight(s, w, go, press, stickyAt, (t) => { stickyAt = t; });
      else {
        const t = route[Math.min(i, route.length - 1)]!;
        const foe = (s.enemies as State['enemies']).filter((q: P) => Math.hypot(q.x - b.x, (q.y - b.y) * 1.2) < 330).sort((p: P, q: P) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
        const gate = (s.doors as State['doors']).find((d: { kind: string; open: boolean; x: number }) => (d.kind === 'gate' || d.kind === 'bossdoor') && !d.open && d.x > b.x - 40 && d.x < Math.max(t.x, b.x) + 60);
        const atEnd = i >= route.length;
        // A bear behind a wall: after some time the robot goes on with its way.
        if (!foe || s.enemies.length !== foesLeft) { foeFrom = s.now; foesLeft = s.enemies.length; }
        if (s.now - foeFrom > 5500) { foeSkip = s.now + 4000; foeFrom = s.now + 4000; }
        if (s.canFly && flyAndFight(foe)) { off = true; bestAt = s.now; }
        else if (off) { off = false; best = 0; i = relocate(route, s, 1e9); }
        else if (!s.canFly && s.n === 0 && b.grounded && waitForBat()) { bestAt = s.now; }
        else if (foe && s.now > foeSkip && (s.canFly || (Math.abs(foe.y - b.y) < 90 && b.grounded))) {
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

      /** Air levels: first the enemies that keep a gate closed, then honey and flags on the way. */
      function flyAndFight(foe: State['enemies'][number] | undefined): boolean {
        const all = s!.enemies as State['enemies'];
        const shut = (s!.doors as State['doors']).filter((d: { kind: string; open: boolean }) => d.kind === 'gate' && !d.open).sort((p: P, q: P) => p.x - q.x)[0];
        // The siren: both gates stay closed until the last bear between them is beaten.
        const siren = s!.sleeper?.state === 'fight' && !!shut;
        const must = s!.n === 8 ? all : siren ? all.filter((q: { chunk: number }) => q.chunk === shut!.chunk) : s!.n === 0 && shut ? all.filter((q: { chunk: number }) => q.chunk < shut.chunk && route.find((r) => r.chunk === q.chunk)?.place !== 'cave') : [];
        const far = (q: P) => Math.hypot(q.x - b.x, q.y - b.y);
        const near = foe && s!.now > foeSkip && canReach(foe) ? foe : undefined;
        if (near) { hunt(near); return true; }
        if (s!.n === 8 && !must.length) { go({ x: (s!.doors as State['doors']).find((d: { kind: string }) => d.kind === 'bossdoor').x + 260, y: 440 }); return true; }
        if (siren && !must.length) { go({ x: s!.sleeper.x, y: 420 }); return true; }
        if (!must.length) return false;
        const post = (s!.posts as (P & { on: boolean })[]).find((p) => !p.on && Math.abs(p.x - b.x) < 600 && !shutBetween(p));
        if (post) { go({ x: post.x, y: post.y - 60 }); return true; }
        const flower = b.honey < 80 ? (s!.flowers as (P & { full: boolean; arena: boolean })[]).filter((f) => f.full && !f.arena && far(f) < 420 && !shutBetween(f)).sort((p, q) => far(p) - far(q))[0] : undefined;
        if (flower && wayTo(grid, s!, { x: flower.x, y: flower.y - 8 })) { go({ x: flower.x, y: flower.y - 8 }); stingNear(); return true; }
        const prey = must.slice().sort((p: P, q: P) => p.x - q.x).find(canReach);
        const lever = (s!.switches as (P & { kind: string; on: boolean })[]).filter((k) => k.kind === 'lever' && !k.on).sort((p, q) => far(p) - far(q))[0];
        // A lever can free locked enemies, so it comes before the enemies behind it.
        if (lever && (!prey || lever.x < prey.x) && wayTo(grid, s!, lever)) { go(lever); return true; }
        if (prey) { hunt(prey); bestAt = s!.now; return true; }
        return false;
      }
      /** Endless caves: each bear-bat must be beaten. The bee cannot fly to it, so it stands and stings when the bear-bat comes down. */
      function waitForBat(): boolean {
        if ((s!.platforms as { x: number; y: number; w: number }[]).some((p) => b.x > p.x - 20 && b.x < p.x + p.w + 20 && Math.abs(p.y - (b.y + 20)) < 14)) return false;
        const q = (s!.enemies as State['enemies']).filter((k: P) => Math.hypot(k.x - b.x, k.y - b.y) < 480).sort((p: P, k: P) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(k.x - b.x, k.y - b.y))[0];
        if (!q || s!.now < batSkip) { if (!q) batFrom = 0; return false; }
        batFrom ||= s!.now;
        if (s!.now - batFrom > 14_000) { batFrom = 0; batSkip = s!.now + 5000; return false; }
        const c = canSting(q, s as View), dir = Math.sign(q.x - b.x) || 1;
        if (c === 2) press(3); else if (b.facing !== dir) w.x = 0.25 * dir;
        return true;
      }
      function shutBetween(p: P): boolean { return (s!.doors as State['doors']).some((d: { open: boolean; x: number }) => !d.open && (d.x - b.x) * (d.x - p.x) < 0); }

      /** A boss in the air: stay to the side at its height, shoot when the sting will hit, and take honey when it runs out. */
      function fightInTheAir(): void {
        const q = s!.boss!, a = s!.arena!, dx = q.x - b.x, dir = Math.sign(dx) || 1, v = s as View;
        const helper = (s!.enemies as State['enemies']).slice().sort((p: P, k: P) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(k.x - b.x, k.y - b.y))[0];
        const room = (side: number) => (side < 0 ? q.x - a.x0 : a.x1 - q.x);
        const side = room(-dir) > 400 ? -dir : room(dir) > 400 ? dir : room(-dir) > room(dir) ? -dir : dir;
        const y = clamp(q.y - 10, a.top + 80, a.floor - 90);
        const flower = b.honey < 5 ? arenaFlower(s!) : b.honey < 40 ? arenaFlower(s!, 320) : undefined;
        if (flower) fly({ x: flower.x, y: flower.y - 12 }, true);
        else if (helper && Math.hypot(helper.x - b.x, helper.y - b.y) < 330 && b.honey < 5) fly(beside(helper, v, rock, world), true);
        else fly({ x: clamp(q.x + side * 330, a.x0 + 50, a.x1 - 50), y }, true);
        if (b.honey < 5) { stingNear(); return; }
        const near = helper && Math.hypot(helper.x - b.x, helper.y - b.y) < 260 && Math.abs(helper.y - b.y) < Math.abs(helper.x - b.x) * 0.5 + 20 ? helper : undefined;
        if (near) { if (Math.sign(near.x - b.x) === b.facing) press(3); else if (!risk) w.x = 0.4 * Math.sign(near.x - b.x); return; }
        if (q.safe) return;
        if (b.facing !== dir) { if (!risk && Math.abs(dx) > 150) w.x = 0.4 * dir; } else if (shotHits(v, world)) press(3);
      }

      function follow(): void {
        const t = route[Math.min(i, route.length - 1)]!;
        const next = () => { i++; waitFrom = 0; jumpFrom = 0; };
        // The box is at a wrong place. The bell of this piece puts it back, and the puzzle starts again.
        const bell = ring < 0 ? undefined : (s!.switches as (P & { kind: string; chunk: number })[]).find((k) => k.kind === 'bell' && k.chunk === ring);
        if (bell) {
          go(bell);
          if (Math.hypot(bell.x - b.x, bell.y - b.y) < 44) { i = Math.max(0, route.findIndex((r) => r.chunk === ring)); best = 0; bestAt = s!.now; pushOf = -1; ring = -1; }
          return;
        }
        ring = -1;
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
          // The box can hang on an edge, so it counts only when it is also at the right height.
          if (!box || ((box.x - t.x) * pushDir > -20 && Math.abs(box.y - t.y) < 44)) { next(); return; }
          if (Math.abs(box.x - boxAt) > 6) { boxAt = box.x; bestAt = s!.now; }
          const dir = pushDir, side = box.x - dir * 52;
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
      if (s.now - bestAt > 9000 && !s.fighting && !s.beeGone) { bestAt = s.now - 4000; best = 0; const was = i; i = relocate(route, s, i); if (s.canFly && route[i]?.do !== 'push' && isPuzzle(route, s)) ring = ring < 0 ? s.chunk : -1; if (o.log) console.log(`  stuck? waypoint ${was} -> ${i}`, Math.round(b.x), Math.round(b.y), JSON.stringify(route[i])); }
      await touch.send(w);
      if ((!s.canFly && !plan) || s.frozen || s.beeGone) await page.waitForTimeout(8);
    }
  } finally {
    await touch.close();
  }
  return { gameMs: last?.now ?? 0, deaths, falls: last?.falls ?? 0, flowers: last?.flowerCount ?? 0, hearts: last?.bee.hearts ?? 0 };
}

/** The next point on the way through the air to a goal. A search over the map, one cell at a time. */
function wayTo(grid: string[], s: State, t: P): P | null {
  const T = 64, b = s.bee as P, W = grid[0]!.length;
  const cell = (p: P): [number, number] => [Math.floor(p.x / T), Math.min(11, Math.max(0, Math.floor(p.y / T)))];
  const [sc, sr] = cell(b), [tc, tr] = cell(t);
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
      if (!from.has(k) && (free(c + dc, r + dr) || (c + dc === tc && r + dr === tr))) { from.set(k, `${c},${r}`); queue.push([c + dc, r + dr]); }
    }
  }
  if (!end) return null;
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
/** True if the bee is in a piece with a box and a closed door. */
function isPuzzle(route: Way[], s: State): boolean {
  return route.some((r) => r.chunk === s.chunk && r.do === 'push') && (s.doors as { kind: string; open: boolean; chunk: number }[]).some((d) => d.chunk === s.chunk && d.kind === 'door' && !d.open);
}
function relocate(route: Way[], s: State, i: number): number {
  const first = route.findIndex((r) => r.chunk === s.chunk);
  return isPuzzle(route, s) && first >= 0 && first <= i ? first : nearest(route, s.bee, 0, s.chunk, i);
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
