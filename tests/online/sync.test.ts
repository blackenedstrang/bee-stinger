import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_KEY, SaveStore, STATS_KEY } from '../../src/core/save';
import { noStats } from '../../src/core/stats';
import { BUNDLE_MS, Online, ONLINE_KEY, type OnlineOptions } from '../../src/online/sync';
import { memory, server } from './helpers';

type Server = Awaited<ReturnType<typeof server>>;
/** A device with its own storage. Its player already entered a name. `restart` loads the page again. */
function device(s: Server, start: Record<string, string> = {}, more: OnlineOptions = {}) {
  const storage = memory({ [ONLINE_KEY]: '{"name":"Brave Honey Bee"}', ...start });
  const d = {
    storage, calls: [] as string[], down: null as null | 'offline' | 'error' | 'hangs' | 'html' | 'hotel', changed: 0,
    store: null as unknown as SaveStore, online: null as unknown as Online,
    restart() {
      d.store = new SaveStore(storage);
      d.online = new Online(d.store, storage, { version: '2.1', changed: () => { d.changed++; }, fetch: d.fetch, ...more });
    },
    fetch: (async (path: string, init: RequestInit) => {
      d.calls.push(`${init.method} ${path}`);
      if (d.down === 'offline') throw new TypeError('Failed to fetch');
      if (d.down === 'hangs') return new Promise(() => undefined);
      if (d.down === 'error') return new Response('{"error":"try_later"}', { status: 503 });
      if (d.down === 'html') return new Response('<html>Welcome</html>', { status: 200 });
      if (d.down === 'hotel') return new Response('{"message":"log in"}', { status: 401 });
      return s.fetch(path, init);
    }) as typeof fetch,
    saved: () => JSON.parse(storage.m[SAVE_KEY]!) as { finished: number; honey: number },
  };
  d.restart();
  return d;
}
let s: Server;
beforeEach(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: 1_800_000_000_000 }); s = await server(); });
afterEach(() => { vi.useRealTimers(); });
/** Real progress of the clock between two actions. */
const later = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);

describe('the name', () => {
  const visitor = (more: Record<string, string> = {}) => device(s, { [ONLINE_KEY]: '{}', ...more });
  const names = () => s.rows('SELECT name FROM players').map((r) => r.name);
  it('makes the player at once, and stays after a restart', async () => {
    const a = visitor();
    expect(a.online.name).toBe(null);
    a.online.setName('  Bee   Max ');
    expect(a.online.name).toBe('Bee Max');
    await a.online.sync();
    expect(a.calls[0]).toBe('POST /api/player');
    expect(names()).toEqual(['Bee Max']);
    a.restart();
    expect([a.online.name, a.online.code === null]).toEqual(['Bee Max', false]);
  });
  it('waits on the device when the server is away, and the player is made later', async () => {
    const a = visitor();
    a.down = 'offline';
    a.online.setName('Max');
    expect(a.online.name).toBe('Max');
    await a.online.sync();
    a.store.finishLevel(1, 5);
    a.restart();
    expect(a.online.name).toBe('Max');
    a.down = null;
    await a.online.sync();
    expect(names()).toEqual(['Max']);
    expect(JSON.parse(s.rows('SELECT save FROM players')[0]!.save as string).finished).toBe(1);
  });
  it('is no key: the same name on another device is another player', async () => {
    const a = visitor(), b = visitor();
    a.store.finishLevel(8, 5);
    a.online.setName('Max');
    b.online.setName('Max');
    await Promise.all([a.online.sync(), b.online.sync()]);
    await b.online.sync();
    expect([b.store.data.finished, names()]).toEqual([0, ['Max', 'Max']]);
    expect(a.online.code).not.toBe(b.online.code);
  });
  it('a bad name does not get in', async () => {
    const a = visitor();
    for (const n of ['', 'a', 'x.com', '1d10t']) a.online.setName(n);
    await a.online.sync();
    expect([a.online.name, a.calls]).toEqual([null, []]);
  });
  it('that only the server refuses gives way to a funny one, and the owner can change a name', async () => {
    let refuse = true;
    const a = device(s, {}, { random: () => 0.5, fetch: (async (path: string, init: RequestInit) => (refuse ? new Response('{"error":"bad_name"}', { status: 400 }) : s.fetch(path, init))) as typeof fetch });
    await a.online.sync();
    const funny = a.online.name!;
    expect(funny).not.toBe('Brave Honey Bee');
    refuse = false;
    await a.online.sync();
    expect(names()).toEqual([funny]);
    s.db.sqlite.exec("UPDATE players SET name = 'Lucky Star Fox'");
    await a.online.sync();
    expect(a.online.name).toBe('Lucky Star Fox');
  });
});

