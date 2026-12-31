import type { Page } from '@playwright/test'
import { addPiece, diagram, expect, fillPart, heading, openSample, PART, rotation, test } from './helpers'

const form = (page: Page) => page.getByRole('form', { name: 'Part to match' })
const openTooling = (page: Page) => form(page).getByText('Cutter, clamps and zero (optional)').click()
/** How many sheets of paper it takes. */
const PAPER = { Letter: { width: 21.59, height: 27.94 }, A4: { width: 21, height: 29.7 } }
const MARGIN = 1
const pages = async (page: Page, format: keyof typeof PAPER = 'Letter') => {
  const measured = await measuredPages(page, format)
  // Only Chrome can make a PDF here. It also proves that measuring gives the right count.
  if (page.context().browser()?.browserType().name() !== 'chromium') return measured
  const margin = `${MARGIN}cm`
  const pdf = await page.pdf({ format, margin: { top: margin, bottom: margin, left: margin, right: margin }, path: `test-results/setup-${test.info().title.slice(0, 12).replace(/\W/g, '')}.pdf` })
  const printed = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length
  expect(measured).toBe(printed)
  return printed
}
/** Lays the page out for paper at the width of the sheet, then counts how many sheets that height needs. */
async function measuredPages(page: Page, format: keyof typeof PAPER): Promise<number> {
  const px = (cm: number) => Math.floor((cm / 2.54) * 96)
  const before = page.viewportSize()!
  const sheet = { width: px(PAPER[format].width - 2 * MARGIN), height: px(PAPER[format].height - 2 * MARGIN) }
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize(sheet)
  await expect(page.locator('.pick-slip')).toBeVisible()
  await expect(page.locator('.finder-form')).toBeHidden()
  const height = await page.evaluate(() => document.body.getBoundingClientRect().height)
  await page.emulateMedia({ media: null })
  await page.setViewportSize(before)
  return Math.ceil(height / sheet.height)
}

test('one part: the setup sheet gives its position from the chosen corner, on one page', async ({ page }) => {
  await openSample(page)
  const slip = page.locator('.pick-slip')
  await expect(slip).toContainText('Zero is the bottom left corner of the clear area')
  await expect(slip.locator('.slip-positions')).toContainText('X 35.000')
  await expect(diagram(page).getByTestId('zero-mark')).toHaveCount(0)

  await openTooling(page)
  await form(page).getByLabel('Zero corner').selectOption({ label: 'Top right' })
  await expect(slip).toContainText('Zero is the top right corner')
  await expect(slip.locator('.slip-positions')).toContainText('X -215.000')
  await expect(slip.locator('.slip-positions')).toContainText('Y -115.000')
  await expect(diagram(page).getByTestId('zero-mark')).toBeVisible()
  // Picking a corner changes no answer.
  await expect(heading(page)).toHaveText('Check A1 first')

  await form(page).getByLabel('Cutter size').fill('6.35')
  await form(page).getByLabel('Clamps sit on').selectOption({ label: 'Left and right' })
  await form(page).getByLabel('Clamps reach in').fill('20')
  await expect(slip).toContainText('The middle of the cutter runs 3.175 mm outside them')
  await expect(slip.locator('.slip-checks li')).toHaveCount(5)
  expect(await pages(page, 'A4')).toBe(1)
  expect(await pages(page)).toBe(1)
})

test('the corner is kept when another piece is picked', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await page.getByRole('radio', { name: /AL-021/ }).or(page.getByRole('button', { name: /AL-021/ })).first().click()
  await expect(heading(page)).toHaveText('Option 2: check A1')
  await openTooling(page)
  await form(page).getByLabel('Zero corner').selectOption({ label: 'Top left' })
  await expect(heading(page)).toHaveText('Option 2: check A1')
  await expect(page.locator('.pick-slip')).toContainText('Zero is the top left corner')
})

test('many parts are all listed, in inches as decimals', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { material: PART.material, thickness: '3.175', width: '610', height: '610', location: 'B1' })
  await fillPart(page, { ...PART, width: '30', height: '30', margin: '5' })
  await form(page).getByLabel('How many').fill('60')
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByRole('radio', { name: 'in, inches' }).check()
  const rows = page.locator('.slip-positions li')
  await expect(rows).toHaveCount(60)
  await expect(page.locator('.pick-slip')).toContainText('numbered left to right, then down')
  await expect(rows.last()).toContainText(/Part 60 X \d+\.\d{4}\s+Y \d+\.\d{4}/)
  expect(await pages(page)).toBeLessThanOrEqual(2)
})
