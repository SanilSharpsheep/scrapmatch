import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { sourceStamp } from './tools/source-stamp.mjs'

/** Record which code this build came from (see tools/source-stamp.mjs), and send the license texts along with it. */
const stamp = (): Plugin => ({
  name: 'scrapmatch-source-stamp',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'source-stamp.txt', source: sourceStamp() })
    const notices = readFileSync(new URL('./THIRD-PARTY-NOTICES.txt', import.meta.url), 'utf8')
    this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source: notices })
  },
})

// base: './' keeps every file path relative, so the built folder works from
// any address (Vercel, GitHub Pages, a USB stick behind a local server).
export default defineConfig({
  base: './',
  plugins: [react(), stamp()],
  // Older school iPads and phones stop at iOS 15.
  build: { target: ['es2021', 'safari15.4', 'chrome100', 'firefox100'] },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
