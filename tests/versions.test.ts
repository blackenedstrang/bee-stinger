import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const list = JSON.parse(readFileSync('versions/list.json', 'utf8')) as { version: string }[];

/** Runs the cleanup of an archived service worker and returns the names of the stores that it deletes. */
async function deleted(version: string, stores: string[]): Promise<string[]> {
  const on: Record<string, (e: { waitUntil(p: Promise<unknown>): void }) => void> = {}, gone: string[] = [];
  const self = { addEventListener: (name: string, f: never) => { on[name] = f; }, clients: { claim: async () => undefined }, skipWaiting: () => undefined };
  const caches = { keys: async () => stores, delete: async (k: string) => gone.push(k) };
  new Function('self', 'caches', readFileSync(`versions/v${version}/sw.js`, 'utf8'))(self, caches);
  let work: Promise<unknown> = Promise.resolve();
  on['activate']!({ waitUntil: (p) => { work = p; } });
  await work;
  return gone;
}

describe('archived versions', () => {
  it.each(list.map((v) => v.version))('v%s deletes only its own old stores', async (version) => {
    const others = ['bee-stinger@new-abc', 'bee-stinger-abc', ...['1.0', '1.1', '2.0'].filter((v) => v !== version).map((v) => `bee-stinger@${v}-abc`)];
    expect(await deleted(version, [...others, `bee-stinger@${version}-old`])).toEqual([`bee-stinger@${version}-old`]);
  });
});
