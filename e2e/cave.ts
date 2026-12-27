import { mergeCells } from '../src/core/level';
import { platformPhase } from '../src/core/rules';
import { TILE, TUNING } from '../src/core/tuning';

/**
 * How the test robot thinks in a cave. It holds a small copy of the movement of the bee, plans a way with it,
 * and checks each jump before and during the flight. It only decides what the thumbs do.
 */
const B = TUNING.bee, DT = 1 / 60, MS = 1000 / 60, HALF = 20;
const HOLDS = [0, 5, 12, 20, 30, 45, 60, 76], LIFT_HOLDS = [0, 12, 30, 60, 76];

export interface P { x: number; y: number }
export interface Lift extends P { w: number; on: boolean; t: number; period: number; x0: number; y0: number; x1: number; y1: number }
export interface Scene {
  grid: string[];
  bee: P & { vx: number; vy: number; grounded: boolean; hurt: number; jumping: boolean; floatLeft: number; sinceGround: number };
  flowers: P[]; spikes: P[]; crates: P[];
  doors: { x: number; top: number; rows: number; open: boolean }[];
  platforms: Lift[];
}
export interface Body { x: number; y: number; vx: number; vy: number; ground: boolean; since: number; jumping: boolean; float: number; was: boolean; wanted: number; hurt: number; lift: number }
interface Rect { l: number; t: number; r: number; b: number; thin: boolean }
/** A place to stand: on the ground (lift -1) or on a platform. For a platform, x is the distance from its left end. */
interface Node { id: number; x: number; y: number; lift: number; comp: number; ways?: Way[] }
interface Way { to: Node; hold: number; walk: boolean; secs: number }
export interface Step { from: Node; to: Node; hold: number; walk: boolean }
export interface Plan { steps: Step[]; secs: number }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class Cave {
  readonly key: string;
  private rects: Rect[] = [];
  private boxes = new Map<number, Rect[]>();
  private spikes: P[];
  private lifts: Lift[];
  nodes: Node[] = [];
  private height: number;
  private liftNodes: Node[] = [];

  static key(s: Scene): string {
    return JSON.stringify([s.doors.map((d) => +d.open), s.crates.map((c) => Math.round(c.x / 3)), s.platforms.map((p) => +p.on)]);
  }
  constructor(s: Scene) {
    this.key = Cave.key(s);
    this.height = s.grid.length * TILE;
    const add = (l: number, t: number, r: number, b: number, thin = false) => this.rects.push({ l, t, r, b, thin });
    for (const q of mergeCells(s.grid, '#')) add(q.x, q.y, q.x + q.w, q.y + q.h);
    for (const d of s.doors) if (!d.open) add(d.x - TILE / 2 + 6, d.top * TILE, d.x + TILE / 2 - 6, (d.top + d.rows) * TILE);
    for (const q of mergeCells(s.grid, '=')) add(q.x, q.y, q.x + q.w, q.y + 14, true);
    for (const f of s.flowers) add(f.x - 24, f.y - 10, f.x + 24, f.y + 2, true);
    for (const c of s.crates) add(c.x - 29, c.y - 30, c.x + 29, c.y + 30);
    this.rects.forEach((q) => { for (let k = Math.floor((q.l - 24) / 128); k <= Math.floor((q.r + 24) / 128); k++) { const list = this.boxes.get(k); if (list) list.push(q); else this.boxes.set(k, [q]); } });
    this.spikes = s.spikes;
    this.lifts = s.platforms;
    this.stand(s);
  }

  // ---------------------------------------------------------------- the copy of the world
  liftAt(i: number, secs: number): P {
    const p = this.lifts[i]!, k = platformPhase(p.t + (p.on ? secs : 0), p.period);
    return { x: p.x0 + (p.x1 - p.x0) * k, y: p.y0 + (p.y1 - p.y0) * k };
  }
  /** The state of the platforms is taken anew at each look. `secs` counts from that moment. */
  sync(s: Scene): void { this.lifts = s.platforms; }

