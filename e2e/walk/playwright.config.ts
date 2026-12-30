import { defineConfig, devices } from '@playwright/test';

// `pnpm walk`: the whole journey, run by hand. docs/layout.md has its settings.
const port = 4174;

// Playwright empties test-results/ on every run.
if (!process.env.WALK_OUT || /(^|\/)test-results(\/|$)/.test(process.env.WALK_OUT))
  throw new Error('Set WALK_OUT to a folder for the captures, outside test-results/.');

export default defineConfig({
  testDir: '.',
  testMatch: /\.walk\.ts$/,
  outputDir: '../../test-results/walk',
  fullyParallel: true,
  workers: Number(process.env.WALK_WORKERS ?? 4),
  timeout: 300_000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.WALK_URL ?? `http://localhost:${port}`,
    serviceWorkers: 'block',
    actionTimeout: 5_000,
  },
  ...(process.env.WALK_URL
    ? {}
    : {
        webServer: {
          command: `pnpm build && pnpm preview --port ${port} --strictPort`,
          url: `http://localhost:${port}`,
        },
      }),
});
