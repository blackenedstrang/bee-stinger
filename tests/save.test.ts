import { describe, expect, it } from 'vitest';
import { HOME_LEVEL, levelsDone, OLD_SAVE_KEY, readWild, SAVE_KEY, SaveStore, STATS_KEY, freshSave, isEndlessOpen, isLevelOpen, readSave } from '../src/core/save';
import { noStats } from '../src/core/stats';

const memory = (start: Record<string, string> = {}) => {
  const m = { ...start };
  return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, m };
};

describe('counts', () => {
  it('add up, keep the best records, and stay after a restart', () => {
    const s = memory({ [SAVE_KEY]: '{"v":2,"finished":7}' }), st = new SaveStore(s);
    expect([st.stats, st.statsLost]).toEqual([noStats(), true]);
    st.count({ won: 1, bears: 5, seconds: 60.7, normal: 90, round: 3 });
    st.count({ bears: 2, normal: 40, hard: 7, round: 1 });
    const again = new SaveStore(s);
    expect(again.stats).toEqual({ won: 1, bosses: 0, bears: 7, seconds: 60, normal: 90, hard: 7, round: 3 });
    expect([again.data.finished, again.statsLost]).toEqual([7, false]);
  });
  it('of two open tabs come together', () => {
    const s = memory(), a = new SaveStore(s), b = new SaveStore(s);
    a.count({ bears: 3 }); b.count({ bears: 4 }); a.count({ bears: 1 });
    expect([a.stats.bears, b.stats.bears]).toEqual([8, 8]);
  });
  it('survive broken text and a blocked storage, and a reset clears them', () => {
    for (const t of ['{', '5', '[]', '{"won":-3,"bears":"x","seconds":null}']) expect(new SaveStore(memory({ [STATS_KEY]: t })).stats).toEqual(noStats());
    const st = new SaveStore({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } });
    st.count({ won: 2 }); st.count({ won: 1 });
    expect(st.stats.won).toBe(3);
    st.reset();
    expect(st.stats).toEqual(noStats());
  });
});

describe('save', () => {
  it('survives broken text and strange values', () => {
    for (const t of [null, '', '{', 'null', '5', '[]', '{"finished":"x","honey":-4,"mode":"easy","settings":7}', '{"settings":{"look":3,"swapY":1}}']) {
      expect(readSave(t)).toEqual(freshSave());
    }
    expect(readSave('{"finished":99,"honey":1000,"settings":{"look":1.5,"swapY":true}}'))
      .toMatchObject({ v: 2, finished: 10, honey: 100, settings: { look: 1.5, swapY: true } });
  });
  it('takes over only the settings and the mode of version 1, and never writes its key', () => {
    const old = JSON.stringify({ v: 1, finished: 7, openAll: true, honey: 60, mode: 'hard', endlessBest: 9, settings: { blood: false, music: false, sound: true, captions: false } });
    const s = memory({ [OLD_SAVE_KEY]: old });
    const st = new SaveStore(s);
    expect(st.data).toEqual({ ...freshSave(), mode: 'hard', settings: { ...freshSave().settings, blood: false, music: false, captions: false } });
    st.finishLevel(1, 5);
    st.reset();
    expect(s.m[OLD_SAVE_KEY]).toBe(old);
    expect(SAVE_KEY).toBe('bee-stinger-save-v2');
  });
  it('does not look at version 1 once version 2 has a save', () => {
    const s = memory({ [OLD_SAVE_KEY]: '{"mode":"hard"}', [SAVE_KEY]: '{"finished":2}' });
    expect(new SaveStore(s).data).toMatchObject({ finished: 2, mode: 'normal' });
  });
  it('comes back after a restart', () => {
    const s = memory();
    new SaveStore(s).finishLevel(3, 45);
    expect(new SaveStore(s).data).toMatchObject({ finished: 3, honey: 45 });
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
    expect(isEndlessOpen(s)).toBe(false);
    s.finished = 10;
    expect(isEndlessOpen(s)).toBe(true);
    const t = { ...freshSave(), openAll: true };
    expect([isLevelOpen(t, 10), isEndlessOpen(t)]).toEqual([true, true]);
  });
  it('a reset keeps the settings', () => {
    const s = memory();
    const st = new SaveStore(s);
    st.data.settings.blood = false;
    st.finishLevel(4, 50);
    st.reset();
    expect(JSON.parse(s.m[SAVE_KEY]!)).toMatchObject({ finished: 0, honey: 0, settings: { blood: false } });
  });
  it('the way out of the beehive counts, and keeps the honey and the other levels', () => {
    const st = new SaveStore(null); st.data.honey = 44;
    st.finishLevel(HOME_LEVEL, 0);
    expect([st.data.began, st.data.finished, st.data.honey, levelsDone(st.data)]).toEqual([true, 0, 44, 1]);
    // A save from before this level: who finished another level has left the hive.
    expect([readSave('{"v":2,"finished":3}').began, readSave('{"v":2,"finished":0}').began]).toEqual([true, false]);
  });
  it('keeps the friends of the open world, reads only good ones, and deletes them with the progress', () => {
    const mem = new Map<string, string>(), disk = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const st = new SaveStore(disk), pip = { key: '0:3', kind: 'fox', name: 'Pip' } as const, coco = { key: '2:1', kind: 'frog', name: 'Coco' } as const;
    st.befriend(pip); st.befriend(coco); st.befriend(pip); st.visit(2);
    expect(new SaveStore(disk).wild).toEqual({ land: 2, pals: [coco, pip] });
    expect(readWild('{"land":-3,"pals":[null,{"key":"0:1","kind":"dragon","name":"X"},{"key":"<b>","kind":"fox","name":"X"},{"key":"0:3","kind":"fox","name":"Pip"},{"key":"0:3","kind":"fox","name":"Pip"}]}')).toEqual({ land: 0, pals: [pip] });
    expect([readWild(null), readWild('oh no'), readWild('5')]).toEqual(Array(3).fill({ land: 0, pals: [] }));
    st.reset(); expect(new SaveStore(disk).wild).toEqual({ land: 0, pals: [] });
  });
  it('stores only a better endless score', () => {
    const st = new SaveStore(memory());
    expect([st.endlessScore(7), st.endlessScore(7), st.endlessScore(9)]).toEqual([true, false, true]);
  });
});
