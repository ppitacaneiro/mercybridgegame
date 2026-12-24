import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/integration',
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4175',
    browserName: 'chromium',
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: {
    command: 'node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4175 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4175/mercybridgegame/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
