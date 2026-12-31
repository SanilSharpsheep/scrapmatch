import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config.ts'

/**
 * The same journeys in WebKit, the engine inside Safari, against the finished build.
 * Needs a one-time download: npx playwright install webkit
 * No recordings: on Windows they make a journey with two people about three times slower, and it runs out of time.
 * Twice the usual time for each journey, because WebKit is slow on Windows when the computer is busy.
 */
export default defineConfig({
  ...base,
  timeout: 60_000,
  metadata: { production: true },
  use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4895', trace: 'off' },
})
