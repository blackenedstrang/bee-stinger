import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_KEY, SaveStore } from '../../src/core/save';
import { BUNDLE_MS, Online, ONLINE_KEY, type OnlineOptions } from '../../src/online/sync';
import { memory, server } from './helpers';

type Server = Awaited<ReturnType<typeof server>>;
/** A device with its own storage. `restart` loads the page again. */
function device(s: Server, start: Record<string, string> = {}, more: OnlineOptions = {}) {
  const storage = memory(start);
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

describe('sync', () => {
  it('sends nothing for a visitor without progress, also when the settings change', async () => {
    const a = device(s);
    await a.online.sync();
    a.store.data.settings.music = false;
    a.store.write();
    await later(BUNDLE_MS * 2);
    a.online.flush();
    await a.online.sync();
    expect(a.calls).toEqual([]);
    expect(a.online.code).toBe(null);
  });
  it('makes a player after the first level, one time', async () => {
    const a = device(s);
    a.store.finishLevel(1, 30);
    await Promise.all([a.online.sync(), a.online.sync(), a.online.sync()]);
    expect(a.calls).toEqual(['POST /api/player']);
    a.restart();
    await a.online.sync();
    expect(a.calls).toEqual(['POST /api/player', 'PUT /api/progress']);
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
    for (const text of ['{', 'null', '5', '{"code":"x","name":[99,0,0],"last":{"finished":99},"best":{"normal":{"score":-1}}}']) {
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
    a.online.rename([3, 3, 3]);
    await later(BUNDLE_MS);
    await a.online.sync();
    await b.online.sync();
    expect(b.online.name).toEqual([3, 3, 3]);
    expect(s.rows('SELECT count(*) AS n FROM players')).toEqual([{ n: 1 }]);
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
