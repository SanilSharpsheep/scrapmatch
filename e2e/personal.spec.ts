import { openSample, addPiece, expect, fillPart, fillPiece, heading, PART, PLATE, test, setProfile } from './helpers'

/** A real image made in the browser, so no photo files live in the project. */
const makeImage = (page: import('@playwright/test').Page, width: number, height: number) =>
  page.evaluate(
    async ([w, h]) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d')!
      g.fillStyle = '#9aa7a5'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#00695c'
      g.fillRect(w / 4, h / 4, w / 2, h / 2)
      return c.toDataURL('image/png').split(',')[1]
    },
    [width, height],
  )

test('own inventory: add with photo, refresh, edit, match, delete', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(page, { ...PLATE, width: '95' })
  await expect(page.getByLabel('Piece ID')).toHaveValue('AL-001')
  await page.locator('input[type=file]').setInputFiles({
    name: 'scrap.png', mimeType: 'image/png', buffer: Buffer.from(await makeImage(page, 2400, 1600), 'base64'),
  })
  await expect(page.getByAltText('The piece being saved')).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('notice')).toHaveText('AL-001 added in Rack B / Bin 2. Saved in this browser.')

  await page.reload()
  await page.getByRole('link', { name: 'Inventory' }).click()
  const photo = page.getByAltText('Photo of AL-001')
  await expect(photo).toBeVisible()
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1200, 800])

  // Cancel keeps the old size, Save changes it, and the photo survives an edit.
  await page.getByRole('button', { name: 'Edit AL-001' }).click()
  await fillPiece(page, { width: '500' })
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('95 × 200 mm')).toBeVisible()
  await page.getByRole('button', { name: 'Edit AL-001' }).click()
  await fillPiece(page, { width: '100' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('100 × 200 mm')).toBeVisible()
  await expect(photo).toBeVisible()

  await page.getByLabel('Search by ID, location or material').fill('bin 9')
  await expect(page.getByText('Nothing matches that search')).toBeVisible()
  await page.getByLabel('Search by ID, location or material').fill('rack b')
  await expect(page.getByRole('heading', { name: 'AL-001' })).toBeVisible()

  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await fillPart(page, PART)
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByRole('button', { name: 'Allow rotation to unlock 1 more piece' }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await expect(page.getByText('Add a price to estimate value')).toBeVisible()

  // Visiting and resetting the sample leaves the real piece and the real form alone.
  await page.getByRole('button', { name: 'Try sample project' }).click()
  await page.getByRole('button', { name: 'Mark as used' }).click()
  await page.getByRole('button', { name: 'Yes, mark as used' }).click()
  await page.getByRole('button', { name: 'Reset sample' }).click()
  await page.getByRole('button', { name: 'Back to my inventory' }).click()
  await expect(page.getByLabel('Part name')).toHaveValue('Sensor plate')
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByText('Nothing reused yet')).toBeVisible()

  await page.getByRole('link', { name: 'Inventory' }).click()
  await page.getByRole('button', { name: 'Delete AL-001' }).click()
  await page.getByRole('button', { name: 'Keep piece' }).click()
  await expect(page.getByRole('heading', { name: 'AL-001' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete AL-001' }).click()
  await page.getByRole('button', { name: 'Delete piece' }).click()
  await expect(page.getByText('No pieces yet')).toBeVisible()
  await page.reload()
  await expect(page.getByText('No pieces yet')).toBeVisible()
})

test('bad entries and bad photos explain themselves and keep other input', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(page.getByLabel('Material', { exact: true })).toBeFocused()
  await expect(page.getByLabel('Material', { exact: true })).toHaveAccessibleDescription('Choose a material.')
  await fillPart(page, { ...PART, width: '1e3' })
  await expect(page.getByLabel('Width ↔')).toHaveAccessibleDescription('mm Use digits only, like 180 or 3.175.')
  await expect(page.getByLabel('Part name')).toHaveValue('Sensor plate')

  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, { ...PLATE, width: '0', location: '  ' })
  await page.locator('input[type=file]').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
  await expect(page.getByText('That file type is not supported. Use a JPEG, PNG or WebP photo.')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await expect(page.getByText('That file could not be opened as a photo. Choose another one.')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(25 * 1024 * 1024 + 1) })
  await expect(page.getByText('That photo is larger than 25 MB. Choose a smaller one.')).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByLabel('Clear width')).toBeFocused()
  await expect(page.getByText('Enter a number above 0.')).toBeVisible()
  await expect(page.getByText('Enter where this piece is stored.')).toBeVisible()
  await expect(page.getByLabel('Clear height')).toHaveValue('200')
  await fillPiece(page, { width: '250', location: 'A1' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Too big for everything, then a correction brings the match back.
  await fillPart(page, { width: '900' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(page.getByText('No piece fits this part', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark as used' })).toHaveCount(0)
  await fillPart(page, { width: '' })
  await expect(page.getByText('Finish the form to see matches')).toBeVisible()
  await expect(page.getByTestId('utilization')).toHaveCount(0)
  await fillPart(page, { width: '180' })
  await expect(heading(page)).toHaveText('Check A1 first')
})

test('using a piece twice quickly records it once, and undo survives refreshes', async ({ page }) => {
  await page.goto('/')
  await addPiece(page)
  await fillPart(page, { ...PART, price: '300' })
  await page.locator('#part-rotation').check()
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByRole('button', { name: 'Mark as used' }).click()
  await page.getByRole('button', { name: 'Yes, mark as used' }).dblclick()
  await expect(page.getByTestId('notice')).toContainText('AL-001 marked as used')
  await expect(page.getByText('Every piece in this inventory is already marked as used.')).toBeVisible()

  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByRole('button', { name: 'Undo reuse of AL-001' })).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Your totals' })).toContainText('$4.32')
  await page.getByRole('link', { name: 'Inventory' }).click()
  await expect(page.getByRole('button', { name: 'Edit AL-001' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Undo in History' }).click()
  await page.getByRole('button', { name: 'Undo reuse of AL-001' }).click()
  await expect(page.getByText('Nothing reused yet')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Nothing reused yet')).toBeVisible()
  await page.getByRole('link', { name: 'Inventory' }).click()
  await expect(page.getByText('1 piece, 1 available')).toBeVisible()
})

test('two tabs cannot both use the same piece', async ({ page, context }) => {
  await page.goto('/')
  await addPiece(page)
  const other = await context.newPage()
  for (const tab of [page, other]) {
    await tab.goto('/')
    await fillPart(tab, { ...PART })
    await tab.locator('#part-rotation').check()
    await tab.getByRole('button', { name: 'Find matches' }).click()
    await tab.getByRole('button', { name: 'Mark as used' }).click()
  }
  await page.getByRole('button', { name: 'Yes, mark as used' }).click()
  await expect(page.getByTestId('notice')).toContainText('marked as used')
  await other.getByRole('button', { name: 'Yes, mark as used' }).click()
  await expect(other.getByRole('alert').filter({ hasText: 'already marked as used' })).toBeVisible()
  await other.getByRole('button', { name: 'Back to updated matches' }).click()
  await expect(other.getByText('No piece fits this part', { exact: true })).toBeVisible()
  await other.getByRole('link', { name: 'History' }).click()
  await expect(other.getByRole('button', { name: /Undo reuse/ })).toHaveCount(1)
})

test('duplicate IDs are refused without losing the form', async ({ page }) => {
  await page.goto('/')
  await addPiece(page)
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, { ...PLATE, id: 'al-001' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Another piece already uses al-001. Choose a different ID.')).toBeVisible()
  await expect(page.getByLabel('Clear height')).toHaveValue('200')
})

test('blocked storage warns, never claims to save, and offers a temporary session', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Blocked for this test', 'SecurityError')
    }
  })
  await page.goto('/')
  await expect(page.getByText('Storage unavailable')).toBeVisible()
  await page.getByRole('button', { name: 'Use a temporary session' }).click()
  await addPiece(page)
  await expect(page.getByTestId('notice')).toHaveText('AL-001 added in Rack B / Bin 2.')
  await expect(page.getByText('Nothing is being saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Try sample project' }).click()
  await expect(heading(page)).toHaveText('Check A1 first')
})

test('a failed save keeps the form open with everything typed', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, PLATE)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'nothing was saved' })).toBeVisible()
  await expect(page.getByLabel('Clear width')).toHaveValue('100')
})

