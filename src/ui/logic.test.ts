import { describe, expect, it } from 'vitest';
import { freshSave } from '../core/save';
import { followThumb, heartState, nodeState, pageMs, slideTarget, stickValue, STORY_MAX_MS } from './logic';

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

describe('slideTarget', () => {
  const spots = [{ key: 'up', x: 0, y: 0, r: 60 }, { key: 'sting', x: -150, y: 0, r: 50 }];
  it('keeps the button on a small slide, switches on another, and lets go far away', () => {
    expect(slideTarget(75, 0, 'up', 'up', spots)).toBe('up');
    expect(slideTarget(-130, 0, 'up', 'up', spots)).toBe('sting');
    expect(slideTarget(300, 0, 'up', 'up', spots)).toBeNull();
    expect(slideTarget(20, 0, null, 'up', spots)).toBe('up');
  });
});

describe('map and hearts', () => {
  it('marks finished, next, locked and opened levels', () => {
    const s = { ...freshSave(), finished: 2 };
    expect([1, 3, 4].map((n) => nodeState(s, n))).toEqual(['done', 'next', 'locked']);
    expect(nodeState({ ...s, openAll: true }, 7)).toBe('open');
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
