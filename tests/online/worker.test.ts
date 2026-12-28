import { afterEach, describe, expect, it, vi } from 'vitest';
import { isCode } from '../../src/online/code';
import worker, { networkOf, type Limiter } from '../../src/server/worker';
import { cloud, DEVICE, news, OTHER, server } from './helpers';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('API: player and progress', () => {
  it('makes the tables at the first call, a player, and reads the progress back', async () => {
    const s = await server();
    expect(s.rows("SELECT name FROM sqlite_master WHERE type = 'table'")).toEqual([]);
    const r = await s.call('POST', '/api/player', { name: 'Brave Honey Bee', ...news({ finished: 3, honey: 40 }) });
    expect(r.status).toBe(201);
    expect(isCode(r.body.code)).toBe(true);
    expect(Object.keys(r.body).sort()).toEqual(['code', 'name', 'others', 'save']);
    const again = await s.call('PUT', '/api/progress', { ...news() }, r.body.code);
    expect(again).toMatchObject({ status: 200, body: { name: 'Brave Honey Bee', save: { finished: 3, honey: 40 } } });
  });
  it('stores only a hash of the code, and no address', async () => {
    const s = await server({ LIMIT_CALLS: { limit: async () => ({ success: true }) } });
    const r = await s.call('POST', '/api/player', { name: 'Brave Honey Bee', ...news({ finished: 1 }) }, null, { 'cf-connecting-ip': '203.0.113.77' });
    const all = JSON.stringify([s.rows('SELECT * FROM players'), s.rows('SELECT * FROM scores')]);
    expect(all).not.toContain(r.body.code);
    expect(all).not.toContain(r.body.code.slice(4));
    expect(all).not.toContain('203.0.113');
    expect(s.rows('SELECT code_hash FROM players')[0]!.code_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('makes a player with a name and without any progress, but not without a name', async () => {
    const s = await server();
    expect((await s.call('POST', '/api/player', { name: '  Bee   Max ', ...news() })).body.name).toBe('Bee Max');
    expect((await s.call('POST', '/api/player', { ...news({ finished: 3 }) })).body).toEqual({ error: 'bad_input' });
    expect((await s.call('POST', '/api/player', { name: '5tupid bee', ...news() })).body).toEqual({ error: 'bad_name' });
    expect(s.rows('SELECT name FROM players')).toEqual([{ name: 'Bee Max' }]);
  });
  it('two players can have the same name, and the name opens nothing', async () => {
    const s = await server(), a = await s.join({ finished: 9 }, 'Max'), b = await s.join({ finished: 1 }, 'Max');
    expect(a).not.toBe(b);
    expect((await s.call('PUT', '/api/progress', news(), b)).body.save.finished).toBe(1);
    expect(s.rows('SELECT name FROM players')).toEqual([{ name: 'Max' }, { name: 'Max' }]);
  });
  it('merges, and writes nothing when nothing changed', async () => {
    const s = await server(), code = await s.join({ finished: 5, endlessBest: 10, at: 100, honey: 1 });
    const r = await s.call('PUT', '/api/progress', { ...news({ finished: 2, endlessBest: 30, at: 200, honey: 9, mode: 'hard' }) }, code);
    expect(r.body.save).toMatchObject({ finished: 5, endlessBest: 30, honey: 9, mode: 'hard', at: 200 });
    s.db.ran.length = 0;
    await s.call('PUT', '/api/progress', { ...news(), save: r.body.save }, code);
    expect(s.db.ran.map((q) => q.split(' ')[0])).toEqual(['SELECT', 'SELECT']);
  });
  it('keeps both changes when two devices write at the same moment', async () => {
    const s = await server(), code = await s.join({ finished: 1 });
    await Promise.all([
      s.call('PUT', '/api/progress', { ...news({ finished: 7 }) }, code),
      s.call('PUT', '/api/progress', { ...news({ finished: 2, endlessBest: 44 }) }, code),
      s.call('PUT', '/api/progress', { ...news({ finished: 3, openAll: true }) }, code),
    ]);
    expect((await s.call('PUT', '/api/progress', { ...news() }, code)).body.save).toMatchObject({ finished: 7, endlessBest: 44, openAll: true });
  });
  it('does not believe a clock that runs ahead', async () => {
    const s = await server(), code = await s.join({ finished: 1, at: 9e13 });
    expect((await s.call('PUT', '/api/progress', { ...news() }, code)).body.save.at).toBeLessThanOrEqual(Date.now());
  });
  it('replaces a stored copy that is broken', async () => {
    const s = await server(), code = await s.join();
    s.db.sqlite.exec("UPDATE players SET save = '{'");
    expect((await s.call('PUT', '/api/progress', { ...news({ finished: 4 }) }, code)).body.save.finished).toBe(4);
  });
  it('changes the name, but only to a good one', async () => {
    const s = await server(), code = await s.join();
    expect((await s.call('PUT', '/api/name', { name: 'Оленка 7' }, code)).body).toEqual({ name: 'Оленка 7' });
    for (const name of ['a', 'x.com', 'me@bee', '<b>Bee</b>', "x'); DROP TABLE players; --", 'Bee 12345', 'x'.repeat(19), 'x'.repeat(3000), '1d10t', '', ['Max'], null, undefined, 5, { 0: 0 }]) {
      expect((await s.call('PUT', '/api/name', { name }, code)).status, String(name)).toBe(400);
    }
    expect(s.rows('SELECT name FROM players')).toEqual([{ name: 'Оленка 7' }]);
  });
  it('deletes the player with the scores', async () => {
    const s = await server(), code = await s.join(), other = await s.join();
    await s.call('POST', '/api/scores', { mode: 'normal', score: 10, round: 1, version: '2.1' }, code);
    await s.call('POST', '/api/scores', { mode: 'normal', score: 9, round: 1, version: '2.1' }, other);
    expect(await s.call('DELETE', '/api/player', undefined, code)).toMatchObject({ status: 200, body: { deleted: true } });
    expect(s.rows('SELECT count(*) AS n FROM players')).toEqual([{ n: 1 }]);
    expect(s.rows('SELECT score FROM scores')).toEqual([{ score: 9 }]);
    for (const [m, p, b] of [['PUT', '/api/progress', { ...news() }], ['DELETE', '/api/player', undefined], ['POST', '/api/scores', { mode: 'normal', score: 1, round: 1, version: '2.1' }]] as const) {
      expect(await s.call(m, p, b, code)).toMatchObject({ status: 401, body: { error: 'no_player' } });
    }
  });
});

describe('API: recovery', () => {
  it('gives the progress to a second device, and both use one player', async () => {
    const s = await server(), code = await s.join({ finished: 6, honey: 70, at: 50 }, 'Sunny');
    const r = await s.call('POST', '/api/recover', { ...news({ finished: 1, honey: 5, at: 900 }) }, code);
    expect(r).toMatchObject({ status: 200, body: { name: 'Sunny', save: { finished: 6, honey: 70 } } });
    expect(s.rows('SELECT shared FROM players')).toEqual([{ shared: 1 }]);
  });
  it('a device that deleted its own progress before does not delete the progress of the player it joins', async () => {
    const s = await server(), code = await s.join({ finished: 6 });
    expect((await s.call('POST', '/api/recover', { ...news({ gen: 5, at: 1e12 }) }, code)).body.save).toMatchObject({ finished: 6, gen: 0 });
  });
  it('refuses a wrong code and a code in a wrong form', async () => {
    const s = await server();
    await s.join();
    for (const code of ['BEE-AAAA-AAAA-AAAA', 'BEE-AAAA', "BEE-AAAA-AAAA-AAA'", "' OR 1=1 --", '', null]) {
      expect(await s.call('POST', '/api/recover', { ...news() }, code)).toMatchObject({ status: 401, body: { error: 'no_player' } });
    }
  });
  it('moves the scores of the old player of this device and removes it', async () => {
    const s = await server(), a = await s.join({ finished: 6 }), b = await s.join({ finished: 1 });
    const send = (code: string, mode: string, score: number) => s.call('POST', '/api/scores', { mode, score, round: 1, version: '2.1' }, code);
    await send(a, 'normal', 50); await send(b, 'normal', 80); await send(a, 'hard', 90); await send(b, 'hard', 20);
    expect((await s.call('POST', '/api/recover', { ...news(), leave: b }, a)).status).toBe(200);
    expect(s.rows('SELECT mode, score FROM scores ORDER BY mode')).toEqual([{ mode: 'hard', score: 90 }, { mode: 'normal', score: 80 }]);
    expect((await s.call('PUT', '/api/progress', { ...news() }, b)).status).toBe(401);
  });
  it('leaves the old player alone if another device uses it, and with a wrong new code', async () => {
    const s = await server(), a = await s.join(), b = await s.join();
    await s.call('POST', '/api/recover', { ...news() }, b);
    await s.call('POST', '/api/recover', { ...news(), leave: b }, a);
    expect((await s.call('PUT', '/api/progress', { ...news() }, b)).status).toBe(200);
    const c = await s.join();
    await s.call('POST', '/api/recover', { ...news(), leave: c }, 'BEE-AAAA-AAAA-AAAA');
    await s.call('POST', '/api/recover', { ...news(), leave: c }, c);
    expect((await s.call('PUT', '/api/progress', { ...news() }, c)).status).toBe(200);
    expect((await s.call('POST', '/api/recover', { ...news(), leave: 'x' }, a)).status).toBe(400);
  });
});

describe('API: the best bees', () => {
  const send = (s: Awaited<ReturnType<typeof server>>, code: string, score: unknown, round: unknown = 100, mode: unknown = 'normal', version: unknown = '2.1') =>
    s.call('POST', '/api/scores', { mode, score, round, version }, code);

  it('keeps one row for each player and mode, and only a better score replaces it', async () => {
    const s = await server(), code = await s.join();
    expect((await send(s, code, 50)).body).toEqual({ best: 50 });
    expect((await send(s, code, 40)).body).toEqual({ best: 50 });
    expect((await send(s, code, 60)).body).toEqual({ best: 60 });
    await send(s, code, 7, 1, 'hard');
    expect(s.rows('SELECT mode, score FROM scores ORDER BY mode')).toEqual([{ mode: 'hard', score: 7 }, { mode: 'normal', score: 60 }]);
  });
  it('refuses impossible scores and strange values', async () => {
    const s = await server(), code = await s.join();
    for (const [score, round] of [[0, 1], [-5, 1], [1.5, 1], ['9', 1], [null, 1], [601, 1], [1201, 2], [1, 0], [1, 201], [1, 1.5], [1e15, 200], [NaN, 1], [[5], 1], [true, 1]]) {
      expect((await send(s, code, score, round)).status, `${score} in ${round}`).toBe(400);
    }
    for (const mode of ['easy', '', null, 1, ['normal'], "normal'; DROP TABLE scores; --"]) expect((await send(s, code, 5, 1, mode)).status).toBe(400);
    for (const version of ['', 2.1, null, '2.1.0', "2.1'", 'x'.repeat(50)]) expect((await send(s, code, 5, 1, 'normal', version)).status).toBe(400);
    expect((await send(s, code, 600, 1)).status).toBe(200);
  });
  it('lists the best 20 in order with names and scores only, and the own place', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
    const s = await server(), codes: string[] = [];
    for (let i = 0; i < 25; i++) { const c = await s.join({ finished: 1 }, `Bee ${i}`); codes.push(c); await send(s, c, 100 + i); vi.advanceTimersByTime(1000); }
    const top = await s.call('GET', '/api/scores?mode=normal', undefined, codes[24]!);
    expect(top.body.top).toHaveLength(20);
    expect(top.body.top.map((r: { score: number }) => r.score)).toEqual(Array.from({ length: 20 }, (_, i) => 124 - i));
    expect(top.body.top[0]).toEqual({ name: 'Bee 24', score: 124, me: true });
    for (const r of top.body.top.slice(1)) expect(Object.keys(r)).toEqual(['name', 'score']);
    expect(top.body.me).toMatchObject({ place: 1, score: 124 });
    const low = await s.call('GET', '/api/scores?mode=normal', undefined, codes[2]!);
    expect(low.body.me).toMatchObject({ place: 23, score: 102 });
    expect(JSON.stringify(low.body)).not.toMatch(/id"|BEE-|[0-9a-f]{8}-/);
    // An equal score that came later stands behind the older one.
    await send(s, codes[0]!, 124);
    expect((await s.call('GET', '/api/scores?mode=normal', undefined, codes[0]!)).body.me.place).toBe(2);
    await send(s, codes[1]!, 105);
    expect((await s.call('GET', '/api/scores?mode=normal', undefined, codes[1]!)).body.me.place).toBe(22);
  });
  it('shows the list without a code, with a wrong code, and when it is empty', async () => {
    const s = await server();
    expect((await s.call('GET', '/api/scores?mode=hard')).body).toEqual({ top: [], me: null });
    const code = await s.join();
    await send(s, code, 5);
    expect((await s.call('GET', '/api/scores?mode=normal', undefined, 'BEE-AAAA-AAAA-AAAA')).body).toEqual({ top: [{ name: 'Brave Honey Bee', score: 5 }], me: null });
    expect((await s.call('GET', '/api/scores?mode=hard', undefined, code)).body.me).toBe(null);
    for (const q of ['', '?mode=', '?mode=all', "?mode=normal'%20OR%201=1"]) expect((await s.call('GET', `/api/scores${q}`)).status).toBe(400);
  });
  it('stops counting the own place, and uses the index for the list', async () => {
    const s = await server(), code = await s.join();
    await send(s, code, 1);
    s.db.sqlite.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1100)
      INSERT INTO players (id, code_hash, name, save, created_at, updated_at) SELECT 'p' || i, 'h' || i, 'Brave Honey Bee', '{}', 0, 0 FROM n`);
    s.db.sqlite.exec("INSERT INTO scores SELECT id, 'normal', 50, 1, '2.1', 0 FROM players WHERE id LIKE 'p%'");
    expect((await s.call('GET', '/api/scores?mode=normal', undefined, code)).body.me).toEqual({ place: null, name: 'Brave Honey Bee', score: 1 });
    for (const sql of s.db.ran.filter((q) => q.includes('FROM scores') && !q.includes('player_id = ?'))) {
      const plan = s.db.sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...Array.from({ length: sql.split('?').length - 1 }, () => 1)).map((r) => r.detail).join('; ');
      expect(plan).toContain('scores_best');
      expect(plan).not.toContain('TEMP B-TREE');
    }
  });
});

describe('API: bad calls and missing parts', () => {
  it('treats SQL text as text', async () => {
    const s = await server(), code = await s.join(), evil = "x'); DROP TABLE players; --";
    for (const body of [{ ...news(), save: evil }, { ...news(), save: { ...cloud(), mode: evil } }, { ...news(), device: evil }, { ...news(), stats: { ...news().stats, won: evil } }]) expect((await s.call('PUT', '/api/progress', body, code)).status).toBe(400);
    expect((await s.call('PUT', '/api/progress', { ...news() }, evil)).status).toBe(401);
    expect(s.rows('SELECT count(*) AS n FROM players')).toEqual([{ n: 1 }]);
  });
  it('checks each field of the progress', async () => {
    const s = await server(), code = await s.join(), good = cloud({ finished: 2 });
    const wrong: Record<string, unknown[]> = {
      finished: [-1, 11, 1.5, '3', null, undefined], openAll: [1, 'true', null], honey: [-1, 101, 'x', 0.5], endlessBest: [-1, 1e10, '1'],
      mode: ['easy', null], gen: [-1, 1e7, 0.5, null], at: [-1, 1e15, '0', undefined], settings: [null, [], 'x', {}, { ...good.settings, look: 2 }, { ...good.settings, music: 1 }],
    };
    for (const [key, values] of Object.entries(wrong)) for (const v of values) {
      expect((await s.call('PUT', '/api/progress', { ...news(), save: { ...good, [key]: v } }, code)).status, `${key}: ${String(v)}`).toBe(400);
    }
    // An unknown field does not get into the database.
    await s.call('PUT', '/api/progress', { ...news(), save: { ...good, note: 'my real name' } }, code);
    expect(s.rows('SELECT save FROM players')[0]!.save).not.toContain('real name');
    for (const [key, v] of [['won', -1], ['won', 1.5], ['bears', '3'], ['seconds', 1e10], ['round', 201], ['normal', 120_001], ['hard', null], ['bosses', undefined]] as const) {
      expect((await s.call('PUT', '/api/progress', { ...news(), stats: { ...news().stats, [key]: v } }, code)).status, key).toBe(400);
    }
    for (const device of [null, '', 'AAAA', 'aaaabbbbcccc', 'AAAABBBBCCCC1', 5]) expect((await s.call('PUT', '/api/progress', { ...news(), device }, code)).status).toBe(400);
  });
  it('refuses a large body, with and without its length, other types, and text that is not JSON', async () => {
    const s = await server(), code = await s.join(), big = JSON.stringify({ ...news(), x: 'a'.repeat(5000) });
    expect((await s.call('PUT', '/api/progress', big, code)).status).toBe(413);
    expect((await s.call('PUT', '/api/progress', big, code, { 'Content-Length': '99999' })).status).toBe(413);
    const stream = new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(new Uint8Array(1000)); c.close(); } });
    const r = await worker.fetch(new Request('https://bee.test/api/progress', { method: 'PUT', body: stream, duplex: 'half', headers: { 'Content-Type': 'application/json' } } as RequestInit), s.env);
    expect(r.status).toBe(413);
    expect((await s.call('PUT', '/api/progress', '{}', code, { 'Content-Type': 'text/plain' })).status).toBe(415);
    for (const body of ['', '{', 'null', '[]', '5', '"x"']) expect((await s.call('PUT', '/api/progress', body, code)).status, body).toBe(400);
  });
  it('knows its addresses and methods, and sends safe headers without CORS', async () => {
    const s = await server();
    expect((await s.call('GET', '/api/')).status).toBe(404);
    expect((await s.call('GET', '/api/players')).status).toBe(404);
    expect((await s.call('GET', '/api/constructor')).status).toBe(404);
    expect((await s.call('GET', '/api/player')).status).toBe(405);
    const r = await s.call('OPTIONS', '/api/player', undefined, null, { Origin: 'https://other.test' });
    expect(r.status).toBe(405);
    expect([...r.headers.keys()].filter((k) => k.startsWith('access-control'))).toEqual([]);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('strict-transport-security')).toMatch(/^max-age=/);
    expect(r.headers.get('cross-origin-resource-policy')).toBe('same-origin');
  });
  it('answers 503 without a database or with a broken one, and tells nothing about it', async () => {
    const log = vi.spyOn(console, 'log'), err = vi.spyOn(console, 'error');
    const none = await server({ DB: undefined as never });
    expect(await none.call('GET', '/api/scores?mode=normal')).toMatchObject({ status: 503, body: { error: 'no_database' } });
    const stop = () => { throw new Error('D1_ERROR: secret table of 203.0.113.77'); };
    const broken = await server({ DB: { prepare: stop, batch: stop } });
    const r = await broken.call('GET', '/api/scores?mode=normal');
    expect(r).toMatchObject({ status: 503, body: { error: 'try_later' } });
    expect(JSON.stringify(r.body)).not.toMatch(/D1|secret|203/);
    expect(log).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });
  it('makes a table again that somebody dropped', async () => {
    const s = await server(), code = await s.join();
    s.db.sqlite.exec('DROP TABLE scores');
    expect((await s.call('POST', '/api/scores', { mode: 'normal', score: 5, round: 1, version: '2.1' }, code)).status).toBe(200);
  });
  it('uses the limits when they exist, with a hash and not with the address', async () => {
    const keys: string[] = [], count: Record<string, number> = {};
    const limiter = (most: number): Limiter => ({ limit: async ({ key }) => { keys.push(key); count[key] = (count[key] ?? 0) + 1; return { success: count[key]! <= most }; } });
    const s = await server({ LIMIT_CALLS: limiter(100), LIMIT_KEYS: limiter(3), LIMIT_NEW: limiter(100) });
    const make = (ip: string) => s.call('POST', '/api/player', { name: 'Brave Honey Bee', ...news({ finished: 1 }) }, null, { 'cf-connecting-ip': ip });
    const got = [];
    for (let i = 0; i < 5; i++) got.push((await make('203.0.113.77')).status);
    // The first call runs two times, because it also makes the tables.
    expect(got).toEqual([201, 201, 429, 429, 429]);
    expect((await make('203.0.113.78')).status).toBe(201);
    expect(keys.join()).not.toContain('203.0');
    const r = [];
    for (let i = 0; i < 5; i++) r.push((await s.call('POST', '/api/recover', { ...news() }, 'BEE-AAAA-AAAA-AAAA')).status);
    expect(r).toEqual([401, 401, 401, 429, 429]);
  });
  it('counts all IPv6 addresses of one connection together', async () => {
    const keys = new Set<string>(), s = await server({ LIMIT_CALLS: { limit: async ({ key }) => { keys.add(key); return { success: true }; } } });
    const look = (ip: string) => s.call('GET', '/api/scores?mode=normal', undefined, null, { 'cf-connecting-ip': ip });
    for (const ip of ['2001:db8:1:2::1', '2001:db8:1:2:ffff:1:2:3', '2001:0DB8:0001:0002::9']) await look(ip);
    expect(keys.size).toBe(1);
    await look('2001:db8:1:3::1');
    expect(keys.size).toBe(2);
    expect(['2001:db8::1', '::1', '1:2:3:4:5:6:7::', '::ffff:203.0.113.77', '203.0.113.77', ''].map(networkOf))
      .toEqual(['2001:db8:0:0', '0:0:0:0', '1:2:3:4', '203.0.113.77', '203.0.113.77', '']);
  });
  it('works with a limiter that fails', async () => {
    const s = await server({ LIMIT_CALLS: { limit: async () => { throw new Error('down'); } } });
    expect((await s.call('GET', '/api/scores?mode=normal')).status).toBe(200);
  });
  it('gives all other addresses to the static files', async () => {
    const seen: string[] = [], s = await server({ ASSETS: { fetch: async (r) => { seen.push(new URL(r.url).pathname); return new Response('asset'); } } });
    for (const p of ['/', '/v1.1/', '/nothing', '/apix']) expect(await (await worker.fetch(new Request(`https://bee.test${p}`), s.env)).text()).toBe('asset');
    expect(seen).toEqual(['/', '/v1.1/', '/nothing', '/apix']);
  });
});

describe('API: what the player did', () => {
  const total = (s: Awaited<ReturnType<typeof server>>) => s.rows('SELECT sum(won) AS won, sum(bears) AS bears, max(normal) AS normal FROM stats')[0];
  it('adds up the devices, and a call that comes again counts one time', async () => {
    const s = await server(), code = await s.join();
    for (let i = 0; i < 3; i++) await s.call('PUT', '/api/progress', news({}, { won: 4, bears: 30, normal: 90 }), code);
    const b = await s.call('PUT', '/api/progress', news({}, { won: 2, bears: 5, normal: 40, round: 3 }, OTHER), code);
    expect(b.body.others).toMatchObject({ won: 4, bears: 30, normal: 90, round: 0 });
    expect(total(s)).toEqual({ won: 6, bears: 35, normal: 90 });
    // An answer that got lost, or an old call that comes late, takes nothing away.
    await s.call('PUT', '/api/progress', news({}, { won: 1, bears: 31 }), code);
    expect(total(s)).toEqual({ won: 6, bears: 36, normal: 90 });
    expect((await s.call('PUT', '/api/progress', news(), code)).body.others).toMatchObject({ won: 2, bears: 5, round: 3 });
  });
  it('starts again when the progress is deleted, also for a device that does not know it yet', async () => {
    const s = await server(), code = await s.join();
    await s.call('PUT', '/api/progress', news({}, { won: 4 }), code);
    await s.call('PUT', '/api/progress', news({}, { won: 7 }, OTHER), code);
    expect((await s.call('PUT', '/api/progress', news({ gen: 1 }, { won: 1 }), code)).body.others.won).toBe(0);
    expect((await s.call('PUT', '/api/progress', news({ gen: 0 }, { won: 8 }, OTHER), code)).body).toMatchObject({ save: { gen: 1 }, others: { won: 1 } });
    expect((await s.call('PUT', '/api/progress', news({ gen: 1 }), code)).body.others.won).toBe(0);
    await s.call('PUT', '/api/progress', news({ gen: 1 }, { won: 2 }, OTHER), code);
    expect((await s.call('PUT', '/api/progress', news({ gen: 1 }), code)).body.others.won).toBe(2);
  });
  it('a device takes its counts along to the player that it joins, and deletes them with the player', async () => {
    const s = await server(), a = await s.join(), b = await s.join();
    await s.call('PUT', '/api/progress', news({}, { won: 4 }), a);
    await s.call('PUT', '/api/progress', news({}, { won: 3 }, OTHER), b);
    for (let i = 0; i < 2; i++) expect((await s.call('POST', '/api/recover', { ...news({ gen: 5 }, { won: 3 }, OTHER), leave: b }, a)).body.others.won).toBe(4);
    expect(total(s)).toMatchObject({ won: 7 });
    await s.call('DELETE', '/api/player', undefined, a);
    expect(s.rows('SELECT * FROM stats')).toEqual([]);
  });
  it('does not take more than 40 devices for one player', async () => {
    const s = await server(), code = await s.join();
    for (let i = 0; i < 45; i++) await s.call('PUT', '/api/progress', news({}, { won: 1 }, `AAAABBBBCC${String.fromCharCode(65 + Math.floor(i / 8))}${2 + i % 8}`.replace('I', 'Z')), code);
    expect(s.rows('SELECT count(*) AS n FROM stats')).toEqual([{ n: 40 }]);
    await s.call('PUT', '/api/progress', news({}, { won: 9 }, 'AAAABBBBCCA2'), code);
    expect(s.rows("SELECT won FROM stats WHERE device = 'AAAABBBBCCA2'")).toEqual([{ won: 9 }]);
    expect(DEVICE).not.toBe(OTHER);
  });
});
