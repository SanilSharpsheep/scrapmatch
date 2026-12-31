import type { Browser, Page } from '@playwright/test'
import { addPiece, diagram, expect, fillPart, heading, openSample, PART, PLATE, rotation, test } from './helpers'

/** Bugs that only showed when things were done in an unusual order. */

const inches = (page: Page) => page.getByRole('radio', { name: 'in, inches' })
const tab = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).first()
const LABEL = '/#piece?id=NEW-7&m=aluminum-6061-t6&t=3.175&w=100&h=200&b=Shelf+1'

test('a fresh sample drops the orientation that was being compared', async ({ page }) => {
  await openSample(page)
  await page.getByRole('radio', { name: /Turned 90/ }).check()
  await expect(page.getByRole('button', { name: 'Mark as used' })).toBeDisabled()
  await page.getByRole('button', { name: 'Reset sample' }).click()
  await expect(page.getByTestId('fit-status')).toHaveText('Fits as entered')
  await expect(page.getByRole('button', { name: 'Mark as used' })).toBeEnabled()
})

test('a preview does not carry over to a new answer', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await page.getByRole('radio', { name: /As entered/ }).check()
  await expect(page.getByTestId('fit-status')).toContainText("Doesn't fit as entered")
  await addPiece(page, { material: 'Aluminum 6061-T6', id: 'Z-9', thickness: '3.175', width: '91', height: '191', location: 'Z9' })
  await expect(heading(page)).toHaveText('Check Z9 first')
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await expect(page.getByRole('button', { name: 'Mark as used' })).toBeEnabled()
})

test('the sample keeps its search and filters to itself', async ({ page }) => {
  await page.goto('/')
  await addPiece(page)
  await tab(page, 'Inventory').click()
  await page.getByRole('button', { name: 'Try sample project' }).click()
  await tab(page, 'Inventory').click()
  await page.getByLabel('Search by ID').fill('C4')
  await page.getByRole('button', { name: 'Back to my inventory' }).click()
  await expect(page.locator('#view-title')).toBeFocused()
  await expect(page.getByLabel('Search by ID')).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Edit AL-001' })).toBeVisible()
})

test('a label is always about this device, never the sample', async ({ page }) => {
  await page.goto('/#sample')
  await expect(heading(page)).toHaveText('Check A1 first')
  await page.evaluate((hash) => { window.location.hash = hash }, LABEL.slice(2))
  await expect(page.getByLabel('Sample mode')).toHaveCount(0)
  await page.getByRole('button', { name: 'Add to this device' }).click()
  await expect(page.getByTestId('notice')).toContainText('Saved in this browser')
  await page.reload()
  await expect(page.getByTestId('scan-status')).toContainText('the label matches')
  // A different thickness is named, not a size that still matches.
  await tab(page, 'Inventory').click()
  await page.getByRole('button', { name: 'Edit NEW-7' }).click()
  await page.getByRole('dialog').getByLabel('Thickness').fill('6.35')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await page.goto(LABEL)
  await expect(page.getByTestId('scan-status')).toHaveText('The label is out of date. It says 3.175 mm thick. Print a new one.')
})

test('going to #sample does not trap the Back button', async ({ page }) => {
  await page.goto('/#inventory')
  await expect(page.locator('#view-title')).toHaveText('Inventory')
  await page.evaluate(() => { window.location.hash = 'sample' })
  await expect(heading(page)).toHaveText('Check A1 first')
  await page.goBack()
  await expect(page.locator('#view-title')).toHaveText('Inventory')
})

test('signing out in one tab clears the message and its buttons in another', async ({ page, context }) => {
  await page.goto('/')
  await addPiece(page)
  await expect(page.getByTestId('notice')).toBeVisible()
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: /your profile/ }).click()
  await other.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
  await expect(page.getByTestId('notice')).toHaveCount(0)
})

test('changing units in an empty tab keeps what another tab was typing', async ({ page, context }) => {
  const empty = await context.newPage()
  await empty.goto('/')
  await page.goto('/')
  await fillPart(page, { name: 'Bracket', width: '123' })
  await page.waitForTimeout(600)
  await inches(empty).check()
  await empty.waitForTimeout(600)
  await page.reload()
  await expect(page.locator('#part-partName')).toHaveValue('Bracket')
})

test('a mistake inside the closed cutter section opens it again', async ({ page }) => {
  await openSample(page)
  const section = page.locator('details.tooling')
  await section.locator('summary').click()
  await page.locator('#part-cutter').fill('abc')
  await section.locator('summary').click()
  await expect(section).not.toHaveAttribute('open')
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(section).toHaveAttribute('open')
  await expect(page.locator('#part-cutter')).toBeFocused()
})

test('the profile form moves to the mistake', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /your profile/ }).click()
  await page.locator('#edit-name').fill('')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('#edit-name')).toBeFocused()
})