describe('sync', () => {
  it('sends nothing for a visitor without a name, also when the settings change', async () => {
    const a = device(s, { [ONLINE_KEY]: '{}' });
    await a.online.sync();
    a.store.data.settings.music = false;
    a.store.write();
    await later(BUNDLE_MS * 2);
    a.online.flush();
    await a.online.sync();
    expect(a.calls).toEqual([]);
    expect(a.online.code).toBe(null);
  });
  it('makes one player, also with many calls at the same time', async () => {
    const a = device(s);
    a.store.finishLevel(1, 30);
    await Promise.all([a.online.sync(), a.online.sync(), a.online.sync()]);
    expect(a.calls.filter((c) => c.startsWith('POST'))).toEqual(['POST /api/player']);
    a.calls.length = 0;
    a.restart();
    await a.online.sync();
    expect(a.calls).toEqual(['PUT /api/progress']);
    expect(s.rows('SELECT count(*) AS n FROM players')).toEqual([{ n: 1 }]);
  });
  it('takes a save of version 2.0 along', async () => {
    const a = device(s, { [SAVE_KEY]: '{"v":2,"finished":7,"honey":12.5,"endlessBest":3}' });
    await a.online.sync();
    expect(JSON.parse(s.rows('SELECT save FROM players')[0]!.save as string)).toMatchObject({ finished: 7, endlessBest: 3 });
  });
  it('sends many changes of the settings in one call', async () => {
    const a = device(s);
    a.store.finishLevel(1, 30);
    await a.online.sync();
    a.calls.length = 0;
    for (let i = 0; i < 6; i++) { a.store.data.settings.music = !a.store.data.settings.music; a.store.data.settings.look = i % 2 ? 1 : 1.5; a.store.write(); await later(300); }
    expect(a.calls).toEqual([]);
    await later(BUNDLE_MS);
    await a.online.sync();
    expect(a.calls.length).toBeLessThanOrEqual(2);
  });
  it.each(['offline', 'error', 'hangs', 'html', 'hotel'] as const)('goes on when the server is away (%s), and sends the change later', async (how) => {
    const a = device(s);
    a.store.finishLevel(1, 30);
    await a.online.sync();
    a.down = how;
    a.store.finishLevel(2, 40);
    const r = a.online.sync();
    await later(7000);
    expect(await r).toBe('offline');
    expect(a.saved().finished).toBe(2);
    expect(a.online.code).not.toBe(null);
    a.restart();
    a.down = null;
    expect(await a.online.sync()).toBe('ok');
    expect(JSON.parse(s.rows('SELECT save FROM players')[0]!.save as string).finished).toBe(2);
  });
  it('tries again by itself, with longer and longer pauses', async () => {
    const a = device(s);
    a.down = 'offline';
    a.store.finishLevel(1, 30);
    await a.online.sync();
    await later(3 * 60 * 60_000);
    expect(a.calls.length).toBeGreaterThan(5);
    expect(a.calls.length).toBeLessThan(20);
    a.down = null;
    const n = a.calls.length;
    for (let i = 0; a.calls.length === n && i < 17 * 60; i++) await later(1000);
    await vi.waitFor(() => expect(a.online.code).not.toBe(null));
  });
  it('starts no call when the device knows that it has no network', async () => {
    const a = device(s, {}, { network: () => false });
    a.store.finishLevel(1, 30);
    expect(await a.online.sync()).toBe('offline');
    expect(a.calls).toEqual([]);
  });
  it('makes no player when the browser stores nothing', async () => {
    const a = device(s), bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    for (const storage of [null, bad]) {
      const store = new SaveStore(storage), o = new Online(store, storage, { fetch: a.fetch });
      store.finishLevel(3, 10);
      await o.sync();
      expect(await o.useCode('BEE-AAAA-AAAA-AAAA')).toBe('offline');
      expect(store.data.finished).toBe(3);
    }
    expect(a.calls).toEqual([]);
  });
  it('survives a broken state and wrong answers', async () => {
    for (const text of ['{', 'null', '5', '{"code":"x","name":[99,0,0],"last":{"finished":99},"best":{"normal":{"score":-1}},"device":5,"counted":"x","others":[]}']) {
      const a = device(s, { [ONLINE_KEY]: text, [SAVE_KEY]: '{"finished":3}' });
      expect(await a.online.sync()).toBe('ok');
      expect(a.store.data.finished).toBe(3);
    }
    const a = device(s, { [SAVE_KEY]: '{"finished":3}' }, { fetch: (async () => new Response('{"code":"BEE-AAAA-AAAA-AAAA","save":{"finished":99}}', { status: 201 })) as unknown as typeof fetch });
    expect(await a.online.sync()).toBe('offline');
    expect(a.store.data.finished).toBe(3);
  });
  it('keeps a change that the player makes while a call runs', async () => {
    const a = device(s);
    a.store.finishLevel(1, 30);
    const r = a.online.sync();
    a.store.finishLevel(2, 44);
    await r;
    expect(a.store.data).toMatchObject({ finished: 2, honey: 44 });
    await a.online.sync();
    expect(JSON.parse(s.rows('SELECT save FROM players')[0]!.save as string)).toMatchObject({ finished: 2, honey: 44 });
  });
});

