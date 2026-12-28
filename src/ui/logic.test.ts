import { describe, expect, it } from 'vitest';
import { freshSave, HOME_LEVEL, levelAfter, placeOf } from '../core/save';
import { buttonCircles, followThumb, heartState, lookTurn, nodeState, pageMs, stickValue, STORY_MAX_MS, shapeUnder, WHEEL } from './logic';

describe('stickValue', () => {
  it('is zero in the dead zone and full at the rim and beyond', () => {
    expect(stickValue(5, 0, 70, 0.12)).toEqual({ x: 0, y: 0 });
    expect(stickValue(70, 0, 70, 0.12).x).toBeCloseTo(1);
    expect(stickValue(-500, 0, 70, 0.12).x).toBeCloseTo(-1);
    expect(stickValue(0, 40, 70, 0.12).y).toBeGreaterThan(0.4);
    expect(stickValue(0, 40, 70, 0.12).y).toBeLessThan(0.6);
  });
  it('follows a thumb that leaves the rim', () => {
    expect(followThumb(0, 0, 100, 0, 70)).toEqual({ x: 30, y: 0 });
    expect(followThumb(0, 0, 50, 0, 70)).toEqual({ x: 0, y: 0 });
  });
});

describe('lookTurn', () => {
  const deg = (r: number) => (r * 180) / Math.PI;
  it('turns about 200 degrees for 800 points', () => {
    expect(deg(lookTurn(800, 0, 1, false).x)).toBeCloseTo(-200);
    expect(deg(lookTurn(-800, 0, 0.6, false).x)).toBeCloseTo(120);
    expect(deg(lookTurn(800, 0, 1.5, false).x)).toBeCloseTo(-300);
  });
  it('a drag to the right turns right, a drag up looks up, and up and down can be swapped', () => {
    expect(lookTurn(10, 0, 1, false).x).toBeLessThan(0);
    expect(lookTurn(0, -10, 1, false).y).toBeGreaterThan(0);
    expect(lookTurn(0, -10, 1, true).y).toBeLessThan(0);
    expect(lookTurn(0, 0, 1, false)).toEqual({ x: 0, y: 0 });
  });
});

describe('button arc', () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  const screens: [number, number, typeof none][] = [
    [1112, 834, none],
    [1024, 768, none],
    [1366, 1024, { top: 24, right: 0, bottom: 20, left: 0 }],
    [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
  ];
  it.each(screens)('has no overlap, small gaps and stays on a %i x %i screen', (w, h, safe) => {
    const all = buttonCircles(w, h, safe);
    const gap = (a: (typeof all)[number], b: (typeof all)[number]) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
    for (const a of all) {
      for (const b of all) if (a !== b) expect(gap(a, b)).toBeGreaterThan(0);
      // Every button has a close neighbour, and is inside the safe area, outside the stick, and under the pause button.
      expect(Math.min(...all.filter((b) => b !== a).map((b) => gap(a, b)))).toBeLessThan(14);
      expect(a.x + a.r).toBeLessThanOrEqual(w - safe.right);
      expect(a.y + a.r).toBeLessThanOrEqual(h - safe.bottom);
      expect(a.x - a.r).toBeGreaterThan(w * 0.44);
      expect(a.y - a.r).toBeGreaterThan(safe.top + 12 + 72);
    }
    const sting = all[0], small = all.filter((s) => s.key !== 'sting' && s.key !== 'build');
    for (const s of small) expect(gap(sting!, s)).toBeLessThan(14);
  });
});

describe('levels and hearts', () => {
  it('marks finished, next, locked and opened levels', () => {
    const s = { ...freshSave(), finished: 2 };
    expect([1, 3, 4].map((n) => nodeState(s, n))).toEqual(['done', 'next', 'locked']);
    expect(nodeState({ ...s, openAll: true }, 7)).toBe('open');
  });
  it('a tap builds only on a picture, and not far away in its direction', () => {
    for (const p of WHEEL.places) { expect(shapeUnder(p.x, p.y)).toBe(p.kind); expect(shapeUnder(p.x + 20, p.y - 15)).toBe(p.kind); expect(shapeUnder(p.x * 3, p.y * 3)).toBe(null); }
    expect(shapeUnder(0, 0)).toBe(null);
  });
  it('a new player starts in the beehive, which is level 1, and each level leads to the next one', () => {
    const s = freshSave();
    expect([HOME_LEVEL, 1, 2].map((n) => nodeState(s, n))).toEqual(['next', 'open', 'locked']);
    expect([HOME_LEVEL, 1, 2].map((n) => nodeState({ ...s, began: true }, n))).toEqual(['done', 'next', 'locked']);
    const road: number[] = []; for (let n: number | null = HOME_LEVEL; n !== null; n = levelAfter(n)) road.push(placeOf(n));
    expect(road).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
  it('shows half hearts', () => {
    expect([0, 1, 2].map((i) => heartState(1.5, i))).toEqual(['full', 'half', 'empty']);
  });
});

describe('pageMs', () => {
  it('leaves time to read, also when the buzz is short', () => {
    expect(pageMs(900, 'x'.repeat(50), STORY_MAX_MS, 2)).toBe(4550);
  });
  it('adds 0.9 seconds after the voice and never passes 20 seconds in total', () => {
    expect(pageMs(2000, '', STORY_MAX_MS, 3)).toBe(2900);
    let left = STORY_MAX_MS;
    for (let i = 6; i > 0; i--) left -= pageMs(9000, '', left, i);
    expect(left).toBeGreaterThanOrEqual(-0.001);
  });
});
