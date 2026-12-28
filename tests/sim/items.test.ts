import { describe, expect, it } from 'vitest';
import { FIRST, PLACES } from '../../src/sim/items';
import { endlessLevel, LEVELS } from '../../src/sim/levels';
import { createRobot } from '../../src/sim/robot';
import { T } from '../../src/sim/tuning';
import { LINES } from '../../src/audio/lines';
import type { Input, Item, ItemKind, ZoneKind } from '../../src/sim/types';
import { NO_INPUT, World } from '../../src/sim/world';

const DT = 1 / 60;
const run = (w: World, seconds: number, input: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += DT) w.step(DT, { ...NO_INPUT, ...input }); };
const level = (n: number, ...zones: ZoneKind[]) => new World({ ...LEVELS[n - 1]!, zones });
const put = (w: World, x: number, z: number, y = w.ground(x, z)) => Object.assign(w.bee, { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 });
/** The bee takes an item of this kind in the middle of a quiet zone. */
function take(n: number, kind: ItemKind, zone: ZoneKind = 'flowers') {
  const w = level(n, zone), z = w.zones[1]!.z0 - 14;
  w.foes = []; w.items.length = 0; w.solids.length = 0;
  put(w, w.slice(z).cx, z);
  const item: Item = { kind, x: w.bee.x, y: w.bee.y + 1, z, got: -1, zone: 1 };
  w.items.push(item);
  return { w, item, go: () => { w.step(DT, NO_INPUT); return w; } };
}
const bear = (w: World, ahead: number, side = 0) => { const x = w.bee.x + side, z = w.bee.z - ahead; return w.addFoe('bear', { x, y: w.ground(x, z), z }, 1); };
const names = (w: World) => w.news.flatMap((n) => (n.type === 'sfx' ? [n.name] : n.type === 'say' ? [n.line] : []));

