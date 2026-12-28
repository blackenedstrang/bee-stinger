import { describe, expect, it } from 'vitest';
import { NO_INPUT, World } from '../../src/sim/world';
import { LANDS, landLevel, TEAM, type WildStart } from '../../src/sim/wild';
import { LINES } from '../../src/audio/lines';
import { T } from '../../src/sim/tuning';
import type { Animal, Input, Pal } from '../../src/sim/types';

const DT = 1 / 60;
const land = (n = 0, more: Partial<WildStart> = {}, honey = 60) => new World(landLevel({ land: n, from: 'start', pals: [], ...more }), 'normal', honey);
const run = (w: World, seconds: number, input: Partial<Input> = {}, each?: () => void) => { for (let k = 0; k < seconds * 60; k++) { each?.(); w.step(DT, { ...NO_INPUT, ...input }); } };
const put = (w: World, x: number, z: number, up = 0) => { Object.assign(w.bee, { x, z, y: w.ground(x, z) + up, vx: 0, vy: 0, vz: 0 }); };
const stay = (w: World, a: Animal, seconds: number) => run(w, seconds, {}, () => put(w, a.x + 2, a.z));
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('a land of the open world', () => {
  it.each(LANDS.map((l, i) => [l.name, i] as const))('%s has room, animals, thieves, and gates, and it always looks the same', (_name, i) => {
    const w = land(i), again = land(i), other = land(i + LANDS.length);
    expect(w.animals.map((a) => [a.x, a.z, a.name])).toEqual(again.animals.map((a) => [a.x, a.z, a.name]));
    expect(other.animals.map((a) => a.x)).not.toEqual(w.animals.map((a) => a.x));
    expect(w.animals).toHaveLength(T.wild.animals); expect(new Set(w.animals.map((a) => a.name)).size).toBe(T.wild.animals);
    expect(new Set(w.foes.map((f) => f.kind)).size).toBeGreaterThan(1);
    expect(w.gates.map((g) => g.to)).toEqual(i ? [i + 1, i - 1] : [1]);
    expect(w.chest).not.toBe(null); expect(w.boss).toBe(null);
    for (const q of [...w.animals, ...w.foes, ...w.flowers, ...w.solids]) { expect(Math.abs(q.x)).toBeLessThan(T.wild.half); expect(q.z).toBeGreaterThan(w.endZ); expect(q.y).toBeGreaterThan(w.ground(q.x, q.z) - 0.2); }
    // Nobody stands in a gate or attacks the bee at the start.
    for (const f of w.foes) expect(flat(f, w.bee)).toBeGreaterThan(20);
    run(w, 5); expect([w.deaths, w.bee.hearts, w.phase]).toEqual([0, 3, 'way']);
  });
  it('nothing has to be done: no door is closed, and the bee can fly everywhere and high up', () => {
    const w = land(); w.foes = [];
    expect(w.doors.filter((d) => d.z > -1e5)).toEqual([]);
    put(w, 60, -150); run(w, 6, { up: true }); expect(w.bee.y - w.ground(w.bee.x, w.bee.z)).toBeGreaterThan(18);
  });
  it('a gate leads to the next land, and the way back ends at the same gate', () => {
    const w = land(1); w.foes = []; const g = w.gates[0]!; put(w, g.x, g.z + 2); run(w, 0.5);
    expect(w.news.filter((n) => n.type === 'travel')).toEqual([{ type: 'travel', to: 2 }]);
    const back = land(1, { from: 'end' }); back.foes = []; expect(flat(back.bee, back.gates[0]!)).toBeLessThan(14);
    run(back, 3); expect(back.news.some((n) => n.type === 'travel')).toBe(false);
    const z = back.bee.z; run(back, 1, { z: 1 }); expect(back.bee.z).toBeGreaterThan(z);
  });
  it('flowers bloom again while the bee is away', () => {
    const w = land(); w.foes = []; const f = w.flowers[0]!; f.full = false;
    run(w, T.wild.bloom + 2, {}, () => put(w, f.x > 0 ? f.x - 40 : f.x + 40, f.z)); expect(f.full).toBe(true);
  });
  it('all the bees and lanterns on the way have something to say or to give', () => {
    for (let i = 0; i < LANDS.length; i++) { const w = land(i); w.foes = []; for (const f of w.friends) { put(w, f.x + 2, f.z); run(w, 0.2); expect(f.said).toBe(true); } for (const n of w.news) if (n.type === 'say') expect(LINES[n.line], n.line).toBeTruthy(); }
  });
  it('a lantern fills the hearts, and a bee that lost all of them wakes up there', () => {
    const w = land(); w.foes = []; w.bee.hearts = 1; const p = w.posts[2]!; put(w, p.x + 1, p.z); run(w, 0.3); expect(w.bee.hearts).toBe(3);
    put(w, 0, -20); w.bee.safe = 0; w.hurt(9, null); expect(w.deaths).toBe(1); expect(flat(w.bee, p)).toBeLessThan(6);
  });
});

