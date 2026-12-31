import { readFileSync } from 'node:fs'
import { expect, test } from './helpers'

const live = 'https://sanilsharpsheep.github.io/scrapmatch/'

test('a shared link has a title, a sentence and a picture', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', live)
  for (const name of ['og:title', 'og:description', 'og:url', 'og:image:alt']) {
    await expect(page.locator(`meta[property="${name}"]`)).toHaveAttribute('content', /\S/)
  }
  const image = await page.locator('meta[property="og:image"]').getAttribute('content')
  expect(image).toBe(live + 'share.png')
  const file = await (await request.get('/share.png')).body()
  expect(file.equals(readFileSync('public/share.png'))).toBe(true)
  // A PNG keeps its width and height at bytes 16 and 20.
  expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([1200, 630])
})

test.describe('page rules', () => {
  test.use({ allow: /Content Security Policy|Refused to|outside request: https:\/\/example\.com/i })

  test('the finished page cannot send anything to another site or run added scripts', async ({ page }, info) => {
    test.skip(!info.config.metadata.production, 'Only the finished build carries the rules')
    // If a rule were missing, this would answer, so the test never depends on the network.
    await page.route('https://example.com/**', (route) => route.fulfill({ body: 'reached', headers: { 'Access-Control-Allow-Origin': '*' } }))
    await page.goto('/')
    const result = await page.evaluate(async () => {
      const sent = await fetch('https://example.com/collect').then(() => 'sent', () => 'blocked')
      const picture = await new Promise((done) => {
        const img = new Image()
        img.onload = () => done('loaded')
        img.onerror = () => done('blocked')
        img.src = 'https://example.com/a.png'
      })
      const script = document.createElement('script')
      script.textContent = 'window.added = true'
      document.body.append(script)
      return { sent, picture, script: 'added' in window ? 'ran' : 'blocked' }
    })
    expect(result).toEqual({ sent: 'blocked', picture: 'blocked', script: 'blocked' })
  })
})
