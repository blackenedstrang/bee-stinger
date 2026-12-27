import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HAT_MOST, HATS_KEY, readSave, SAVE_KEY, SaveStore } from '../src/core/save';
import { checkCloud, join, merge, sameCloud, type CloudSave } from '../src/online/merge';
import { Online, ONLINE_KEY } from '../src/online/sync';
import { cloud, memory, news, server } from './online/helpers';

/** A copy as version 2.1 makes it: it drops the fields that it does not know. */
const old = (c: CloudSave): CloudSave => { const { hats, hat, ...rest } = c; void hats; void hat; return rest; };

describe('hats in the save', () => {
  it('stay after a restart, and a new hat goes on the head at once', () => {
    const m = memory(), s = new SaveStore(m);
    expect([s.findHat(4), s.findHat(2), s.findHat(4)]).toEqual([true, true, false]);
    expect(new SaveStore(m).data).toMatchObject({ hats: [2, 4], hat: 2 });
    s.wear(0); expect(new SaveStore(m).data.hat).toBe(0);
    s.wear(9); expect(s.data.hat).toBe(0);
  });
  it('stay when an older version writes the save again without them', () => {
    const m = memory(), s = new SaveStore(m); s.findHat(3);
    const { hats, hat, ...rest } = JSON.parse(m.m[SAVE_KEY]!) as Record<string, unknown>; void hats; void hat;
    m.m[SAVE_KEY] = JSON.stringify({ ...rest, finished: 5 });
    expect(new SaveStore(m).data).toMatchObject({ finished: 5, hats: [3], hat: 3 });
  });
  it('survive strange values, and a save without hats is a good save', () => {
    expect(readSave('{"finished":3}')).toMatchObject({ finished: 3, hats: [], hat: 0 });
    expect(readSave(`{"hats":[5,5,0,-1,"x",2.5,2,${HAT_MOST + 1}],"hat":7}`)).toMatchObject({ hats: [2, 5], hat: 0 });
    for (const text of ['{', 'null', '5', '{"hats":{}}']) expect(new SaveStore(memory({ [HATS_KEY]: text })).data.hats).toEqual([]);
  });
  it('go away with the progress', () => { const m = memory(), s = new SaveStore(m); s.findHat(3); s.reset(); expect(new SaveStore(m).data).toMatchObject({ hats: [], hat: 0 }); });
});

describe('hats in the copy of the server', () => {
  it('of both sides come together, and the newer side chooses', () => {
    const a = cloud({ hats: [1, 3], hat: 3, at: 5 }), b = cloud({ hats: [2, 3], hat: 2, at: 9 });
    for (const m of [merge(a, b), merge(b, a)]) expect(m).toMatchObject({ hats: [1, 2, 3], hat: 2 });
    expect(merge(a, cloud({ hats: [2], hat: 0, at: 9 }))).toMatchObject({ hats: [1, 2, 3], hat: 0 });
    // A side that never had a hat did not choose "no hat".
    expect(merge(a, cloud({ at: 9 }))).toMatchObject({ hats: [1, 3], hat: 3 });
  });
  it('a copy of version 2.1 is good, and it never takes hats away', () => {
    const mine = cloud({ hats: [1, 3], hat: 3, at: 5 }), theirs = old(cloud({ finished: 6, at: 9 }));
    expect(checkCloud(theirs)).toEqual(theirs);
    for (const m of [merge(mine, theirs), merge(theirs, mine), join(theirs, mine), join(mine, theirs)]) expect(m).toMatchObject({ finished: 6, hats: [1, 3], hat: 3 });
    expect(merge(theirs, theirs)).toEqual(theirs);
  });
  it('a deletion also deletes the hats, also one of version 2.1', () => {
    const mine = cloud({ finished: 4, hats: [1, 3], hat: 3, at: 5 });
    for (const gone of [cloud({ gen: 1, at: 2 }), old(cloud({ gen: 1, at: 2 }))]) for (const m of [merge(mine, gone), merge(gone, mine)]) expect(m).toMatchObject({ gen: 1, finished: 0, hats: [], hat: 0 });
    // And a hat that was found after the deletion stays.
    expect(merge(mine, cloud({ gen: 1, hats: [2], hat: 2 }))).toMatchObject({ hats: [2], hat: 2 });
  });
  it('gives the same hats in any order, and a second time changes nothing', () => {
    const all = [cloud({ hats: [1], hat: 1, at: 3 }), cloud({ hats: [2, 5], hat: 5, at: 4 }), old(cloud({ finished: 2, at: 5 })), cloud({ hats: [7], hat: 0, at: 1 })];
    const first = all.reduce(merge);
    for (const order of [[3, 2, 1, 0], [1, 3, 0, 2], [2, 0, 3, 1]]) { const m = order.map((i) => all[i]!).reduce(merge); expect(m.hats).toEqual(first.hats); const both = merge(m, first); expect(sameCloud(merge(both, first), both)).toBe(true); }
  });
  it('refuses hats that cannot exist', () => {
    for (const more of [{ hats: 'x' }, { hats: [0] }, { hats: [1, 1] }, { hats: [1.5] }, { hats: [100] }, { hats: [1], hat: 2 }, { hats: undefined, hat: 1 }, { hats: [1], hat: undefined }]) expect(checkCloud({ ...cloud(), ...more }), JSON.stringify(more)).toBe(null);
    expect(checkCloud(cloud({ hats: Array.from({ length: HAT_MOST }, (_, i) => i + 1), hat: 99 }))).not.toBe(null);
  });
});

