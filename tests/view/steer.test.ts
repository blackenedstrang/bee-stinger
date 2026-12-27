import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/sim/levels';
import { Hive } from '../../src/sim/hive';
import type { Input } from '../../src/sim/types';
import { NO_INPUT, World } from '../../src/sim/world';
import { hiveSteer, padToWorld, SideSteer, worldToBee, worldToPad } from '../../src/view/steer';

const DT = 1 / 60, pad = (o: Partial<Input>): Input => ({ ...NO_INPUT, ...o });
const quiet = (n = 1) => { const w = new World(LEVELS[n - 1]!); w.foes = []; w.bee.safe = 1e9; return w; };
function drive(w: World, p: Partial<Input>, seconds: number, way = 0): void { const s = new SideSteer(); for (let t = 0; t < seconds; t += DT) w.step(DT, s.step(pad(p), w, way, DT)); }

describe('the pad in the side view', () => {
  it('points along the way, and away from the player', () => {
    const near = (m: { x: number; z: number }, x: number, z: number) => { expect(m.x).toBeCloseTo(x); expect(m.z).toBeCloseTo(z); };
    // The way goes toward negative z, and the player looks toward negative x.
    near(padToWorld(1, 0, 0), 0, -1); near(padToWorld(-1, 0, 0), 0, 1); near(padToWorld(0, 1, 0), -1, 0); near(padToWorld(0, -1, 0), 1, 0);
    for (const way of [-0.5, 0.3, 2]) near(worldToPad(padToWorld(0.6, -0.4, way), way), 0.6, -0.4);
  });
  it('gives the bee the right movement for each direction in which it looks', () => {
    for (const yaw of [-3, -1, 0, 0.7, 2.5]) {
      const i = worldToBee({ x: 0.3, z: -0.4 }, yaw), x = Math.cos(yaw) * i.x * 0.8 - Math.sin(yaw) * i.z, z = -Math.sin(yaw) * i.x * 0.8 - Math.cos(yaw) * i.z;
      expect(x).toBeCloseTo(0.3); expect(z).toBeCloseTo(-0.4);
    }
  });
  it('right moves on, left moves back, up moves away, down moves nearer, and the bee turns to where it goes', () => {
    for (const [p, dx, dz, yaw] of [[{ x: 1 }, 0, -1, 0], [{ x: -1 }, 0, 1, Math.PI], [{ z: 1 }, -1, 0, Math.PI / 2], [{ z: -1 }, 1, 0, -Math.PI / 2]] as const) {
      const w = quiet(); w.bee.z = -9; w.bee.x = w.slice(-9).cx;
      const x = w.bee.x, z = w.bee.z;
      drive(w, p, 0.7);
      expect(Math.sign(Math.round(w.bee.x - x))).toBeCloseTo(dx); expect(Math.sign(Math.round(w.bee.z - z))).toBeCloseTo(dz);
      expect(Math.cos(w.bee.yaw - yaw)).toBeGreaterThan(0.98);
    }
  });
  it('keeps a place for the camera between the bee and the near wall', () => {
    const w = quiet(2); w.bee.z = -9;
    drive(w, { z: -1 }, 3);
    const s = w.slice(w.bee.z);
    expect(s.cx + s.half - w.bee.x).toBeGreaterThan(2);
  });
  it('watches a near enemy, and a sting hits it at once, also from behind', () => {
    const w = quiet(); w.bee.z = -12; w.bee.x = w.slice(-12).cx; w.bee.yaw = Math.PI;
    const f = w.addFoe('baby', { x: w.bee.x, y: w.bee.y + 1, z: w.bee.z - 7 }, 1), s = new SideSteer();
    const i = s.step(pad({ sting: true }), w, 0, DT);
    expect(s.watched).toBe(f);
    w.step(DT, i);
    expect(w.aim()?.foe).toBe(f);
    for (let k = 0; k < 60 && f.state !== 'down'; k++) w.step(DT, s.step(pad({}), w, 0, DT));
    expect(f.state).toBe('down');
  });
  it('comes back to a good height by itself, and the thumb tilts the bee up and down', () => {
    const w = quiet(); w.bee.z = -20; w.bee.y += 9;
    drive(w, { x: 1 }, 3);
    expect(w.bee.y - w.ground(w.bee.x, w.bee.z)).toBeLessThan(4.5);
    const y = w.bee.y;
    drive(w, { x: 1, lookY: 0.03 }, 0.7);
    expect(w.bee.y).toBeGreaterThan(y + 1.5);
  });
});

describe('the pad in the beehive', () => {
  it('opens each door when the stick points to it', () => {
    for (let n = 1; n <= 10; n++) {
      const h = new Hive(10, () => true, true), d = h.doors.find((k) => k.n === n)!, cam = 0.4;
      let got: number | null = null;
      for (let t = 0; t < 8 && got === null; t += DT) {
        const dx = d.x - h.bee.x, dz = d.z - h.bee.z, far = Math.hypot(dx, dz);
        got = h.step(DT, hiveSteer(pad({ x: (Math.cos(cam) * dx - Math.sin(cam) * dz) / far, z: (-Math.sin(cam) * dx - Math.cos(cam) * dz) / far }), h.bee, cam, DT));
      }
      expect(got).toBe(n);
    }
  });
  it('brings the bee to the mirror and to the table with the statue', () => {
    for (const kind of ['mirror', 'statue'] as const) for (const cam of [0, 2]) {
      const h = new Hive(3, (n) => n < 5, false), s = h.spots.find((q) => q.kind === kind)!;
      for (let t = 0; t < 6 && h.near?.kind !== kind; t += DT) {
        const dx = s.x - h.bee.x, dz = s.z - h.bee.z, far = Math.hypot(dx, dz);
        expect(h.step(DT, hiveSteer(pad({ x: (Math.cos(cam) * dx - Math.sin(cam) * dz) / far, z: (-Math.sin(cam) * dx - Math.cos(cam) * dz) / far }), h.bee, cam, DT))).toBe(null);
      }
      expect(h.near?.kind).toBe(kind);
    }
  });
  it('lets the honey wheel and the new shape through, and the shape goes to where the bee looks', () => {
    const w = quiet(), s = new SideSteer(); w.bee.z = -9; w.bee.x = w.slice(-9).cx; w.bee.honey = 100;
    for (let t = 0; t < 0.5; t += DT) w.step(DT, s.step(pad({ x: 1 }), w, 0, DT));
    expect(s.step(pad({ wheel: 'wall' }), w, 0, DT).wheel).toBe('wall');
    const at = w.bee.z; w.step(DT, s.step(pad({ place: 'wall' }), w, 0, DT));
    expect(w.shapes).toHaveLength(1); expect(w.shapes[0]!.z).toBeLessThan(at - 2);
  });
  it('moves the bee to where the stick points on the screen', () => {
    for (const cam of [0, 1, -2]) {
      const h = new Hive(0, () => false, false);
      for (let t = 0; t < 0.8; t += DT) h.step(DT, hiveSteer(pad({ x: 1 }), h.bee, cam, DT));
      const d = Math.hypot(h.bee.x, h.bee.z);
      expect((h.bee.x * Math.cos(cam) - h.bee.z * Math.sin(cam)) / d).toBeGreaterThan(0.95);
    }
  });
});
