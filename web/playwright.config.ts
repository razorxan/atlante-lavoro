import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:5310', viewport: { width: 1400, height: 900 } },
  webServer: {
    command: 'pnpm vite --port 5310 --strictPort --bypass-lock',
    url: 'http://localhost:5310',
    reuseExistingServer: true,
  },
})
