import type { FullConfig } from '@playwright/test'
import { createServer, preview } from 'vite'

/** Keep Vite in this process. On Windows a nested npm shell can outlive the tests. */
export default async function serve(config: FullConfig) {
  const url = new URL(config.projects[0].use.baseURL!)
  const options = { host: url.hostname, port: Number(url.port), strictPort: true }
  if (config.metadata.production) {
    const server = await preview({ preview: options })
    return () => server.close()
  }
  const server = await createServer({ server: options })
  await server.listen()
  return () => server.close()
}
