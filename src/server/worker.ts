/**
 * The online part of the game on Cloudflare Workers: progress and the list of the best bees.
 * Only /api/* runs this code. All other addresses are static files.
 *
 *   POST   /api/player              makes a player           { name, save, device, stats } -> 201 { code, name, save, others }
 *   PUT    /api/progress      code  stores and merges        { save, device, stats }  -> { name, save, others }
 *   PUT    /api/name          code  changes the name         { name }                 -> { name }
 *   POST   /api/scores        code  sends an endless score   { mode, score, round, version } -> { best }
 *   GET    /api/scores?mode=        the 20 best              code only for the own place -> { top, me }
 *   POST   /api/recover       code  one more device joins    { save, device, stats, leave? } -> { name, save, others }
 *   DELETE /api/player        code  deletes everything of the player                  -> { deleted }
 *
 * "stats" is what this one device counted, and "others" is what all other devices of the player counted together.
 * "code" is the recovery code in the header "Authorization: Bearer BEE-XXXX-XXXX-XXXX". It never stands in an address.
 * This code writes no log and stores no address of a visitor.
 */
import { anyStats, BESTS, checkStats, noStats, readStats, STAT_KEYS, SUMS, type Stats } from '../core/stats';
import { isCode, isDevice, makeCode } from '../online/code';
import { checkCloud, join, merge, type CloudSave } from '../online/merge';
import { cleanName } from '../online/names';
import { isMode, isPossible } from '../online/score';
import { SCHEMA } from './schema';

/** The small part of Cloudflare D1 that this Worker uses. The tests fill it with the SQLite of Node. */
export interface Statement {
  bind(...values: (string | number)[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> }
export interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }
export interface Env {
  /** Missing in a preview build of a branch. The API then answers 503, and the game goes on without it. */
  DB?: Database;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  /** Calls of one address for each minute. */
  LIMIT_CALLS?: Limiter;
  /** New players and recovery codes of one address for each minute. */
  LIMIT_KEYS?: Limiter;
  /** New players of all addresses together, so that nobody fills the database. */
  LIMIT_NEW?: Limiter;
}

const BODY_MOST = 4096;
const TOP = 20;
/** The own place is counted up to here, so one look at the list never reads the whole table. */
const PLACE_MOST = 1000;
/** Nobody has so many iPads. The limit stops a program that fills the database with devices. */
const DEVICES_MOST = 40;

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};
const answer = (body: unknown, status = 200, more: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...more } });

/** An answer that ends the work early. `error` is a short word for the game and tells nothing about the inside. */
class Refuse extends Error {
  constructor(readonly status: number, readonly error: string, readonly headers: Record<string, string> = {}) { super(error); }
}
const bad = () => new Refuse(400, 'bad_input');
const noPlayer = () => new Refuse(401, 'no_player');

/** All that the work on one call needs. */
interface Call { request: Request; env: Env; db: Database; body: Record<string, unknown>; visitor: string }
interface Player { id: string; name: string; save: string; shared: number }

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  // A page of another site cannot send this type without asking first, and this API never says yes.
  if (!/^application\/json(;|$)/i.test(request.headers.get('content-type') ?? '')) throw new Refuse(415, 'json_only');
  if (Number(request.headers.get('content-length') ?? 0) > BODY_MOST) throw new Refuse(413, 'too_big');
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      size += r.value.byteLength;
      if (size > BODY_MOST) { await reader.cancel(); throw new Refuse(413, 'too_big'); }
      chunks.push(r.value);
    }
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  let v: unknown;
  try { v = JSON.parse(new TextDecoder().decode(all)); } catch { throw bad(); }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw bad();
  return v as Record<string, unknown>;
}

function readSave(v: unknown): CloudSave {
  const save = checkCloud(v);
  if (!save) throw bad();
  // A device with a wrong clock must not stay "the newest" for ever.
  return { ...save, at: Math.min(save.at, Date.now()) };
}

