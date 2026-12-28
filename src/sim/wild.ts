/**
 * The open world. A land is one wide place without a way through it: the bee flies where it wants, and nothing has to be done.
 * All animals can become friends. Only bears and bear-bats are enemies: they steal the honey of the bee and run away with it.
 * Gates lead to the lands next to this one, and each land always looks the same, so the player learns to know the world.
 */
import { noArena, type Course } from './course';
import type { LevelDef } from './levels';
import { clamp, seeded, turn, wrap, yawTo } from './math';
import { MODES, T, type Mode } from './tuning';
import type { Animal, AnimalKind, Foe, FoeKind, Gate, ItemKind, Pal, Theme, Vec } from './types';
import type { World } from './world';

const W = T.wild;
/** The lands stand in this order, and after the last one the first one comes again with other places. No caves: the bee must be able to fly. */
export const LANDS: readonly { theme: Theme; name: string; animals: readonly AnimalKind[] }[] = [
  { theme: 'meadow', name: 'Flower Land', animals: ['bunny', 'hedgehog', 'deer', 'bird', 'fox'] },
  { theme: 'jungle', name: 'Jungle Land', animals: ['frog', 'turtle', 'bird', 'frog', 'bunny'] },
  { theme: 'snow', name: 'Snow Land', animals: ['penguin', 'fox', 'bunny', 'deer', 'penguin'] },
  { theme: 'autumn', name: 'Autumn Land', animals: ['hedgehog', 'fox', 'deer', 'bird', 'turtle'] },
  { theme: 'night', name: 'Night Land', animals: ['fox', 'hedgehog', 'frog', 'deer', 'bunny'] },
  { theme: 'moon', name: 'Moon Land', animals: ['turtle', 'penguin', 'frog', 'bunny', 'bird'] },
];
export const landOf = (land: number) => LANDS[land % LANDS.length]!;
const NAMES = ['Pip', 'Momo', 'Coco', 'Biscuit', 'Waffle', 'Noodle', 'Peanut', 'Pickle', 'Button', 'Muffin', 'Socks', 'Bean', 'Ziggy', 'Tofu', 'Pudding', 'Sprout', 'Olive', 'Mochi', 'Nugget', 'Pepper', 'Widget', 'Bubbles', 'Jelly', 'Turbo', 'Dot', 'Taco', 'Marble', 'Bingo'];
/** The number of friends that fly and walk with the bee. The others stay at home in their land. */
export const TEAM = 5;

/** Where the bee comes in, and who is its friend already. */
export interface WildStart { land: number; from: 'start' | 'end'; pals: readonly Pal[] }
export function landLevel(start: WildStart): LevelDef {
  const { theme, name } = landOf(start.land);
  return { n: 0, name, theme, boss: null, bossName: '', lives: 0, seed: 7001 + start.land * 37, zones: [], speed: Math.min(1.3, 1 + start.land * 0.04), wild: start };
}

