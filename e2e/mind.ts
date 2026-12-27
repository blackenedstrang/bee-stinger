import { Cave, HOLDS, steer, type Body, type Node, type P, type Plan, type Scene } from './cave';

/** What the thumbs do in a cave: x from -1 to 1 is the wish for the bee, not the place of the thumb. */
export interface Thumbs { x: number; up: boolean; sting: boolean; sticky: boolean }
interface Foe extends P { vx: number; vy: number; kind: string; stuck: boolean; helper: boolean; chunk: number }
interface Boss extends P { vx: number; vy: number; lives: number; state: string; attack: string | null; safe: boolean; stuck: boolean; left: number }
export interface Seen extends Scene {
  n: number; now: number; opened: boolean; fighting: boolean; chunk: number;
  bee: Scene['bee'] & { facing: 1 | -1; hearts: number; honey: number; safe: boolean };
  flowers: (P & { full: boolean; arena: boolean })[];
  crates: (P & { chunk: number })[];
  doors: { kind: string; x: number; top: number; rows: number; open: boolean; chunk: number }[];
  switches: (P & { kind: string; on: boolean; chunk: number })[];
  enemies: Foe[]; boss: Boss | null; arena: { x0: number; x1: number; top: number; floor: number } | null;
  exit: (P & { open: boolean }) | null;
}
export interface Spot extends P { do?: string; chunk: number }

/** Decides what the robot does in a cave: finds the next goal, plans the way, fights, and corrects each jump in the air. */
export class Mind {
  private cave: Cave | null = null;
  private plan: Plan | null = null;
  private at = 0;
  private what = '';
  private launched = 0;
  private hold = 0;
  private waiting = 0;
  private misses = 0;
  private lastNow = 0;
  private beat = 45;
  private before: Thumbs = { x: 0, up: false, sting: false, sticky: false };
  private trail: string[] = [];
  private hearts = 3;
  private noWay = new Set<string>();
  private nextTry = 0;
  private foeFrom = 0;
  private foeSkip = 0;
  private foes = 0;
  private nextSting = 0;
  private nextSticky = 0;
  private pushing: { spot: Spot; index: number; dir: number; boxAt: number; since: number } | null = null;
  private pushed = new Map<number, number>();
  constructor(private route: Spot[], private log: (m: string) => void = () => undefined) {}

  /** For the log. */
  get goal(): string { return this.what; }
  forget(): void { this.plan = null; this.pushing = null; this.launched = 0; this.pushed.clear(); this.noWay.clear(); this.misses = 0; }

  tick(s: Seen): Thumbs {
    if (this.lastNow) this.beat += (Math.min(150, s.now - this.lastNow) - this.beat) * 0.1;
    this.lastNow = s.now;
    // After a hit the old plan is worth nothing.
    if (s.bee.hearts < this.hearts) this.drop();
    const lost = s.bee.hearts < this.hearts ? this.hearts : 0;
    this.hearts = s.bee.hearts;
    const t: Thumbs = { x: 0, up: false, sting: false, sticky: false };
    if (s.fighting && s.boss) this.boss(s, t); else { if (!this.foe(s, t)) this.move(s, t); }
    this.before = t;
    if (process.env.HITS) {
      const f = s.enemies.slice().sort((p, q) => Math.hypot(p.x - s.bee.x, p.y - s.bee.y) - Math.hypot(q.x - s.bee.x, q.y - s.bee.y))[0];
      this.trail.push(`${Math.round(s.now)} bee ${Math.round(s.bee.x)},${Math.round(s.bee.y)} v ${Math.round(s.bee.vx)},${Math.round(s.bee.vy)} f${s.bee.facing} ${s.bee.grounded ? 'G' : 'A'} foe ${f ? `${Math.round(f.x - s.bee.x)},${Math.round(f.y - s.bee.y)} v ${Math.round(f.vx)},${Math.round(f.vy)}` : '-'} boss ${s.boss && s.fighting ? `${Math.round(s.boss.x - s.bee.x)},${Math.round(s.boss.y - s.bee.y)} ${s.boss.state} ${s.boss.attack} ${Math.round(s.boss.left)}` : '-'} -> ${t.x.toFixed(2)} ${t.up ? 'up' : ''} ${t.sting ? 'STING' : ''}`);
      if (lost) this.log(`HIT ${lost} to ${s.bee.hearts}\n${this.trail.slice(-Number(process.env.HITS)).join('\n')}`);
    }
    if (process.env.TRACE) this.log(`  ${s.bee.grounded ? 'ground' : 'air'} vx ${Math.round(s.bee.vx)} vy ${Math.round(s.bee.vy)} beat ${Math.round(this.beat)} step ${this.at} ${JSON.stringify(t)}`);
    return t;
  }
  /** Steps that the bee still makes with the old touch. */
  private get lead(): number { return Math.max(1, Math.min(7, Math.round(this.beat / 16.7))); }
  /** Where the bee is when the next touch counts. */
  private soon(b: Body): number { return b.x + (b.vx * this.lead) / 60; }
  private world(s: Seen): Cave {
    if (!this.cave || this.cave.key !== Cave.key(s)) { this.cave = new Cave(s); this.noWay.clear(); if (s.bee.grounded) this.drop(); }
    this.cave.sync(s);
    return this.cave;
  }
  private drop(): void { this.plan = null; this.at = 0; this.launched = 0; this.waiting = 0; }

