import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'pnpm exec concurrently -k -n api,web "node --env-file-if-exists=.env.local --import tsx --watch api/server.ts" "pnpm exec vite --host 127.0.0.1 --port 4173 --strictPort"',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    env: { ...process.env, CRON_SECRET: process.env.CRON_SECRET || 'smartkitchen-local-e2e-reset-only' },
  },
})
