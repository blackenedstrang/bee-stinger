/**
 * Things that the bee makes of honey: a wall, a step, and a honey bear. They melt after a while.
 * The bee itself can always walk through its own honey, so no shape can lock it in. Only a step carries it.
 */
import { clamp } from './math';
import { T } from './tuning';
import type { Bee, Bouncer, Chest, Door, Foe, Ghost, News, Post, Shape, ShapeKind, Slice, Solid, Switch, Vec } from './types';

export const SHAPES: readonly ShapeKind[] = ['wall', 'step', 'bear'];

/** The part of the world that the shapes need. */
export interface Place {
  readonly bee: Bee; readonly time: number; readonly phase: 'way' | 'fight' | 'over' | 'done'; readonly endZ: number;
  readonly doors: readonly Door[]; readonly solids: readonly Solid[]; readonly switches: readonly Switch[]; readonly bouncers: readonly Bouncer[]; readonly posts: readonly Post[]; readonly foes: readonly Foe[];
  readonly chest: Chest | null; readonly arena: { z0: number; z1: number };
  slice(z: number): Slice; ground(x: number, z: number): number;
  /** The place that carries a thing at (x, z), if its feet are at y or above. */
  support(x: number, y: number, z: number): number;
  sfx(name: string, at?: Vec): void; burst(look: Extract<News, { type: 'burst' }>['look'], at: Vec, up?: number): void; say(line: string): void;
}

/** Where a point is, seen from the shape: to its right, and in front of it. */
const local = (s: { x: number; z: number; yaw: number }, p: { x: number; z: number }): { side: number; ahead: number } => {
  const dx = p.x - s.x, dz = p.z - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return { side: dx * c - dz * n, ahead: -dx * n - dz * c };
};

export class Sculpt {
  shapes: Shape[] = [];
  ghost: Ghost | null = null;
  private id = 1; private poorAt = -99;
  constructor(private w: Place) {}

  // ---------- where a shape can stand ----------
  /** The place in front of the bee. If something is in the way there, a little nearer or farther. */
  where(kind: ShapeKind): Ghost {
    let first: Ghost | null = null, ahead: number = T.sculpt[kind].ahead;
    // A wall stands between the bee and an enemy that is already near.
    if (kind === 'wall') for (const f of this.w.foes) if (f.state !== 'down') { const q = local(this.w.bee, f); if (Math.abs(q.side) < T.sculpt.wall.w / 2 && q.ahead > 2.5) ahead = Math.min(ahead, Math.max(2.4, q.ahead - 1.7)); }
    for (const more of [0, -0.6, 0.7, 1.5]) {
      const g = this.at(kind, ahead + more);
      if (g.ok) return g;
      first ??= g;
    }
    return first!;
  }
  private at(kind: ShapeKind, ahead: number): Ghost {
    const { w } = this, b = w.bee, S = T.sculpt[kind], c = Math.abs(Math.cos(b.yaw)), n = Math.abs(Math.sin(b.yaw));
    const wide = (c * S.w + n * S.d) / 2, deep = (n * S.w + c * S.d) / 2;
    const z = b.z - Math.cos(b.yaw) * ahead, s = w.slice(z), x = clamp(b.x - Math.sin(b.yaw) * ahead, s.cx - s.half + wide, s.cx + s.half - wide), under = w.ground(x, z);
    const g: Ghost = { kind, x, y: under, z, yaw: b.yaw, foot: under, ok: false, why: 'place' };
    const floor = w.support(b.x, b.y, b.z);
    if (kind === 'step') {
      // Over a gap it is a bridge at the height of the feet. On the ground it is a step, and on a step it is the next step of a stair.
      const stands = b.grounded && b.y - w.ground(b.x, b.z) > 0.6;
      g.y = s.pit ? (b.grounded ? b.y : s.floor) : (stands ? Math.max(under, b.y) : under) + S.h;
      if (s.pit) g.foot = g.y - 1.6;
      if (g.y + 2.4 > s.ceil) return g;
      if (this.shapes.some((o) => o.kind === 'step' && Math.abs(o.y - g.y) < 0.8 && Math.hypot(o.x - x, o.z - z) < 1.8)) return g;
    } else {
      g.y = g.foot = w.support(x, Math.max(floor, Math.min(b.y, floor + 1)), z);
      if (s.pit && g.y < s.floor - 1.5) return g;
      // A bee high in the air gets a wall that hangs in the air. On the ground it would stop nothing.
      if (kind === 'wall' && b.flying && b.y - g.y > 2) g.y = b.y - 0.7;
    }
    const near = (p: { x: number; z: number }, r: number): boolean => { const q = local(g, p); return Math.hypot(Math.max(0, Math.abs(q.side) - S.w / 2), Math.max(0, Math.abs(q.ahead) - S.d / 2)) < r; };
    if (near(b, 0.5)) return g;                                     // Not on the bee, for example when a wall of the cave pushes it back.
    if (z > 3 - deep || z < w.endZ + 2 + deep) return g;
    if (w.doors.some((d) => Math.abs(z - d.z) < deep + 1.4 || (d.open < 0.75 && (d.z - z) * (d.z - b.z) < 0))) return g;
    if (w.phase === 'fight' && (z < w.arena.z1 + 1.5 + deep || z > w.arena.z0 - 1.5 - deep)) return g;
    if (w.solids.some((p) => near(p, p.r + 0.1)) || w.switches.some((p) => near(p, 1.4)) || w.bouncers.some((p) => near(p, 1.5)) || w.posts.some((p) => near(p, 0.6)) || (w.chest && near(w.chest, 0.9))) return g;
    g.ok = b.honey >= S.cost; g.why = g.ok ? '' : 'honey';
    return g;
  }

