import { describe, expect, it } from 'vitest';
import { freshSave } from '../../src/core/save';
import { CODE_SIGNS, isCode, makeCode } from '../../src/online/code';
import { checkCloud, join, merge, sameCloud } from '../../src/online/merge';
import { isName, NAME_LISTS, nameText, randomName, readName } from '../../src/online/names';
import { isPossible, ROUND_MOST, ROUND_ONCE } from '../../src/online/score';
import { buildCourse } from '../../src/sim/course';
import { endlessLevel } from '../../src/sim/levels';
import { MODES } from '../../src/sim/tuning';
import { cloud } from './helpers';

describe('merge', () => {
  const settings = freshSave().settings, quiet = { ...settings, music: false };
  it('takes the higher level and record, "all open", and the rest from the newer side', () => {
    const a = cloud({ finished: 4, endlessBest: 10, openAll: true, honey: 11, at: 5 }), b = cloud({ finished: 2, endlessBest: 90, honey: 22, mode: 'hard', settings: quiet, at: 9 });
    const want = cloud({ finished: 4, endlessBest: 90, openAll: true, honey: 22, mode: 'hard', settings: quiet, at: 9 });
    expect(merge(a, b)).toEqual(want);
    expect(merge(b, a)).toEqual(want);
    expect(sameCloud(merge(want, a), want)).toBe(true);
  });
  it('a deletion wins against every older copy, but newer settings stay', () => {
    const deleted = cloud({ gen: 1, at: 5 }), old = cloud({ finished: 10, endlessBest: 500, openAll: true, honey: 80, settings: quiet, at: 9 });
    expect(merge(old, deleted)).toEqual(cloud({ gen: 1, settings: quiet, at: 9 }));
    expect(merge(deleted, old)).toEqual(merge(old, deleted));
  });
  it('a device that joins keeps its best level and takes the settings of the player', () => {
    const player = cloud({ finished: 3, honey: 30, mode: 'hard', gen: 2, at: 5 });
    expect(join(player, cloud({ finished: 7, honey: 1, settings: quiet, gen: 9, at: 99 }))).toEqual(cloud({ finished: 7, honey: 30, mode: 'hard', gen: 2, at: 5 }));
    expect(join(player, cloud({ gen: 9 })).finished).toBe(3);
  });
  it('refuses broken copies', () => {
    for (const v of [null, 5, 'x', [], {}, { ...cloud(), honey: 200 }, { ...cloud(), settings: null }]) expect(checkCloud(v)).toBe(null);
    expect(checkCloud(cloud({ finished: 10 }))).toEqual(cloud({ finished: 10 }));
  });
});

describe('recovery code', () => {
  it('has 60 random bits in signs that are not easy to mix up', () => {
    expect(new Set(CODE_SIGNS).size).toBe(32);
    expect(CODE_SIGNS).not.toMatch(/[IO01a-z]/);
    const codes = Array.from({ length: 500 }, makeCode);
    expect(codes.every(isCode)).toBe(true);
    expect(new Set(codes).size).toBe(500);
    expect(new Set(codes.join('').replaceAll('BEE-', '')).size).toBe(33);
    for (const v of ['bee-aaaa-aaaa-aaaa', 'BEE-AAAA-AAAA-AAA0', 'BEE-AAAA-AAAA-AAAAA', ' BEE-AAAA-AAAA-AAAA', 'BEE-AAAA-AAAA-AAAA\n', null, 5]) expect(isCode(v)).toBe(false);
  });
});

describe('names', () => {
  it('are single words without doubles, and each name leads back to its places', () => {
    for (const l of NAME_LISTS) { expect(new Set(l).size).toBe(l.length); for (const w of l) expect(w).toMatch(/^[A-Z][a-z]+$/); }
    expect(nameText([0, 0, 0])).toBe('Brave Honey Bee');
    for (let i = 0; i < 100; i++) { const n = randomName(); expect(isName(n)).toBe(true); expect(readName(nameText(n))).toEqual(n); }
    for (const t of ['Brave Honey', 'Brave Honey Bee Bee', 'Bad Honey Bee', '', null]) expect(readName(t)).toBe(null);
  });
});

describe('possible scores', () => {
  it('follow the real rounds: the things that exist once never give more than the limit says', () => {
    let most = 0;
    for (const mode of ['normal', 'hard'] as const) for (let seed = 0; seed < 300; seed++) for (const lap of [0, 1, 5, 14, 40]) {
      const def = endlessLevel(seed, lap), c = buildCourse(def, mode);
      // The points are those of src/sim/world.ts: 1 for a flower or a ring, 5 for a bear or a bat, 3 for a baby, 5 for each life of a boss, 20 for the boss.
      let points = c.flowers.length + c.rings.length + def.lives * 5 + 20;
      for (const f of c.foes) points += f.kind === 'baby' ? 3 : 5;
      if (def.zones.includes('siren')) points += (4 + MODES[mode].extra * 2) * 5;
      most = Math.max(most, points);
    }
    expect(most).toBeGreaterThan(120);
    expect(most).toBeLessThanOrEqual(ROUND_ONCE);
  });
  it('need whole numbers that fit the rounds', () => {
    expect([isPossible(ROUND_MOST, 1), isPossible(ROUND_MOST + 1, 1), isPossible(ROUND_MOST * 2, 2), isPossible(0, 1), isPossible(1, 0), isPossible(2.5, 1), isPossible('5', 1)])
      .toEqual([true, false, true, false, false, false, false]);
  });
});
