import { defineConfig } from '@playwright/test'

const port = process.env.PLAYWRIGHT_PORT ?? '4175'
const origin = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/integration',
  reporter: 'list',
  use: {
    baseURL: origin,
    browserName: 'chromium',
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: {
    command: `node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: `${origin}/mercybridgegame/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
