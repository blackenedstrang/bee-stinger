/** Builds the course of a level: the shape of the way, and everything that stands on it. */
import { canFly, type LevelDef } from './levels';
import { clamp, seeded, smooth } from './math';
import { MODES, T, type Mode } from './tuning';
import type { Animal, Bouncer, Box, Chest, Door, Flower, FoeKind, Friend, Gate, Item, Pad, Post, Ring, Slice, Solid, Switch, Vec, Zone, ZoneKind } from './types';

const LENGTH: Record<ZoneKind, number> = { start: 16, wild: 0, nest: 40, flowers: 46, bears: 52, siren: 48, boxes: 42, lever: 44, bats: 50, bounce: 48, rings: 72, pits: 52, arena: 50, end: 14 };
const HALF: Record<ZoneKind, number> = { start: 9, wild: 0, nest: 11, flowers: 13, bears: 14, siren: 15, boxes: 12, lever: 13, bats: 14, bounce: 11, rings: 14, pits: 10, arena: 21, end: 9 };
export const GATE = 7;
interface Node { z: number; cx: number; half: number; floor: number; ceil: number }
export interface FoeSpot extends Vec { kind: FoeKind; zone: number; asleep: boolean }

export interface Course {
  zones: Zone[]; endZ: number; flowers: Flower[]; boxes: Box[]; switches: Switch[]; doors: Door[]; bouncers: Bouncer[]; rings: Ring[];
  pads: Pad[]; posts: Post[]; solids: Solid[]; friends: Friend[]; foes: FoeSpot[]; arena: { z0: number; z1: number; mid: Vec; door: Door };
  /** Only a land of the open world has these. The items of a level come from items.ts. */
  items?: Item[]; chest?: Chest | null; animals?: Animal[]; gates?: Gate[];
  slice(z: number): Slice; ground(x: number, z: number): number;
}

/** A level without a boss: its arena is so far away that nobody ever comes there. */
export const noArena = (): Course['arena'] => ({ z0: -1e6, z1: -1e6 - 50, mid: { x: 0, y: 0, z: -1e6 - 25 }, door: { z: -1e6, open: 1, want: true, need: 'none', count: 0, zone: -1 } });

