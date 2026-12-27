// Draws the "icon" picture of src/art/world.ts to the PNG files for the Home Screen.
// Run it with: node tools/make_icons.mjs
// Node reads the TypeScript file directly (22.18 or newer; older 22 versions need --experimental-strip-types).
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { WORLD } from '../src/art/world.ts';

const SIZES = [180, 192, 512];
const folder = new URL('../public/icons/', import.meta.url);
const picture = `data:image/svg+xml,${encodeURIComponent(WORLD.icon.svg)}`;

await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const size of SIZES) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;overflow:hidden"><img src="${picture}" style="display:block;width:${size}px;height:${size}px"></body>`);
    await page.locator('img').evaluate((img) => img.decode());
    const file = new URL(`icon-${size}.png`, folder);
    await writeFile(file, await page.screenshot({ type: 'png' }));
    console.log(fileURLToPath(file));
  }
} finally {
  await browser.close();
}
