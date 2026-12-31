// Serve only the files produced by the ScrapMatch build, on this computer.
// No npm packages, directory listing, server-side storage or external requests.
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { sourceStamp } from './source-stamp.mjs'

// Exit code 3 tells Start ScrapMatch.bat to start the normal way instead.
let built = ''
try {
  built = readFileSync(new URL('../dist/source-stamp.txt', import.meta.url), 'utf8').trim()
} catch {}
if (built !== sourceStamp()) {
  console.log('The ready-made copy in dist is older than the code, so ScrapMatch will start the normal way.')
  process.exit(3)
}

const root = new URL('../dist/', import.meta.url)
const files = new Map()
function include(path, type) {
  files.set('/' + path, { type, data: readFileSync(new URL(path, root)) })
}
include('index.html', 'text/html; charset=utf-8')
include('favicon.svg', 'image/svg+xml')
include('THIRD-PARTY-NOTICES.txt', 'text/plain; charset=utf-8')
const TYPES = {
  css: 'text/css',
  js: 'text/javascript',
  woff2: 'font/woff2',
  jpg: 'image/jpeg',
  glb: 'model/gltf-binary',
}
for (const name of readdirSync(new URL('assets/', root))) {
  const type = TYPES[/^[a-zA-Z0-9_.-]+\.([a-z0-9]+)$/.exec(name)?.[1]]
  // Say so instead of leaving part of the app missing without a word.
  if (type) include('assets/' + name, type)
  else console.warn('Not served, unknown file type: ' + name)
}

const server = createServer((request, response) => {
  const path = request.url.split('?')[0]
  const file = files.get(path === '/' ? '/index.html' : path)
  if (!file || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end()
    return
  }
  response.writeHead(200, {
    'Content-Type': file.type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
  response.end(request.method === 'HEAD' ? undefined : file.data)
})

server.once('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? 'Close the other ScrapMatch server on port 5173 and try again.' : error.message)
  process.exitCode = 1
})
server.listen(5173, 'localhost', () => {
  const url = 'http://localhost:5173/'
  console.log('ScrapMatch is ready at ' + url + '  Keep this window open. Press Ctrl+C to stop.')
  if (process.argv.includes('--open')) {
    const opener = { win32: 'explorer.exe', darwin: 'open' }[process.platform] ?? 'xdg-open'
    spawn(opener, [url], { windowsHide: true }).on('error', () => console.log('Open ' + url + ' in your browser.'))
  }
})