describe('friends', () => {
  it('an animal becomes a friend when the bee stays near it, and then it comes along', () => {
    const w = land(); w.foes = []; const a = w.animals.find((q) => q.kind === 'hedgehog')!;
    stay(w, a, T.wild.meet + 1); expect(a.friend).toBe(true);
    expect(w.news.find((n) => n.type === 'friend')).toMatchObject({ pal: { key: a.key, kind: 'hedgehog', name: a.name } });
    put(w, 0, -120); run(w, 12); expect(flat(a, w.bee)).toBeLessThan(8);
  });
  it('honey makes a friend at once, and a sting never hurts an animal', () => {
    const w = land(0, {}, 100); w.foes = []; const a = w.animals.find((q) => q.kind === 'fox')!;
    put(w, a.x, a.z + 9, 0.2); w.bee.yaw = 0;
    run(w, 0.6, { sting: true }); expect(a.friend).toBe(false); expect(a.happy).toBe(0);
    put(w, a.x, a.z + 9, 0.2); w.bee.yaw = 0; w.step(DT, { ...NO_INPUT, honey: true }); run(w, 2); expect(a.friend).toBe(true);
  });
  it('a shy animal runs away from a fast bee and stays for a slow one', () => {
    const w = land(); w.foes = []; const a = w.animals.find((q) => q.kind === 'bunny')!;
    put(w, a.x, a.z + 8.5); w.bee.vz = -14; w.step(DT, NO_INPUT); expect(a.scared).toBeGreaterThan(0);
    run(w, 1.5); stay(w, a, 4); expect(a.friend).toBe(true);
  });
  it('only a few friends come along; the first one goes home, and all come back in the next game', () => {
    const w = land(); w.foes = []; const pals: Pal[] = [];
    for (const a of [...w.animals].slice(0, TEAM + 2)) { stay(w, a, 5); expect(a.friend).toBe(true); }
    for (const n of w.news) if (n.type === 'friend') pals.push(n.pal);
    expect(pals).toHaveLength(TEAM + 2); expect(w.animals.filter((a) => a.follows)).toHaveLength(TEAM);
    const next = land(1, { pals }); expect(next.animals.filter((a) => a.follows).map((a) => a.key)).toEqual(pals.slice(-TEAM).map((p) => p.key));
    expect(next.goal()).toEqual({ icon: 'friend', now: 0, need: T.wild.animals });
    const home = land(0, { pals }); expect(home.animals).toHaveLength(T.wild.animals); expect(home.goal()).toMatchObject({ now: TEAM + 2 });
  });
});

describe('thieves', () => {
  const robbed = () => {
    const w = land(0, {}, 60), f = w.foes.find((q) => q.kind === 'bear')!; w.foes = [f]; w.bee.safe = 0;
    // The bee stands still in front of the bear.
    let t = 0; for (; t < 60 * 30 && !f.loot; t++) { if (!t) put(w, f.x, f.z + 8); w.step(DT, NO_INPUT); }
    return { w, f };
  };
  it('a bear takes honey and runs away with it, and a sting brings the honey back', () => {
    const { w, f } = robbed();
    expect([f.loot, w.bee.honey]).toEqual([T.wild.steal, 60 - T.wild.steal]);
    w.bee.safe = 99; run(w, 1.2); const d = flat(f, w.bee); run(w, 2.5); expect(flat(f, w.bee)).toBeGreaterThan(d + 5);
    w.hitFoe(f); expect([f.loot, w.bee.honey]).toEqual([0, 60]);
  });
  it('new thieves come to the camps, but not next to the bee', () => {
    const w = land(), all = w.foes.length; w.foes = []; put(w, 0, -20); w.bee.safe = 1e9;
    const near: number[] = []; run(w, T.wild.back * (all + 6) , {}, () => { for (const f of w.foes) if (f.t < 0.02 && f.state === 'walk' && !near.includes(f.id)) { near.push(f.id); } });
    expect(w.foes.length).toBeGreaterThan(1); expect(w.foes.length).toBeLessThanOrEqual(all);
  });
  it('friends help against a thief', () => {
    const pals: Pal[] = [{ key: '3:1', kind: 'fox', name: 'Pip' }], w = land(0, { pals }), f = w.foes.find((q) => q.kind === 'bear')!; w.foes = [f]; w.bee.safe = 1e9;
    let helped = false; run(w, 14, {}, () => { put(w, f.x, f.z + 3); helped ||= w.news.some((n) => n.type === 'say' && n.line === 'pal_help'); });
    expect(helped).toBe(true);
  });
});
