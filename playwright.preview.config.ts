import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

/** The same journeys against the finished production build. */
export default defineConfig({
  ...base,
  metadata: { production: true },
  use: { ...base.use, baseURL: 'http://localhost:4893' },
})
