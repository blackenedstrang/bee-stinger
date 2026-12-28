import { describe, expect, it } from 'vitest';
import { Hive } from '../../src/sim/hive';
import { HOME, LEVELS } from '../../src/sim/levels';
import { T } from '../../src/sim/tuning';
import type { Input, ZoneKind } from '../../src/sim/types';
import { NO_INPUT, World } from '../../src/sim/world';

const DT = 1 / 60;
const run = (w: World, seconds: number, input: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += DT) w.step(DT, { ...NO_INPUT, ...input }); };
const level = (n: number, ...zones: ZoneKind[]) => new World({ ...LEVELS[n - 1]!, zones });
const put = (w: World, x: number, z: number, y = w.ground(x, z)) => Object.assign(w.bee, { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 });
/** Puts the bee in the arena and waits until the boss can be hit. */
const fight = (n: number) => { const w = level(n, 'flowers'); put(w, w.arena.mid.x, w.arena.z0 - 6); w.foes = []; run(w, T.boss.intro + 0.2); return w; };

describe('the bee', () => {
  it('stays in the air where it can fly, and falls in a cave', () => {
    const open = level(1, 'flowers'), cave = level(2, 'flowers');
    for (const w of [open, cave]) { w.bee.y += 4; w.bee.grounded = false; run(w, 2); }
    expect(open.bee.y - open.ground(open.bee.x, open.bee.z)).toBeGreaterThan(3.5);
    expect(cave.bee.grounded).toBe(true);
  });
  it('jumps in a cave, and falls slowly while the button is held', () => {
    const fall = (held: boolean) => { const w = level(2, 'flowers'); w.step(DT, { ...NO_INPUT, up: true }); let t = 0; while (t < 5 && !w.bee.grounded) { w.step(DT, { ...NO_INPUT, up: held }); t += DT; } return t; };
    expect(fall(false)).toBeGreaterThan(0.5);
    expect(fall(true)).toBeGreaterThan(fall(false) + 0.2);
  });
  it('never leaves the course and never passes a closed door', () => {
    const w = level(1, 'flowers');
    w.foes = []; for (const f of w.flowers) f.full = false;
    for (const x of [-1, 0, 1]) run(w, 6, { z: 1, x });
    const s = w.slice(w.bee.z);
    expect(Math.abs(w.bee.x - s.cx)).toBeLessThan(s.half);
    expect(w.bee.z).toBeGreaterThan(w.zones[1]!.z1);
  });
  it('comes back from a pit and loses half a heart', () => {
    const w = level(4, 'pits'), pad = w.pads[0]!;
    put(w, w.slice(pad.z + 4).cx, pad.z + 4, 0); w.bee.safe = 0;
    run(w, 3);
    expect(w.bee.hearts).toBe(2.5);
    expect(w.slice(w.bee.z).pit).toBe(false);
  });
  it('goes back to the checkpoint with full hearts and a little less honey', () => {
    const w = level(1, 'flowers', 'bears'), post = w.posts[1]!;
    w.foes = []; put(w, post.x, post.z - 2); w.bee.honey = 100; run(w, 0.1);
    w.bee.z -= 15; w.bee.safe = 0; w.hurt(3, null);
    expect(w.bee.hearts).toBe(3); expect(w.bee.honey).toBe(90); expect(Math.abs(w.bee.z - post.z)).toBeLessThan(2);
  });
});