  // ---------------------------------------------------------------- the way
  private move(s: Seen, t: Thumbs): void {
    if (this.pushing && s.bee.grounded && this.push(s, t)) return;
    const c = this.world(s), b = c.body(s, this.before.up);
    if (!s.bee.grounded) { this.fly(c, b, t); return; }
    if (!this.plan || this.at >= this.plan.steps.length) {
      this.drop();
      if (c.bad(b)) { this.escape(s, c, b, t); return; }
      // It stops before it thinks, because the game does not wait.
      if (s.now < this.nextTry || Math.abs(this.before.x) > 0 || Math.abs(b.vx) > 60) return;
      this.plan = this.pushing ? this.toBox(s, c, b) : this.choose(s, c, b);
      if (!this.plan) { this.nextTry = s.now + 300; if (!c.here(b)) this.escape(s, c, b, t); return; }
    }
    this.walk(s, c, b, t);
  }

  private walk(s: Seen, c: Cave, b: Body, t: Thumbs): void {
    const steps = this.plan!.steps;
    const here = c.here(b);
    if (!here) { this.escape(s, c, b, t); return; }
    let cur = steps[this.at]!;
    // It landed: on the right floor it goes on, on another one it plans again.
    if (!cur.walk && here.comp === cur.to.comp && here.comp !== cur.from.comp) { this.at++; this.launched = 0; this.waiting = 0; cur = steps[this.at]!; }
    if (!cur) { this.drop(); return; }
    if (here.comp !== cur.from.comp && !(this.launched && s.now - this.launched < 250)) { this.drop(); return; }
    if (cur.walk) {
      let j = this.at;
      while (steps[j + 1]?.walk) j++;
      const to = steps[j]!.to, d = c.goalX(to, 0.05) - this.soon(b);
      if (Math.abs(c.goalX(to, 0) - b.x) < 18 || (Math.abs(d) < 11 && Math.abs(c.goalX(to, 0) - b.x) < 26)) { this.at = j + 1; this.waiting = 0; if (this.at < steps.length) this.walk(s, c, b, t); return; }
      t.x = steer(d);
      this.waiting ||= s.now;
      if (s.now - this.waiting > 9000) { this.log(`cannot walk to ${Math.round(to.x)}`); this.drop(); }
      return;
    }
    if (this.launched) {
      // The touch is on its way.
      if (s.now - this.launched < (this.hold > 0 ? 220 : 2600)) { t.x = steer(c.goalX(cur.to, 0.1) - this.soon(b)); t.up = this.hold > 0; return; }
      this.launched = 0;
      return;
    }
    this.waiting ||= s.now;
    const lead = this.lead, tries = [cur.hold, ...HOLDS.filter((h) => h !== cur.hold && h > 0)];
    const ok = (hold: number, l: number) => c.reach({ ...b }, cur!.to, hold, 0, 0, l, this.before.x, this.before.up) > 0;
    const off = c.goalX(cur.from, 0) - b.x;
    if (!this.before.up && Math.abs(off) < 34) for (const h of tries) {
      if (!ok(h, lead) || (this.misses < 3 && (!ok(h, lead + 3) || !ok(h, Math.max(0, lead - 2))))) continue;
      this.launched = s.now; this.hold = h; this.waiting = 0;
      t.x = steer(c.goalX(cur.to, 0.1) - this.soon(b)); t.up = h > 0;
      return;
    }
    if (Math.abs(off) > 7) t.x = steer(c.goalX(cur.from, 0) - this.soon(b));
    const patience = cur.from.lift >= 0 || cur.to.lift >= 0 ? 9500 : 1500;
    if (s.now - this.waiting > patience) { this.misses++; this.drop(); }
  }

