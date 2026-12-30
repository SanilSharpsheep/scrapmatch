import { devices, type Page } from '@playwright/test'
import { addPiece, expect, fillPiece, openSample, pageOverflow, PLATE, test } from './helpers'

const { defaultBrowserType: _, ...phone } = devices['Pixel 7']
test.use({ ...phone, viewport: { width: 360, height: 740 } })

test('finger-sized unit switch and rotation link, with nothing pushed off screen', async ({ page }) => {
  await openSample(page)
  for (const target of [page.locator('.unit-switch label').first(), page.getByRole('button', { name: 'Allow rotation', exact: true })]) {
    const box = await target.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(40)
    expect(box!.width).toBeGreaterThanOrEqual(44)
  }
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
})

const PHOTO = {
  name: 'p.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpRLwAAAABJRU5ErkJggg==', 'base64'),
}

async function addWithPhoto(page: Page) {
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=file]').first().setInputFiles(PHOTO)
  await fillPiece(page, PLATE)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  return dialog
}

test('a photo is kept where the browser refuses to store picture files, like a private Safari window', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['add', 'put'] as const) {
      const real = IDBObjectStore.prototype[name]
      IDBObjectStore.prototype[name] = function (value: { photo?: unknown }, key?: IDBValidKey) {
        if (value.photo instanceof Blob) throw new DOMException('BlobURLs are not yet supported', 'UnknownError')
        return real.call(this, value, key)
      }
    }
  })
  await page.goto('/')
  await addWithPhoto(page)
  await expect(page.getByTestId('notice')).toContainText('added in')
  await page.goto('/#inventory')
  await page.reload()
  const photo = page.getByRole('img', { name: /^Photo of/ })
  await expect(photo).toBeVisible()
  expect(await photo.evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(0)
  // An edit writes the piece again, with the same photo.
  await page.getByRole('button', { name: /^Edit/ }).click()
  await page.getByRole('dialog').getByLabel('Location').fill('Rack C')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('notice')).toContainText('updated in Rack C')
  await expect(photo).toBeVisible()
})

test('a save that fails with a photo says to remove the photo', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (value: { photo?: unknown }, key?: IDBValidKey) {
      if (value.photo) throw new DOMException('No pictures here', 'UnknownError')
      return add.call(this, value, key)
    }
  })
  const dialog = await addWithPhoto(page)
  await expect(dialog.getByText('Remove the photo and save again')).toBeVisible()
  await page.keyboard.press('Escape')
  await addPiece(page)
})

test('at 320 px the page links stay clear of the profile button', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  const who = (await page.getByRole('button', { name: /your profile/ }).boundingBox())!
  const nav = await page.getByRole('navigation').evaluate((el) => ({
    room: el.getBoundingClientRect().right,
    used: el.lastElementChild!.getBoundingClientRect().right,
  }))
  expect(nav.used).toBeLessThanOrEqual(nav.room)
  // Spare room, because WebKit draws this font a little wider.
  expect(who.x - nav.used).toBeGreaterThanOrEqual(8)
})

test('on a phone, messages and page titles are on screen when they appear', async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Mark as used' }).click()
  await page.getByRole('button', { name: 'Yes, mark as used' }).click()
  const notice = page.getByTestId('notice')
  await expect(notice).toBeFocused()
  await expect(notice.getByRole('button', { name: 'Undo' })).toBeInViewport({ ratio: 1 })
  // Leaving from far down one page starts at the top of the next.
  await page.evaluate(() => window.scrollTo(0, 2000))
  await page.evaluate(() => { window.location.hash = 'inventory' })
  await expect(page.locator('#view-title')).toHaveText('Inventory')
  await expect(page.locator('#view-title')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: /^Delete/ }).last().click()
  await page.getByRole('button', { name: 'Delete piece' }).click()
  await expect(notice).toContainText('deleted')
  await expect(notice).toBeInViewport({ ratio: 1 })
})

test('on a tablet or a phone on its side, nothing covers the rotation switch by the drawing', async ({ page }) => {
  await openSample(page)
  for (const width of [701, 734, 768, 932, 1000]) {
    await page.setViewportSize({ width, height: 700 })
    const label = page.locator('.mobile-switch .switch')
    await label.scrollIntoViewIfNeeded()
    const a = (await label.boundingBox())!
    const b = (await page.getByRole('button', { name: 'Watch it in 3D' }).boundingBox())!
    const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
    expect(apart, `${width} px wide`).toBe(true)
  }
})
