import { describe, expect, it } from 'vitest';
import { SHAPES } from '../../src/sim/sculpt';
import { LEVELS } from '../../src/sim/levels';
import { T } from '../../src/sim/tuning';
import type { Input, ShapeKind, ZoneKind } from '../../src/sim/types';
import { NO_INPUT, World } from '../../src/sim/world';

const DT = 1 / 60;
const run = (w: World, seconds: number, input: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += DT) w.step(DT, { ...NO_INPUT, ...input }); };
const place = (w: World, kind: ShapeKind) => { const n = w.shapes.at(-1)?.id; w.step(DT, { ...NO_INPUT, place: kind }); run(w, 0.15); return w.shapes.at(-1)?.id !== n; };
/** A quiet zone with the bee at `into` meters from its start. */
function quiet(n: number, zone: ZoneKind = 'bears', into = 12, x = 0) {
  const w = new World({ ...LEVELS[n - 1]!, zones: [zone] }), z = w.zones[1]!.z0 - into;
  w.foes = []; w.items.length = 0; w.solids.length = 0; w.bee.honey = 100;
  Object.assign(w.bee, { x: w.slice(z).cx + x, y: w.ground(w.slice(z).cx + x, z), z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, safe: 0 });
  return w;
}
const bear = (w: World, ahead: number, side = 0) => { const x = w.bee.x + side, z = w.bee.z - ahead; return w.addFoe('bear', { x, y: w.ground(x, z), z }, 1); };
const between = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('honey shapes', () => {
  it('stand in front of the bee, cost honey, melt with a warning, and there are three at most', () => {
    for (const kind of SHAPES) {
      const w = quiet(1);
      expect(place(w, kind), kind).toBe(true);
      const s = w.shapes[0]!;
      expect(w.bee.honey).toBe(100 - T.sculpt[kind].cost);
      expect(s.z).toBeLessThan(w.bee.z - 1.5); expect(Math.abs(s.x - w.bee.x)).toBeLessThan(0.1);
      w.news = []; run(w, s.life - T.sculpt.warn); expect(w.news.some((n) => n.type === 'sfx' && n.name === 'drip')).toBe(true);
      expect(w.shapes).toHaveLength(1);
      run(w, T.sculpt.warn + 0.2); expect(w.shapes, kind).toHaveLength(0);
    }
    const w = quiet(1);
    for (let k = 0; k < 5; k++) { w.bee.honey = 100; w.bee.yaw = k * 1.2; expect(place(w, 'wall')).toBe(true); expect(w.shapes.length).toBeLessThanOrEqual(3); }
    expect(w.shapes.map((s) => s.id)).toEqual([3, 4, 5]);
  });
  it('need honey', () => {
    const w = quiet(1); w.bee.honey = 9;
    expect(SHAPES.map((k) => place(w, k))).toEqual([false, false, false]);
    w.step(DT, { ...NO_INPUT, wheel: 'step' }); expect(w.ghost).toMatchObject({ kind: 'step', ok: false, why: 'honey' });
    expect(w.bee.honey).toBe(9);
  });
  it('the ghost stands where the shape will be, and the game is slow but not still while the wheel is open', () => {
    const w = quiet(1), t = w.time;
    for (let k = 0; k < 60; k++) w.step(DT, { ...NO_INPUT, wheel: 'wall', z: 1 });
    expect(w.time - t).toBeCloseTo(T.sculpt.slow, 2);
    const g = w.ghost!; expect(g.ok).toBe(true);
    w.step(DT, { ...NO_INPUT, place: 'wall' });
    expect(between(w.shapes[0]!, g)).toBeLessThan(0.2);
    expect(w.ghost).toBe(null);
  });
  it('a wall stops bears, rocks, and the wave of a slam, but never the bee', () => {
    const w = quiet(1), f = bear(w, 9); place(w, 'wall'); const s = w.shapes[0]!;
    run(w, 6);
    expect(f.z).toBeLessThan(s.z); expect(w.bee.hearts).toBe(3);
    w.shots.push({ id: 900, kind: 'rock', x: w.bee.x, y: w.bee.y + 1, z: s.z - 4, vx: 0, vy: 1, vz: 12, r: 0.6, t: 0 }, { id: 901, kind: 'ring', x: s.x, y: w.bee.y, z: s.z - 4, vx: 0, vy: 0, vz: 0, r: 2, t: 0 });
    run(w, 0.8); expect(w.bee.hearts).toBe(3);
    // Without the wall both hurt.
    const o = quiet(1); o.shots.push({ id: 900, kind: 'rock', x: o.bee.x, y: o.bee.y + 1, z: o.bee.z - 7, vx: 0, vy: 1, vz: 12, r: 0.6, t: 0 }); run(o, 0.8); expect(o.bee.hearts).toBe(2.5);
    w.foes = []; const z = w.bee.z; run(w, 1.5, { z: 1 }); expect(w.bee.z).toBeLessThan(z - 6);
  });
  it('a wall stands far enough away to see past it, but always in front of an enemy that is near', () => {
    const w = quiet(1); place(w, 'wall'); expect(w.bee.z - w.shapes[0]!.z).toBeGreaterThan(4);
    for (const ahead of [4.6, 5.2, 7]) { const o = quiet(1), f = bear(o, ahead); f.state = 'sleep'; place(o, 'wall'); const s = o.shapes[0]!; expect(s.z, String(ahead)).toBeGreaterThan(f.z + 0.5); expect(s.z).toBeLessThan(o.bee.z - 1.5); }
  });
  it('a wall in the air protects a bee in the air', () => {
    const w = quiet(1); w.bee.y += 5; w.bee.grounded = false; run(w, 0.2); place(w, 'wall');
    expect(w.shapes[0]!.y).toBeGreaterThan(w.ground(w.bee.x, w.bee.z) + 3);
  });
  it('bears and baby bats run to the honey bear and not to the bee, and they eat it up sooner', () => {
    const w = quiet(1), a = bear(w, 14, 3); place(w, 'bear'); const s = w.shapes[0]!;
    const c = w.addFoe('baby', { x: a.x - 4, y: a.y + 1, z: a.z }, 1);
    run(w, 5);
    expect(between(a, s)).toBeLessThan(2.6); expect(between(c, s)).toBeLessThan(2.6);
    expect(w.bee.hearts).toBe(3); expect(between(a, w.bee)).toBeGreaterThan(5);
    expect(s.t).toBeGreaterThan(5.5);
    run(w, 9); expect(w.shapes).toHaveLength(0);
  });
  it('a boss that runs breaks a wall and gets tired, and a honey bear draws him', () => {
    const w = new World({ ...LEVELS[2]!, zones: ['flowers'] }), m = w.arena.mid; w.foes = [];
    Object.assign(w.bee, { x: m.x, y: m.y, z: w.arena.z0 - 6, honey: 100 }); run(w, T.boss.intro + 0.2);
    w.bee.vx = w.bee.vz = 0; w.bee.yaw = 0; expect(place(w, 'wall')).toBe(true);
    const o = w.boss!; Object.assign(o, { x: w.bee.x, z: w.bee.z - 14, yaw: Math.PI, state: 'act', attack: 'charge', t: 0 }); w.bee.safe = 0;
    run(w, 1.2); expect(o.state).toBe('tired'); expect(w.shapes).toHaveLength(0); expect(w.bee.hearts).toBe(3);
    w.bee.honey = 100; w.bee.yaw = 1.2; expect(place(w, 'bear')).toBe(true); const s = w.shapes[0]!;
    Object.assign(o, { state: 'wait', t: 0 }); run(w, 1); expect(Math.abs(Math.atan2(-(s.x - o.x), -(s.z - o.z)) - o.yaw) % (Math.PI * 2)).toBeLessThan(0.6);
  });
});

