import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { addPiece, expect, fillPart, heading, openSample, PART, PLATE, rotation, setProfile, test } from './helpers'

/** Someone walked to the bin and the piece was not in it. */

const tab = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).first()
const notThere = (page: Page, id: string) => page.getByRole('button', { name: `Not there: ${id}` })
/** The button ignores a second press for a moment. See LOOK_AGAIN_MS. */
const pause = (page: Page) => page.waitForTimeout(900)

test('one press moves on to the next best piece, and Found it brings the first one back', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await expect(heading(page)).toHaveText('Check B2 first')
  await notThere(page, 'AL-014').click()
  await expect(heading(page)).toHaveText('Check A1 first')
  await expect(heading(page)).toBeFocused()
  await expect(page.getByTestId('not-there')).toContainText('AL-014 would fit, but it was not in B2 when someone looked on')
  await expect(page.locator('.result-head')).toContainText('The only one left that fits.')
  // It is off the drawn rack, and listed with the reason.
  await expect(page.locator('.rack-panel .rack-piece')).toHaveCount(4)
  const row = page.getByRole('listitem').filter({ hasText: 'AL-014 in B2' })
  await expect(row).toHaveCount(1) // The old row slides out first.
  await expect(row).toContainText('Not in B2 when someone looked on')

  await pause(page)
  await notThere(page, 'AL-021').press('Enter')
  const nothing = page.getByRole('heading', { name: 'Nothing else fits this part' })
  await expect(nothing).toBeFocused()

  await pause(page)
  await page.getByTestId('not-there').getByRole('button', { name: 'Found it: AL-014' }).click()
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(heading(page)).toBeFocused()
})

test('a double press sets only one piece aside', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await expect(notThere(page, 'AL-014')).toBeVisible()
  const box = (await notThere(page, 'AL-014').boundingBox())!
  await page.mouse.click(box.x + 20, box.y + 20)
  await page.waitForTimeout(150)
  await page.mouse.click(box.x + 20, box.y + 20)
  await pause(page)
  await expect(heading(page)).toHaveText('Check A1 first')
  await expect(page.getByTestId('not-there').getByRole('button')).toHaveCount(1)
})

test('it is remembered, shows in Inventory, and moving it clears it', async ({ page }) => {
  await page.goto('/')
  await addPiece(page)
  await addPiece(page, { ...PLATE, width: '250', height: '150', location: 'C4' })
  await fillPart(page, PART)
  await rotation(page).check()
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await notThere(page, 'AL-001').click()
  await expect(heading(page)).toHaveText('Check C4 first')
  await expect(heading(page)).toBeFocused()

  await tab(page, 'Inventory').click()
  await page.reload()
  await expect(page.locator('.filter-count')).toHaveText('2 pieces, 1 available, 1 not found')
  const row = page.locator('.stock-row').filter({ hasText: 'AL-001' })
  await expect(row).toContainText('Not found')
  await expect(page.locator('.summary-strip')).toContainText('1 piece')
  await page.getByLabel('Status').selectOption('missing')
  await expect(page.locator('.stock-row')).toHaveCount(1)
  await page.getByLabel('Status').selectOption('available')
  await expect(page.locator('.stock-row')).toContainText('AL-002')
  await page.getByLabel('Status').selectOption('')
  await page.locator('label', { hasText: 'Rack' }).click()
  await expect(page.getByText('1 missing piece is not on the rack. Switch to List to see it.')).toBeVisible()
  await page.locator('label', { hasText: 'List' }).click()

  // Fixing the size is not the same as finding it.
  await row.getByRole('button', { name: 'Edit AL-001' }).click()
  await page.getByRole('dialog').getByLabel('Width').fill('99')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('notice')).toContainText('It is still marked as not found.')
  await expect(row).toContainText('Not found')
  await row.getByRole('button', { name: 'Edit AL-001' }).click()
  await page.getByRole('dialog').getByLabel('Location').fill('D1')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('notice')).toContainText('AL-001 updated in D1. It counts as on the rack again.')
  await expect(row).toContainText('Available')
})

