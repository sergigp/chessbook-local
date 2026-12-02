import { defineConfig, devices } from '@playwright/test';

/**
 * Browser smoke tests: every worker runs its own real chessbook server (temp SQLite, built web app) against a local
 * stub of Lichess and Chess.com (see README.md). Retries come from the CLI (`scripts/run-tests.sh --ci` passes
 * `--retries=2`).
 */
export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.ts',
  outputDir: './test-results',
  // every test resets its worker's server through the API, so tests of one file can run on any worker
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { outputFolder: './report', open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
