import { defineConfig, devices } from '@playwright/test'

/**
 * Browser journeys against the development server.
 * If Playwright's own browser cannot be downloaded, set PLAYWRIGHT_CHROME to
 * the path of an installed Chrome. The app itself needs no settings at all.
 */
const executablePath = process.env.PLAYWRIGHT_CHROME

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    baseURL: 'http://localhost:5893',
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  globalSetup: './e2e/server.ts',
})
