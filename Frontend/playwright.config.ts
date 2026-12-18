import { randomBytes } from 'node:crypto';

import { defineConfig, devices } from '@playwright/test';

import { E2E, E2E_CONNECTION_STRING } from './e2e/e2e-config';

/**
 * End-to-end run against a real API and a throwaway database (`citadent_e2e`, recreated on every
 * run; the development database is never touched). Needs Docker with `citadent-db` up and the
 * `dotnet-ef` tool. `npm run e2e` runs the smoke test; `npm run capturas` refreshes the README
 * screenshots in `docs/capturas/`.
 */
export default defineConfig({
  testDir: './e2e',
  // One browser at a time: the tests share the database.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${E2E.webPort}`,
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil',
    // Native date and time fields follow the browser language, not `locale`.
    launchOptions: { args: ['--lang=es-EC'] },
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'smoke', testMatch: 'smoke.spec.ts', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'capturas',
      testMatch: 'screenshots.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: [
    {
      command: 'node e2e/start-api.mjs',
      url: `http://localhost:${E2E.apiPort}/health`,
      reuseExistingServer: false,
      timeout: 240_000,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        ASPNETCORE_ENVIRONMENT: 'Development',
        ASPNETCORE_URLS: `http://localhost:${E2E.apiPort}`,
        ConnectionStrings__Default: E2E_CONNECTION_STRING,
        // A new key on every run: tokens only need to live as long as the run.
        Jwt__SigningKey: randomBytes(48).toString('base64'),
        Seed__Admin__Email: E2E.admin.email,
        Seed__Admin__FullName: E2E.admin.fullName,
        Seed__Admin__Password: E2E.admin.password,
        Seed__Demo__Password: E2E.demoPassword,
      },
    },
    {
      command: `npx ng serve --port ${E2E.webPort} --proxy-config proxy.e2e.json`,
      url: `http://localhost:${E2E.webPort}`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