  private fly(c: Cave, b: Body, t: Thumbs): void {
    const cur = this.plan?.steps[this.at], to = cur?.to;
    const lead = this.lead, bx = this.before.x, bu = this.before.up;
    if (to && !cur!.walk) {
      let best: { hold: number; aim: number; score: number } | null = null;
      for (const aim of [0, -22, 22]) {
        const good = HOLDS.map((h) => c.reach({ ...b }, to, h, 0, aim, lead, bx, bu) > 0);
        good.forEach((g, i) => {
          if (!g) return;
          const score = 2 + (good[i - 1] ?? g ? 1 : 0) + (good[i + 1] ?? g ? 1 : 0) - (aim ? 0.5 : 0) - i * 0.01;
          if (!best || score > best.score) best = { hold: HOLDS[i]!, aim, score };
        });
        if (best && (best as { score: number }).score > 3.5) break;
      }
      const go = best as { hold: number; aim: number } | null;
      if (go) { this.launched ||= this.lastNow; t.up = go.hold > 0; t.x = steer(c.goalX(to, 0.1) + go.aim - this.soon(b)); return; }
    }
    this.save(c, b, t, to);
  }
  /** No good way to the goal: any safe floor will do. */
  private save(c: Cave, b: Body, t: Thumbs, to?: Node): void {
    let top = -1e9;
    for (const x of [0, -1, 1, -0.45, 0.45]) for (const hold of [0, 14, 40, 76]) {
      const q = { ...b };
      let score = 0, out = !c.bad(q, 3);
      for (let i = 0; i < 170; i++) {
        c.step(q, i < this.lead ? this.before.x : x, i < this.lead ? this.before.up : i - this.lead < hold, (i + 1) / 60);
        if (c.bad(q, 3)) { if (out) { score = i - 1000; break; } } else out = true;
        if (q.ground && out && i > this.lead + 2) { score = 500 - (to ? Math.abs(c.goalX(to, 0) - q.x) * 0.3 : Math.abs(q.x - b.x) * 0.2) - q.y * 0.2 - (c.near(q) ? 0 : 60); break; }
      }
      if (score > top) { top = score; t.x = x; t.up = hold > 0; }
    }
  }
  /** The bee stands at a place without a node, for example between thorns: it jumps to a floor that is safe. */
  private escape(s: Seen, c: Cave, b: Body, t: Thumbs): void {
    this.drop();
    if (this.before.up) return;
    this.save(c, b, t);
    // If a jump does not start, the next one is a bit different.
    if (s.now % 3000 > 2500) t.x = -t.x;
  }