  put(kind: ShapeKind): boolean {
    const { w } = this, g = this.where(kind), S = T.sculpt[kind];
    if (!g.ok) {
      w.sfx('empty');
      if (g.why === 'honey' && w.time - this.poorAt > 6) { this.poorAt = w.time; w.say('low_honey'); }
      return false;
    }
    w.bee.honey -= S.cost;
    // The oldest shape makes room, but never the one that carries the bee.
    if (this.shapes.length >= T.sculpt.most) { const old = this.shapes.find((s) => !this.carries(s)) ?? this.shapes[0]!; old.t = old.life; this.melt(old); this.shapes = this.shapes.filter((s) => s !== old); }
    this.shapes.push({ id: this.id++, kind, x: g.x, y: g.y, z: g.z, yaw: g.yaw, t: 0, life: S.life, foot: g.foot, hit: 9 });
    w.sfx('sculpt'); w.burst('honey', g, kind === 'step' ? 0 : 1);
    return true;
  }
  private carries(s: Shape): boolean { return s.kind === 'step' && this.on(s, this.w.bee, 0.3) && Math.abs(this.w.bee.y - s.y) < 0.6; }
  private on(s: Shape, p: { x: number; z: number }, more: number): boolean { const q = local(s, p), S = T.sculpt[s.kind]; return Math.abs(q.side) < S.w / 2 + more && Math.abs(q.ahead) < S.d / 2 + more; }
  private melt(s: Shape): void { this.w.burst('honey', s, s.kind === 'step' ? 0 : 0.8); this.w.sfx('melt', s); }

  step(dt: number, wheel: 'open' | ShapeKind | undefined): void {
    this.shapes = this.shapes.filter((s) => {
      const warn = s.life - T.sculpt.warn, before = s.t;
      s.t += dt; s.hit += dt;
      if (before < warn && s.t >= warn) this.w.sfx('drip', s);
      if (s.t >= s.life) { this.melt(s); return false; }
      if (s.kind !== 'step' && this.on(s, this.w.bee, 0.5) && this.w.bee.y < s.y + T.sculpt[s.kind].h && this.w.bee.y + 1.4 > s.y) s.hit = 0;
      return true;
    });
    this.ghost = wheel && wheel !== 'open' ? this.where(wheel) : null;
  }
  /** After a lost life the old shapes are gone. */
  clear(): void { this.shapes = []; this.ghost = null; }

  // ---------- what a shape does ----------
  /** The top of a step under this place, or the ground that came in. */
  support(x: number, y: number, z: number, g: number): number {
    for (const s of this.shapes) if (s.kind === 'step' && y > s.y - 0.7 && this.on(s, { x, z }, 0.3)) g = Math.max(g, s.y);
    return g;
  }
  /** A wall keeps bears out: it pushes `o` back to its side. Returns the wall that it touched. */
  block(o: Vec, r: number, high: number): Shape | null {
    for (const s of this.shapes) {
      if (s.kind !== 'wall' || o.y > s.y + T.sculpt.wall.h - 0.2 || o.y + high < s.y) continue;
      const q = local(s, o), need = T.sculpt.wall.d / 2 + r;
      if (Math.abs(q.side) > T.sculpt.wall.w / 2 + r * 0.6 || Math.abs(q.ahead) >= need) continue;
      const by = (q.ahead < 0 ? -need : need) - q.ahead;
      o.x -= Math.sin(s.yaw) * by; o.z -= Math.cos(s.yaw) * by;
      return s;
    }
    return null;
  }
  /** Stops a rock or black goo. A honey bear also gets hit, and then it melts sooner. */
  stops(p: Vec, r: number): boolean {
    for (const s of this.shapes) {
      if (s.kind === 'step') continue;
      const S = T.sculpt[s.kind];
      if (p.y < s.y - r || p.y > s.y + S.h + r || !this.on(s, p, r)) continue;
      s.hit = 0; if (s.kind === 'bear') s.t += 2;
      return true;
    }
    return false;
  }
  /** True if a wall stands between the middle of a ground wave and the bee. */
  shelters(from: Vec, b: Vec): boolean {
    return this.shapes.some((s) => {
      if (s.kind !== 'wall') return false;
      const p = local(s, from), q = local(s, b);
      if (p.ahead * q.ahead >= 0 || b.y > s.y + T.sculpt.wall.h) return false;
      const t = p.ahead / (p.ahead - q.ahead), hit = Math.abs(p.side + (q.side - p.side) * t) < T.sculpt.wall.w / 2 + 0.4;
      if (hit) s.hit = 0;
      return hit;
    });
  }
  /** The honey bear that draws an enemy at this place, or null. */
  lure(o: Vec, far: number = T.sculpt.lure): Shape | null {
    let best: Shape | null = null;
    for (const s of this.shapes) { const d = Math.hypot(s.x - o.x, s.z - o.z); if (s.kind === 'bear' && d < far) { far = d; best = s; } }
    return best;
  }
  /** A bear eats from the honey bear. */
  lick(s: Shape, dt: number): void { if (s.hit > 0.7) { s.hit = 0; this.w.sfx('lick', s); } s.t += T.sculpt.lick * dt; }
  /** A boss runs into a shape or lands on it. True if something broke. */
  smash(o: Vec, r: number): boolean {
    const n = this.shapes.length;
    this.shapes = this.shapes.filter((s) => { if (s.kind === 'step' || !this.on(s, o, r) || o.y > s.y + T.sculpt[s.kind].h) return true; this.melt(s); this.w.burst('honey', s, 1.6); return false; });
    return this.shapes.length < n;
  }
}