export function buildCourse(def: LevelDef, mode: Mode): Course {
  const rng = seeded(def.seed), fly = canFly(def.theme), extra = MODES[mode].extra;
  const list: ZoneKind[] = ['start', ...def.zones, ...(def.boss ? ['arena' as const] : []), 'end'];
  const zones: Zone[] = [], nodes: Node[] = [], pits: [number, number][] = [];
  let z = 0, cx = 0, floor = 0, side = rng() < 0.5 ? 1 : -1;
  const high = (h: number) => (fly ? Infinity : h);
  nodes.push({ z: 20, cx, half: 8, floor, ceil: high(9) });
  for (const kind of list) {
    const z1 = z - LENGTH[kind], flat = kind === 'arena' || kind === 'end' || kind === 'start';
    zones.push({ kind, z0: z, z1 });
    nodes.push({ z, cx, half: GATE, floor, ceil: high(8.5) });
    if (!flat) { side = -side; cx += side * (6 + rng() * 9); }
    const inner = { half: HALF[kind], ceil: high(kind === 'arena' ? 15 : 10 + rng() * 3) };
    nodes.push({ z: z - 7, cx: nodes.at(-1)!.cx + (cx - nodes.at(-1)!.cx) * 0.3, floor, ...inner });
    if (!flat && kind !== 'pits' && kind !== 'bounce') floor += (rng() - 0.5) * (fly ? 5 : 3);
    nodes.push({ z: z1 + 7, cx, floor, ...inner });
    if (!fly || def.theme === 'moon') { if (kind === 'pits' || kind === 'bounce') pits.push([z - 9, z1 + 9]); }
    z = z1;
  }
  nodes.push({ z, cx, half: GATE, floor, ceil: high(9) }, { z: z - 20, cx, half: GATE, floor, ceil: high(9) });
  const endZ = z;

  let last = 0;
  const slice = (at: number): Slice => {
    if (at > nodes[last]!.z) last = 0;
    while (last < nodes.length - 2 && at <= nodes[last + 1]!.z) last++;
    const a = nodes[last]!, b = nodes[last + 1]!, t = smooth(clamp((a.z - at) / (a.z - b.z || 1), 0, 1)), mix = (p: number, q: number) => p + (q - p) * t;
    return { cx: mix(a.cx, b.cx), half: mix(a.half, b.half), floor: mix(a.floor, b.floor), ceil: fly ? Infinity : mix(a.ceil, b.ceil), pit: pits.some(([p, q]) => at < p && at > q) };
  };
  const arenaZone = zones.find((q) => q.kind === 'arena'), bump = fly && def.theme !== 'hive' ? 0.45 : 0.15;
  const ground = (x: number, at: number): number => {
    const s = slice(at);
    if (s.pit) return s.floor - 7;
    const calm = arenaZone && at < arenaZone.z0 + 8 ? 0 : 1;
    return s.floor + calm * bump * (Math.sin(x * 0.31 + def.seed) * Math.cos(at * 0.23) + 0.5 * Math.sin(at * 0.41 + x * 0.17));
  };

  const c: Course = { zones, endZ, flowers: [], boxes: [], switches: [], doors: [], bouncers: [], rings: [], pads: [], posts: [], solids: [], friends: [], foes: [], arena: noArena(), slice, ground };
  const at = (zz: number, off: number, up = 0): Vec => { const s = slice(zz), x = s.cx + clamp(off, -1, 1) * (s.half - 2); return { x, y: ground(x, zz) + up, z: zz }; };
  const flower = (zz: number, off: number, up: number, arena = false) => c.flowers.push({ ...at(zz, off, up), full: true, arena });
  const foe = (kind: FoeKind, zone: number, zz: number, off: number, asleep = false) => c.foes.push({ ...at(zz, off, kind === 'bear' ? 0 : 3.2), kind, zone, asleep });
  const door = (zone: number, need: Door['need'], count = 0): number => c.doors.push({ z: zones[zone]!.z1, open: need === 'none' ? 1 : 0, want: need === 'none', need, count, zone }) - 1;
  const box = (p: Vec) => c.boxes.push({ ...p, id: c.boxes.length, vx: 0, vy: 0, vz: 0, held: false, home: { ...p }, yaw: rng() * 3 });
  const pad = (p: Vec, w: number, d: number, dx = 0, period = 0) => c.pads.push({ ...p, w, d, dx, period, phase: rng() * 6, x0: p.x });

  zones.forEach((q, i) => {
    const len = q.z0 - q.z1, zAt = (t: number) => q.z0 - len * t, up = fly ? 1.6 + rng() * 1.4 : 1;
    // The flowers follow a soft curve along the way, so the bee collects them while it moves on.
    const row = (n: number, from = 0.2, to = 0.85, lift = up) => { const w = 0.35 + rng() * 0.3, p = rng() * 6; for (let k = 0; k < n; k++) { const t = from + ((to - from) * k) / Math.max(1, n - 1); flower(zAt(t), Math.sin(p + t * 5) * w, lift + (fly ? Math.sin(t * 7 + p) * 0.6 : 0)); } };
    switch (q.kind) {
      case 'start': if (!def.dry) row(2, 0.5, 0.85); break;
      // Each nest has one baby bear-bat more than the one before.
      case 'nest': for (let k = 0; k < Math.min(4, i) + extra; k++) foe('baby', i, zAt(0.5 + k * 0.13), k % 2 ? -0.45 : 0.45); break;
      case 'flowers': row(8); foe('baby', i, zAt(0.55), 0.5); if (def.n > 1 || i > 2) foe('bear', i, zAt(0.75), -0.3); if (extra) foe('baby', i, zAt(0.8), -0.5); door(i, 'flowers', Math.ceil(8 * T.flower.share)); break;
      case 'bears': row(4); foe('bear', i, zAt(0.45), -0.4); foe('bear', i, zAt(0.7), 0.4); if (def.n > 1) foe('bear', i, zAt(0.85), 0); if (def.n > 3) foe('bear', i, zAt(0.92), -0.5); if (def.n > 4) foe('baby', i, zAt(0.6), 0.5); if (extra) foe('bat', i, zAt(0.8), 0.6); box(at(zAt(0.2), 0.45)); break;
      case 'siren': row(4); foe('bear', i, zAt(0.5), 0, true); door(i, 'foes'); break;
      case 'boxes': {
        const d = door(i, 'switch');
        row(3); c.switches.push({ ...at(zAt(0.84), 0.5), kind: 'plate', on: false, door: d }); box(at(zAt(0.25), -0.5)); box(at(zAt(0.4), 0.6)); foe('bear', i, zAt(0.6), -0.2); break;
      }
      case 'lever': { const d = door(i, 'switch'); row(4); c.switches.push({ ...at(zAt(0.8), rng() < 0.5 ? -0.85 : 0.85), kind: 'lever', on: false, door: d }); foe('baby', i, zAt(0.5), 0.3); foe('baby', i, zAt(0.65), -0.3); break; }
      case 'bats': row(5); foe('bat', i, zAt(0.5), 0.4); if (def.n > 3 || extra) foe('bat', i, zAt(0.75), -0.4); foe('baby', i, zAt(0.7), 0); foe('baby', i, zAt(0.85), 0.5); break;
      case 'rings': for (let k = 0; k < 4; k++) { const t = 0.15 + k * 0.2, p = at(zAt(t), Math.sin(k * 1.7 + i) * 0.45, fly ? 2 + (k % 2) * 1.6 : 1.2); c.rings.push({ ...p, yaw: 0, used: 99 }); flower(zAt(t + 0.09), Math.sin((k + 0.5) * 1.7 + i) * 0.45, fly ? 2.6 : 1); } break;
      case 'pits': case 'bounce': {
        const pit = pits.find(([p]) => p < q.z0 && p > q.z1);
        if (!pit) {
          for (let k = 0; k < 4; k++) { const t = 0.2 + k * 0.18, o = k % 2 ? 0.35 : -0.35; c.bouncers.push({ ...at(zAt(t), o), t: 9 }); flower(zAt(t + 0.06), o, 5.5); }
          foe('baby', i, zAt(0.6), 0);
          break;
        }
        const jump = q.kind === 'bounce', step = jump ? 7.2 : 6.4, n = Math.ceil((pit[0] - pit[1]) / step) - 1, gap = (pit[0] - pit[1]) / (n + 1);
        for (let k = 1; k <= n; k++) {
          const zz = pit[0] - gap * k, s = slice(zz), x = s.cx + (jump ? 0 : Math.sin(k * 2.1 + i) * 1.6);
          pad({ x, y: s.floor, z: zz }, jump ? 3.4 : 4, jump ? 3.4 : 3.6, !jump && k % 2 === 0 ? 1.8 : 0, 5);
          if (jump) c.bouncers.push({ x, y: s.floor, z: zz, t: 9 });
          if (k % 2 || jump) c.flowers.push({ x, y: s.floor + (jump ? 3.2 : 1.1), z: zz, full: true, arena: false });
        }
        break;
      }
      case 'arena': {
        const mid = { x: slice(zAt(0.5)).cx, y: 0, z: zAt(0.5) }; mid.y = ground(mid.x, mid.z);
        c.doors.push({ z: q.z0, open: 1, want: true, need: 'none', count: 0, zone: i });
        c.arena = { z0: q.z0, z1: q.z1, mid, door: c.doors.at(-1)! };
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5; c.flowers.push({ x: mid.x + Math.cos(a) * 15, y: mid.y + (fly ? 1.6 : 1), z: mid.z + Math.sin(a) * 15, full: true, arena: true }); }
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 1.1; box({ x: mid.x + Math.cos(a) * 10, y: mid.y, z: mid.z + Math.sin(a) * 10 }); }
        door(i, 'boss');
        break;
      }
      case 'end': if (!def.boss) c.doors.push({ z: q.z0, open: 1, want: true, need: 'none', count: 0, zone: i }); break;
    }
    if (i > 0 && q.kind !== 'end' && (q.kind === 'arena' || i % 2 === 1 || mode === 'normal')) c.posts.push({ ...at(q.z0 + 3, q.kind === 'arena' ? 0.6 : -0.6), on: false });
    if (q.kind !== 'end') c.friends.push({ ...at(q.z0 - 3, 0.7, 2.4), line: '', said: false });
    // Trees, rocks, and pillars stand at the sides and never on the things that the player needs.
    const count = q.kind === 'arena' || q.kind === 'start' || q.kind === 'end' ? 0 : fly ? 7 : 4;
    for (let k = 0; k < count; k++) {
      const zz = zAt(0.1 + rng() * 0.8), s = slice(zz), sideOf = rng() < 0.5 ? -1 : 1, x = s.cx + sideOf * (s.half * (0.5 + rng() * 0.45)), r = 0.5 + rng() * 0.6;
      const near = (p: Vec, d: number) => Math.hypot(p.x - x, p.z - zz) < d + r;
      if (s.pit || c.flowers.some((p) => near(p, 1.6)) || c.boxes.some((p) => near(p, 2)) || c.switches.some((p) => near(p, 2.5)) || c.rings.some((p) => near(p, 3.5)) || c.foes.some((p) => near(p, 2.5)) || c.bouncers.some((p) => near(p, 2)) || c.posts.some((p) => near(p, 2)) || c.solids.some((p) => near(p, p.r + 2.6))) continue;
      c.solids.push({ x, y: ground(x, zz), z: zz, r, h: fly ? 7 + rng() * 5 : s.ceil - s.floor, look: fly ? (rng() < 0.75 ? 'tree' : 'rock') : 'pillar', seed: Math.floor(rng() * 1e6) });
    }
  });
  for (const s of c.solids) if (s.look === 'rock') s.h = 1.2 + s.r;
  return c;
}
