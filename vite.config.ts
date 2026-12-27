import { createHash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { localApi } from './tools/local-api';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const old = JSON.parse(readFileSync('versions/list.json', 'utf8')) as { version: string; date: string; title: string }[];
const short = version.split('.').slice(0, 2).join('.');

/**
 * Writes dist/sw.js. The service worker stores every file of the game at the first visit,
 * so the game also starts without a network connection.
 */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    configResolved(c) { out = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const p = join(dir, f);
          if (statSync(p).isDirectory()) walk(p); else files.push(relative(out, p).replaceAll('\\', '/'));
        }
      };
      walk(out);
      const list = files.filter((f) => f !== 'sw.js' && f !== '_headers').sort();
      const hash = createHash('sha256');
      for (const f of list) hash.update(f).update(readFileSync(join(out, f)));
      const version = hash.digest('hex').slice(0, 12);
      // "./" and not "index.html": Cloudflare redirects index.html, and Safari refuses a stored redirect as a page.
      const urls = ['./', ...list.filter((f) => f !== 'index.html').map((f) => `./${f}`)];
      const code = readFileSync('tools/sw.template.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(urls));
      writeFileSync(join(out, 'sw.js'), code);
      // The old versions come last, so they are not a part of the offline store of the newest one.
      for (const v of old) cpSync(`versions/v${v.version}`, join(out, `v${v.version}`), { recursive: true });
    },
  };
}

/** `npm run dev` and `npm run preview` answer /api/ like the Worker on Cloudflare, with a database in the memory. */
const online: Plugin = {
  name: 'online',
  configureServer: (server) => { server.middlewares.use(localApi()); },
  configurePreviewServer: (server) => { server.middlewares.use(localApi()); },
};

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2500, assetsInlineLimit: 0 },
  define: { __VERSION__: JSON.stringify(short), __OLD_VERSIONS__: JSON.stringify(old) },
  plugins: [offline(), online, { name: 'version', transformIndexHtml: (html) => html.replace('%VERSION%', `v${short}`) }],
});