describe('sting, honey, and boxes', () => {
  const withBear = (far: number) => { const w = level(1, 'bears'); w.foes = []; const z = w.zones[1]!.z0 - 10; put(w, w.slice(z).cx, z); const at = { x: w.bee.x, y: 0, z: z - far }; at.y = w.ground(at.x, at.z); return { w, bear: w.addFoe('bear', at, 1) }; };
  const poke = (w: World) => { w.step(DT, { ...NO_INPUT, sting: true }); run(w, 0.45); };
  it('one sting from near beats a bear, and from far away it needs two', () => {
    const close = withBear(3); poke(close.w); expect(close.bear.state).toBe('down');
    const { w, bear } = withBear(12);
    poke(w); expect([bear.state === 'down', bear.mad > 0]).toEqual([false, true]);
    poke(w); expect(bear.state).toBe('down');
  });
  it('one sting from far away beats a bear that sticks in honey', () => {
    const { w, bear } = withBear(12);
    run(w, 1, { honey: true }); expect(bear.state).toBe('stuck');
    poke(w); expect(bear.state).toBe('down');
  });
  it('a bear hops two times before it rests, and it does not rest for long', () => {
    const { w, bear } = withBear(5); const seen: string[] = []; let rest = 0;
    for (let k = 0; k < 60 * 4 && !(rest && bear.state === 'walk'); k++) { w.bee.safe = 9; w.step(DT, NO_INPUT); if (seen.at(-1) !== bear.state) seen.push(bear.state); if (bear.state === 'rest') rest += DT; }
    expect(seen.slice(seen.indexOf('crouch'))).toEqual(['crouch', 'hop', 'crouch', 'hop', 'rest', 'walk']);
    expect(rest).toBeLessThan(0.7);
  });
  it('a boss that lost half of its lives attacks two times before it is tired', () => {
    const rows = (lives: number) => { const w = fight(4), o = w.boss!; o.lives = lives; w.bee.safe = 1e9; let acts = 0, was = ''; for (let k = 0; k < 60 * 20 && o.state !== 'tired'; k++) { w.step(DT, NO_INPUT); if (o.state === 'act' && was !== 'act') acts++; was = o.state; } return acts; };
    expect([rows(4), rows(2)]).toEqual([1, 2]);
  });
  it('honey holds a bear for 5 seconds', () => {
    const { w, bear } = withBear(12);
    run(w, 1, { honey: true });
    expect(bear.state).toBe('stuck');
    run(w, 3.5); expect(bear.state).toBe('stuck');
    run(w, 2); expect(bear.state).not.toBe('stuck');
  });
  it('a double tap throws the box and does not catch it again', () => {
    const { w } = withBear(11), k = w.boxes[0]!;
    Object.assign(k, { x: w.bee.x, y: w.bee.y, z: w.bee.z - 1.5 });
    w.step(DT, { ...NO_INPUT, grab: true }); w.step(DT, NO_INPUT);
    for (let i = 0; i < 2; i++) { w.step(DT, { ...NO_INPUT, grab: true }); w.step(DT, NO_INPUT); }
    expect(w.bee.held).toBe(null);
  });
  it('a thrown box knocks a bear down', () => {
    const { w, bear } = withBear(11), k = w.boxes[0]!;
    Object.assign(k, { x: w.bee.x, y: w.bee.y, z: w.bee.z - 1.5 });
    w.step(DT, { ...NO_INPUT, grab: true }); expect(w.bee.held).toBe(k);
    w.step(DT, NO_INPUT); w.step(DT, { ...NO_INPUT, grab: true }); expect(w.bee.held).toBe(null);
    run(w, 1.2); expect(bear.state).toBe('down');
  });
  it('a box on the plate opens the door, and the door stays open', () => {
    const w = level(1, 'boxes'), s = w.switches[0]!, d = w.doors[s.door]!, k = w.boxes[0]!;
    w.foes = []; Object.assign(k, { x: s.x, y: s.y, z: s.z }); run(w, 30);
    expect(d.open).toBe(1);
    expect(Math.hypot(k.x - s.x, k.z - s.z)).toBeLessThan(0.1);
  });
  it('after the siren the bears come from everywhere in their zone, so the last one is never out of reach', () => {
    const w = level(3, 'siren'), q = w.zones[1]!, z = q.z1 + 6; put(w, w.slice(z).cx, z); w.foes = []; w.bee.safe = 1e9;
    const last = w.addFoe('bear', { x: w.bee.x, y: 0, z: z + 36 }, 1);
    run(w, 9); expect(Math.hypot(last.x - w.bee.x, last.z - w.bee.z)).toBeLessThan(10);
  });
  it('the sleeping bear always wakes up, and the door opens after four bears', () => {
    const w = level(3, 'siren'), bear = w.foes[0]!, z = bear.z + 20;
    put(w, w.slice(z).cx, z); w.hitFoe(bear);
    expect(bear.siren).toBe(true);
    for (let k = 0; k < 10; k++) { w.bee.safe = 9; const f = w.foes.find((q) => q.state !== 'down'); if (f) w.hitFoe(f); run(w, 1.2); }
    expect(w.doors.find((d) => d.need === 'foes')!.open).toBe(1);
  });
});