describe('hats over the network', () => {
  type Server = Awaited<ReturnType<typeof server>>;
  let s: Server;
  beforeEach(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: 1_800_000_000_000 }); s = await server(); });
  afterEach(() => { vi.useRealTimers(); });
  const pass = async () => { vi.setSystemTime(Date.now() + 5000); };
  /** `server21`: the server is still version 2.1, so it drops the hats on the way in. */
  function device(start: Record<string, string> = {}, o = { server21: false }) {
    const storage = memory({ [ONLINE_KEY]: '{"name":"Brave Honey Bee"}', ...start });
    const d = {
      storage, calls: 0, store: null as unknown as SaveStore, online: null as unknown as Online,
      restart() {
        d.store = new SaveStore(storage);
        d.online = new Online(d.store, storage, { fetch: (async (path: string, init: RequestInit) => {
          d.calls++;
          if (!o.server21 || !init.body) return s.fetch(path, init);
          const body = JSON.parse(init.body as string) as { save: CloudSave };
          const r = await s.fetch(path, { ...init, body: JSON.stringify({ ...body, save: old(body.save) }) }), v = await r.json() as { save: CloudSave };
          return new Response(JSON.stringify({ ...v, ...(v.save ? { save: old(v.save) } : {}) }), { status: r.status });
        }) as typeof fetch });
      },
      /** Version 2.1 on the same device writes its state again, and that one has no hats. */
      older(more: Partial<CloudSave> = {}) {
        const o = JSON.parse(storage.m[ONLINE_KEY]!) as { last: CloudSave }, last = { ...old(o.last), ...more };
        storage.m[ONLINE_KEY] = JSON.stringify({ ...o, last });
        const { hats, hat, ...save } = JSON.parse(storage.m[SAVE_KEY] ?? '{}') as Record<string, unknown>; void hats; void hat;
        storage.m[SAVE_KEY] = JSON.stringify({ ...save, finished: last.finished, endlessBest: last.endlessBest, openAll: last.openAll });
      },
      hats: () => [d.store.data.hats, d.store.data.hat],
    };
    d.restart();
    return d;
  }
  it('go to the other device, and both sides keep all', async () => {
    const a = device(); a.store.findHat(1); await a.online.sync();
    const b = device(); b.store.findHat(5); await pass(); await b.online.useCode(a.online.code!);
    expect(b.hats()).toEqual([[1, 5], 1]);
    await pass(); b.store.wear(5); await b.online.sync(); await a.online.sync();
    expect(a.hats()).toEqual([[1, 5], 5]);
  });
  it('an old game with the same player gets an answer, and the hats stay on the server', async () => {
    const a = device(); a.store.findHat(2); await a.online.sync();
    const r = await s.call('PUT', '/api/progress', { ...news(), save: old(cloud({ finished: 4, at: Date.now() + 1 })) }, a.online.code);
    expect(r.status).toBe(200);
    expect(r.body.save).toMatchObject({ finished: 4, hats: [2], hat: 2 });
    expect((await s.call('POST', '/api/player', { ...news(), name: 'Old Bee', save: old(cloud()) })).status).toBe(201);
    await a.online.sync(); expect([a.store.data.finished, a.hats()]).toEqual([4, [[2], 2]]);
  });
  it('an old server keeps the hats on the device, and the game does not ask again and again', async () => {
    const o = { server21: true }, a = device({}, o); a.store.findHat(2); await a.online.sync();
    expect(a.hats()).toEqual([[2], 2]);
    const calls = a.calls; await vi.advanceTimersByTimeAsync(120_000); expect(a.calls).toBe(calls);
    o.server21 = false; a.restart(); await a.online.sync();
    expect(JSON.parse(s.rows('SELECT save FROM players')[0]!.save as string)).toMatchObject({ hats: [2], hat: 2 });
  });
  it('an old version on the same device does not lose them, also when it plays on', async () => {
    const a = device(); a.store.findHat(2); a.store.finishLevel(1, 5); await a.online.sync();
    a.older({ finished: 3 }); a.restart();
    expect([a.store.data.finished, a.hats()]).toEqual([3, [[2], 2]]);
    await a.online.sync(); expect(a.hats()).toEqual([[2], 2]);
  });
  it('are gone after a deletion: here, on the other device, and by an old version', async () => {
    const a = device(); a.store.findHat(2); await a.online.sync();
    const b = device(); await b.online.useCode(a.online.code!); expect(b.hats()).toEqual([[2], 2]);
    await pass(); a.store.reset(); await a.online.sync(); await b.online.sync();
    expect([a.hats(), b.hats()]).toEqual([[[], 0], [[], 0]]);
    await pass(); a.store.findHat(7); a.store.finishLevel(2, 1); await a.online.sync(); await b.online.sync(); expect(b.hats()).toEqual([[7], 7]);
    b.older({ gen: b.online['s'].last.gen + 1, finished: 0, endlessBest: 0 }); b.restart(); await b.online.sync(); await a.online.sync();
    expect([a.hats(), b.hats()]).toEqual([[[], 0], [[], 0]]);
    await b.online.sync(); b.restart(); expect(b.hats()).toEqual([[], 0]);
  });
  it('that are lost on the device come back', async () => {
    const a = device(); a.store.findHat(2); await a.online.sync();
    delete a.storage.m[HATS_KEY]; a.restart(); expect(a.hats()).toEqual([[2], 2]);
    delete a.storage.m[HATS_KEY]; delete a.storage.m[SAVE_KEY]; a.restart(); expect(a.hats()).toEqual([[2], 2]);
  });
});
