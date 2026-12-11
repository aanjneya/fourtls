import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5178',
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: [
    {
      command: 'cd .. && backend/.venv/bin/python -m backend.tests.studio_server',
      url: 'http://127.0.0.1:8019/api/health',
      timeout: 120000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    },
    { command: 'npm run dev -- --mode e2e --port 5178', url: 'http://127.0.0.1:5178' },
  ],
})
