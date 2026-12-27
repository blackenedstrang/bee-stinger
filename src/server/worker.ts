/**
 * The online part of the game on Cloudflare Workers: progress and the list of the best bees.
 * Only /api/* runs this code. All other addresses are static files.
 *
 *   POST   /api/player              makes a player           { name, save }           -> 201 { code, name, save }
 *   PUT    /api/progress      code  stores and merges        { save }                 -> { name, save }
 *   PUT    /api/name          code  changes the name         { name }                 -> { name }
 *   POST   /api/scores        code  sends an endless score   { mode, score, round, version } -> { best }
 *   GET    /api/scores?mode=        the 20 best              code only for the own place -> { top, me }
 *   POST   /api/recover       code  one more device joins    { save, leave? }         -> { name, save }
 *   DELETE /api/player        code  deletes everything of the player                  -> { deleted }
 *
 * "code" is the recovery code in the header "Authorization: Bearer BEE-XXXX-XXXX-XXXX". It never stands in an address.
 * This code writes no log and stores no address of a visitor.
 */
import { isCode, makeCode } from '../online/code';
import { checkCloud, hasProgress, join, merge, type CloudSave } from '../online/merge';
import { isName, nameText, readName } from '../online/names';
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

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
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

/** Cloudflare sets this header. Only a hash with the date goes to the counter of the limit, and nothing of it is stored here. */
const visitorOf = async (request: Request): Promise<string> =>
  (await sha256(`bee ${new Date().toISOString().slice(0, 10)} ${request.headers.get('cf-connecting-ip') ?? ''}`)).slice(0, 24);
async function limit(limiter: Limiter | undefined, key: string): Promise<void> {
  let ok = true;
  // Without the limiter, or with a broken one, the API still works.
  try { if (limiter) ok = (await limiter.limit({ key })).success; } catch { ok = true; }
  if (!ok) throw new Refuse(429, 'too_many', { 'Retry-After': '60' });
}

async function newPlayer({ env, db, body, visitor }: Call): Promise<Response> {
  await limit(env.LIMIT_KEYS, `new ${visitor}`);
  const save = readSave(body.save);
  if (!isName(body.name) || !hasProgress(save)) throw bad();
  await limit(env.LIMIT_NEW, 'all');
  const code = makeCode(), name = nameText(body.name), now = Date.now();
  await db.prepare('INSERT INTO players (id, code_hash, name, save, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), await sha256(code), name, JSON.stringify(save), now, now).run();
  return answer({ code, name: body.name, save }, 201);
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

const saved = (r: { player: Player; save: CloudSave }) => answer({ name: readName(r.player.name), save: r.save });

async function progress({ request, db, body }: Call): Promise<Response> {
  return saved(await store(db, request, readSave(body.save), false));
}

async function recover({ request, env, db, body, visitor }: Call): Promise<Response> {
  await limit(env.LIMIT_KEYS, `code ${visitor}`);
  const device = readSave(body.save);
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
  return saved(r);
}

async function rename({ request, db, body: { name } }: Call): Promise<Response> {
  if (!isName(name)) throw bad();
  const player = await needPlayer(db, request), text = nameText(name);
  if (text !== player.name) await db.prepare('UPDATE players SET name = ?, updated_at = ? WHERE id = ?').bind(text, Date.now(), player.id).run();
  return answer({ name });
}

const deletion = (db: Database, id: string) => [
  db.prepare('DELETE FROM scores WHERE player_id = ?').bind(id),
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
