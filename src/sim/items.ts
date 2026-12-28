/**
 * The items of a level: where they are, and what they do. The places are chosen by hand: an item stands before a hard part,
 * or at a side that only a curious bee visits. No level needs an item, and no item gives points.
 */
import type { Course } from './course';
import { canFly, type LevelDef } from './levels';
import { clamp, seeded, yawTo } from './math';
import { T } from './tuning';
import type { Bee, Boss, Chest, Drop, Flower, Foe, Gear, Helper, Item, ItemKind, News, Slice, Vec } from './types';

/** What, in which zone, how far into it (0 to 1), how far to the side (-1 to 1), and how high. `ledge`: it stands on a platform of its own. */
type Place = readonly [what: ItemKind | 'chest', zone: number, t: number, side: number, up: number, ledge?: 'ledge'];

export const PLACES: Readonly<Record<number, readonly Place[]>> = {
  1: [['shield', 2, 0.1, 0.25, 2.2], ['magnet', 5, 0.05, 0, 2.2], ['whistle', 6, 0.12, -0.2, 2.2], ['key', 3, 0.42, -0.75, 7], ['chest', 5, 0.5, 0.95, 0]],
  2: [['shield', 2, 0.1, 0, 1.1], ['heart', 2, 0.93, 0.3, 1.1], ['bubble', 3, 0.08, 0, 1.2], ['magnet', 1, 0.1, 0, 1.1], ['gold', 5, 0.93, 0.35, 1.1], ['key', 4, 0.5, -0.8, 3, 'ledge'], ['chest', 5, 0.5, 0.95, 0]],
  3: [['super', 1, 0.12, 0, 2.2], ['magnet', 3, 0.1, 0.2, 2.2], ['whistle', 4, 0.12, 0.2, 2.2], ['heart', 6, 0.94, 0, 2.2], ['key', 3, 0.62, -0.5, 9], ['chest', 5, 0.3, 0.95, 0]],
  4: [['shield', 2, 0.1, 0, 1.1], ['super', 7, 0.1, 0, 1.1], ['bubble', 6, 0.08, 0, 1.2], ['gold', 5, 0.92, -0.3, 1.1], ['heart', 5, 0.95, 0.35, 1.1], ['key', 4, 0.45, 0, 4.6], ['chest', 5, 0.55, 0.95, 0]],
  5: [['magnet', 1, 0.08, 0, 2.2], ['heart', 2, 0.94, 0.2, 2.2], ['whistle', 5, 0.1, 0, 2.2], ['super', 7, 0.1, 0, 2.2], ['key', 3, 0.45, 0.95, 1.2], ['chest', 6, 0.75, -0.7, 8, 'ledge']],
  6: [['shield', 2, 0.1, 0, 1.1], ['gold', 5, 0.93, 0.3, 1.1], ['super', 6, 0.1, 0, 1.1], ['bubble', 4, 0.08, 0, 1.2], ['heart', 6, 0.94, -0.3, 1.1], ['key', 3, 0.22, 0.8, 3, 'ledge'], ['chest', 6, 0.45, -0.95, 0]],
  7: [['shield', 2, 0.1, 0, 2.2], ['super', 3, 0.1, 0, 2.2], ['heart', 3, 0.94, 0.2, 2.2], ['whistle', 5, 0.1, 0, 2.2], ['gold', 7, 0.9, -0.3, 2.2], ['key', 1, 0.6, -0.6, 9], ['chest', 6, 0.5, 0.95, 0]],
  8: [['whistle', 1, 0.1, 0, 2.2], ['shield', 4, 0.1, 0, 2.2], ['magnet', 6, 0.06, 0, 2.2], ['super', 7, 0.1, 0, 2.2], ['heart', 8, 0.94, 0.2, 2.2], ['key', 3, 0.5, 0.75, 1.2], ['chest', 5, 0.72, -0.7, 8, 'ledge']],
  9: [['shield', 2, 0.1, 0, 2.2], ['whistle', 4, 0.1, 0, 2.2], ['heart', 4, 0.94, 0, 2.2], ['super', 6, 0.1, 0, 2.2], ['gold', 8, 0.95, 0.2, 2.2], ['key', 5, 0.5, 0.9, 7], ['chest', 8, 0.5, -0.8, 8, 'ledge']],
  10: [['shield', 1, 0.08, 0, 2.2], ['whistle', 3, 0.1, 0, 2.2], ['super', 4, 0.1, 0, 2.2], ['heart', 4, 0.94, 0.3, 2.2], ['gold', 4, 0.94, -0.3, 2.2], ['key', 2, 0.45, -0.95, 1.2], ['chest', 3, 0.6, 0.95, 0]],
};