/** What one device counted. */
interface Count { device: string; stats: Stats }
function readCount(body: Record<string, unknown>): Count {
  const stats = checkStats(body.stats);
  if (!stats || !isDevice(body.device)) throw bad();
  return { device: body.device, stats };
}
/** The game checks the name with the same rules, so this only stops other programs, and a game with an older list of bad words. */
function readName(v: unknown): string {
  const name = cleanName(v);
  if (!name) throw typeof v === 'string' ? new Refuse(400, 'bad_name') : bad();
  return name;
}

function codeOf(request: Request): string | null {
  const code = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  return isCode(code) ? code : null;
}
const findPlayer = async (db: Database, code: string): Promise<Player | null> =>
  db.prepare('SELECT id, name, save, shared FROM players WHERE code_hash = ?').bind(await sha256(code)).first<Player>();
async function needPlayer(db: Database, request: Request): Promise<Player> {
  const code = codeOf(request), p = code && await findPlayer(db, code);
  if (!p) throw noPlayer();
  return p;
}

/**
 * One internet connection gets a whole /64 network of IPv6 addresses. If each address counted alone,
 * one visitor could take a new one for each call and never reach a limit. So only the network counts.
 */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  // An IPv4 address in the form of IPv6, for example ::ffff:203.0.113.77.
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (v4) return v4;
  const [head = '', tail] = ip.toLowerCase().split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? [] : Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0');
  return [...left, ...gap, ...right].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}
/** Cloudflare sets this header. Only a hash with the date goes to the counter of the limit, and nothing of it is stored here. */
const visitorOf = async (request: Request): Promise<string> =>
  (await sha256(`bee ${new Date().toISOString().slice(0, 10)} ${networkOf(request.headers.get('cf-connecting-ip') ?? '')}`)).slice(0, 24);
async function limit(limiter: Limiter | undefined, key: string): Promise<void> {
  let ok = true;
  // Without the limiter, or with a broken one, the API still works.
  try { if (limiter) ok = (await limiter.limit({ key })).success; } catch { ok = true; }
  if (!ok) throw new Refuse(429, 'too_many', { 'Retry-After': '60' });
}

async function newPlayer({ env, db, body, visitor }: Call): Promise<Response> {
  await limit(env.LIMIT_KEYS, `new ${visitor}`);
  const save = readSave(body.save), count = readCount(body), name = readName(body.name);
  await limit(env.LIMIT_NEW, 'all');
  const code = makeCode(), id = crypto.randomUUID(), now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO players (id, code_hash, name, save, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, await sha256(code), name, JSON.stringify(save), now, now),
    ...counting(db, id, save.gen, count),
  ]);
  return answer({ code, name, save, others: noStats() }, 201);
}

/** Within one number of deletions a count only grows. A higher number starts again. Equal counts write nothing. */
const KEEP_COUNT = `INSERT INTO stats (player_id, device, gen, ${STAT_KEYS.join(', ')})
  SELECT ?, ?, ?, ${STAT_KEYS.map(() => '?').join(', ')} WHERE (SELECT count(*) FROM stats WHERE player_id = ? AND device <> ?) < ${DEVICES_MOST}
  ON CONFLICT (player_id, device) DO UPDATE SET ${STAT_KEYS.map((k) => `${k} = iif(excluded.gen > stats.gen, excluded.${k}, max(stats.${k}, excluded.${k}))`).join(', ')}, gen = excluded.gen
  WHERE excluded.gen > stats.gen OR (excluded.gen = stats.gen AND (${STAT_KEYS.map((k) => `excluded.${k} > stats.${k}`).join(' OR ')}))`;
const counting = (db: Database, id: string, gen: number, { device, stats }: Count): Statement[] =>
  (anyStats(stats) ? [db.prepare(KEEP_COUNT).bind(id, device, gen, ...STAT_KEYS.map((k) => stats[k]), id, device)] : []);

