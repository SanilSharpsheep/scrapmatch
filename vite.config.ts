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

/**
 * What the finished page may load. GitHub Pages cannot send this as a header, so it goes in the page.
 * Everything comes from the app's own address, so nothing typed or photographed can be sent elsewhere.
 * - style 'unsafe-inline': React and the 3D view set sizes and colors on elements.
 * - data: and blob: a small bundled font, photos picked from the device, and textures inside the 3D model.
 * The development server needs scripts written into the page, so only builds get it.
 */
const PAGE_RULES = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

const pageRules = (): Plugin => ({
  name: 'scrapmatch-page-rules',
  apply: 'build',
  transformIndexHtml(html) {
    const start = '<meta charset="UTF-8" />'
    // The rules only cover what comes after them, so they have to be first.
    if (!html.includes(start)) throw new Error('index.html has no charset line to put the page rules after.')
    return html.replace(start, `${start}\n    <meta http-equiv="Content-Security-Policy" content="${PAGE_RULES}" />`)
  },
})

// base: './' keeps every file path relative, so the built folder works from
// any address (Vercel, GitHub Pages, a USB stick behind a local server).
export default defineConfig({
  base: './',
  plugins: [react(), stamp(), pageRules()],
  // Older school iPads and phones stop at iOS 15.
  build: { target: ['es2021', 'safari15.4', 'chrome100', 'firefox100'] },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