  /** One step of 1/60 second, like bee.ts and the physics engine do it. `secs` is the time at its end. */
  step(b: Body, x: number, up: boolean, secs: number): void {
    const grounded = b.ground;
    if (b.hurt <= 0) {
      const want = Math.abs(x) < 0.15 ? 0 : x * B.walkSpeed, rate = (want === 0 ? B.drag : B.accel) * DT;
      b.vx += clamp(want - b.vx, -rate, rate);
    } else b.hurt -= MS;
    if (grounded) { b.since = 0; b.float = B.floatMs; b.jumping = false; } else b.since += MS;
    if (up && !b.was) b.wanted = 0; else b.wanted += MS;
    b.was = up;
    if (b.wanted < B.jumpBufferMs && b.since < B.coyoteMs && !b.jumping) { b.vy = -B.jumpSpeed; b.jumping = true; b.wanted = 1e9; }
    else {
      b.vy += B.gravity * DT;
      if (b.jumping && !up && b.vy < -200) b.vy *= 0.86;
      if (up && b.vy > B.floatSpeed && b.float > 0 && !grounded) { b.vy = B.floatSpeed; b.float -= MS; }
      b.vy = Math.min(b.vy, B.maxFall);
    }
    const mx = b.vx * DT, my = b.vy * DT;
    b.x += mx; b.y += my; b.ground = false; b.lift = -1;
    const list = this.boxes.get(Math.floor(b.x / 128));
    const over = (q: Rect) => b.x + HALF > q.l && b.x - HALF < q.r && b.y + HALF > q.t && b.y - HALF < q.b;
    if (list) for (const q of list) {
      if (!over(q)) continue;
      if (my > 0) { const o = b.y + HALF - q.t; if (o <= my + 4) { b.y -= o; b.vy = 0; b.ground = true; } }
      else if (my < 0 && !q.thin) { const o = q.b - (b.y - HALF); if (o <= 4 - my) { b.y += o; b.vy = 0; } }
      if (q.thin || !over(q)) continue;
      if (mx > 0) { const o = b.x + HALF - q.l; if (o <= mx + 4) { b.x -= o; b.vx = 0; } }
      else if (mx < 0) { const o = q.r - (b.x - HALF); if (o <= 4 - mx) { b.x += o; b.vx = 0; } }
    }
    for (let i = 0; i < this.lifts.length; i++) {
      const p = this.lifts[i]!;
      if (b.x < Math.min(p.x0, p.x1) - 30 || b.x > Math.max(p.x0, p.x1) + p.w + 30) continue;
      const a = this.liftAt(i, secs), z = this.liftAt(i, secs - DT), dy = a.y - z.y;
      if (b.x + HALF <= a.x || b.x - HALF >= a.x + p.w || b.y + HALF <= a.y || b.y - HALF >= a.y + 24 || my <= dy) continue;
      const o = b.y + HALF - a.y;
      if (o <= Math.abs(my) + Math.abs(dy) + 4) { b.y -= o; b.vy = dy / DT; b.x += a.x - z.x; b.ground = true; b.lift = i; }
    }
  }
  bad(b: Body, extra = 5): boolean {
    if (b.y > this.height - 10) return true;
    for (const k of this.spikes) if (Math.abs(k.x - b.x) < 41 + extra && Math.abs(k.y + 16 - b.y) < 32 + extra) return true;
    return false;
  }
  body(s: Scene, up: boolean): Body {
    const b = s.bee;
    return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, ground: b.grounded, since: b.sinceGround, jumping: b.jumping, float: b.floatLeft, was: up, wanted: 1e9, hurt: b.hurt, lift: -1 };
  }
  private rest(x: number, y: number): Body { return { x, y, vx: 0, vy: 0, ground: true, since: 0, jumping: false, float: B.floatMs, was: false, wanted: 1e9, hurt: 0, lift: -1 }; }

  /**
   * Flies or walks to a place: the stick points to it, and Up is held for `hold` steps.
   * Returns the number of steps, or 0 if the bee does not get there.
   */
  reach(b: Body, to: Node, hold: number, secs: number, aim = 0, lead = 0, was = 0, wasUp = false, limit = 200): number {
    let still = 0;
    for (let i = 0; i < limit; i++) {
      const now = secs + (i + 1) * DT;
      let x = was, up = wasUp;
      if (i >= lead) {
        const tx = this.goalX(to, now) + aim * (b.ground && i > lead + 3 ? 0 : 1);
        x = steer(tx - b.x);
        up = i - lead < hold;
      }
      const px = b.x;
      this.step(b, x, up, now);
      if (this.bad(b)) return 0;
      if (b.ground && i > lead + 2) {
        const ty = to.lift < 0 ? to.y : this.liftAt(to.lift, now).y - HALF;
        if (Math.abs(b.y - ty) < 4 && (to.lift < 0 ? b.lift < 0 : b.lift === to.lift) && Math.abs(b.x - this.goalX(to, now)) < 13) return i + 1;
        still = Math.abs(b.x - px) < 0.4 ? still + 1 : 0;
        if (still > 9) return 0;
        // On a wrong floor.
        if (hold > 0 && i > lead + 6 && Math.abs(b.y - ty) > 40) return 0;
      }
    }
    return 0;
  }
  goalX(n: Node, secs: number): number { return n.lift < 0 ? n.x : this.liftAt(n.lift, secs).x + n.x; }

  /** True if no rock is between two points. */
  sees(p: P, q: P): boolean {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 16);
    for (let k = 1; k < n; k++) {
      const x = p.x + ((q.x - p.x) * k) / n, y = p.y + ((q.y - p.y) * k) / n;
      if ((this.boxes.get(Math.floor(x / 128)) ?? []).some((r) => !r.thin && x > r.l && x < r.r && y > r.t && y < r.b)) return false;
    }
    return true;
  }

  /** True if the bee stands well on a floor and not on its edge. */
  near(b: P): boolean { return this.nodes.some((n) => Math.abs(n.y - b.y) < 5 && Math.abs(n.x - b.x) < 15); }

  // ---------------------------------------------------------------- places to stand
  private free(x: number, y: number): boolean {
    const list = this.boxes.get(Math.floor(x / 128)) ?? [];
    return !list.some((q) => !q.thin && x + 19.5 > q.l && x - 19.5 < q.r && y + 19.5 > q.t && y - 19.5 < q.b) && !this.spikes.some((k) => Math.abs(k.x - x) < 46 && Math.abs(k.y + 16 - y) < 38);
  }
  private stand(s: Scene): void {
    const all: Node[] = [];
    const add = (x: number, top: number) => { if (this.free(x, top - HALF) && !all.some((n) => Math.abs(n.x - x) < 5 && Math.abs(n.y - top + HALF) < 2)) all.push({ id: 0, x, y: top - HALF, lift: -1, comp: -1 }); };
    s.grid.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '=' || (row[c] === '#' && r > 0 && s.grid[r - 1]![c] !== '#')) { add(c * TILE + 21, r * TILE); add(c * TILE + 43, r * TILE); } });
    for (const f of s.flowers) add(f.x, f.y - 10);
    for (const c of s.crates) { add(c.x - 14, c.y - 30); add(c.x + 14, c.y - 30); add(c.x - 52, c.y + 30); add(c.x + 52, c.y + 30); }
    // A place beside a box can hang in the air.
    this.nodes = all.filter((n) => (this.boxes.get(Math.floor(n.x / 128)) ?? []).some((q) => Math.abs(q.t - n.y - HALF) < 3 && n.x + 14 > q.l && n.x - 14 < q.r)).sort((p, q) => p.y - q.y || p.x - q.x);
    let comp = 0;
    this.nodes.forEach((n, i) => {
      const p = this.nodes[i - 1];
      const joined = p && Math.abs(p.y - n.y) < 3 && n.x - p.x < 47 && this.free((n.x + p.x) / 2, n.y);
      n.comp = joined ? p.comp : ++comp;
      n.id = i;
    });
    this.lifts.forEach((p, i) => { for (const o of [26, p.w / 2, p.w - 26]) this.liftNodes.push({ id: this.nodes.length + this.liftNodes.length, x: o, y: 0, lift: i, comp: -2 - i }); });
  }

  // ---------------------------------------------------------------- the ways between them
  /** Checks a jump three times, with small errors in the place and the time. */
  private sure(x: number, y: number, to: Node, hold: number): boolean {
    for (const [ox, oh] of [[-9, -2], [9, 3]] as const) {
      if (!this.free(x + ox, y)) continue;
      if (hold === 0 ? !this.reach(this.rest(x + ox, y), to, 0, 0) : !this.reach(this.rest(x + ox, y), to, Math.max(1, hold + oh), 0)) return false;
    }
    return true;
  }
  private targets(x: number, y: number, comp: number, up = 138, wide = 430): Node[] {
    const by = new Map<number, Node[]>();
    for (const n of this.nodes) if (n.comp !== comp && Math.abs(n.x - x) < wide && n.y - y > -up) { const l = by.get(n.comp); if (l) l.push(n); else by.set(n.comp, [n]); }
    const out: Node[] = [];
    for (const l of by.values()) out.push(...l.sort((p, q) => Math.abs(p.x - x) - Math.abs(q.x - x)).slice(0, 6));
    return out;
  }
  private ways(n: Node): Way[] {
    if (n.ways) return n.ways;
    const out: Way[] = [];
    for (const d of [-1, 1]) { const m = this.nodes[n.id + d]; if (m && m.comp === n.comp) out.push({ to: m, hold: 0, walk: true, secs: Math.abs(m.x - n.x) / B.walkSpeed }); }
    for (const m of this.targets(n.x, n.y, n.comp)) {
      let weak: Way | null = null, found = false;
      for (const hold of HOLDS) {
        if (hold === 0 && m.y < n.y + 4) continue;
        const k = this.reach(this.rest(n.x, n.y), m, hold, 0);
        if (!k) continue;
        if (this.sure(n.x, n.y, m, hold)) { out.push({ to: m, hold, walk: false, secs: k * DT + 0.25 }); found = true; break; }
        weak ??= { to: m, hold, walk: false, secs: k * DT + 4 };
      }
      if (!found && weak) out.push(weak);
    }
    return (n.ways = out);
  }
  /** Ways onto a platform and down from it. They depend on the time. */
  private liftWays(n: Node, secs: number): Way[] {
    const out: Way[] = [];
    const put = (to: Node, delays: number[], x: (t: number) => number, y: (t: number) => number) => {
      for (const d of delays) {
        const t = secs + d, bx = x(t), by = y(t);
        if (Math.abs(this.goalX(to, t + 0.6) - bx) > 420) continue;
        const ty = to.lift < 0 ? to.y : Math.max(this.liftAt(to.lift, t + 0.4).y, this.liftAt(to.lift, t + 1).y) - HALF;
        if (ty < by - 145) continue;
        for (const hold of LIFT_HOLDS) {
          if (hold === 0 && ty < by - 4) continue;
          const from = () => this.rest(bx, by);
          const k = this.reach(from(), to, hold, t);
          if (!k) continue;
          if (!this.reach({ ...from(), x: bx - 6 }, to, hold, t + 0.08) || !this.reach({ ...from(), x: bx + 6 }, to, hold + 2, t - 0.05)) continue;
          out.push({ to, hold, walk: false, secs: d + k * DT + 0.4 });
          return;
        }
      }
    };
    const delays = (i: number) => (this.lifts[i]!.on ? Array.from({ length: Math.ceil(this.lifts[i]!.period / 0.25) }, (_, k) => k * 0.25) : [0]);
    if (n.lift < 0) {
      for (const m of this.liftNodes) {
        const p = this.lifts[m.lift]!, l = Math.min(p.x0, p.x1), r = Math.max(p.x0, p.x1) + p.w;
        const away = Math.max(l - n.x, n.x - r, 0), next = this.nodes[n.id + (n.x < l ? 1 : -1)];
        // From the same floor only the places near the platform count.
        if (away > 260 || (away > 70 && next?.comp === n.comp) || Math.max(p.y0, p.y1) - HALF < n.y - 138) continue;
        put(m, delays(m.lift), () => n.x, () => n.y);
      }
    } else {
      const p = this.lifts[n.lift]!;
      for (const m of this.liftNodes) if (m.lift === n.lift && m !== n) out.push({ to: m, hold: 0, walk: true, secs: Math.abs(m.x - n.x) / B.walkSpeed + 0.1 });
      const seen = new Map<number, number>();
      for (const m of this.targets((p.x0 + p.x1) / 2 + n.x, Math.min(p.y0, p.y1) - HALF, -99, 138, 430 + Math.abs(p.x1 - p.x0) / 2)) {
        if ((seen.get(m.comp) ?? 0) >= 2) continue;
        const had = out.length;
        put(m, delays(n.lift), (t) => this.goalX(n, t), (t) => this.liftAt(n.lift, t).y - HALF);
        if (out.length > had) seen.set(m.comp, (seen.get(m.comp) ?? 0) + 1);
      }
    }
    return out;
  }

  /** Where the bee stands now, as a node. */
  here(b: Body): Node | null {
    if (!b.ground) return null;
    for (let i = 0; i < this.lifts.length; i++) {
      const p = this.lifts[i]!, a = this.liftAt(i, 0);
      if (b.x > a.x - 16 && b.x < a.x + p.w + 16 && Math.abs(b.y + HALF - a.y) < 8) return this.liftNodes.filter((n) => n.lift === i).sort((m, n) => Math.abs(a.x + m.x - b.x) - Math.abs(a.x + n.x - b.x))[0]!;
    }
    const list = this.nodes.filter((n) => Math.abs(n.y - b.y) < 5 && Math.abs(n.x - b.x) < 60).sort((m, n) => Math.abs(m.x - b.x) - Math.abs(n.x - b.x));
    return list.find((n) => this.reach({ ...b }, n, 0, 0, 0, 0, 0, false, 80)) ?? list[0] ?? null;
  }

  /** True if the last search had not enough time. */
  late = false;
  /** The quickest way to a place that fulfils `goal`. */
  search(from: Node, goal: (n: Node, x: number, y: number) => boolean, gx: number, budgetMs = 1500): Plan | null {
    this.late = false;
    const end = Date.now() + budgetMs, x0 = Math.min(this.goalX(from, 0), gx) - 1000, x1 = Math.max(this.goalX(from, 0), gx) + 1000;
    const best = new Map<number, number>([[from.id, 0]]), back = new Map<number, Step>(), done = new Set<number>();
    const open: { n: Node; g: number; f: number }[] = [{ n: from, g: 0, f: 0 }];
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (open[i]!.f < open[k]!.f) k = i;
      const { n, g } = open.splice(k, 1)[0]!;
      if (done.has(n.id)) continue;
      done.add(n.id);
      const nx = this.goalX(n, g), ny = n.lift < 0 ? n.y : this.liftAt(n.lift, g).y - HALF;
      if (goal(n, nx, ny)) {
        const steps: Step[] = [];
        for (let id = n.id; back.has(id); ) { const s = back.get(id)!; steps.unshift(s); id = s.from.id; }
        return { steps, secs: g };
      }
      if (Date.now() > end) { this.late = true; return null; }
      for (const w of [...(n.lift < 0 ? this.ways(n) : []), ...(this.lifts.length ? this.liftWays(n, g) : [])]) {
        const wx = this.goalX(w.to, g + w.secs);
        if (done.has(w.to.id) || wx < x0 || wx > x1) continue;
        const c = g + w.secs;
        if (c >= (best.get(w.to.id) ?? 1e9)) continue;
        best.set(w.to.id, c);
        back.set(w.to.id, { from: n, to: w.to, hold: w.hold, walk: w.walk });
        open.push({ n: w.to, g: c, f: c + Math.abs(wx - gx) / B.walkSpeed });
      }
    }
    return null;
  }
}

export function steer(d: number): number { return Math.abs(d) < 5 ? 0 : Math.sign(d) * clamp(Math.abs(d) / 38, 0.18, 1); }
export { HOLDS };
export type { Node };
