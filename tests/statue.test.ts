import { describe, expect, it } from 'vitest';
import { aimAt, HONEY_COLORS, SIZE, Statue, STATUE_KEY } from '../src/core/statue';
import { memory } from './online/helpers';

describe('the honey statue', () => {
  it('stays on the device after a restart', () => {
    const m = memory(), s = new Statue(m);
    expect([s.put(3, 0, 3, 1), s.put(3, 1, 3, 5), s.put(0, 6, 6, 2)]).toEqual([true, true, true]);
    expect(s.take(3, 0, 3)).toBe(true);
    const again = new Statue(m);
    expect(again.blocks).toEqual([{ x: 3, y: 1, z: 3, color: 5 }, { x: 0, y: 6, z: 6, color: 2 }]);
    again.clear(); expect(new Statue(m).blocks).toEqual([]);
  });
  it('takes no block outside, no strange color, and no second block at one place', () => {
    const s = new Statue(memory());
    for (const [x, y, z, c] of [[-1, 0, 0, 1], [0, SIZE, 0, 1], [0, 0, 7, 1], [0.5, 0, 0, 1], [NaN, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, HONEY_COLORS.length + 1], [0, 0, 0, 1.5]] as const) expect(s.put(x, y, z, c)).toBe(false);
    expect([s.put(0, 0, 0, 1), s.put(0, 0, 0, 2), s.get(0, 0, 0), s.take(1, 0, 0), s.version]).toEqual([true, false, 1, false, 1]);
  });
  it('is never larger than 343 signs, also when it is full', () => {
    const m = memory(), s = new Statue(m);
    for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) for (let z = 0; z < SIZE; z++) expect(s.put(x, y, z, 1 + (x + y + z) % HONEY_COLORS.length)).toBe(true);
    expect(m.m[STATUE_KEY]).toHaveLength(343);
    expect(s.blocks).toHaveLength(343);
  });
  it('survives broken text and a storage that throws', () => {
    for (const text of ['', 'x', '1'.repeat(342), '9'.repeat(343), 'null']) expect(new Statue(memory({ [STATUE_KEY]: text })).blocks).toEqual([]);
    const s = new Statue({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } });
    expect(s.put(1, 1, 1, 1)).toBe(true); expect(s.blocks).toHaveLength(1);
    expect(new Statue(null).put(0, 0, 0, 1)).toBe(true);
  });
  it('a finger finds the block that it sees and the empty place in front of it', () => {
    const s = new Statue(memory());
    expect(aimAt(s, [3.5, 20, 3.5], [0, -1, 0])).toEqual({ block: null, free: { x: 3, y: 0, z: 3 } });
    s.put(3, 0, 3, 2);
    expect(aimAt(s, [3.5, 20, 3.5], [0, -1, 0])).toEqual({ block: { x: 3, y: 0, z: 3, color: 2 }, free: { x: 3, y: 1, z: 3 } });
    expect(aimAt(s, [3.5, 0.5, 20], [0, 0, -1])).toMatchObject({ block: { x: 3, y: 0, z: 3 }, free: { x: 3, y: 0, z: 4 } });
    // From the side over the statue, beside it, and away from it.
    expect(aimAt(s, [20, 5, 3.5], [-1, 0, 0])).toEqual({ block: null, free: null });
    expect(aimAt(s, [20, 20, 20], [0, -1, 0]).free).toBe(null);
    expect(aimAt(s, [3.5, 20, 3.5], [0, 1, 0]).free).toBe(null);
    // A block at the edge of the cube has no free place in front of it.
    s.put(3, 6, 3, 1); expect(aimAt(s, [3.5, 20, 3.5], [0, -1, 0])).toMatchObject({ block: { y: 6 }, free: null });
  });
});
