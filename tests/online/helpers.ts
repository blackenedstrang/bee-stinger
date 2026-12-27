import { freshSave, type SaveData } from '../../src/core/save';
import { toCloud, type CloudSave } from '../../src/online/merge';
import worker, { type Env } from '../../src/server/worker';
import { LocalD1 } from '../../tools/local-api';

export const cloud = (more: Partial<CloudSave> = {}): CloudSave => {
  const { gen = 0, at = 0, ...save } = more;
  return toCloud({ ...freshSave(), ...(save as Partial<SaveData>) }, gen, at);
};

export interface Reply { status: number; body: any; headers: Headers } // eslint-disable-line @typescript-eslint/no-explicit-any

/** The Worker with an empty database. `call` sends one request like the game does. */
export async function server(more: Partial<Env> = {}) {
  const db = await LocalD1.open(), env: Env = { DB: db, ...more };
  const call = async (method: string, path: string, body?: unknown, code?: string | null, headers: Record<string, string> = {}): Promise<Reply> => {
    const r = await worker.fetch(new Request(`https://bee.test${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(code ? { Authorization: `Bearer ${code}` } : {}), ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    }), env);
    return { status: r.status, body: await r.json(), headers: r.headers };
  };
  const join = async (more: Partial<CloudSave> = { finished: 1 }, name = [0, 0, 0]): Promise<string> => (await call('POST', '/api/player', { name, save: cloud(more) })).body.code as string;
  const rows = (sql: string) => db.sqlite.prepare(sql).all() as Record<string, unknown>[];
  return { db, env, call, join, rows, fetch: ((path: string, init: RequestInit) => worker.fetch(new Request(`https://bee.test${path}`, init), env)) as typeof fetch };
}

export const memory = (start: Record<string, string> = {}) => {
  const m = { ...start };
  return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, m };
};