/** The level where the player meets a thing for the first time. Only there a friend explains it. */
export const FIRST: Partial<Record<ItemKind | 'chest', number>> = {};
for (const n of Object.keys(PLACES).map(Number).sort((a, b) => a - b)) for (const [what] of PLACES[n]!) FIRST[what] ??= n;

/** In the endless mode the same places come up in other worlds: before a zone, in the middle of the way. */
function endless(def: LevelDef): Place[] {
  const rng = seeded(def.seed * 7 + 3), fly = canFly(def.theme), out: Place[] = [], left = def.zones.map((_, i) => i + 1);
  const kinds: ItemKind[] = ['shield', 'heart', 'super', 'magnet', 'whistle', 'gold'];
  for (let k = 0; k < 3 && left.length; k++) {
    const zone = left.splice(Math.floor(rng() * left.length), 1)[0]!, pit = def.zones[zone - 1] === 'pits' || def.zones[zone - 1] === 'bounce';
    const what = !fly && pit ? 'bubble' : kinds.splice(Math.floor(rng() * kinds.length), 1)[0]!;
    out.push([what, zone, 0.08, 0, fly ? 2.2 : 1.1]);
  }
  return out;
}

export function placeItems(def: LevelDef, c: Course): { items: Item[]; chest: Chest | null } {
  const items: Item[] = [];
  let chest: Chest | null = null;
  for (const [what, zone, t, side, up, ledge] of def.n ? PLACES[def.n] ?? [] : endless(def)) {
    const q = c.zones[zone];
    if (!q || q.kind === 'arena' || q.kind === 'end') continue;   // A test can make a level with fewer zones.
    const z = q.z0 - (q.z0 - q.z1) * t, s = c.slice(z), x = s.cx + side * (s.half - 2), y = (s.pit ? s.floor : c.ground(x, z)) + up;
    if (ledge) c.pads.push({ x, y, z, w: 3.4, d: 3.4, dx: 0, period: 0, phase: 0, x0: x, ledge: true });
    if (what === 'chest') chest = { x, y, z, yaw: yawTo(s.cx - x, 6), hat: def.n, open: -1 };
    else items.push({ kind: what, x, y: ledge ? y + 1 : y, z, got: -1, zone });
  }
  return { items, chest };
}

/** The part of the world that the items need. */
export interface Host {
  readonly def: LevelDef; readonly fly: boolean; readonly time: number; readonly phase: 'way' | 'fight' | 'over' | 'done';
  readonly bee: Bee; readonly flowers: readonly Flower[]; readonly foes: readonly Foe[]; readonly boss: Boss | null; readonly news: News[];
  slice(z: number): Slice; ground(x: number, z: number): number; blocked(z: number): boolean;
  sfx(name: string, at?: Vec): void; burst(look: Extract<News, { type: 'burst' }>['look'], at: Vec, up?: number): void; say(line: string): void;
  takeFlower(f: Flower): void; hitFoe(f: Foe, byBee?: boolean): void; hitBoss(from: Vec): void;
}

export class Items {
  readonly items: Item[]; readonly chest: Chest | null;
  gear: Gear = { shield: false, key: false, power: 0, magnet: 0, bubble: 0 };
  helpers: Helper[] = []; drops: Drop[] = [];
  private told = new Set<string>(); private toldAt = -99; private lockedAt = -99; private pullAt = 0; private id = 1;
  /** Helpers that have stung the boss. Each one does it only once, so the fight stays a fight. */
  private brave = new Set<number>();