test('scanning its label offers to put it back', async ({ page }) => {
  const LABEL = '/#piece?id=NEW-7&m=aluminum-6061-t6&t=3.175&w=100&h=200&b=Shelf+1'
  await page.goto(LABEL)
  await page.getByRole('button', { name: 'Add to this device' }).click()
  await expect(page.getByTestId('notice')).toContainText('NEW-7 added')
  await tab(page, 'Find a piece').click()
  await fillPart(page, PART)
  await rotation(page).check()
  await page.getByRole('button', { name: 'Find matches' }).click()
  await notThere(page, 'NEW-7').click()
  await expect(page.getByRole('heading', { name: 'Nothing else fits this part' })).toBeFocused()
  await page.goto(LABEL)
  await expect(page.getByTestId('scan-status')).toContainText('put it back there and press Found it')
  await page.getByRole('button', { name: 'Found it' }).click()
  await expect(page.getByTestId('notice')).toHaveText('NEW-7 is back on the rack in Shelf 1.')
  await expect(page.getByTestId('scan-status')).toContainText('the label matches')
})

test('a teammate sees it after combining lists', async ({ page, browser, baseURL }) => {
  const context = await browser.newContext({ baseURL })
  await context.addInitScript(setProfile)
  const second = await context.newPage()
  const save = async (from: Page) => {
    await tab(from, 'Inventory').click()
    const [file] = await Promise.all([from.waitForEvent('download'), from.getByRole('button', { name: 'Save list to a file' }).click()])
    return { name: 'list.json', mimeType: 'application/json', buffer: await readFile((await file.path())!) }
  }
  await page.goto('/')
  await addPiece(page)
  await second.goto('/#inventory')
  await second.getByLabel('ScrapMatch file').setInputFiles(await save(page))
  await expect(second.getByTestId('notice')).toContainText('1 added')

  await tab(page, 'Find a piece').click()
  await fillPart(page, PART)
  await rotation(page).check()
  await page.getByRole('button', { name: 'Find matches' }).click()
  await notThere(page, 'AL-001').click()
  await expect(page.getByTestId('not-there')).toBeVisible()

  await second.getByLabel('ScrapMatch file').setInputFiles(await save(page))
  await expect(second.getByRole('dialog')).toContainText('Set aside as not found (1)')
  await second.getByRole('button', { name: 'Apply changes' }).click()
  await expect(second.getByTestId('notice')).toHaveText('Lists combined: 1 not found.')
  await expect(second.locator('.stock-row')).toContainText('Not found')
  await second.getByRole('button', { name: 'Found it: AL-001' }).click()
  await expect(second.getByTestId('notice')).toHaveText('AL-001 is back on the rack in Rack B / Bin 2.')
  await context.close()
})

test('the words match what is really left', async ({ page }) => {
  await openSample(page)
  // Only a turned piece is left, and a piece that would have fit is missing.
  await notThere(page, 'AL-021').click()
  await expect(page.getByRole('heading', { name: 'Nothing else fits this part' })).toBeFocused()
  await expect(page.getByText('Nothing else fits the way the part was entered, but turning it would help.')).toBeVisible()
  // A wrong press can be taken back quickly.
  await page.waitForTimeout(450)
  await page.getByTestId('not-there').getByRole('button', { name: 'Found it: AL-021' }).click()
  await expect(heading(page)).toHaveText('Check A1 first')
  // The smallest piece is still the smallest one when only a bigger one is missing.
  await rotation(page).check()
  await page.getByRole('radio', { name: /AL-021/ }).first().check()
  await pause(page)
  await notThere(page, 'AL-021').click()
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(page.locator('.result-head')).toContainText('The only one left that fits.')
})

test('the guided tour keeps the answer it talks about', async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Guided tour' }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('.driver-popover-title')).toHaveText('Where to look first')
  await page.waitForTimeout(600)
  const box = (await notThere(page, 'AL-021').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(400)
  await expect(heading(page)).toHaveText('Check A1 first')
})

test('a missing piece still counts as saved on the login page', async ({ page }) => {
  await page.goto('/')
  await addPiece(page)
  await fillPart(page, PART)
  await rotation(page).check()
  await page.getByRole('button', { name: 'Find matches' }).click()
  await notThere(page, 'AL-001').click()
  await expect(page.getByTestId('not-there')).toBeVisible()
  const other = await page.context().newPage()
  await other.addInitScript(() => localStorage.removeItem('scrapmatch.profile'))
  await other.goto('/#inventory')
  await expect(other.getByText(/1 piece is already saved/)).toBeVisible()
})