  // ---------------------------------------------------------------- goals
  private choose(s: Seen, c: Cave, b: Body): Plan | null {
    const here = c.here(b);
    if (!here) return null;
    const last = this.route[this.route.length - 1]!.chunk, chunk = s.chunk;
    const ends = (k: number) => this.route.filter((r) => r.chunk === k);
    const find = (name: string, x: number, y: number, w: number, h: number, budget?: number): Plan | null => {
      if (this.noWay.has(name)) return null;
      const p = c.search(here, (n, nx, ny) => (n.lift < 0 || Math.abs(y - ny) < 30) && Math.abs(nx - x) < w && Math.abs(ny - y) < h, x, budget);
      if (!p && !c.late) this.noWay.add(name);
      if (c.late) this.log(`late ${name}`);
      if (p && !p.steps.length) p.steps.push({ from: here, to: here, hold: 0, walk: true });
      return p;
    };
    const flower = (f: P) => find(`flower ${f.x}`, f.x, f.y - 8, 26, 38);
    const say = (what: string, p: Plan | null) => { if (p) { if (this.what !== what) this.log(`goal ${what} ${p.secs.toFixed(1)}s`); this.what = what; } return p; };
    const puzzle = (k: number): Plan | null => {
      for (const r of ends(k)) {
        const index = this.route.indexOf(r);
        if (r.do === 'lever') {
          const l = s.switches.find((q) => q.kind === 'lever' && Math.abs(q.x - r.x) < 40 && Math.abs(q.y - r.y) < 40);
          if (l && !l.on) { const p = find(`lever ${l.x}`, l.x, l.y, 18, 40); if (p) return say(`lever ${l.x}`, p); }
        }
        if (r.do === 'push' && (this.pushed.get(index) ?? 0) < 3) {
          const box = s.crates.find((q) => q.chunk === k);
          const shut = s.doors.some((d) => d.chunk === k && d.kind === 'door' && !d.open);
          if (box && Math.abs(box.x - r.x) > 14 && (shut || !s.switches.some((q) => q.kind === 'button' && q.chunk === k))) {
            this.pushing = { spot: r, index, dir: Math.sign(r.x - box.x), boxAt: box.x, since: s.now };
            const p = this.toBox(s, c, b);
            if (p) return p;
            this.pushing = null;
          }
        }
      }
      return null;
    };
    const full = s.flowers.filter((f) => f.full && !f.arena);
    if (!s.opened) {
      const x0 = ends(chunk)[0]!.x - 64, x1 = ends(chunk).at(-1)!.x + 64;
      let best: Plan | null = null, name = '';
      for (const f of full) if (f.x > x0 && f.x < x1 && !this.noWay.has(`flower ${f.x}`)) { const p = flower(f); if (p && p.secs < (best?.secs ?? 7)) { best = p; name = `flower ${f.x}`; } }
      if (best) return say(name, best);
    }
    const bossDoor = s.doors.find((d) => d.kind === 'bossdoor');
    if (chunk < last || (bossDoor ? bossDoor.open : s.exit?.open)) {
      const own = ends(chunk).at(-1)!;
      const to = bossDoor && chunk === last ? { x: bossDoor.x + 64 * 2.9, y: own.y } : chunk === last ? { x: s.exit!.x, y: s.exit!.y } : s.bee.x < own.x - 40 ? own : ends(chunk + 1)[0]!;
      const p = find(`on ${to.x}`, to.x, to.y + 12, 24, 40);
      if (p) return say(`on ${to.x}`, p);
      const q = puzzle(chunk);
      if (q) return q;
    } else {
      // The exit is still closed: go back for more flowers, the nearest first.
      for (const f of full.sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x)).slice(0, 5)) { const p = flower(f); if (p) return say(`back to flower ${f.x}`, p); }
      for (let k = chunk; k >= 0; k--) { const q = puzzle(k); if (q) return q; }
    }
    // Nothing works, so the robot rings the bell and starts the puzzle again.
    const bell = s.switches.find((q) => q.kind === 'bell' && q.chunk === chunk);
    if (bell) { this.pushed.clear(); return say('bell', c.search(here, (_n, x, y) => Math.abs(x - bell.x) < 26 && Math.abs(y - bell.y) < 40, bell.x)); }
    this.noWay.clear();
    this.log(`no way from ${Math.round(b.x)},${Math.round(b.y)}`);
    return null;
  }

  private toBox(s: Seen, c: Cave, b: Body): Plan | null {
    const g = this.pushing!, box = s.crates.find((q) => q.chunk === g.spot.chunk)!, here = c.here(b);
    if (!here) return null;
    const x = box.x - g.dir * 52;
    const p = c.search(here, (n, nx, ny) => n.lift < 0 && Math.abs(nx - x) < 14 && Math.abs(ny - box.y - 10) < 8, x);
    if (!p) { this.pushed.set(g.index, 9); this.pushing = null; return null; }
    if (this.what !== 'box') this.log(`goal box ${Math.round(box.x)} to ${g.spot.x}`);
    this.what = 'box';
    if (!p.steps.length) p.steps.push({ from: here, to: here, hold: 0, walk: true });
    return p;
  }
  /** Returns true while the bee stands at the box and pushes. */
  private push(s: Seen, t: Thumbs): boolean {
    const g = this.pushing!, b = s.bee, box = s.crates.find((q) => q.chunk === g.spot.chunk);
    if (!box) { this.pushing = null; return false; }
    const side = (box.x - b.x) * g.dir;
    if (Math.abs(b.y - box.y - 10) > 12 || side < 40 || side > 82) { g.since = s.now; return false; }
    if (Math.abs(box.x - g.boxAt) > 2) { g.boxAt = box.x; g.since = s.now; }
    if ((g.spot.x - box.x) * g.dir < 3 || s.now - g.since > 1300) {
      this.log(`box is at ${Math.round(box.x)}, goal ${g.spot.x}`);
      this.pushed.set(g.index, (this.pushed.get(g.index) ?? 0) + 1);
      this.pushing = null;
      this.drop();
      return false;
    }
    t.x = g.dir;
    return true;
  }

  // ---------------------------------------------------------------- fights
  /** Stings what is near. Returns true if the robot stands still for a fight. */
  private foe(s: Seen, t: Thumbs): boolean {
    const b = s.bee, ahead = (this.lead * 16.7) / 1000, c = this.world(s);
    const then = c.body(s, this.before.up);
    for (let i = 1; i <= this.lead; i++) c.step(then, this.before.x, this.before.up, i / 60);
    const near = s.enemies.map((q) => ({ q, dx: q.x + q.vx * ahead - then.x, dy: q.y + q.vy * ahead - then.y })).filter((k) => Math.hypot(k.dx, k.dy) < 500)
      .sort((p, q) => Math.hypot(p.dx, p.dy) - Math.hypot(q.dx, q.dy));
    const hit = (dx: number, dy: number, f: number) => Math.abs(dx - 37 * f) < 72 && Math.abs(dy - 4) < 55;
    const ready = s.now > this.nextSting;
    for (const k of near) if (hit(k.dx, k.dy, b.facing) && ready) { this.nextSting = s.now + 345; t.sting = true; break; }
    // A bear-bat behind rock does not come, so the robot goes on.
    const first = near.find((k) => c.sees(b, k.q));
    if (!first || s.enemies.length !== this.foes) { this.foeFrom = s.now; this.foes = s.enemies.length; }
    if (s.now - this.foeFrom > 7000) { this.foeSkip = s.now + 6000; this.foeFrom = s.now + 6000; }
    if (!first || !b.grounded || (this.launched && s.now - this.launched < 250)) return false;
    const here = c.here(c.body(s, false));
    if (!here || here.lift >= 0) return false;
    const close = Math.hypot(first.dx, first.dy) < 130;
    if (s.now < this.foeSkip && !close) return false;
    this.launched = 0;
    const f = Math.sign(first.dx) || 1;
    if (b.facing !== f && Math.abs(first.dx) > 14) t.x = 0.3 * f;
    // Away from the edge first.
    if (Math.abs(here.x - b.x) > 12 && !close) t.x = steer(here.x - then.x);
    this.waiting = 0;
    return true;
  }

  /** The giant bear-bat. The robot looks ahead what a touch does and leaves the place where the boss will be. */
  private boss(s: Seen, t: Thumbs): void {
    const b = s.bee, q = s.boss!, a = s.arena!, c = this.world(s), lead = this.lead;
    const dx = q.x - b.x, ax = Math.abs(dx), dir = Math.sign(dx) || 1;
    const helper = s.enemies.map((k) => ({ k, d: Math.hypot(k.x - b.x, k.y - b.y) })).sort((m, n) => m.d - n.d)[0];
    const mid = (a.x0 + a.x1) / 2;
    const ready = s.now > this.nextSting;
    const inAim = (x: number, y: number, tall: number) => Math.abs(y - b.y) < Math.abs(x - b.x) * 0.55 + tall;
    const fire = (x: number) => { const f = Math.sign(x - b.x) || 1; if (b.facing !== f) t.x = 0.3 * f; else if (ready) { t.sting = true; this.nextSting = s.now + 345; } };

    // What the robot wants to do if nothing comes.
    const hungry = b.honey < 5 || (b.honey < 30 && (q.safe || q.state === 'attack') && !(helper && helper.d < 260));
    const flowers = s.flowers.filter((f) => f.full && f.arena && Math.abs(f.x - q.x) > (q.y > a.floor - 170 ? 150 : 0));
    if (helper && helper.d < 280 && b.honey >= 5 && inAim(helper.k.x, helper.k.y, 20)) fire(helper.k.x);
    else if (helper && helper.d < 125) fire(helper.k.x);
    else if (hungry && flowers.length && this.fetch(s, c, t, flowers)) { /* on its way to a flower */ }
    else if (!b.grounded && this.plan) this.fly(c, c.body(s, this.before.up), t);
    else {
      this.drop();
      const shoot = !q.safe && b.honey >= 5 && ax < 640 && ax > 90 && inAim(q.x, q.y, 40);
      if (b.honey >= 35 && s.now > this.nextSticky && q.state === 'idle' && ax > 150 && ax < 480 && b.facing === dir && inAim(q.x, q.y, 30)) { t.sticky = true; this.nextSticky = s.now + 8400; }
      else if (shoot) fire(q.x);
      else {
        const room = dir > 0 ? b.x - a.x0 : a.x1 - b.x;
        if (ax < 330) t.x = room > 130 ? -dir : q.y < a.floor - 200 ? dir : 0;
        else if (ax > 470) t.x = dir * 0.8;
        else if (Math.abs(b.x - mid) > 420) t.x = Math.sign(mid - b.x) * 0.5;
        else if (b.facing !== dir) t.x = 0.3 * dir;
      }
    }

    // Look ahead.
    const risk = (x: number, hold: number): number => {
      const k = c.body(s, this.before.up);
      let bx = q.x, by = q.y, vx = q.vx, vy = q.vy, cost = 0, state = q.state;
      const bats = s.enemies.map((e) => ({ x: e.x, y: e.y }));
      for (let i = 0; i < 72; i++) {
        const ms = i * 16.7;
        c.step(k, i < lead ? this.before.x : x, i < lead ? this.before.up : i - lead < hold, (i + 1) / 60);
        if (q.stuck) { vx = 0; vy = by < a.floor - 56 ? 400 : 0; }
        else if (state === 'warn' && ms > q.left) { state = 'attack'; if (q.attack === 'dive') { const d = Math.hypot(k.x - bx, k.y - by) || 1; vx = ((k.x - bx) / d) * 420; vy = ((k.y - by) / d) * 420; } else vx = vy = 0; }
        else if (state === 'warn') { vx *= 0.9; vy = 0; }
        else if (state === 'attack' && q.state === 'attack' && ms > q.left) vx = vy = 0;
        bx += vx / 60; by = Math.min(by + vy / 60, a.floor - 55);
        if (!q.stuck && Math.abs(bx - k.x) < 92 && Math.abs(by + 6 - k.y) < 72) { cost += 1000 - i * 8; break; }
        for (const e of bats) {
          const d = Math.hypot(k.x - e.x, k.y - e.y) || 1;
          e.x += ((k.x - e.x) / d) * 1.7; e.y += ((k.y - e.y) / d) * 1.7;
          if (Math.abs(e.x - k.x) < 48 && Math.abs(e.y - k.y) < 44) { cost += 500 - i * 5; break; }
        }
        if (cost) break;
      }
      const gap = Math.abs(q.x - k.x);
      return cost * (b.safe ? 0.5 : 1) + Math.max(0, 260 - gap) * 0.3 + (Math.min(k.x - a.x0, a.x1 - k.x) < 110 ? 25 : 0) + (hold ? 12 : 0);
    };
    if (risk(t.x, t.up ? 60 : 0) < 300) return;
    let low = 1e9;
    for (const x of [0, -1, 1]) for (const hold of [0, 8, 30, 70]) { const r = risk(x, hold); if (r < low) { low = r; t.x = x; t.up = hold > 0; } }
    if (t.sting && Math.abs(t.x) > 0.15 && Math.sign(t.x) !== b.facing) { t.sting = false; this.nextSting = 0; }
    this.plan = null;
    this.launched = 0;
  }
  private fetch(s: Seen, c: Cave, t: Thumbs, flowers: P[]): boolean {
    const b = c.body(s, this.before.up);
    if (!s.bee.grounded) { if (!this.plan) return false; this.fly(c, b, t); return true; }
    if (!this.plan || this.at >= this.plan.steps.length || this.what !== 'honey') {
      const here = c.here(b);
      if (!here || s.now < this.nextTry) return false;
      this.drop();
      const f = flowers.sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0]!;
      this.plan = c.search(here, (_n, x, y) => Math.abs(x - f.x) < 34 && Math.abs(y - f.y + 8) < 38, f.x, 200);
      this.what = 'honey';
      if (!this.plan?.steps.length) { this.plan = null; this.nextTry = s.now + 500; return false; }
    }
    this.walk(s, c, b, t);
    return true;
  }
}