describe('the first level', () => {
  it('has only baby bear-bats, no honey, and no closed door', () => {
    const w = new World(HOME, 'normal', 80);
    expect(new Set(w.foes.map((f) => f.kind))).toEqual(new Set(['baby']));
    expect([w.bee.honey, w.flowers.length, w.chest, w.items.length]).toEqual([0, 0, null, 0]);
    expect(w.doors.every((d) => d.open === 1)).toBe(true);
    w.step(DT, { ...NO_INPUT, honey: true, sting: true }); expect(w.shots).toHaveLength(0);
  });
  it('ends at the way out, also for a bee that flies past everybody', () => {
    const w = new World(HOME); w.foes = []; let won = 0;
    for (let k = 0; k < 60 * 60 && w.phase !== 'done'; k++) { w.bee.x = w.slice(w.bee.z).cx; w.step(DT, { ...NO_INPUT, z: 1 }); }
    won += w.news.filter((n) => n.type === 'won').length; expect([w.phase, won]).toEqual(['done', 1]);
  });
});

describe('bosses', () => {
  it('every boss has the lives of the plan, and the Bear King has 10', () => {
    expect(LEVELS.map((d) => d.lives)).toEqual([3, 3, 4, 4, 4, 4, 5, 5, 5, 10]);
    expect(LEVELS.at(-1)!.boss).toBe('king');
  });
  it('each hit takes one life, and the next one counts only after a pause', () => {
    const w = fight(1);
    w.hitBoss(w.boss!); w.hitBoss(w.boss!); expect(w.boss!.lives).toBe(2);
    w.boss!.safe = 0; w.hitBoss(w.boss!); expect(w.boss!.lives).toBe(1);
  });
  it('the arena closes, and it opens again with the wounded boss after the bee lost', () => {
    const w = fight(1);
    expect(w.arena.door.open).toBe(0);
    w.hitBoss(w.boss!); w.bee.safe = 0; w.hurt(3, null); run(w, 0.5);
    expect(w.phase).toBe('way'); expect(w.arena.door.open).toBe(1); expect(w.boss!.lives).toBe(2);
  });
  it('a player who stands still loses no more than one heart in the first 8 seconds', () => {
    for (const d of LEVELS) { const w = fight(d.n); run(w, 8 - T.boss.intro); expect(w.bee.hearts, d.name).toBeGreaterThanOrEqual(2); }
  });
  it('the bee flies over the ring of a slam', () => {
    const w = fight(1);
    w.bee.y += 3; w.shots.push({ id: 999, kind: 'ring', x: w.boss!.x, y: w.arena.mid.y, z: w.boss!.z, vx: 0, vy: 0, vz: 0, r: 2, t: 0 });
    w.boss!.state = 'tired'; w.boss!.t = 0; run(w, 2.2);
    expect(w.bee.hearts).toBe(3);
  });
});

describe('the beehive', () => {
  it('opens one door after the other and lets the bee in', () => {
    const h = new Hive(2, (n) => n <= 3, false);
    expect(h.doors.filter((d) => d.open).map((d) => d.n)).toEqual([1, 2, 3]);
    expect(h.next.n).toBe(3);
    let into: number | null = null;
    for (let k = 0; k < 300 && into === null; k++) into = h.step(DT, { ...NO_INPUT, z: 1 });
    expect(into).toBe(3);
  });
  it('keeps the bee in the room, and closed doors stay closed', () => {
    const h = new Hive(0, (n) => n === 1, false);
    h.bee.yaw = h.doors[5]!.yaw + Math.PI;
    for (let k = 0; k < 300; k++) expect(h.step(DT, { ...NO_INPUT, z: 1 })).toBe(null);
    expect(Math.hypot(h.bee.x, h.bee.z)).toBeLessThan(h.radius);
  });
});
