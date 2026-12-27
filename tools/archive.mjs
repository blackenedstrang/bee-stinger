/**
 * Keeps a finished version of the game for ever: `node tools/archive.mjs 1.0 2026-12-27 "Side view, the first game"`.
 * It copies the folder dist to versions/v1.0. The build puts that folder on the web page as /v1.0/.
 * Run it on the release commit, before the work on the next version starts.
 */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const [version, date, title] = process.argv.slice(2);
if (!/^\d+\.\d+$/.test(version ?? '') || !date || !title) throw new Error('Use: node tools/archive.mjs <1.0> <date> <title>');
const to = `versions/v${version}`;
if (existsSync(to)) throw new Error(`${to} exists. An archived version never changes.`);
cpSync('dist', to, { recursive: true, filter: (f) => !/dist[\\/](v\d+\.\d+|_headers)/.test(f) });

// The stored files of this version get their own name, so that no other version deletes them.
let sw = readFileSync(`${to}/sw.js`, 'utf8');
const cleanup = '/^bee-stinger(@new)?-/.test(k)';
sw = sw.replaceAll('bee-stinger@new-', `bee-stinger@${version}-`).replaceAll("'bee-stinger-", `'bee-stinger@${version}-`).replaceAll(cleanup, `k.startsWith('bee-stinger@${version}-')`);
if (!sw.includes(`const CACHE = 'bee-stinger@${version}-`)) throw new Error('The service worker has no cache name that this tool knows.');
if (/@new|bee-stinger\(/.test(sw.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''))) throw new Error('The archived version still deletes the stored files of the newest version.');
writeFileSync(`${to}/sw.js`, sw);

let page = readFileSync(`${to}/index.html`, 'utf8');
if (!page.includes('id="version"')) {
  // Version 1.0 has no page with the versions, so it gets its number and a way back to the newest version here.
  page = page.replace('Filling the honey pots', `Filling the honey pots<b id="version">v${version}</b>`)
    .replace('</body>', '<style>#newest { display: none; position: fixed; z-index: 99; right: 20px; bottom: 18px; padding: 14px 20px; border: 4px solid #3b2314; border-radius: 26px; background: #ffe27a; color: #3b2314; font: 900 20px system-ui, sans-serif; text-decoration: none; } body:has(.title) #newest { display: block; }</style><a id="newest" href="../">Newest version</a></body>');
}
writeFileSync(`${to}/index.html`, page);

const list = JSON.parse(readFileSync('versions/list.json', 'utf8'));
list.unshift({ version, date, title });
writeFileSync('versions/list.json', `${JSON.stringify(list, null, 2)}\n`);
console.log(`${to} is ready`);
