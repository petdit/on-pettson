import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  outputDir: 'test-results',
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx expo export -p web && npx serve dist -l ${PORT} -s`,
    url: BASE_URL,
    timeout: 300000,
    // Never reuse: a stale server would serve an old build and verify would pass on it.
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
