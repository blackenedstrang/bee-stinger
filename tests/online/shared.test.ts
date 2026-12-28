import { describe, expect, it } from 'vitest';
import { freshSave } from '../../src/core/save';
import { CODE_SIGNS, isCode, makeCode } from '../../src/online/code';
import { checkCloud, join, merge, sameCloud, toCloud } from '../../src/online/merge';
import { countable, isPossible, ROUND_MOST, ROUNDS_MOST } from '../../src/online/score';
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
  it('leaves the view on the device: it is no part of a copy, and no value of it refuses one', () => {
    const save = { ...freshSave(), settings: { ...freshSave().settings, view: 'side' as const } };
    expect(toCloud(save, 0, 5).settings).not.toHaveProperty('view');
    expect(sameCloud(toCloud(save, 0, 5), toCloud(freshSave(), 0, 5))).toBe(true);
    for (const view of ['side', 'top', 7, null]) expect(checkCloud({ ...cloud(), settings: { ...cloud().settings, view } })).toEqual(cloud());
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

describe('possible scores', () => {
  it('the game never sends more points than the server takes, however long the bee stays in a land', () => {
    for (const [score, lands] of [[90, 1], [5000, 1], [5000, 3], [1e7, 400]] as const) { const round = Math.min(lands, ROUNDS_MOST); expect(isPossible(countable(score, round), round)).toBe(true); }
    expect([countable(90, 1), countable(5000, 1), countable(700, 2)]).toEqual([90, ROUND_MOST, 700]);
  });
  it('need whole numbers that fit the rounds', () => {
    expect([isPossible(ROUND_MOST, 1), isPossible(ROUND_MOST + 1, 1), isPossible(ROUND_MOST * 2, 2), isPossible(0, 1), isPossible(1, 0), isPossible(2.5, 1), isPossible('5', 1)])
      .toEqual([true, false, true, false, false, false, false]);
  });
});