  constructor(private w: Host, c: Course) { ({ items: this.items, chest: this.chest } = placeItems(w.def, c)); }

  /** A friend explains a thing once, when the bee comes near it for the first time. */
  private explain(what: ItemKind | 'chest', at: Vec): void {
    const b = this.w.bee, key = `item_${what}`;
    if (FIRST[what] !== this.w.def.n || this.told.has(key) || this.w.time - this.toldAt < 3 || Math.hypot(at.x - b.x, at.z - b.z) > 13 || this.w.blocked(at.z)) return;
    this.told.add(key); this.toldAt = this.w.time; this.w.say(key);
  }

  step(dt: number): void {
    const { w, gear: g } = this, b = w.bee, eye = { x: b.x, y: b.y + 0.8, z: b.z };
    const before = g.bubble;
    g.power = Math.max(0, g.power - dt); g.magnet = Math.max(0, g.magnet - dt); g.bubble = Math.max(0, g.bubble - dt);
    if (before > 0 && g.bubble === 0) this.pop();
    for (const i of this.items) {
      if (i.got >= 0) { i.got += dt; continue; }
      if (Math.abs(i.z - b.z) > 14) continue;
      this.explain(i.kind, i);
      if (Math.hypot(i.x - eye.x, i.y - eye.y, i.z - eye.z) > T.item.reach) continue;
      if (i.kind === 'heart' && b.hearts >= T.bee.hearts) { if (!this.told.has('full')) { this.told.add('full'); w.say('heart_full'); } continue; }
      i.got = 0;
      this.take(i);
    }
    this.openChest(dt, eye);
    this.pull(dt, eye);
    this.fly(dt);
  }
  private take(i: Item): void {
    const { w, gear: g } = this, b = w.bee;
    w.sfx('item'); w.burst('star', i);
    switch (i.kind) {
      case 'shield': g.shield = true; break;
      case 'gold': b.honey = 100; w.burst('honey', i); break;
      case 'heart': b.hearts = Math.min(T.bee.hearts, b.hearts + 1); w.sfx('heart'); break;
      case 'super': g.power = T.item.power; w.sfx('power'); break;
      case 'magnet': g.magnet = T.item.magnet; break;
      case 'bubble': g.bubble = T.item.bubble; b.vy = Math.max(b.vy, 2.5); b.grounded = false; w.sfx('bubble'); break;
      case 'key': g.key = true; w.sfx('key'); break;
      case 'whistle':
        w.sfx('whistle');
        this.helpers = [-1, 1].map((q) => ({ id: this.id++, x: b.x + q * 5, y: b.y + 5, z: b.z - 3, yaw: b.yaw, left: T.item.whistle, stung: 9, speed: 0 }));
        break;
    }
  }
  private pop(): void { const b = this.w.bee; this.w.sfx('pop'); this.w.burst('spark', b, 1); }
  /** Something hits the bee. True if the shield took it. */
  guard(): boolean {
    const g = this.gear, b = this.w.bee;
    if (g.bubble > 0) { g.bubble = 0; this.pop(); }
    if (!g.shield) return false;
    g.shield = false; b.safe = T.bee.safe;
    this.w.sfx('shield'); this.w.burst('honey', b, 1); this.w.burst('spark', b, 1);
    return true;
  }
  /** After a lost life the powers end, and the items after the checkpoint are there again. The key stays. */
  lost(from: number): void {
    Object.assign(this.gear, { shield: false, power: 0, magnet: 0, bubble: 0 });
    this.helpers = []; this.drops = [];
    for (const i of this.items) if (i.kind !== 'key' && i.z < from + 1) i.got = -1;
  }