describe('two devices', () => {
  async function pair() {
    const a = device(s), b = device(s);
    a.store.data.mode = 'hard';
    a.store.finishLevel(4, 60);
    await a.online.sync();
    await later();
    b.store.data.settings.blood = false;
    b.store.write();
    expect(await b.online.useCode(a.online.code!)).toBe('ok');
    return { a, b };
  }
  it('share one player after the code is typed', async () => {
    const { a, b } = await pair();
    expect(b.store.data).toMatchObject({ finished: 4, honey: 60, mode: 'hard', settings: { blood: true } });
    expect(b.changed).toBe(1);
    expect(b.online.name).toEqual(a.online.name);
    await later();
    b.store.finishLevel(5, 10);
    await b.online.sync();
    await a.online.sync();
    expect(a.store.data).toMatchObject({ finished: 5, honey: 10 });
    expect(a.saved().finished).toBe(5);
    a.online.setName('Queen Bee');
    await a.online.sync();
    await b.online.sync();
    expect(b.online.name).toBe('Queen Bee');
    expect(s.rows('SELECT count(*) AS n FROM players')).toEqual([{ n: 1 }]);
  });
  it('each keep their own view', async () => {
    const { a, b } = await pair();
    a.store.data.settings.view = 'side'; b.store.data.settings.view = 'behind';
    a.store.write(); b.store.write();
    await later();
    b.store.finishLevel(6, 10);
    await b.online.sync();
    await a.online.sync();
    expect(a.store.data).toMatchObject({ finished: 6, settings: { view: 'side' } });
    expect(b.store.data.settings.view).toBe('behind');
    expect(s.rows('SELECT save FROM players')[0]!.save).not.toContain('view');
  });
  it('a setting that changes after joining goes out', async () => {
    const { a, b } = await pair();
    await later();
    b.store.data.settings.music = false;
    b.store.write();
    await b.online.sync();
    await a.online.sync();
    expect([b.store.data.settings.music, a.store.data.settings.music]).toEqual([false, false]);
  });
  it('deleted progress does not come back, from the server or from the other device', async () => {
    const { a, b } = await pair();
    await b.online.sync();
    await later();
    a.store.reset();
    await a.online.sync();
    expect(a.store.data.finished).toBe(0);
    a.restart();
    await a.online.sync();
    expect(a.store.data).toMatchObject({ finished: 0, honey: 0, mode: 'hard' });
    await b.online.sync();
    expect(b.store.data.finished).toBe(0);
    await a.online.sync();
    expect(a.store.data.finished).toBe(0);
  });
  it('a deletion without a connection also wins, even over newer play on the other device', async () => {
    const { a, b } = await pair();
    a.down = 'offline';
    a.store.reset();
    await a.online.sync();
    await later();
    b.store.finishLevel(9, 70);
    await b.online.sync();
    a.down = null;
    a.store.finishLevel(1, 20);
    await a.online.sync();
    expect(a.store.data.finished).toBe(1);
    await b.online.sync();
    expect(b.store.data.finished).toBe(1);
  });
  it('a deletion while a call runs stays a deletion', async () => {
    const a = device(s);
    a.store.finishLevel(6, 30);
    await a.online.sync();
    const r = a.online.sync();
    a.store.reset();
    await r;
    await a.online.sync();
    expect(a.store.data.finished).toBe(0);
    a.restart();
    await a.online.sync();
    expect(a.store.data.finished).toBe(0);
  });
  it('a device with a slow clock keeps its new settings', async () => {
    const { b } = await pair(), a = device(s, b.storage.m, { now: () => 1_000_000 });
    a.store.data.settings.music = false;
    a.store.write();
    await a.online.sync();
    expect(a.store.data.settings.music).toBe(false);
  });
  it('finds a deletion that the old version at /v2.0/ made', async () => {
    const a = device(s);
    a.store.finishLevel(6, 30);
    await a.online.sync();
    a.storage.m[SAVE_KEY] = JSON.stringify({ ...JSON.parse(a.storage.m[SAVE_KEY]!), finished: 0, honey: 0 });
    a.restart();
    await a.online.sync();
    expect(a.store.data.finished).toBe(0);
  });
  it('a lost or broken save is not a deletion: the progress comes back', async () => {
    for (const text of ['{"finis', undefined]) {
      const a = device(s);
      a.store.finishLevel(6, 30);
      await a.online.sync();
      if (text) a.storage.m[SAVE_KEY] = text; else delete a.storage.m[SAVE_KEY];
      a.restart();
      expect(a.store.data.finished).toBe(6);
      await a.online.sync();
      expect(a.saved().finished).toBe(6);
    }
  });
  it('a wrong code changes nothing', async () => {
    const { b } = await pair(), was = b.online.code;
    expect(await b.online.useCode('BEE-AAAA-AAAA-AAAA')).toBe('wrong');
    expect(await b.online.useCode('hello')).toBe('wrong');
    b.down = 'offline';
    expect(await b.online.useCode('BEE-AAAA-AAAA-AAAA')).toBe('offline');
    expect(b.online.code).toBe(was);
    expect(b.store.data.finished).toBe(4);
  });
});

