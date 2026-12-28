import { describe, expect, it, vi } from 'vitest';
import { freshZoom, REACH, type ViewName } from '../../src/core/views';
import { Hive } from '../../src/sim/hive';
import { HOME, LEVELS } from '../../src/sim/levels';
import { seeded, wrap } from '../../src/sim/math';
import type { Bee, WorldView } from '../../src/sim/types';
import { World } from '../../src/sim/world';
import { CameraRig, hiveRoom, levelRoom, roofAt } from '../../src/view/camera';

// Other programs can slow the machine down.
vi.setConfig({ testTimeout: 40_000 });
const DT = 1 / 60, EYE = 1.1;
/** What is wrong with a camera at this place. The test knows the course by itself and does not ask the camera code. */
function wrong(w: WorldView, x: number, y: number, z: number): string | null {
  const s = w.slice(Math.min(0, Math.max(w.endZ, z)));
  if (Math.abs(x - s.cx) > s.half - 0.2) return 'wall';
  if (y < (s.pit ? s.floor - 3.7 : w.ground(x, Math.min(0, Math.max(w.endZ, z)))) + 0.15) return 'ground';
  if (y > s.ceil - 0.2 || y > roofAt(w, x, z)) return 'ceiling';
  if (w.doors.some((d) => d.open < 0.5 && Math.abs(d.z - z) < 0.5)) return 'door';
  if (w.solids.some((t) => y < t.y + t.h && Math.hypot(t.x - x, t.z - z) < t.r)) return 'tree';
  if (w.pads.some((p) => Math.abs(p.x - x) < p.w / 2 && Math.abs(p.z - z) < p.d / 2 && y < p.y && y > p.y - 1)) return 'platform';
  return null;
}
/** A place where the rules let the bee stand or fly. */
function place(w: World, rng: () => number): Bee {
  const z = -2 + (w.endZ + 5) * rng(), s = w.slice(z), x = s.cx + (rng() * 2 - 1) * (s.half - 0.6), low = s.pit ? s.floor : w.ground(x, z);
  const b = { ...w.bee, x, z, y: low + (rng() < 0.5 ? 0 : rng() * Math.min(9, s.ceil - s.floor - 2.7)), yaw: rng() * 6.3 - 3.15, pitch: rng() * 2.2 - 1.1 };
  for (const t of w.solids) { const d = Math.hypot(b.x - t.x, b.z - t.z), r = t.r + 0.56; if (d < r) { b.x = t.x + ((b.x - t.x) / (d || 1)) * r; b.z = t.z + ((b.z - t.z) / (d || 1)) * r; } }
  return b;
}