  private openChest(dt: number, eye: Vec): void {
    const c = this.chest, { w, gear: g } = this;
    if (!c) return;
    if (c.open >= 0) { c.open += dt; return; }
    this.explain('chest', c);
    if (Math.hypot(c.x - eye.x, c.z - eye.z) > T.item.chest || Math.abs(c.y + 0.6 - eye.y) > 2.2) return;
    if (!g.key) { if (w.time - this.lockedAt > 8) { this.lockedAt = w.time; w.sfx('locked', c); w.say('need_key'); } return; }
    g.key = false; c.open = 0; w.bee.honey = 100;
    w.sfx('chest', c); w.burst('star', c, 1.2); w.burst('spark', c, 1.2);
    w.news.push({ type: 'hat', hat: c.hat });
  }

  /** Magnet pollen: the honey of all near flowers flies to the bee. A flower gives its honey only once, as always. */
  private pull(dt: number, eye: Vec): void {
    const { w } = this;
    this.pullAt -= dt;
    if (this.gear.magnet > 0 && this.pullAt <= 0) {
      let best: Flower | null = null, far: number = T.item.pull;
      for (const f of w.flowers) { const d = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z); if (f.full && d < far && !w.blocked(f.z)) { far = d; best = f; } }
      if (best) { this.pullAt = 0.12; best.full = false; this.drops.push({ id: this.id++, x: best.x, y: best.y, z: best.z, t: 0, flower: best }); }
    }
    this.drops = this.drops.filter((d) => {
      d.t += dt;
      const l = Math.hypot(eye.x - d.x, eye.y - d.y, eye.z - d.z), go = (6 + d.t * 30) * dt;
      if (l < 0.7 + go) { w.takeFlower(d.flower); return false; }
      d.x += ((eye.x - d.x) / l) * go; d.y += ((eye.y - d.y) / l) * go; d.z += ((eye.z - d.z) / l) * go;
      return true;
    });
  }

  /** The two friends of the whistle fly in front of the bee and sting what comes near. */
  private fly(dt: number): void {
    const { w } = this, b = w.bee, foes = w.foes.filter((f) => f.state !== 'down' && f.state !== 'sleep' && Math.hypot(f.x - b.x, f.z - b.z) < T.item.helperSight && !w.blocked(f.z))
      .sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
    this.helpers = this.helpers.filter((h, i) => {
      h.left -= dt; h.stung += dt;
      if (h.left <= 0) { w.burst('spark', h); w.sfx('buzz'); return false; }
      const foe = h.stung > 0.9 ? foes[i % Math.max(1, foes.length)] : undefined, boss = w.phase === 'fight' && !foe && h.stung > 0.9 && !this.brave.has(h.id) && w.boss?.state === 'tired' && w.boss.safe <= 0 ? w.boss : null;
      const q = i % 2 ? 1 : -1, f = 2.6, side = 1.7 * q;
      const goal = foe ? { x: foe.x, y: foe.y + (foe.kind === 'bear' ? 1.2 : 0.2), z: foe.z } : boss ? { x: boss.x, y: boss.y + 2, z: boss.z }
        : { x: b.x - Math.sin(b.yaw) * f + Math.cos(b.yaw) * side, y: b.y + 1.15 + 0.15 * Math.sin(w.time * 3 + i * 2), z: b.z - Math.cos(b.yaw) * f - Math.sin(b.yaw) * side };
      const dx = goal.x - h.x, dy = goal.y - h.y, dz = goal.z - h.z, l = Math.hypot(dx, dy, dz) || 0.001, v = Math.min(foe || boss ? T.item.helperSpeed : 4 + l * 5, l / dt);
      h.x += (dx / l) * v * dt; h.y += (dy / l) * v * dt; h.z += (dz / l) * v * dt; h.speed = v;
      const s = w.slice(h.z);
      h.x = clamp(h.x, s.cx - s.half + 0.4, s.cx + s.half - 0.4); h.y = Math.min(s.ceil - 0.8, Math.max(h.y, w.ground(h.x, h.z) + 0.3));
      h.yaw = foe || boss ? yawTo(dx, dz) : b.yaw;
      if (foe && l < 1.4) { h.stung = 0; w.sfx('sting', h); w.hitFoe(foe, false); } else if (boss && l < 2.4) { h.stung = 0; this.brave.add(h.id); w.sfx('sting', h); w.hitBoss(h); }
      return true;
    });
  }
}