describe('scores and online data', () => {
  it('sends only a better score, and an impossible one only once', async () => {
    const a = device(s);
    a.store.endlessScore(90);
    a.online.score('normal', 90, 1);
    await a.online.sync();
    a.online.score('normal', 50, 1);
    a.online.score('normal', 9000, 1);
    a.calls.length = 0;
    await a.online.sync();
    expect(a.calls).toEqual(['PUT /api/progress']);
    a.online.score('hard', 20, 1);
    const board = (await a.online.board('hard'))!;
    expect(board).toMatchObject({ top: [{ place: 1, score: 20, me: true }], me: { place: 1, score: 20 } });
    expect((await a.online.board('normal'))!.top).toMatchObject([{ score: 90, me: true }]);
  });
  it('gives no list without a connection', async () => {
    const a = device(s);
    a.down = 'offline';
    expect(await a.online.board('normal')).toBe(null);
  });
  it('deletes the online data, keeps the progress here, and sends nothing until the player wants it', async () => {
    const a = device(s), b = device(s);
    a.store.finishLevel(3, 20);
    a.store.endlessScore(40);
    a.online.score('normal', 40, 1);
    await a.online.sync();
    await b.online.useCode(a.online.code!);
    expect(await a.online.deleteOnline()).toBe('ok');
    expect([s.rows('SELECT * FROM players'), s.rows('SELECT * FROM scores')]).toEqual([[], []]);
    a.calls.length = 0;
    a.store.finishLevel(4, 20);
    a.online.score('normal', 70, 1);
    await a.online.sync();
    a.restart();
    a.online.flush();
    await a.online.sync();
    expect(a.calls).toEqual([]);
    expect(a.store.data.finished).toBe(4);
    // The other device must not bring the deleted data back.
    b.store.finishLevel(5, 20);
    await b.online.sync();
    await later(60 * 60_000);
    expect(b.online.on).toBe(false);
    expect(b.store.data.finished).toBe(5);
    expect(s.rows('SELECT * FROM players')).toEqual([]);
    expect(await a.online.turnOn()).toBe('ok');
    expect(a.online.code).not.toBe(null);
    expect(s.rows('SELECT * FROM scores')).toEqual([]);
  });
  it('says so when the deletion did not work, and a second try after a lost answer works', async () => {
    const a = device(s);
    a.store.finishLevel(3, 20);
    await a.online.sync();
    const code = a.online.code!;
    a.down = 'error';
    expect(await a.online.deleteOnline()).toBe('offline');
    expect(a.online.code).toBe(code);
    a.down = null;
    await s.call('DELETE', '/api/player', undefined, code);
    expect(await a.online.deleteOnline()).toBe('ok');
    expect(a.online.on).toBe(false);
  });
});

