import { devices } from '@playwright/test'
import { addPiece, expect, openSample, pageOverflow, PLATE, test } from './helpers'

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

test('a save that fails with a photo says to remove the photo', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    // What a WebKit private window does: it will not store a picture.
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (value: { photo?: Blob }, key?: IDBValidKey) {
      if (value.photo) throw new DOMException('BlobURLs are not yet supported', 'UnknownError')
      return add.call(this, value, key)
    }
  })
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=file]').first().setInputFiles({
    name: 'p.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpRLwAAAABJRU5ErkJggg==', 'base64'),
  })
  await dialog.getByLabel('Material').selectOption({ label: PLATE.material! })
  await dialog.getByLabel('Thickness').fill(PLATE.thickness!)
  await dialog.getByLabel('Clear width').fill(PLATE.width!)
  await dialog.getByLabel('Clear height').fill(PLATE.height!)
  await dialog.getByLabel('Location').fill(PLATE.location!)
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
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