describe('the places of the items', () => {
  it('each item has a use in at least two levels, and each level has one key and one chest', () => {
    const count = new Map<string, number>();
    for (const d of LEVELS) {
      const w = new World(d);
      for (const k of new Set(w.items.map((i) => i.kind))) count.set(k, (count.get(k) ?? 0) + 1);
      expect(w.items.filter((i) => i.kind === 'key'), d.name).toHaveLength(1);
      expect(w.chest, d.name).toMatchObject({ hat: d.n, open: -1 });
    }
    for (const k of ['shield', 'gold', 'heart', 'super', 'magnet', 'whistle', 'bubble', 'key']) expect(count.get(k), k).toBeGreaterThanOrEqual(2);
  });
  it('nothing stands in a tree, in a door, over the edge, or on another thing', () => {
    for (const d of LEVELS) {
      const w = new World(d), all = [...w.items.map((i) => ({ ...i, name: i.kind as string })), { ...w.chest!, name: 'chest' }];
      for (const i of all) {
        const s = w.slice(i.z), text = `${d.name}: ${i.name}`;
        expect(Math.abs(i.x - s.cx), text).toBeLessThan(s.half - 0.8);
        for (const q of w.solids) if (i.y < q.y + q.h) expect(Math.hypot(q.x - i.x, q.z - i.z), `${text} in a ${q.look} at ${q.x.toFixed(1)} ${q.z.toFixed(1)}`).toBeGreaterThan(q.r + 0.9);
        for (const q of w.doors) expect(Math.abs(q.z - i.z), text).toBeGreaterThan(1.8);
        for (const q of [...w.switches, ...w.posts, ...w.bouncers, ...w.boxes]) if (Math.abs(q.y - i.y) < 2) expect(Math.hypot(q.x - i.x, q.z - i.z), text).toBeGreaterThan(1.6);
        expect(i.y, text).toBeLessThan(s.floor + (w.fly ? T.bee.ceiling : s.ceil - s.floor - 2));
        // The place is reached without a door behind it: the key comes before the chest.
      }
      expect(w.items.find((i) => i.kind === 'key')!.z, d.name).toBeGreaterThan(w.chest!.z);
    }
  });
  it('in a cave, a jump, a mushroom, a bubble, or a step of honey reaches each item', () => {
    for (const d of LEVELS) {
      const w = new World(d);
      if (w.fly) continue;
      for (const i of [...w.items, w.chest!]) {
        const up = i.y - 0.8 - (w.slice(i.z).pit ? w.slice(i.z).floor : w.ground(i.x, i.z)), jump = T.bee.jump ** 2 / 2 / T.bee.gravity;
        const over = w.bouncers.some((m) => Math.hypot(m.x - i.x, m.z - i.z) < 2);
        expect(up, `${d.name} ${'kind' in i ? i.kind : 'chest'}`).toBeLessThan(over ? 3.9 + 1.5 : jump + T.sculpt.step.h + 1);
      }
    }
  }, 60_000);
  it('a level without items has the same enemies and flowers as before', () => {
    const a = new World(LEVELS[7]!), b = new World({ ...LEVELS[7]!, n: 11 });
    expect(b.items).toHaveLength(0);
    expect(a.flowers.map((f) => f.x)).toEqual(b.flowers.map((f) => f.x));
    expect(a.foes.map((f) => f.x)).toEqual(b.foes.map((f) => f.x));
  });
  it('a robot that never touches an item still wins every level', () => {
    for (const d of LEVELS) {
      const w = new World(d), robot = createRobot();
      w.items.length = 0;
      while (w.phase !== 'done' && w.time < 400) { w.step(DT, robot(w, DT)); w.news.length = 0; }
      expect([w.phase, w.deaths], d.name).toEqual(['done', 0]);
    }
  }, 60_000);
  it('the endless mode has items in each round, but no key and no chest', () => {
    const seen = new Set<string>();
    for (let lap = 0; lap < 40; lap++) { const w = new World(endlessLevel(3, lap)); expect(w.items.length).toBeGreaterThan(1); expect(w.chest).toBe(null); for (const i of w.items) seen.add(i.kind); }
    expect([...seen].sort()).toEqual(['bubble', 'gold', 'heart', 'magnet', 'shield', 'super', 'whistle']);
  });
});

