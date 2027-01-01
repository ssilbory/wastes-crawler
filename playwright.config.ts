import { defineConfig, devices } from '@playwright/test';

const port = 4173;
// Lets a machine with a preinstalled Chromium skip `playwright install`.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
// Text is cut into pages by each browser's own layout, so these run in all three.
const LAYOUT = /\/(no-scroll|shared-pieces)\.spec\.ts$/;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'list' : 'line',
  use: {
    baseURL: `http://localhost:${port}`,
    acceptDownloads: true,
    // The built game registers a service worker; only e2e/mobile.spec.ts lets it run.
    serviceWorkers: 'block',
  },
  // CI runs each of these on machines of its own, named in .github/workflows/ci.yml.
  projects: [
    {
      name: 'webkit',
      testMatch: LAYOUT,
      // One file holds nearly all of these, so its tests share the workers and CI's machines.
      fullyParallel: true,
      // The longest walks take it over 20 seconds on GitHub's machines.
      timeout: 60_000,
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
    {
      name: 'firefox',
      testMatch: LAYOUT,
      fullyParallel: true,
      use: { ...devices['Desktop Firefox'] },
    },
  ],
  webServer: {
    // Each of CI's machines builds before its tests, and the first one's build is published
    // (.github/workflows/ci.yml).
    command: `${process.env.CI ? '' : 'pnpm build && '}pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
