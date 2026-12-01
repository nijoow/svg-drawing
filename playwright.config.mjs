import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL: 'http://127.0.0.1:3131', trace: 'retain-on-failure' },
  webServer: {
    command: 'node .yarn/releases/yarn-4.19.0.cjs start --hostname 127.0.0.1 --port 3131',
    url: 'http://127.0.0.1:3131',
    reuseExistingServer: false,
  },
})