test('pieces measured on a phone reach a computer through a file', async ({ page, browser, baseURL }) => {
  // The phone and the computer are separate browsers with separate storage.
  const phone = await (await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } })).newPage()
  await phone.addInitScript(setProfile)
  await phone.goto('/')
  await phone.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(phone, PLATE)
  await phone.locator('input[type=file]').setInputFiles({
    name: 'scrap.png', mimeType: 'image/png', buffer: Buffer.from(await makeImage(phone, 300, 200), 'base64'),
  })
  await expect(phone.getByAltText('The piece being saved')).toBeVisible()
  await phone.getByRole('button', { name: 'Save', exact: true }).click()
  await phone.getByRole('link', { name: 'Inventory' }).click()
  const download = phone.waitForEvent('download')
  await phone.getByRole('button', { name: 'Save list to a file' }).click()
  const saved = await download
  expect(saved.suggestedFilename()).toMatch(/^scrapmatch-list-\d{4}-\d\d-\d\d\.json$/)
  const path = await saved.path()

  await page.goto('/#inventory')
  await page.getByLabel('ScrapMatch file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByTestId('notice')).toHaveText('That is not a ScrapMatch file. Nothing was changed.')
  await page.getByLabel('ScrapMatch file').setInputFiles(path)
  await expect(page.getByTestId('notice')).toHaveText('Lists combined: 1 added.')
  await expect(page.getByAltText('Photo of AL-001')).toBeVisible()
  await page.getByLabel('ScrapMatch file').setInputFiles(path)
  await expect(page.getByTestId('notice')).toHaveText('Lists combined. Nothing new for this device.')

  // Both people use the same piece before combining. The earlier use counts, and the later one waits behind it.
  const use = async (tab: typeof page, part: string) => {
    await tab.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
    await fillPart(tab, { ...PART, name: part })
    await tab.locator('#part-rotation').check()
    await tab.getByRole('button', { name: 'Find matches' }).click()
    await tab.getByRole('button', { name: 'Mark as used' }).click()
    await tab.getByRole('button', { name: 'Yes, mark as used' }).click()
    await expect(tab.getByTestId('notice')).toContainText('marked as used')
    await tab.getByRole('link', { name: 'Inventory', exact: true }).click()
  }
  await use(phone, 'First part')
  await use(page, 'Second part')
  const later = phone.waitForEvent('download')
  await phone.getByRole('button', { name: 'Save list to a file' }).click()
  await page.getByLabel('ScrapMatch file').setInputFiles(await (await later).path())
  await expect(page.getByRole('dialog')).toContainText('Count only the earlier cut')
  await page.getByRole('button', { name: 'Apply changes' }).click()
  await expect(page.getByTestId('notice')).toContainText('Used on both lists, so the earlier use was kept')
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'First part' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Undo reuse/ })).toHaveCount(1)
  await page.getByRole('button', { name: /Undo reuse/ }).click()
  await expect(page.getByTestId('notice')).toContainText('AL-001 stays used')
  await expect(page.getByRole('heading', { name: 'Second part' })).toBeVisible()
  await page.getByRole('button', { name: /Undo reuse/ }).click()
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.reload()
  await expect(page.getByText('1 piece, 1 available')).toBeVisible()
  await phone.context().close()
})

