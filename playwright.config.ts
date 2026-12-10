import { defineConfig, devices } from '@playwright/test'

// End-to-end tests drive the production build: the server serves the built client, with the real
// CSP, cookies and WebSockets. Run `npm run build` first; `npm run e2e` starts the server itself.
const PORT = 4173

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node server/dist/index.js',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NODE_ENV: 'production',
      PORT: String(PORT),
      // Plain http on localhost, so no HSTS or upgrade-insecure-requests.
      HTTPS_ONLY: '0',
      IP_HASH_SALT: 'e2e-only-salt-not-for-production',
      // Every test creates sandboxes from the same IP.
      SANDBOXES_PER_IP_PER_HOUR: '1000',
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? '',
    },
  },
})