describe('the honey step', () => {
  it('is a stair in a cave: from step to step the bee gets higher than a jump', () => {
    const w = quiet(2), base = w.bee.y;
    for (let k = 0; k < 3; k++) {
      w.bee.honey = 100; expect(place(w, 'step'), `step ${k}`).toBe(true);
      const s = w.shapes.at(-1)!; expect(s.y - base).toBeCloseTo(1.3 * (k + 1), 0);
      run(w, 0.75, { up: true, z: 0.62 }); run(w, 0.6);
      Object.assign(w.bee, { x: s.x, z: s.z }); run(w, 0.2);
      expect(w.bee.y, `on step ${k}`).toBeCloseTo(s.y, 1);
    }
    expect(w.bee.y - base).toBeGreaterThan(3.5);
  });
  it('is a bridge over a pit, and the bee stands on it at the height of the ground', () => {
    const w = quiet(2, 'pits', 8); w.bee.yaw = 0;
    const p = w.pads[0]!; w.pads.length = 0;
    expect(w.slice(p.z).pit).toBe(true);
    expect(place(w, 'step')).toBe(true); const s = w.shapes[0]!;
    expect(w.slice(s.z).pit).toBe(true); expect(Math.abs(s.y - w.bee.y)).toBeLessThan(0.1);
    run(w, 0.38, { z: 1 }); run(w, 0.5); expect(w.bee.grounded).toBe(true); expect(w.bee.y).toBeCloseTo(s.y, 1); expect(w.bee.hearts).toBe(3);
  });
  it('a full row does not melt the step under the bee', () => {
    const w = quiet(2); place(w, 'step'); const s = w.shapes[0]!;
    Object.assign(w.bee, { x: s.x, y: s.y, z: s.z }); run(w, 0.1); w.bee.yaw = 1.5; w.bee.honey = 100; place(w, 'wall'); w.bee.yaw = 3; place(w, 'wall'); w.bee.yaw = -1.5; w.bee.honey = 100; place(w, 'wall');
    expect(w.shapes).toHaveLength(3); expect(w.shapes.includes(s)).toBe(true);
  });
});

