// A fingerprint of the code a build is made from. The build saves it in
// dist/source-stamp.txt, and serve-build.mjs refuses to serve a build whose
// fingerprint no longer matches, so editing the code never leaves an old copy running.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const SOURCES = ['src', 'public', 'index.html', 'vite.config.ts', 'package-lock.json']

function list(path) {
  try {
    return readdirSync(path, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? list(join(path, entry.name)) : [join(path, entry.name)],
    )
  } catch (error) {
    if (error.code === 'ENOTDIR') return [path]
    if (error.code === 'ENOENT') return []
    throw error
  }
}

export function sourceStamp() {
  const hash = createHash('sha256')
  const files = SOURCES.flatMap((name) => list(join(root, name)))
    .map((file) => [relative(root, file).split('\\').join('/'), file])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  for (const [name, file] of files) {
    // Windows checkouts may turn line endings into CRLF. That is not a change.
    hash.update(name + '\0').update(readFileSync(file).toString('latin1').replaceAll('\r\n', '\n') + '\0')
  }
  return hash.digest('hex')
}
