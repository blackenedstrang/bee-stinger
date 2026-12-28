import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Everything in these folders goes to the web page as it is. */
const files = ['public', 'versions'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => `${d}/${f}`));

describe('what the web page shows', () => {
  it('has no source maps, no source files, and no files with secrets', () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter((f) => /\.(map|ts|pem|key)$|\.env|\.dev\.vars|wrangler/.test(f))).toEqual([]);
    for (const f of files.filter((n) => /\.(js|css|html)$/.test(n))) expect(/sourceMappingURL=/.test(readFileSync(f, 'utf8')), f).toBe(false);
  });
  it('sends the headers that protect the page', () => {
    const all = readFileSync('public/_headers', 'utf8').split('\n/assets/*')[0]!;
    for (const h of ['X-Content-Type-Options: nosniff', 'Referrer-Policy: no-referrer', 'Strict-Transport-Security: ', 'Cross-Origin-Opener-Policy: same-origin',
      'Permissions-Policy: ', "default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'none'"]) expect(all).toContain(h);
    expect(all).not.toMatch(/script-src|unsafe-eval|Access-Control/);
  });
});