test('a leftover is saved after a cut, survives a refresh, and goes away on undo', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, width: '250', height: '150' })
  await fillPart(page, PART)
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByRole('button', { name: 'Mark as used' }).click()
  await page.getByRole('button', { name: 'Yes, mark as used' }).click()
  await page.getByRole('button', { name: 'Add what is left' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add what is left of AL-001' })
  await expect(dialog).toContainText('Aluminum 6061-T6')
  await expect(dialog.getByLabel('Piece ID')).toHaveValue('AL-002')
  await expect(dialog.getByLabel('Location')).toHaveValue('Rack B / Bin 2')
  await fillPiece(page, { width: '250', height: '140' })
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByRole('alert').filter({ hasText: 'more than AL-001 can have left' })).toBeVisible()
  await fillPiece(page, { width: '240', height: '60' })
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('notice')).toContainText('AL-002 added in Rack B / Bin 2.')

  await page.reload()
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.getByText('Leftover saved: AL-002')).toBeVisible()
  await page.getByRole('button', { name: 'Undo reuse of AL-001' }).click()
  await page.getByRole('button', { name: 'Undo and remove AL-002' }).click()
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await expect(page.getByText('1 piece, 1 available')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'AL-001' })).toBeVisible()
})

test('several parts: drawn as a grid, then too many for one piece', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, width: '200', height: '100' })
  await fillPart(page, { ...PART, width: '60', height: '40' })
  await page.getByLabel('How many').fill('0')
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(page.getByLabel('How many')).toHaveAccessibleDescription(/whole number from 1 to 200/)
  await page.getByLabel('How many').fill('6')
  await page.getByLabel('Gap between').fill('3')
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(page.getByTestId('fit-status')).toHaveText('All 6 fit as entered')
  await expect(page.getByTestId('utilization')).toHaveText('72%')
  await expect(page.locator('.sheet .d-layer.is-shown .d-part-fill')).toHaveCount(6)
  await page.getByLabel('How many').fill('8')
  await expect(page.getByText('No single piece holds all 8')).toBeVisible()
  await expect(page.getByText(/have room for 6\. You would need new stock for 2 more\./)).toBeVisible()
  await page.getByRole('button', { name: 'Show AL-001 in the drawing' }).click()
  await expect(page.getByTestId('fit-status')).toHaveText('Only 6 of 8 fit as entered')
  await expect(page.getByRole('button', { name: 'Mark as used' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Look for 6 instead of 8' }).click()
  await expect(page.getByTestId('fit-status')).toHaveText('All 6 fit as entered')
})

test('a scanned label shows the piece on a phone that has never seen it', async ({ page, browser, baseURL }) => {
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', String(document.querySelectorAll('.label .qr path').length))
  })
  await page.goto('/')
  await addPiece(page)
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await expect(page.getByText("phones can't open these codes")).toBeVisible()
  await page.getByRole('button', { name: 'Print 1 label' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-printed', '1')

  const link = '/#piece?id=AL-001&m=aluminum-6061-t6&t=3.175&w=100&h=200&b=Rack+B+%2F+Bin+2'
  const phone = await (await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } })).newPage()
  await phone.addInitScript(setProfile)
  await phone.goto(link)
  await expect(phone.getByRole('heading', { name: 'AL-001' })).toBeVisible()
  await expect(phone.getByText('Belongs in Rack B / Bin 2')).toBeVisible()
  await expect(phone.getByTestId('scan-status')).toContainText("not in this device's inventory")
  await phone.getByRole('button', { name: 'Add to this device' }).click()
  await expect(phone.getByTestId('scan-status')).toContainText('the label matches')
  expect(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await phone.goto('/#piece?id=AL-001&w=-5')
  await expect(phone.getByText('That label could not be read')).toBeVisible()
  await phone.context().close()
})

