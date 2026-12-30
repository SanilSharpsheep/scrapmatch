import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config.ts'

/**
 * The same journeys in WebKit, the engine inside Safari, against the finished build.
 * Needs a one-time download: npx playwright install webkit
 */
export default defineConfig({
  ...base,
  metadata: { production: true },
  use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4895', trace: 'retain-on-failure' },
})