describe('counts', () => {
  async function pair() {
    const a = device(s), b = device(s);
    a.store.count({ won: 3, bears: 20, normal: 80, round: 2 });
    await a.online.sync();
    b.store.count({ won: 1, bears: 5, hard: 30 });
    await b.online.useCode(a.online.code!);
    return { a, b };
  }
  it('of two devices add up on both, and nothing counts two times', async () => {
    const { a, b } = await pair();
    const both = { won: 4, bears: 25, normal: 80, hard: 30, round: 2 };
    for (let i = 0; i < 3; i++) { await a.online.sync(); await b.online.sync(); }
    a.restart(); b.restart();
    await a.online.sync();
    expect(a.online.stats).toMatchObject(both);
    expect(b.online.stats).toMatchObject(both);
    // The answer gets lost after the server stored the counts. The next call sends them again.
    a.down = 'hangs';
    a.store.count({ won: 1 });
    const r = a.online.sync();
    await later(7000);
    await r;
    a.down = null;
    await a.online.sync();
    await b.online.useCode(a.online.code!);
    expect(b.online.stats).toMatchObject({ ...both, won: 5 });
    expect(a.store.stats.won).toBe(4);
  });
  it('the time alone starts no call, but leaving the game sends it', async () => {
    const a = device(s);
    await a.online.sync();
    await later(BUNDLE_MS);
    a.calls.length = 0;
    for (let i = 0; i < 20; i++) { a.store.count({ seconds: 15 }); await later(15_000); }
    expect(a.calls).toEqual([]);
    a.online.flush();
    await a.online.sync();
    expect(s.rows('SELECT seconds FROM stats')).toEqual([{ seconds: 300 }]);
    a.calls.length = 0;
    a.online.flush();
    expect(a.calls).toEqual([]);
  });
  it('go away with deleted progress on both devices, also if there was no progress but the counts', async () => {
    const { a, b } = await pair();
    a.store.reset();
    await a.online.sync();
    expect(a.online.stats).toEqual(noStats());
    await b.online.sync();
    expect([b.online.stats, b.store.stats]).toEqual([noStats(), noStats()]);
    b.store.count({ won: 2 });
    await b.online.sync();
    await a.online.sync();
    expect(a.online.stats.won).toBe(2);
  });
  it('version 2.0 at /v2.0/ keeps them, and a deletion there clears them', async () => {
    const a = device(s);
    a.store.count({ won: 3 });
    a.store.finishLevel(3, 5);
    await a.online.sync();
    const old = (finished: number) => { a.storage.m[SAVE_KEY] = JSON.stringify({ v: 2, finished, honey: 5 }); a.restart(); };
    old(4);
    expect([a.online.stats.won, a.store.data.finished]).toEqual([3, 4]);
    old(0);
    expect([a.online.stats.won, a.store.data.finished]).toEqual([0, 0]);
  });
  it('that are lost on the device come back', async () => {
    const a = device(s);
    a.store.count({ won: 3 });
    await a.online.sync();
    delete a.storage.m[STATS_KEY];
    a.restart();
    await a.online.sync();
    expect([a.online.stats.won, a.store.data.finished]).toEqual([3, 0]);
  });
});

describe('two tabs on one device', () => {
  const tab = (a: ReturnType<typeof device>) => { const store = new SaveStore(a.storage); return { store, online: new Online(store, a.storage, { fetch: a.fetch }) }; };
  it('an old tab is no deletion, and it follows the new one', async () => {
    const a = device(s);
    a.store.finishLevel(3, 5);
    await a.online.sync();
    const b = tab(a);
    await later();
    b.store.finishLevel(6, 5);
    await later();
    a.store.data.settings.music = false;
    a.store.write();
    expect(a.store.data).toMatchObject({ finished: 6, settings: { music: false } });
    await a.online.sync();
    await b.online.sync();
    expect([a.saved().finished, b.store.data.finished, b.store.data.settings.music]).toEqual([6, 6, false]);
  });
  it('a deletion in one tab also counts in the other', async () => {
    const a = device(s);
    a.store.finishLevel(3, 5);
    a.store.count({ won: 1 });
    const b = tab(a);
    b.store.reset();
    await a.online.sync();
    expect([a.store.data.finished, a.saved().finished, a.online.stats.won]).toEqual([0, 0, 0]);
    await b.online.sync();
    expect(b.store.data.finished).toBe(0);
  });
});