type Spot = Vec & { r: number };
export function buildLand(def: LevelDef, mode: Mode): Course {
  const { land } = def.wild!, rng = seeded(def.seed), endZ = -W.long, seed = def.seed, taken: Spot[] = [];
  const ground = (x: number, z: number): number => {
    // Soft hills. The ground is flat at the two ends, where the gates stand.
    const flat = clamp(Math.min(-z, z - endZ) / 26, 0, 1);
    return flat * (2.7 * Math.sin(x * 0.045 + seed) * Math.cos(z * 0.038 + seed * 0.3) + 1.5 * Math.sin(x * 0.021 + z * 0.052 + seed * 0.7) + 1.2);
  };
  const c: Course = {
    zones: [{ kind: 'wild', z0: 6, z1: endZ }], endZ, flowers: [], boxes: [], switches: [], doors: [], bouncers: [], rings: [], pads: [], posts: [], solids: [], friends: [], foes: [], arena: noArena(),
    items: [], chest: null, animals: [], gates: [],
    slice: () => ({ cx: 0, half: W.half, floor: 0, ceil: Infinity, pit: false }), ground,
  };
  const put = (x: number, z: number, up = 0): Vec => ({ x, y: ground(x, z) + up, z });
  /** A free place with `r` meters around it. */
  const find = (r: number, edge = 8): Vec => {
    let best = put(0, endZ / 2);
    for (let k = 0; k < 60; k++) {
      best = put((rng() * 2 - 1) * (W.half - edge), -edge - 14 - rng() * (W.long - edge * 2 - 28));
      if (taken.every((t) => Math.hypot(t.x - best.x, t.z - best.z) > t.r + r)) break;
    }
    taken.push({ ...best, r });
    return best;
  };
  const gate = (to: number, z: number, x: number) => { const at = put(x, z); c.gates!.push({ ...at, to, theme: landOf(to).theme, yaw: 0 }); taken.push({ ...at, r: 14 }); };
  gate(land + 1, endZ + 7, (rng() - 0.5) * 60);
  if (land > 0) gate(land - 1, -6, 0); else taken.push({ x: 0, y: 0, z: -8, r: 14 });

  // A tall lantern is a place to rest: it fills the hearts, and a bee that lost all of them wakes up there.
  for (const t of [0.1, 0.38, 0.64, 0.88]) { const p = put((rng() - 0.5) * 50, -W.long * t); c.posts.push({ ...p, on: false }); taken.push({ ...p, r: 6 }); }
  // Islands in the sky with a treasure on top.
  const high: ItemKind[] = ['super', 'heart', 'gold', 'key'];
  for (const kind of high) { const p = find(9), y = p.y + 9 + rng() * 5; c.pads.push({ x: p.x, y, z: p.z, w: 5, d: 5, dx: 0, period: 0, phase: 0, x0: p.x, ledge: true }); c.items!.push({ kind, x: p.x, y: y + 1, z: p.z, got: -1, zone: 0 }); }
  for (const kind of ['shield', 'magnet', 'whistle', 'heart', 'shield', 'gold'] as const) { const p = find(5); c.items!.push({ kind, x: p.x, y: p.y + 2.2, z: p.z, got: -1, zone: 0 }); }
  { const p = find(6); c.chest = { ...p, yaw: yawTo(-p.x, 6), hat: { meadow: 1, night: 3, autumn: 5, snow: 7, jungle: 8, moon: 9 }[def.theme as string] ?? 1, open: -1 }; }
  // Fields of flowers, and rings that stand in a curve.
  for (let k = 0; k < 8; k++) { const p = find(9); for (let j = 0; j < 6; j++) { const a = j * 1.05 + k, r = j ? 3.4 + rng() * 3 : 0; c.flowers.push({ ...put(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 1.3 + rng() * 1.3), full: true, arena: false }); } }
  for (let k = 0; k < 3; k++) { const p = find(16, 24), a = rng() * 6.28; for (let j = 0; j < 4; j++) { const b = a + j * 0.7, x = p.x + Math.cos(b) * 13, z = p.z + Math.sin(b) * 13; c.rings.push({ ...put(x, z, 2.4 + j * 1.5), yaw: -b, used: 99 }); } }
  for (let k = 0; k < 7; k++) c.bouncers.push({ ...find(4), t: 9 });
  for (let k = 0; k < 5; k++) { const p = find(3); c.boxes.push({ ...p, id: k, vx: 0, vy: 0, vz: 0, held: false, home: { ...p }, yaw: rng() * 3 }); }
  // The animals live here, far from the camps of the thieves.
  const { animals } = landOf(land), names = [...NAMES].sort((a, b) => hash(a, seed) - hash(b, seed));
  for (let k = 0; k < W.animals; k++) { const p = find(8); c.animals!.push(newAnimal({ key: `${land}:${k}`, kind: animals[k % animals.length]!, name: names[k]! }, p, rng() * 6)); }
  // Camps of bears, and bear-bats between them. The first land is friendly, and later ones have more thieves.
  for (let k = 0; k < Math.min(5, 3 + Math.floor(land / 3)) + MODES[mode].extra; k++) {
    const p = find(13), gang: FoeKind[] = [k % 3 === 2 ? 'bat' : 'bear', land > 0 && k % 2 ? 'bear' : 'baby'];
    gang.forEach((kind, j) => c.foes.push({ ...put(p.x + j * 4 - 2, p.z + j * 3, kind === 'bear' ? 0 : 3), kind, zone: 0, asleep: false }));
  }
  for (const t of [0.05, 0.3, 0.55, 0.8]) c.friends.push({ ...put((rng() - 0.5) * 40, -W.long * t - 6, 2.4), line: '', said: false });
  // Small woods, and rocks here and there.
  for (let k = 0; k < 15; k++) { const p = find(6), n = 2 + Math.floor(rng() * 4); for (let j = 0; j < n; j++) { const a = j * 1.7 + k, d = j ? 3.6 + rng() * 2 : 0, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, r = 0.5 + rng() * 0.6, tree = rng() < 0.8; c.solids.push({ ...put(x, z), r, h: tree ? 7 + rng() * 6 : 1.2 + r, look: tree ? 'tree' : 'rock', seed: Math.floor(rng() * 1e6) }); } }
  return c;
}
const hash = (s: string, seed: number): number => { let h = seed; for (const k of s) h = Math.imul(h ^ k.charCodeAt(0), 16777619) >>> 0; return h; };
const newAnimal = (p: Pal, at: Vec, yaw: number): Animal => ({ ...p, x: at.x, y: at.y, z: at.z, yaw, home: { ...at }, friend: false, follows: false, love: 0, happy: 0, scared: 0, speed: 0, up: 0 });
/** These run away from a bee that comes too fast. */
const SHY: readonly AnimalKind[] = ['bunny', 'deer', 'bird'];
export const FLYING: readonly AnimalKind[] = ['bird'];