describe.each([HOME, ...LEVELS].map((d) => [d.n, d.name, d] as const))('camera in level %i, %s', (_n, _name, def) => {
  it.each(['behind', 'side'] as ViewName[])('%s: never stands in a wall, a tree, a door, or the ground', (view) => {
    const w = new World(def), room = levelRoom(w), rng = seeded(def.n * 7 + view.length);
    const bad: string[] = [];
    let short = 0, all = 0;
    for (let k = 0; k < 400; k++) {
      const rig = new CameraRig(view), zoom = { ...freshZoom(view), [view]: REACH[view as 'side'].min + rng() * (REACH[view as 'side'].max - REACH[view as 'side'].min) };
      const b = place(w, rng);
      // Some pictures in a row, while the bee turns and flies on.
      for (let i = 0; i < 8; i++) {
        const c = rig.update(DT, b, room, zoom, false, (rng() - 0.5) * 0.2, (rng() - 0.5) * 0.2), d = Math.hypot(c.x - b.x, c.y - b.y - EYE, c.z - b.z), what = wrong(w, c.x, c.y, c.z);
        // When there is no room at all, the camera is in the head of the bee, and the bee is hidden.
        if (what && d > 0.05) bad.push(`${what} at ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${c.z.toFixed(1)}, bee ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${b.z.toFixed(1)}`);
        // The controls of the side view keep the bee away from the near wall, see steer.ts.
        const s = w.slice(b.z);
        if (view === 'behind' || s.cx + s.half - b.x > 2.4) { all++; if (d < 1.2) short++; }
        b.yaw = wrap(b.yaw + 0.05); b.y += 0.05;
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    // It nearly always finds a place from where the player sees the bee.
    expect(short / all).toBeLessThan(0.12);
  });
  it('stays out of the walls while it changes the view', () => {
    const w = new World(def), room = levelRoom(w), rng = seeded(def.n), order: ViewName[] = ['behind', 'side', 'eyes', 'side', 'behind', 'eyes'], bad: string[] = [];
    let jumps = 0;
    for (let k = 0; k < 40; k++) {
      const rig = new CameraRig(), b = place(w, rng);
      let last = rig.update(DT, b, room, freshZoom('eyes'), false), x = last.x, z = last.z;
      for (const v of order) {
        rig.show(v);
        for (let i = 0; i < 30; i++) {
          last = rig.update(DT, b, room, freshZoom(v), false);
          const what = wrong(w, last.x, last.y, last.z);
          if (what && last.out > 0.1) bad.push(`${what} to ${v}`);
          if (Math.hypot(last.x - x, last.z - z) > 2.5) jumps++;
          x = last.x; z = last.z;
        }
      }
      expect([last.x, last.z, last.yaw, last.pitch]).toEqual([b.x, b.z, b.yaw, b.pitch]);
    }
    // The change is soft. Only when a door or a platform comes into the way, the camera moves in front of it at once.
    expect(jumps / 240).toBeLessThan(0.03);
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('camera', () => {
  it('through the eyes stands exactly in the head of the bee', () => {
    const w = new World(LEVELS[0]!), c = new CameraRig().update(DT, w.bee, levelRoom(w), freshZoom('eyes'), false);
    expect(c).toMatchObject({ x: w.bee.x, y: w.bee.y + EYE, z: w.bee.z, yaw: 0, pitch: 0, fov: 72, out: 0 });
  });
  it('changes the view in about 0.4 seconds', () => {
    const w = new World(LEVELS[0]!), rig = new CameraRig(), room = levelRoom(w), far: number[] = [];
    w.bee.z = -20;
    rig.show('behind');
    for (let i = 0; i < 40; i++) { const c = rig.update(DT, w.bee, room, freshZoom('behind'), false); far.push(Math.hypot(c.x - w.bee.x, c.z - w.bee.z)); }
    expect(far[2]).toBeLessThan(0.5);
    expect(far[23]).toBeGreaterThan(far[39]! * 0.9);
    expect(rig.outside).toBe(true);
    rig.show('eyes');
    for (let i = 0; i < 26; i++) rig.update(DT, w.bee, room, freshZoom('eyes'), false);
    expect(rig.outside).toBe(false);
  });
  it('from the side, the way runs from left to right', () => {
    for (const def of LEVELS) {
      const w = new World(def), rig = new CameraRig('side'), room = levelRoom(w), z = -40, s = w.slice(z), b = { ...w.bee, x: s.cx, y: s.floor, z };
      let c = rig.update(DT, b, room, freshZoom('side'), false);
      for (let i = 0; i < 60; i++) c = rig.update(DT, b, room, freshZoom('side'), false);
      // The direction to the right side of the screen, and the direction of the way.
      const right = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) }, way = { x: -Math.sin(rig.wayYaw), z: -Math.cos(rig.wayYaw) };
      expect(right.x * way.x + right.z * way.z).toBeGreaterThan(0.75);
    }
  });
  it('from the side, the bee and a far enemy are both in the picture', () => {
    const w = new World(LEVELS[2]!), room = levelRoom(w), z = w.arena.z1 + 16;
    for (const far of [-13, 13]) {
      const rig = new CameraRig('side'), s = w.slice(z), b = { ...w.bee, x: s.cx, y: s.floor, z };
      rig.focus = { x: s.cx, z: z - far };
      let c = rig.shot;
      for (let i = 0; i < 200; i++) c = rig.update(DT, b, room, freshZoom('side'), false);
      for (const p of [b, rig.focus]) {
        const dx = p.x - c.x, dz = p.z - c.z, depth = -Math.sin(c.yaw) * dx - Math.cos(c.yaw) * dz, right = Math.cos(c.yaw) * dx - Math.sin(c.yaw) * dz;
        // Half of the width of an iPad picture.
        expect(Math.abs(right / depth)).toBeLessThan(Math.tan(c.fov * Math.PI / 360) * 1.33);
      }
    }
  });
  it('comes nearer when a closed door is behind the bee', () => {
    const w = new World(LEVELS[0]!), d = w.doors.find((k) => !k.want)!, s = w.slice(d.z - 1.5), b = { ...w.bee, x: s.cx, y: s.floor + 1, z: d.z - 1.5 };
    const c = new CameraRig('behind').update(DT, b, levelRoom(w), freshZoom('behind'), false);
    expect(c.z).toBeLessThan(d.z);
    d.open = 1;
    const far = new CameraRig('behind').update(DT, b, levelRoom(w), freshZoom('behind'), false);
    expect(far.z).toBeGreaterThan(d.z);
  });
  it('stays in the beehive', () => {
    const h = new Hive(3, () => true, false), room = hiveRoom(h), rng = seeded(4);
    for (const view of ['behind', 'side'] as ViewName[]) for (let k = 0; k < 400; k++) {
      const a = rng() * 6.3, r = rng() * 15.4, b = { ...h.bee, x: Math.sin(a) * r, z: Math.cos(a) * r, y: rng() * 10, yaw: rng() * 6.3, pitch: rng() * 2 - 1 };
      const c = new CameraRig(view).update(DT, b, room, freshZoom(view), true), d = Math.hypot(c.x - b.x, c.y - b.y - EYE, c.z - b.z);
      if (d > 0.05) { expect(Math.hypot(c.x, c.z)).toBeLessThan(h.radius - 2); expect(c.y).toBeGreaterThan(0.3); expect(c.y).toBeLessThan(h.height - 2); }
    }
  });
});