const OTHERS = `SELECT ${[...SUMS.map((k) => `sum(${k}) AS ${k}`), ...BESTS.map((k) => `max(${k}) AS ${k}`)].join(', ')} FROM stats WHERE player_id = ? AND gen = ? AND device <> ?`;
/** Stores the count of this device and answers with everything that the game needs. */
async function saved(db: Database, { player, save }: { player: Player; save: CloudSave }, count: Count, counts: boolean): Promise<Response> {
  if (counts) for (const c of counting(db, player.id, save.gen, count)) await c.run();
  const others = await db.prepare(OTHERS).bind(player.id, save.gen, count.device).first<Record<string, unknown>>();
  return answer({ name: player.name, save, others: readStats(others) });
}

/** Brings the copy of the device and the stored copy together. It writes only if something changed. */
async function store(db: Database, request: Request, device: CloudSave, joins: boolean): Promise<{ player: Player; save: CloudSave }> {
  for (let i = 0; i < 4; i++) {
    const player = await needPlayer(db, request);
    let stored: CloudSave | null = null;
    try { stored = checkCloud(JSON.parse(player.save)); } catch { /* A broken copy gives way to the one of the device. */ }
    const save = stored ? (joins ? join : merge)(stored, device) : device, text = JSON.stringify(save);
    if (text === player.save && (!joins || player.shared)) return { player, save };
    // Another device can write at the same moment. Then nothing changes here, and the next round reads the new copy.
    const done = await db.prepare('UPDATE players SET save = ?, shared = max(shared, ?), updated_at = ? WHERE id = ? AND save = ?')
      .bind(text, joins ? 1 : 0, Date.now(), player.id, player.save).run();
    if (done.meta.changes > 0) return { player, save };
  }
  throw new Refuse(503, 'busy');
}

async function progress({ request, db, body }: Call): Promise<Response> {
  const device = readSave(body.save), count = readCount(body), r = await store(db, request, device, false);
  // A device that does not know about a deletion yet still counts for the deleted progress.
  return saved(db, r, count, device.gen === r.save.gen);
}

async function recover({ request, env, db, body, visitor }: Call): Promise<Response> {
  await limit(env.LIMIT_KEYS, `code ${visitor}`);
  const device = readSave(body.save), count = readCount(body);
  if (body.leave !== undefined && !isCode(body.leave)) throw bad();
  const r = await store(db, request, device, true);
  // The device had a player of its own. If no other device uses it, its scores move over and it goes away.
  // Otherwise the same child stands in the list two times, and nobody can delete the old entry.
  const old = isCode(body.leave) ? await findPlayer(db, body.leave) : null;
  if (old && old.id !== r.player.id && !old.shared) {
    await db.batch([
      db.prepare(`INSERT INTO scores (player_id, mode, score, round, version, updated_at)
        SELECT ?, mode, score, round, version, updated_at FROM scores WHERE player_id = ?
        ON CONFLICT (player_id, mode) DO UPDATE SET score = excluded.score, round = excluded.round, version = excluded.version, updated_at = excluded.updated_at
        WHERE excluded.score > scores.score`).bind(r.player.id, old.id),
      ...deletion(db, old.id),
    ]);
  }
  return saved(db, r, count, true);
}

async function rename({ request, db, body }: Call): Promise<Response> {
  const name = readName(body.name), player = await needPlayer(db, request);
  if (name !== player.name) await db.prepare('UPDATE players SET name = ?, updated_at = ? WHERE id = ?').bind(name, Date.now(), player.id).run();
  return answer({ name });
}

const deletion = (db: Database, id: string) => [
  db.prepare('DELETE FROM scores WHERE player_id = ?').bind(id),
  db.prepare('DELETE FROM stats WHERE player_id = ?').bind(id),
  db.prepare('DELETE FROM players WHERE id = ?').bind(id),
];
async function remove({ request, db }: Call): Promise<Response> {
  await db.batch(deletion(db, (await needPlayer(db, request)).id));
  return answer({ deleted: true });
}

