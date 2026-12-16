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
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
    { name: 'firefox', testMatch: LAYOUT, use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testMatch: LAYOUT, use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    // CI builds once before the tests (.github/workflows/ci.yml) and publishes that same build.
    command: `${process.env.CI ? '' : 'pnpm build && '}pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