/** A teammate with their own browser and their own list. */
async function teammate(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL })
  await context.addInitScript(() => localStorage.setItem('scrapmatch.profile', '{"name":"Sam","team":"Test team"}'))
  return context.newPage()
}
async function save(from: Page) {
  await tab(from, 'Inventory').click()
  const [file] = await Promise.all([from.waitForEvent('download'), from.getByRole('button', { name: 'Save list to a file' }).click()])
  return file.path()
}
async function open(to: Page, path: string) {
  await tab(to, 'Inventory').click()
  await to.getByLabel('ScrapMatch file').setInputFiles(path)
}
async function cut(who: Page, name: string) {
  await tab(who, 'Find a piece').click()
  await fillPart(who, { ...PART, name, width: '80', height: '180' })
  await who.getByRole('button', { name: 'Find matches' }).click()
  await who.getByRole('button', { name: 'Mark as used' }).click()
  await who.getByRole('button', { name: 'Yes, mark as used' }).click()
  await expect(who.getByTestId('notice')).toContainText('marked as used')
}

test('undo names the shelf a teammate moved the piece to', async ({ page, browser, baseURL }) => {
  const second = await teammate(browser, baseURL)
  await page.goto('/')
  await second.goto('/')
  await addPiece(page)
  await open(second, await save(page))
  await expect(second.getByTestId('notice')).toContainText('1 added')
  await cut(page, 'Bracket')
  await second.getByRole('button', { name: 'Edit AL-001' }).click()
  await second.getByRole('dialog').getByLabel('Location').fill('Shelf C3')
  await second.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await open(page, await save(second))
  await page.getByRole('button', { name: 'Apply changes' }).click()
  await tab(page, 'History').click()
  await page.getByRole('button', { name: 'Undo reuse of AL-001' }).click()
  await expect(page.getByTestId('notice')).toHaveText('AL-001 is available again in Shelf C3.')
  await second.context().close()
})

test('two teammates cut the same piece: undoing one keeps the other', async ({ page, browser, baseURL }) => {
  const second = await teammate(browser, baseURL)
  await page.goto('/')
  await second.goto('/')
  await addPiece(page)
  await open(second, await save(page))
  await expect(second.getByTestId('notice')).toContainText('1 added')
  await cut(page, 'Mistake')
  await cut(second, 'Real bracket')
  await open(page, await save(second))
  await page.getByRole('button', { name: 'Apply changes' }).click()
  await expect(page.getByTestId('notice')).toContainText('Used on both lists')
  await tab(page, 'History').click()
  await page.getByRole('button', { name: 'Undo reuse of AL-001' }).click()
  await expect(page.getByTestId('notice')).toContainText('AL-001 stays used. It was also cut for "Real bracket" on another device.')
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('listitem')).toContainText('Real bracket')
  await second.context().close()
})

test('printing without an answer still puts something on paper', async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Show AL-033 in the drawing' }).click()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.finder-result').getByText("AL-033 doesn't fit")).toBeVisible()
  await expect(diagram(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play comparison' })).toBeHidden()
  // With an answer, the setup sheet is still the only thing that prints.
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByRole('radio', { name: /AL-021/ }).first().check()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.pick-slip')).toBeVisible()
  await expect(page.locator('.sheet')).toBeHidden()
})

test('on the setup sheet an X and its Y stay on one line', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, width: '2400', height: '1200' })
  await fillPart(page, { ...PART, width: '20', height: '20', margin: '0' })
  await page.getByRole('form').getByLabel('How many').fill('200')
  await page.locator('details.tooling summary').click()
  await page.locator('#part-zero').selectOption({ label: 'Top right' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(heading(page)).toContainText('Check')
  await page.setViewportSize({ width: 718, height: 1000 }) // A4 between its margins
  await page.emulateMedia({ media: 'print' })
  const rows = await page.locator('.slip-positions li').evaluateAll((items) =>
    items.map((li) => {
      const text = document.createRange()
      text.selectNodeContents(li)
      const lines = new Set([...text.getClientRects()].map((r) => Math.round(r.top / 6)))
      return { lines: lines.size, right: text.getBoundingClientRect().right }
    }),
  )
  expect(rows).toHaveLength(200)
  expect(Math.max(...rows.map((r) => r.lines))).toBe(1)
  expect(Math.max(...rows.map((r) => r.right))).toBeLessThanOrEqual(718)
})

test('finishing the tour on a phone leaves the last buttons on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/#sample')
  await page.getByRole('button', { name: 'Guided tour' }).click()
  const box = page.locator('.driver-popover')
  for (const title of ['Where to look first', 'It spotted something better', 'Same part, smaller piece', 'Every "no" has a reason', 'Cut it, then log it']) {
    await box.locator('.driver-popover-next-btn').click()
    await expect(box).toContainText(title)
    await page.waitForTimeout(600)
  }
  // The tour scrolls smoothly, so let it arrive first.
  const target = page.getByRole('button', { name: 'Mark as used' })
  await expect(target).toBeInViewport()
  await page.waitForTimeout(700)
  await box.getByRole('button', { name: 'Try it myself' }).click()
  await expect(box).toHaveCount(0)
  await page.waitForTimeout(300)
  await expect(target).toBeInViewport()
})

test('a printed "no" never promises a list that is not there', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, thickness: '6.35' })
  await fillPart(page, { ...PART, width: '50', height: '50' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(page.getByTestId('thickness-options')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('thickness-options')).toBeHidden()
  await expect(page.getByText('Wrong thickness. This is 6.35 mm.')).toBeVisible()
})
