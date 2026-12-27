import { describe, expect, it } from 'vitest';
import { SAVE_KEY, SaveStore, freshSave, isEndlessOpen, isLevelOpen, readSave } from '../src/core/save';

const memory = (start: Record<string, string> = {}) => {
  const m = { ...start };
  return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, m };
};

describe('save', () => {
  it('survives broken text and strange values', () => {
    for (const t of [null, '', '{', 'null', '5', '[]', '{"finished":"x","honey":-4,"mode":"easy","settings":7}']) expect(readSave(t)).toEqual(freshSave());
    expect(readSave('{"finished":99,"honey":1000}')).toMatchObject({ finished: 9, honey: 100 });
  });
  it('comes back after a restart', () => {
    const s = memory();
    new SaveStore(s).finishLevel(3, 45);
    const again = new SaveStore(s);
    expect(again.data).toMatchObject({ finished: 3, honey: 45 });
  });
  it('never goes back when an old level is played again', () => {
    const st = new SaveStore(memory());
    st.finishLevel(5, 10);
    st.finishLevel(2, 80);
    expect(st.data).toMatchObject({ finished: 5, honey: 80 });
  });
  it('works without storage and with storage that throws', () => {
    expect(new SaveStore(null).write()).toBe(false);
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    const st = new SaveStore(bad);
    expect(() => st.finishLevel(1, 5)).not.toThrow();
  });
  it('opens levels one by one, and all of them with the switch', () => {
    const s = freshSave();
    expect([isLevelOpen(s, 1), isLevelOpen(s, 2), isEndlessOpen(s)]).toEqual([true, false, false]);
    s.finished = 9;
    expect(isEndlessOpen(s)).toBe(true);
    const t = { ...freshSave(), openAll: true };
    expect([isLevelOpen(t, 9), isEndlessOpen(t)]).toEqual([true, true]);
  });
  it('a reset keeps the settings', () => {
    const s = memory();
    const st = new SaveStore(s);
    st.data.settings.blood = false;
    st.finishLevel(4, 50);
    st.reset();
    expect(JSON.parse(s.m[SAVE_KEY]!)).toMatchObject({ finished: 0, honey: 0, settings: { blood: false } });
  });
  it('stores only a better endless score', () => {
    const st = new SaveStore(memory());
    expect([st.endlessScore(7), st.endlessScore(7), st.endlessScore(9)]).toEqual([true, false, true]);
  });
});