async function sendScore({ request, db, body: { mode, score, round, version } }: Call): Promise<Response> {
  if (!isMode(mode) || !isPossible(score, round) || typeof version !== 'string' || !/^\d{1,2}\.\d{1,2}$/.test(version)) throw bad();
  const player = await needPlayer(db, request);
  await db.prepare(`INSERT INTO scores (player_id, mode, score, round, version, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (player_id, mode) DO UPDATE SET score = excluded.score, round = excluded.round, version = excluded.version, updated_at = excluded.updated_at
    WHERE excluded.score > scores.score`).bind(player.id, mode, score as number, round as number, version, Date.now()).run();
  const row = await db.prepare('SELECT score FROM scores WHERE player_id = ? AND mode = ?').bind(player.id, mode).first<{ score: number }>();
  return answer({ best: row?.score ?? 0 });
}

/** Names and scores only. With equal scores the older one stands first. */
async function best({ request, db }: Call): Promise<Response> {
  const mode = new URL(request.url).searchParams.get('mode');
  if (!isMode(mode)) throw bad();
  const code = codeOf(request), player = code ? await findPlayer(db, code) : null;
  const { results } = await db.prepare(`SELECT s.player_id AS id, p.name, s.score FROM scores s JOIN players p ON p.id = s.player_id
    WHERE s.mode = ? ORDER BY s.score DESC, s.updated_at LIMIT ${TOP}`).bind(mode).all<{ id: string; name: string; score: number }>();
  const top = results.map((r) => ({ name: r.name, score: r.score, ...(r.id === player?.id ? { me: true } : {}) }));
  let me: { place: number | null; name: string; score: number } | null = null;
  const inTop = results.findIndex((r) => r.id === player?.id);
  if (inTop >= 0) me = { place: inTop + 1, name: results[inTop]!.name, score: results[inTop]!.score };
  else if (player) {
    const own = await db.prepare('SELECT score, updated_at FROM scores WHERE player_id = ? AND mode = ?').bind(player.id, mode).first<{ score: number; updated_at: number }>();
    if (own) {
      const better = await db.prepare(`SELECT count(*) AS n FROM (SELECT 1 FROM scores WHERE mode = ? AND (score > ? OR (score = ? AND updated_at < ?)) LIMIT ${PLACE_MOST})`)
        .bind(mode, own.score, own.score, own.updated_at).first<{ n: number }>();
      const place = (better?.n ?? 0) + 1;
      me = { place: place > PLACE_MOST ? null : place, name: player.name, score: own.score };
    }
  }
  return answer({ top, me });
}

type Work = (call: Call) => Promise<Response>;
const ROUTES: Record<string, Record<string, Work>> = {
  '/api/player': { POST: newPlayer, DELETE: remove },
  '/api/progress': { PUT: progress },
  '/api/name': { PUT: rename },
  '/api/scores': { GET: best, POST: sendScore },
  '/api/recover': { POST: recover },
};

async function api(request: Request, env: Env, path: string): Promise<Response> {
  try {
    const route = Object.hasOwn(ROUTES, path) ? ROUTES[path]! : null;
    if (!route) throw new Refuse(404, 'not_found');
    const work = Object.hasOwn(route, request.method) ? route[request.method]! : null;
    if (!work) throw new Refuse(405, 'wrong_method', { Allow: Object.keys(route).join(', ') });
    const db = env.DB;
    if (!db) throw new Refuse(503, 'no_database');
    const visitor = await visitorOf(request);
    await limit(env.LIMIT_CALLS, visitor);
    const call: Call = { request, env, db, visitor, body: request.method === 'GET' || request.method === 'DELETE' ? {} : await readBody(request) };
    try { return await work(call); } catch (e) {
      if (!(e instanceof Error) || !/no such table/i.test(e.message)) throw e;
      // The very first call on a new database.
      await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
      return await work(call);
    }
  } catch (e) {
    // The reason stays inside. A full database or a used-up daily limit also ends here.
    return e instanceof Refuse ? answer({ error: e.error }, e.status, e.headers) : answer({ error: 'try_later' }, 503);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) return api(request, env, pathname);
    // Static files do not come here. Only an address without a file does, and then the assets answer as before.
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
  },
};
