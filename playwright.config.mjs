import { defineConfig, devices } from '@playwright/test';

const origin = 'http://localhost:4418';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: origin,
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath, args: ['--disable-dev-shm-usage'] } : {}
  },
  webServer: {
    command: 'node dist/app/server/server.mjs',
    url: origin,
    env: { PORT: '4418', GEMINI_API_KEY: '' },
    timeout: 30_000,
    reuseExistingServer: false
  }
});
