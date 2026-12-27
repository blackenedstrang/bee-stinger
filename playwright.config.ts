import { defineConfig, devices } from '@playwright/test';

/** iPad Air 3 in landscape: 1112 x 834 points with 2 device pixels for each point. */
export const IPAD_AIR_3 = { viewport: { width: 1112, height: 834 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } as const;

/** Another port lets two copies of the project run their tests at the same time. */
const port = Number(process.env.PORT ?? 4173);

const args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];
const edge = { browserName: 'chromium', channel: 'msedge', ...IPAD_AIR_3, launchOptions: { args } } as const;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 90_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${port}`, trace: 'off' },
  webServer: { command: `npx vite preview --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: true, timeout: 60_000 },
  projects: [
    {
      name: 'ipad-air-3',
      testIgnore: /webkit|whole-game/,
      use: edge,
    },
    {
      // The robot plays all levels and an endless round. `npm run e2e` leaves it out, because it takes some minutes.
      name: 'whole-game',
      testMatch: /whole-game/,
      use: edge,
    },
    {
      // The Safari engine. It is slow on Windows, so it uses one pixel for each point and only a short test.
      name: 'webkit',
      testMatch: /webkit/,
      use: { ...devices['iPad (gen 7) landscape'], viewport: { width: 1112, height: 834 }, deviceScaleFactor: 1 },
    },
  ],
});