export class Wild {
  readonly animals: Animal[];
  readonly gates: readonly Gate[];
  private rng: () => number;
  private refill = new Map<object, number>();
  private more = 0; private gift = 0; private brave = 0; private left = false; private told = new Set<string>();
  /** The camps, where new thieves come from. */
  private camps: Foe[];

  constructor(private w: World, c: Course, start: WildStart) {
    this.rng = seeded(w.seed + start.pals.length * 17 + 3);
    this.gates = c.gates!; this.camps = w.foes.map((f) => ({ ...f }));
    const known = new Set(start.pals.map((p) => p.key)), team = start.pals.slice(-TEAM), here = c.animals!;
    for (const a of here) if (known.has(a.key)) { a.friend = true; a.love = 1; }
    const b = w.bee;
    team.forEach((p, i) => {
      let a = here.find((q) => q.key === p.key);
      if (!a) here.push(a = newAnimal(p, b, 0));
      a.x = b.x + (i % 2 ? 3 : -3) * (1 + i * 0.12); a.z = b.z + (Math.abs(b.yaw) < 1 ? -1 : 1) * (3 - i * 0.6); a.y = w.ground(a.x, a.z);
      a.friend = a.follows = true; a.love = 1;
    });
    this.animals = here;
  }

  /** How many animals of this land are friends. */
  friends() { const own = this.animals.filter((a) => a.key.startsWith(`${this.w.def.wild!.land}:`)); return { icon: 'friend' as const, now: own.filter((a) => a.friend).length, need: own.length }; }
  /** The animal that a throw of honey goes to: the nearest one in front of the bee that is no friend yet. */
  aim(): Vec | null {
    const b = this.w.bee; let best: Animal | null = null, far = 18;
    for (const a of this.animals) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (!a.friend && d < far && Math.abs(wrap(yawTo(a.x - b.x, a.z - b.z) - b.yaw)) < 0.45) { far = d; best = a; } }
    return best && { x: best.x, y: best.y + 0.5, z: best.z };
  }
  /** Honey lands here. Animals love it, so it makes a friend at once. True if somebody got it. */
  feed(at: Vec, r: number): boolean {
    let got = false;
    for (const a of this.animals) if (!a.friend && Math.hypot(a.x - at.x, a.y + 0.5 - at.y, a.z - at.z) < r) { this.befriend(a); got = true; }
    return got;
  }
  private befriend(a: Animal): void {
    const { w } = this;
    a.friend = a.follows = true; a.love = 1; a.happy = 2.5; a.scared = 0;
    // The team has a fixed size. The one that is there for the longest time goes home.
    const team = this.animals.filter((q) => q.follows && q !== a);
    if (team.length >= TEAM) team[0]!.follows = false;
    this.animals.push(...this.animals.splice(this.animals.indexOf(a), 1));
    w.score += W.points; w.sfx('heart'); w.sfx('checkpoint'); w.burst('star', a, 1);
    w.news.push({ type: 'friend', pal: { key: a.key, kind: a.kind, name: a.name } });
  }
  /** A thief hit the bee and takes some honey with it. */
  rob(f: Foe): void {
    const b = this.w.bee, take = Math.min(W.steal, b.honey);
    if (take < 1) return;
    b.honey -= take; f.loot = (f.loot ?? 0) + take;
    this.w.sfx('blob', f); this.w.burst('honey', f, 1); this.tell('thief');
  }
  private tell(line: string): void { if (!this.told.has(line)) { this.told.add(line); this.w.say(line); } }

  step(dt: number): void {
    const { w } = this, b = w.bee;
    // Empty flowers bloom again when the bee is somewhere else.
    for (const f of w.flowers) {
      if (f.full) continue;
      const t = (this.refill.get(f) ?? 0) + dt; this.refill.set(f, t);
      if (t > W.bloom && Math.hypot(f.x - b.x, f.z - b.z) > 20) { f.full = true; this.refill.delete(f); }
    }
    this.more += dt;
    if (this.more > W.back) {
      this.more = 0;
      const camp = this.camps[Math.floor(this.rng() * this.camps.length)]!;
      if (w.foes.filter((f) => f.state !== 'down').length < this.camps.length && Math.hypot(camp.x - b.x, camp.z - b.z) > 45) w.addFoe(camp.kind, camp, 0);
    }
    let i = 0;
    for (const a of this.animals) { a.happy = Math.max(0, a.happy - dt); a.scared = Math.max(0, a.scared - dt); if (a.follows) this.follow(a, i++, dt); else this.roam(a, dt); }
    this.help(dt);
    for (const g of this.gates) if (!this.left && Math.hypot(g.x - b.x, g.z - b.z) < 3.4 && b.y < g.y + 7) { this.left = true; w.sfx('door'); w.news.push({ type: 'travel', to: g.to }); }
  }
  /** Friends find honey on the way, and from time to time one of them jumps at a thief, who then sees stars. */
  private help(dt: number): void {
    const { w } = this, team = this.animals.filter((a) => a.follows), b = w.bee;
    if (!team.length) return;
    this.gift += dt * team.length; this.brave += dt;
    if (this.gift > W.gift) { this.gift = 0; if (b.honey < 100) { const a = team[Math.floor(this.rng() * team.length)]!; b.honey = Math.min(100, b.honey + 3); a.happy = 0.8; w.burst('honey', a, 0.8); w.sfx('collect', a); } }
    if (this.brave < W.brave) return;
    for (const a of team) {
      const f = w.foes.find((q) => q.state !== 'down' && q.state !== 'stuck' && q.state !== 'hop' && Math.hypot(q.x - a.x, q.z - a.z) < 5);
      if (!f) continue;
      this.brave = 0; a.happy = 1.2; f.state = 'rest'; f.t = -1;
      w.burst('star', f, 1.6); w.sfx('stomp', f); this.tell('pal_help');
      return;
    }
  }
  private move(a: Animal, x: number, z: number, speed: number, dt: number): void {
    const { w } = this, d = Math.hypot(x - a.x, z - a.z), v = Math.min(speed, d / dt);
    a.speed += (v - a.speed) * Math.min(1, dt * 8);
    if (d > 0.05) { const want = yawTo(x - a.x, z - a.z); a.yaw = turn(a.yaw, want, dt * 7); a.x += ((x - a.x) / d) * v * dt; a.z += ((z - a.z) / d) * v * dt; }
    for (const s of w.solids) { const q = Math.hypot(a.x - s.x, a.z - s.z), r = s.r + 0.55; if (q < r && q > 0.001) { a.x = s.x + ((a.x - s.x) / q) * r; a.z = s.z + ((a.z - s.z) / q) * r; } }
    a.x = clamp(a.x, -W.half + 1, W.half - 1); a.z = clamp(a.z, w.endZ + 2, 3);
    this.stand(a, dt);
  }
  private stand(a: Animal, dt: number): void {
    const { w } = this, want = FLYING.includes(a.kind) ? (a.follows ? Math.max(1.2, w.bee.y - w.ground(a.x, a.z) + 0.6) : 1.6 + Math.sin(w.time * 1.3 + a.home.x) * 0.5) : 0;
    a.up += (want - a.up) * Math.min(1, dt * 3); a.y = w.ground(a.x, a.z) + a.up;
  }
  /** On both sides of the bee and a little ahead, so the player sees them in all views, and nobody stands before the camera. */
  private follow(a: Animal, i: number, dt: number): void {
    const b = this.w.bee, row = Math.floor(i / 2), back = -3.4 + row * 1.5, side = (i % 2 ? 1 : -1) * (2.9 + row * 1.2), s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    const x = b.x + s * back + c * side, z = b.z + c * back - s * side, d = Math.hypot(x - a.x, z - a.z);
    if (d > 45) { a.x = x; a.z = z; }
    if (d > 0.7) this.move(a, x, z, Math.min(15, 1.5 + d * 2.2), dt); else { a.speed *= 1 - Math.min(1, dt * 6); a.yaw = turn(a.yaw, yawTo(b.x - a.x, b.z - a.z), dt * 3); this.stand(a, dt); }
  }
  private roam(a: Animal, dt: number): void {
    const { w } = this, b = w.bee, d = Math.hypot(b.x - a.x, b.z - a.z), v = Math.hypot(b.vx, b.vz);
    if (d > 80) return;
    if (a.friend) { if (d < 6 && a.happy === 0) a.happy = 1; } else if (d < 9 && v > W.calm && a.love < 0.3 && SHY.includes(a.kind)) { a.scared = 1.1; this.tell('pal_shy'); }
    if (a.scared > 0) { a.love = Math.max(0, a.love - dt); this.move(a, a.x + (a.x - b.x), a.z + (a.z - b.z), 7, dt); return; }
    if (d < W.near && Math.abs(b.y - a.y) < 4) {
      // It looks at the bee and gets to know it.
      a.speed = 0; a.yaw = turn(a.yaw, yawTo(b.x - a.x, b.z - a.z), dt * 5); this.stand(a, dt);
      if (!a.friend) { a.love += dt / W.meet; if (a.love >= 1) this.befriend(a); }
      return;
    }
    if (d < 13 && !a.friend) this.tell('pal_meet');
    if (!a.friend) a.love = Math.max(0, a.love - dt * 0.15);
    const k = Math.floor(w.time / 5 + a.home.z), q = k * 2.4 + a.home.x, r = k % 3 ? 5 : 1.5;
    const x = a.home.x + Math.cos(q) * r, z = a.home.z + Math.sin(q) * r;
    if (Math.hypot(x - a.x, z - a.z) > 0.4) this.move(a, x, z, 1.7, dt); else { a.speed *= 1 - Math.min(1, dt * 6); this.stand(a, dt); }
  }
}
