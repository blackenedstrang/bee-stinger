import { describe, expect, it } from 'vitest';
import { Hearts, Honey, aim, flowersNeeded, isExitOpen, platformPhase } from '../src/core/rules';
import { TUNING } from '../src/core/tuning';

describe('honey', () => {
  it('gives 5 for each flower and stops at 100', () => {
    const h = new Honey(0);
    h.collect();
    expect(h.amount).toBe(5);
    for (let i = 0; i < 30; i++) h.collect();
    expect(h.amount).toBe(100);
  });
  it('refuses a cost that is too high and keeps the honey', () => {
    const h = new Honey(4);
    expect(h.spend(5)).toBe(false);
    expect(h.amount).toBe(4);
  });
  it('a stomp takes 10 at most and never goes below zero', () => {
    const h = new Honey(7);
    expect(h.steal()).toBe(7);
    expect(h.amount).toBe(0);
    expect(new Honey(50).steal()).toBe(10);
  });
  it('a lost life takes one tenth', () => {
    const h = new Honey(50);
    expect(h.loseSome()).toBe(5);
    expect(h.amount).toBe(45);
    expect(new Honey(0).loseSome()).toBe(0);
  });
});

describe('hearts', () => {
  it('starts with 3 and is empty after 3 stomps', () => {
    const h = new Hearts();
    expect(h.now).toBe(3);
    for (let i = 0; i < 3; i++) expect(h.hit(1, i * 2000)).toBe(true);
    expect(h.dead).toBe(true);
  });
  it('is safe for 1.5 seconds after a hit', () => {
    const h = new Hearts();
    h.hit(1, 0);
    expect(h.hit(1, 1499)).toBe(false);
    expect(h.hit(0.5, 1500)).toBe(true);
    expect(h.now).toBe(1.5);
  });
});

describe('exit', () => {
  it('needs about a third of the flowers', () => {
    expect(flowersNeeded(25)).toBe(8);
    expect(isExitOpen('flowers', { flowers: 7, flowersTotal: 25, enemiesLeft: 0 })).toBe(false);
    expect(isExitOpen('flowers', { flowers: 8, flowersTotal: 25, enemiesLeft: 9 })).toBe(true);
  });
  it('needs every enemy on Bear Moon, and nothing in the first level', () => {
    expect(isExitOpen('enemies', { flowers: 99, flowersTotal: 1, enemiesLeft: 1 })).toBe(false);
    expect(isExitOpen('enemies', { flowers: 0, flowersTotal: 1, enemiesLeft: 0 })).toBe(true);
    expect(isExitOpen('open', { flowers: 0, flowersTotal: 0, enemiesLeft: 5 })).toBe(true);
  });
});

describe('aim', () => {
  const from = { x: 0, y: 0 };
  it('flies straight ahead without a target or with a target behind', () => {
    expect(aim(from, 1, null, 30)).toEqual({ x: 1, y: 0 });
    expect(aim(from, 1, { x: -50, y: 10 }, 30)).toEqual({ x: 1, y: 0 });
  });
  it('turns by 30 degrees at most, in both directions', () => {
    for (const facing of [1, -1] as const) {
      const a = aim(from, facing, { x: 10 * facing, y: -500 }, TUNING.shot.maxTurnDeg);
      expect(a.y).toBeCloseTo(-0.5);
      expect(Math.sign(a.x)).toBe(facing);
    }
  });
});

it('a platform starts slowly, reaches the end in half of the time, and comes back', () => {
  expect(platformPhase(0, 4)).toBe(0);
  expect(platformPhase(2, 4)).toBe(1);
  expect(platformPhase(4, 4)).toBeCloseTo(0);
  expect(platformPhase(0.1, 4)).toBeLessThan(0.01);
});

it('keeps the numbers of the designer', () => {
  expect(TUNING.bee.maxHearts).toBe(3);
  expect(TUNING.boss.lives).toBe(5);
  expect(TUNING.boss.kingLives).toBe(10);
  expect(TUNING.boss.quakeDamage).toBe(0.5);
  expect(TUNING.honey.stickyMs).toBe(5000);
});