describe('what the items do', () => {
  it('the honey shield stops one hit, and the next one hurts', () => {
    const { w, go } = take(1, 'shield'); go();
    expect(w.gear.shield).toBe(true);
    w.bee.safe = 0; expect(w.hurt(1, null)).toBe(false);
    expect([w.bee.hearts, w.gear.shield]).toEqual([3, false]);
    w.bee.safe = 0; w.hurt(1, null); expect(w.bee.hearts).toBe(2);
  });
  it('black goo does not blind a bee with a shield', () => {
    const { w, go } = take(1, 'shield'); go(); w.bee.safe = 0;
    w.shots.push({ id: 999, kind: 'goo', x: w.bee.x, y: w.bee.y + 0.8, z: w.bee.z - 1, vx: 0, vy: 0, vz: 6, r: 0.45, t: 0 }); run(w, 0.3);
    expect([w.bee.blind, w.bee.hearts, w.gear.shield]).toEqual([0, 3, false]);
  });
  it('the golden pot fills the honey', () => { const { w, go } = take(1, 'gold'); go(); expect(w.bee.honey).toBe(100); });
  it('the heart flower gives one heart, and it waits while the bee is healthy', () => {
    const { w, item, go } = take(1, 'heart'); go();
    expect(item.got).toBe(-1);
    w.bee.hearts = 1.5; go(); expect([w.bee.hearts, item.got >= 0]).toEqual([2.5, true]);
    const b = take(1, 'heart'); b.w.bee.hearts = 2.5; b.go(); expect(b.w.bee.hearts).toBe(3);
  });
  it('the super stinger goes through several bears for 10 seconds and costs no honey', () => {
    const line = (power: boolean) => {
      const { w, go } = take(1, 'super'); if (!power) w.items.length = 0; go();
      const bears = [10, 14, 18].map((a) => bear(w, a)), honey = w.bee.honey;
      for (const f of bears) f.state = 'stuck';
      w.step(DT, { ...NO_INPUT, sting: true }); run(w, 0.8);
      return { down: bears.filter((f) => f.state === 'down').length, honey: honey - w.bee.honey };
    };
    expect(line(false)).toEqual({ down: 1, honey: 1 });
    expect(line(true)).toEqual({ down: 3, honey: 0 });
    const { w, go } = take(1, 'super'); go(); run(w, 9.8); expect(w.gear.power).toBeGreaterThan(0); run(w, 0.4); expect(w.gear.power).toBe(0);
  });
  it('a near super sting hits all bears around the bee, and a sleeping bear only wakes up', () => {
    const { w, go } = take(1, 'super'); go();
    const a = bear(w, 3), b = bear(w, 3.5, 2.2), c = bear(w, 4, -2.2); c.state = 'sleep';
    w.step(DT, { ...NO_INPUT, sting: true });
    expect([a.state, b.state]).toEqual(['down', 'down']);
    expect(c.siren).toBe(true); expect(c.state).toBe('rest');
  });
  it('magnet pollen brings the honey of near flowers, and each flower counts once', () => {
    const { w, go } = take(1, 'magnet'); go();
    const near = w.flowers.filter((f) => f.full && Math.hypot(f.x - w.bee.x, f.y - w.bee.y - 0.8, f.z - w.bee.z) < T.item.pull - 0.5).length, score = w.score, taken = w.flowersTaken;
    expect(near).toBeGreaterThan(1);
    run(w, 3);
    expect(w.flowersTaken - taken).toBeGreaterThanOrEqual(near);
    expect(w.score - score).toBe(w.flowersTaken - taken);
    expect(w.flowers.filter((f) => !f.full).length).toBe(w.flowersTaken);
  });
  it('the whistle calls two friends that sting bears, and they fly home again', () => {
    const { w, go } = take(1, 'whistle'); go();
    expect(w.helpers).toHaveLength(2);
    const bears = [bear(w, 9, -3), bear(w, 9, 3)]; for (const f of bears) f.state = 'stuck';
    run(w, 2.5); expect(bears.map((f) => f.state)).toEqual(['down', 'down']);
    // The counts of the player are for the own stings.
    expect(w.beaten).toBe(0);
    run(w, T.item.whistle); expect(w.helpers).toHaveLength(0);
  });
  it('each friend stings a boss one time only', () => {
    const w = level(1, 'flowers'); put(w, w.arena.mid.x, w.arena.z0 - 6); w.foes = [];
    w.items.push({ kind: 'whistle', x: w.bee.x, y: w.bee.y + 1, z: w.bee.z, got: -1, zone: 2 });
    w.def.lives; const o = () => w.boss!;
    for (let t = 0; t < 12; t += DT) { w.bee.safe = 1; w.step(DT, NO_INPUT); if (o() && w.phase === 'fight') { o().state = 'tired'; o().t = 0.5; o().safe = 0; } }
    expect(o().lives).toBe(o().max - 2);
  });
  it('the bubble lifts the bee in a cave, slowly and not through the roof, and it carries it over a pit', () => {
    const { w, go } = take(2, 'bubble'); go();
    const y = w.bee.y; run(w, 2);
    expect(w.bee.y - y).toBeGreaterThan(2.5); expect(w.bee.y - y).toBeLessThan(5);
    run(w, 5); expect(w.bee.y).toBeLessThan(w.slice(w.bee.z).ceil - 1.5);
    run(w, 4); expect(w.bee.grounded).toBe(true); expect(w.gear.bubble).toBe(0);
    const p = level(2, 'pits'), b = p.zones[1]!; p.foes = [];
    p.items.length = 0; p.items.push({ kind: 'bubble', x: p.slice(b.z0 - 5).cx, y: p.ground(p.slice(b.z0 - 5).cx, b.z0 - 5) + 1, z: b.z0 - 5, got: -1, zone: 1 });
    put(p, p.slice(b.z0 - 4).cx, b.z0 - 4); run(p, 6.5, { z: 1 });
    expect(p.bee.z).toBeLessThan(b.z1 + 9); expect(p.bee.hearts).toBe(3);
  });
  it('a hit pops the bubble', () => { const { w, go } = take(2, 'bubble'); go(); w.bee.safe = 0; w.hurt(0.5, null); expect(w.gear.bubble).toBe(0); expect(w.bee.hearts).toBe(2.5); });
  it('the chest needs the key, opens once, and gives the hat of the level', () => {
    const w = new World(LEVELS[7]!), c = w.chest!; w.foes = [];
    put(w, c.x + 0.5, c.z + 0.5, c.y); w.bee.grounded = true; run(w, 0.5);
    expect(c.open).toBe(-1); expect(names(w)).toContain('need_key');
    const k = w.items.find((i) => i.kind === 'key')!; put(w, k.x, k.z, k.y - 0.8); run(w, 0.05); expect(w.gear.key).toBe(true);
    put(w, c.x + 0.5, c.z + 0.5, c.y); w.news = []; run(w, 1);
    expect(w.news.filter((n) => n.type === 'hat')).toEqual([{ type: 'hat', hat: 8 }]);
    expect([w.gear.key, w.bee.honey]).toEqual([false, 100]); expect(c.open).toBeGreaterThan(0.9);
  });
  it('after a lost life the items after the checkpoint are back, and the key stays in the paws', () => {
    const w = new World(LEVELS[0]!); w.foes = [];
    const k = w.items.find((i) => i.kind === 'key')!, s = w.items.find((i) => i.kind === 'shield')!;
    for (const i of [s, k]) { put(w, i.x, i.z, i.y - 0.8); run(w, 0.05); }
    w.gear.shield = false; w.bee.safe = 0; w.hurt(3, null);
    expect([w.gear.key, k.got >= 0]).toEqual([true, true]);
    expect(s.got >= 0).toBe(s.z > w.bee.z + 1);
  });
  it('no item gives points', () => {
    for (const kind of ['shield', 'gold', 'heart', 'super', 'whistle', 'bubble', 'key'] as const) { const { w, go } = take(2, kind); w.bee.hearts = 1; for (const f of w.flowers) f.full = false; go(); run(w, 1); expect(w.score, kind).toBe(0); }
  });
});

describe('the friends explain', () => {
  it('each item one time, in the first level that has it', () => {
    expect(Object.keys(FIRST).sort()).toEqual(['bubble', 'chest', 'gold', 'heart', 'key', 'magnet', 'shield', 'super', 'whistle']);
    for (const [what, n] of Object.entries(FIRST)) {
      expect(LINES[`item_${what}`], what).toBeTruthy();
      expect(PLACES[n!]!.some((p) => p[0] === what)).toBe(true);
      const w = new World(LEVELS[n! - 1]!), at = what === 'chest' ? w.chest! : w.items.find((i) => i.kind === what)!;
      w.foes = []; for (const f of w.friends) f.said = true; for (const d of w.doors) { d.open = 1; d.want = true; }
      w.items.splice(0, w.items.length, ...w.items.filter((i) => i === at));
      put(w, w.slice(at.z + 6).cx, at.z + 6, at.y); run(w, 4);
      expect(names(w).filter((k) => k === `item_${what}`), what).toHaveLength(1);
      const later = new World(LEVELS[9]!); later.foes = []; const i = later.items[0]!; put(later, i.x, i.z + 5); run(later, 1); expect(names(later).some((k) => k.startsWith('item_'))).toBe(false);
    }
  });
});