test('the Back button closes an open dialog', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Which offcut fits?' })).toBeVisible()
})

test('an inventory saved by the first version still opens and can be edited', async ({ page }) => {
  // An empty page on the same address, so the old database can be made before the app runs.
  await page.route('**/old-setup', (route) => route.fulfill({ contentType: 'text/html', body: '<link rel="icon" href="data:,">' }))
  await page.goto('/old-setup')
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('scrapmatch', 10)
        open.onupgradeneeded = () => {
          const stock = open.result.createObjectStore('stock', { keyPath: 'id' })
          stock.createIndex('status', 'status')
          stock.createIndex('materialKey', 'materialKey')
          const history = open.result.createObjectStore('history', { keyPath: 'id' })
          history.createIndex('at', 'at')
          history.createIndex('stockId', 'stockId')
          open.result.createObjectStore('settings', { keyPath: 'key' })
          stock.add({
            id: 'old-1', displayId: 'AL-777', materialKey: 'acrylic', thicknessUm: 3000, widthUm: 250000, heightUm: 150000,
            bin: 'Old shelf', status: 'available', createdAt: 1765900000000, revision: 1,
          })
        }
        open.onsuccess = () => { open.result.close(); done() }
        open.onerror = () => fail(open.error)
      }),
  )
  await page.goto('/#inventory')
  await expect(page.getByRole('heading', { name: 'AL-777' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit AL-777' }).click()
  await fillPiece(page, { location: 'New shelf' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('New shelf', { exact: true })).toBeVisible()
})

test('a size can be estimated from a photo, and stays marked until someone checks it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, { ...PLATE, width: '', height: '' })

  // Draw a "photo" at 4 pixels per millimeter: Letter paper, then a 100 x 200 mm piece.
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1800
    c.height = 1300
    const g = c.getContext('2d')!
    g.fillStyle = '#6b5a48'
    g.fillRect(0, 0, 1800, 1300)
    g.fillStyle = '#fff'
    g.fillRect(100, 90, 215.9 * 4, 279.4 * 4)
    g.fillStyle = '#b9c2c6'
    g.fillRect(1200, 200, 400, 800)
    return c.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button', { name: 'No ruler? Estimate from a photo' }).click()
  const tool = page.getByRole('dialog', { name: 'Estimate size from a photo' })
  await tool.getByLabel('Photo to measure from').setInputFiles({ name: 'rack.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await expect(tool.getByText('0 of 8 corners placed.')).toBeVisible()
  await expect(tool.getByRole('button', { name: 'Use this size' })).toBeDisabled()

  const truth = [
    [100, 90], [100 + 863.6, 90], [100 + 863.6, 90 + 1117.6], [100, 90 + 1117.6],
    [1200, 200], [1600, 200], [1600, 1000], [1200, 1000],
  ]
  const stage = (await tool.locator('.stage').boundingBox())!
  for (const [i, [x, y]] of truth.entries()) {
    const handle = (await tool.locator('.corner').nth(i).boundingBox())!
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
    await page.mouse.down()
    await page.mouse.move(stage.x + (x / 1800) * stage.width, stage.y + (y / 1300) * stage.height, { steps: 4 })
    await page.mouse.up()
  }
  const estimate = await tool.getByTestId('estimate').innerText()
  const [w, h] = /About (\d+) × (\d+) mm/.exec(estimate)!.slice(1).map(Number)
  expect(Math.abs(w - 100)).toBeLessThanOrEqual(1)
  expect(Math.abs(h - 200)).toBeLessThanOrEqual(1)

  // The keyboard can move corners too.
  await tool.getByRole('button', { name: /Piece, top left corner/ }).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect(tool.getByTestId('estimate')).not.toHaveText(estimate)
  await page.keyboard.press('Shift+ArrowLeft')

  await tool.getByRole('button', { name: /^Use \d+ × \d+ mm$/ }).click()
  const width = Number(await page.getByLabel('Clear width').inputValue())
  expect(width).toBeLessThan(100)
  expect(width).toBeGreaterThan(90)
  await expect(page.getByAltText('The piece being saved')).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await expect(page.getByText('estimated from a photo')).toBeVisible()
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await fillPart(page, { ...PART, width: '50', height: '50' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(page.getByTestId('estimated')).toContainText('Measure it with a ruler before you cut.')

  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.getByRole('button', { name: 'Edit AL-001' }).click()
  await fillPiece(page, { width: '97' })
  await page.getByRole('button', { name: 'I checked it with a ruler' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('estimated from a photo')).toHaveCount(0)
})

test('on a phone, normal slips while marking corners still give a size', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  // 2400 x 1800 pixels at 4 per millimeter, with the paper and the piece close together.
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 2400
    c.height = 1800
    c.getContext('2d')!.fillRect(0, 0, 2400, 1800)
    return c.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button', { name: 'No ruler? Estimate from a photo' }).click()
  const tool = page.getByRole('dialog', { name: 'Estimate size from a photo' })
  await tool.getByLabel('Photo to measure from').setInputFiles({ name: 'rack.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await expect(tool.getByText('0 of 8 corners placed.')).toBeVisible()
  const truth = [
    [300, 300], [1163.6, 300], [1163.6, 1417.6], [300, 1417.6],
    [1300, 400], [1700, 400], [1700, 1200], [1300, 1200],
  ]
  // Up to one screen pixel off in alternating directions.
  const slip = [[1, 0], [-1, 1], [0, -1], [1, 1], [-1, 0], [1, -1], [0, 1], [-1, -1]]
  const stage = (await tool.locator('.stage').boundingBox())!
  for (const [i, [x, y]] of truth.entries()) {
    const at = (await tool.locator('.corner').nth(i).boundingBox())!
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(stage.x + (x / 2400) * stage.width + slip[i][0], stage.y + (y / 1800) * stage.height + slip[i][1], { steps: 4 })
    await page.mouse.up()
  }
  // Hit areas must remain separate even when the paper and part are close.
  const boxes = await tool.locator('.corner').evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()))
  for (const [i, box] of boxes.entries()) {
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24)
    for (const other of boxes.slice(i + 1)) {
      const overlapX = Math.min(box.right, other.right) - Math.max(box.left, other.left)
      const overlapY = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top)
      expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(0)
    }
  }
  // Adjust every corner once more by dropping its handle on the true point. A handle that was
  // moved aside so it can be grabbed must still place its own corner exactly where it is dropped.
  const box = (await tool.locator('.stage').boundingBox())!
  const toScreen = ([x, y]: number[]) => ({ x: box.x + (x / 2400) * box.width, y: box.y + (y / 1800) * box.height })
  let movedAside = 0
  for (const [i, point] of truth.entries()) {
    const at = (await tool.locator('.corner').nth(i).boundingBox())!
    const target = toScreen(point)
    if (Math.hypot(at.x + at.width / 2 - target.x, at.y + at.height / 2 - target.y) > 6) movedAside++
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x, target.y, { steps: 4 })
    await page.mouse.up()
  }
  expect(movedAside).toBeGreaterThan(0)
  const marked = (await tool.locator('.quad-paper, .quad-piece').evaluateAll((shapes) => shapes.map((s) => s.getAttribute('points')!)))
    .flatMap((points) => points.split(' ').map((pair) => pair.split(',').map(Number)))
  const onePixel = 2400 / box.width
  for (const [i, [x, y]] of truth.entries()) {
    expect(Math.hypot(marked[i][0] - x, marked[i][1] - y)).toBeLessThan(1.5 * onePixel)
  }
  const text = await tool.getByTestId('estimate').innerText()
  const [w, h] = /About (\d+) × (\d+) mm/.exec(text)!.slice(1).map(Number)
  const [offW, offH] = /off by (\d+) mm in width and (\d+) mm/.exec(text)!.slice(1).map(Number)
  expect(Math.abs(w - 100)).toBeLessThanOrEqual(offW)
  expect(Math.abs(h - 200)).toBeLessThanOrEqual(offH)
  const [safeW, safeH] = /Use (\d+) × (\d+)/.exec(await tool.getByRole('button', { name: /^Use \d/ }).innerText())!.slice(1).map(Number)
  expect(safeW).toBeLessThanOrEqual(100)
  expect(safeH).toBeLessThanOrEqual(200)
})

test('a replacement photo starts with fresh corners and reports a failed replacement', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await page.getByRole('button', { name: 'No ruler? Estimate from a photo' }).click()
  const tool = page.getByRole('dialog', { name: 'Estimate size from a photo' })
  const input = tool.getByLabel('Photo to measure from')
  const file = { name: 'one.png', mimeType: 'image/png', buffer: Buffer.from(await makeImage(page, 700, 500), 'base64') }
  await input.setInputFiles(file)
  await tool.locator('.corner').first().press('ArrowRight')
  await expect(tool.getByTestId('estimate')).toContainText('1 of 8')
  await input.setInputFiles({ ...file, name: 'two.png' })
  await expect(tool.getByTestId('estimate')).toContainText('0 of 8')
  await input.setInputFiles({ ...file, buffer: Buffer.from('broken') })
  await expect(tool.getByRole('alert')).toContainText('could not be opened')
  await expect(tool.getByRole('button', { name: /^Use / })).toHaveCount(0)
  await expect(tool.getByRole('button', { name: 'Choose photo' })).toBeEnabled()
  await input.setInputFiles(file)
  await expect(tool.getByTestId('estimate')).toContainText('0 of 8')
  await tool.locator('.corner').first().click()
  await expect(tool.getByTestId('estimate')).toContainText('Tap the top left corner of the paper')
  await tool.locator('.stage').click({ position: { x: 50, y: 40 } })
  await expect(tool.getByTestId('estimate')).toContainText('1 of 8')
  await expect(tool.getByRole('button', { name: 'Use this size' })).toBeDisabled()
})

test('deleting the last piece can be shared and reviewed before it takes effect', async ({ page, browser, baseURL }) => {
  await page.goto('/')
  await addPiece(page, PLATE)
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  const save = async () => {
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save list to a file' }).click()
    return (await download).path()
  }
  const other = await browser.newContext({ baseURL })
  const tablet = await other.newPage()
  await tablet.addInitScript(setProfile)
  await tablet.goto('/#inventory')
  const input = tablet.getByLabel('ScrapMatch file')
  await input.setInputFiles(await save())
  await expect(tablet.getByRole('heading', { name: 'AL-001' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete AL-001' }).click()
  await page.getByRole('button', { name: 'Delete piece' }).click()
  await expect(page.getByText('No pieces yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save list to a file' })).toBeEnabled()
  const changes = await save()
  await input.setInputFiles(changes)
  const dialog = tablet.getByRole('dialog', { name: 'Review team changes' })
  await expect(dialog).toContainText('AL-001')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(tablet.getByRole('heading', { name: 'AL-001' })).toBeVisible()
  await input.setInputFiles(changes)
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(tablet.getByText('No pieces yet')).toBeVisible()
  await other.close()
})

for (const width of [1440, 390]) {
  test(`long bin names and IDs stay readable on the rack at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/#inventory')
    const piece = (displayId: string, w: string, h: string, bin: string) => ({ displayId, materialKey: 'aluminum-6061-t6', thickness: '3.175', width: w, height: h, bin })
    const pieces = [
      piece('AL-001', '610', '300', 'Shelf 2, left side'),
      piece('AL-002', '60', '220', 'Cabinet drawer under the mill'),
      piece('TEAM-SCRAP-LONG-0042', '200', '100', 'A2'),
      piece('AL-003', '12', '9', 'A2'),
    ]
    await page.getByLabel('ScrapMatch file').setInputFiles({ name: 'rack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'scrapmatch', version: 1, pieces })) })
    await expect(page.getByTestId('notice')).toContainText('4 pieces added')
    await page.locator('label', { hasText: 'Rack' }).click()
    await expect(page.locator('.rack-piece')).toHaveCount(4)
    // The pieces slide into place, so measure once they have all arrived.
    await page.waitForFunction(() => [...document.querySelectorAll('.rack-piece')].every((e) => e.getAnimations().every((a) => a.playState === 'finished')))
    const problems = await page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect()
      const hits = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
      const plates = [...document.querySelectorAll('.rack-plate')]
      const all = [...plates, ...document.querySelectorAll('.rack-piece')]
      const out: string[] = []
      for (const plate of plates) {
        for (const other of all) if (other !== plate && hits(box(plate), box(other))) out.push(`${plate.textContent} covers something`)
        if (box(plate).bottom > box(document.querySelector('.rack')!).bottom) out.push(`${plate.textContent} is cut off`)
      }
      for (const stamp of document.querySelectorAll('.rack-stamp')) {
        if (box(stamp).right > box(stamp.closest('.rack-piece')!).right + 1) out.push(`${stamp.textContent} spills out`)
      }
      return out
    })
    expect(problems).toEqual([])
  })
}

test('the 3D rack says so when every piece is used', async ({ page }) => {
  await page.goto('/')
  await addPiece(page)
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await fillPart(page, PART)
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByRole('button', { name: 'Allow rotation to unlock 1 more piece' }).click()
  await page.getByRole('button', { name: 'Mark as used' }).click()
  await page.getByRole('button', { name: 'Yes, mark as used' }).click()
  await page.getByRole('link', { name: 'Inventory' }).click()
  await page.getByLabel('3D', { exact: true }).check()
  await expect(page.getByRole('heading', { name: 'No available pieces' })).toBeVisible()
  await page.getByRole('button', { name: 'Show List view' }).click()
  await expect(page.getByLabel('List', { exact: true })).toBeChecked()
})

test('the part name is optional', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(page, { ...PLATE, width: '300', height: '300' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await fillPart(page, { ...PART, name: '' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await expect(page.locator('title', { hasText: 'Unnamed part on AL-001' }).first()).toBeAttached()
})

test('with no exact thickness, the thicknesses you have are offered', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(page, { ...PLATE, thickness: '1.5', width: '300', height: '300' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await fillPart(page, PART)
  await page.getByRole('button', { name: 'Find matches' }).click()
  const options = page.getByTestId('thickness-options')
  await expect(options).toContainText('Thicknesses you have')
  await options.getByRole('button', { name: /1\.5 mm, 1 piece fits/ }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await expect(page.getByTestId('thickness-note')).toBeVisible()
})

test('Save and add another keeps material, thickness and location', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(page, PLATE)
  await page.getByRole('button', { name: 'Save and add another' }).click()
  const dialog = page.getByRole('dialog')
  await expect(page.getByTestId('saved-another')).toContainText('AL-001 saved')
  await expect(dialog.getByLabel('Piece ID')).toHaveValue('AL-002')
  await expect(dialog.getByLabel('Clear width')).toHaveValue('')
  await expect(dialog.getByLabel('Thickness')).toHaveValue('3.175')
  await expect(dialog.getByLabel('Location')).toHaveValue('Rack B / Bin 2')
  await fillPiece(page, { width: '50', height: '60' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('link', { name: 'Inventory' }).click()
  await expect(page.getByRole('heading', { name: 'AL-002' })).toBeVisible()
  await page.getByLabel('Status').selectOption('used')
  await expect(page.getByText('Nothing matches that search')).toBeVisible()
})

test('on a phone, choosing another piece brings the answer back into view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSample(page)
  const show = page.getByRole('button', { name: /^Show .* in the drawing$/ }).first()
  await show.scrollIntoViewIfNeeded()
  await show.click()
  const title = page.locator('#result-title')
  await expect.poll(() => title.evaluate((h) => h.getBoundingClientRect().top >= -1 && h.getBoundingClientRect().top < window.innerHeight * 0.4)).toBe(true)
})

test('a thickness that fits nothing still leaves the others on offer', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(page, { ...PLATE, thickness: '1.5', width: '50', height: '50' })
  await page.getByRole('button', { name: 'Save and add another' }).click()
  await expect(page.getByTestId('saved-another')).toBeVisible()
  await fillPiece(page, { thickness: '6.35', width: '300', height: '300' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await fillPart(page, PART)
  await page.getByRole('button', { name: 'Find matches' }).click()
  const options = page.getByTestId('thickness-options')
  await expect(options).toContainText('6.35 mm: 1 fits')
  await options.getByRole('button', { name: /^1\.5 mm, none fit/ }).click()
  await expect(options).toContainText('Other thicknesses')
  await expect(options.getByRole('button', { name: /^1\.5 mm/ })).toHaveCount(0)
  await options.getByRole('button', { name: /^6\.35 mm, 1 piece fits/ }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
})

test('on a phone, typing a new size never scrolls the box away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSample(page)
  for (const id of ['#part-width', '#part-thickness', '#part-quantity', '#part-margin']) {
    const box = page.locator(id)
    await box.click()
    await page.keyboard.press('End')
    await page.keyboard.type('1')
    // Long enough for a smooth scroll to have happened.
    await page.waitForTimeout(700)
    await expect(box).toBeFocused()
    await expect(box).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Backspace')
  }
})

test('on a phone, the rotation switch on the form brings the answer into view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSample(page)
  const box = page.locator('#part-rotation')
  await box.scrollIntoViewIfNeeded()
  await box.click()
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(heading(page)).toBeInViewport()
})