describe('where a shape does not fit', () => {
  it('not in a door, not behind a closed door, not on a plate, a mushroom, or a tree', () => {
    const w = quiet(1, 'flowers', 12), d = w.doors[0]!; for (const f of w.flowers) f.full = false;
    for (let back = 1; back < 9; back += 0.5) for (const kind of SHAPES) {
      Object.assign(w.bee, { z: d.z + back, x: w.slice(d.z + back).cx, honey: 100, yaw: 0 }); w.step(DT, { ...NO_INPUT, wheel: kind });
      const g = w.ghost!; if (g.ok) { expect(g.z, `${kind} ${back}`).toBeGreaterThan(d.z + 1.4 + T.sculpt[kind].d / 2); }
    }
    const b = quiet(1, 'boxes', 10), s = b.switches[0]!; Object.assign(b.bee, { x: s.x, z: s.z + 3, y: s.y, yaw: 0 });
    for (const kind of SHAPES) { b.step(DT, { ...NO_INPUT, wheel: kind }); const g = b.ghost!; if (g.ok) expect(Math.hypot(g.x - s.x, g.z - s.z)).toBeGreaterThan(1.4); }
  });
  it('never blocks or skips the door of the arena: with every shape at every place the door stays shut for the bee', () => {
    for (const n of [1, 2, 9]) {
      const w = quiet(n, 'flowers', 12), A = w.arena.door;
      Object.assign(w.bee, { x: w.arena.mid.x, z: w.arena.z0 - 7, y: w.arena.mid.y }); run(w, 0.6);
      expect(w.phase).toBe('fight'); expect(A.open).toBe(0);
      w.boss!.state = 'stuck';
      for (let k = 0; k < 40; k++) {
        w.boss!.t = 0; w.bee.safe = 1; w.bee.honey = 100; Object.assign(w.bee, { yaw: k * 0.7, z: w.arena.z0 - 2 }); place(w, SHAPES[k % 3]!); run(w, 0.4, { z: 1, up: true });
        for (const s of w.shapes) { expect(s.z).toBeLessThan(w.arena.z0 - 1); expect(s.z).toBeGreaterThan(w.arena.z1 + 1); }
        expect(w.bee.z).toBeLessThan(w.arena.z0);
      }
    }
  }, 60_000);
  it('in narrow places the bee can always walk away, wherever it builds', () => {
    // At the gates between two zones, at the walls, and between the pillars of all caves.
    for (const n of [2, 4, 6]) {
      const free = new World(LEVELS[n - 1]!); free.foes = [];
      for (const q of free.zones.slice(1, -2)) for (const at of [2, 8, 16]) for (const side of [-0.99, 0, 0.99]) for (const yaw of [0, 1.6, 3.1, -1.6]) {
        const z = q.z0 - at, s = free.slice(z); if (s.pit) continue;
        const x = s.cx + side * (s.half - 0.6), w = free;
        if (w.solids.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.6)) continue;
        w.shapes.length = 0; w.items.length = 0;
        Object.assign(w.bee, { x, y: w.ground(x, z), z, vx: 0, vy: 0, vz: 0, pitch: 0, yaw, honey: 100, safe: 9, hearts: 3, grounded: true });
        for (const [k, kind] of SHAPES.entries()) { w.bee.honey = 100; w.bee.yaw = yaw + k * 2.1; w.step(DT, { ...NO_INPUT, place: kind }); run(w, 0.12); }
        for (const o of w.shapes) { const c = w.slice(o.z); expect(Math.abs(o.x - c.cx)).toBeLessThan(c.half); expect(w.doors.every((d) => Math.abs(d.z - o.z) > 1.4)).toBe(true); }
        w.bee.yaw = 3.14; const from = w.bee.z;
        for (let k = 0; k < 60; k++) { for (const d of w.doors) d.open = 1; w.step(DT, { ...NO_INPUT, z: 1, up: true }); }
        expect(w.bee.z - from, `level ${n} ${q.kind} ${at} ${side} ${yaw}`).toBeGreaterThan(2);
      }
    }
  }, 60_000);
  it('not on the bee, also with the face to the wall of a cave', () => {
    const w = quiet(2, 'bears', 14), s = w.slice(w.bee.z); w.bee.x = s.cx + s.half - 0.6; w.bee.yaw = -Math.PI / 2;
    for (const kind of SHAPES) { w.step(DT, { ...NO_INPUT, wheel: kind }); const g = w.ghost!; if (g.ok) expect(Math.hypot(g.x - w.bee.x, g.z - w.bee.z)).toBeGreaterThan(T.sculpt[kind].d / 2); }
  });
  it('after a lost life the shapes are gone', () => { const w = quiet(1); place(w, 'wall'); w.bee.safe = 0; w.hurt(3, null); expect(w.shapes).toHaveLength(0); });
});
