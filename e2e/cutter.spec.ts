import type { Page } from '@playwright/test'
import { addPiece, expect, fillPart, heading, openSample, pageOverflow, PART, rotation, test } from './helpers'

const form = (page: Page) => page.getByRole('form', { name: 'Part to match' })
const openTooling = (page: Page) => form(page).getByText('Cutter, clamps and zero (optional)').click()

test('a cutter and clamps move the sample to a piece that really has room', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(form(page).getByLabel('Cutter size')).toBeHidden()

  await openTooling(page)
  await form(page).getByLabel('Cutter size').fill('6.35')
  await expect(page.getByTestId('planned-space')).toHaveText('Keeps 6.35 mm at every edge.')
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(page.locator('.sheet').getByTestId('cutter-path')).toHaveCount(1) // only the way round that fits

  await form(page).getByLabel('Clamps sit on').selectOption({ label: 'Left and right' })
  await expect(page.getByRole('heading', { name: 'Finish the form to see matches' })).toBeVisible()
  await form(page).getByLabel('Clamps reach in').fill('20')
  await expect(page.getByTestId('planned-space')).toHaveText('Keeps 26.35 mm at left and right, 6.35 mm at top and bottom.')
  await expect(heading(page)).toHaveText('Check A1 first')
  await expect(page.locator('.sheet').getByTestId('clamp')).toHaveCount(2)
  await expect(page.getByRole('list', { name: 'Drawing key' })).toContainText('26.35 × 6.35 mm edge space')

  await page.getByRole('radio', { name: 'in, inches' }).check()
  await expect(form(page).getByLabel('Cutter size')).toHaveValue('1/4')
  await expect(heading(page)).toHaveText('Check A1 first')

  await form(page).getByLabel('Clamps sit on').selectOption({ label: 'No clamps' })
  await form(page).getByLabel('Cutter size').fill('')
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(page.getByTestId('planned-space')).toHaveCount(0)
})

test('several parts are kept at least one cutter apart, and the slip says so', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { material: PART.material, thickness: '3.175', width: '200', height: '100', location: 'B1' })
  await fillPart(page, { ...PART, width: '60', height: '40', margin: '0' })
  await form(page).getByLabel('How many').fill('2')
  await openTooling(page)
  await form(page).getByLabel('Cutter size').fill('6.35')
  await form(page).getByLabel('Clamps sit on').selectOption({ label: 'Top and bottom' })
  await form(page).getByLabel('Clamps reach in').fill('15')
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(heading(page)).toHaveText('Check B1 first')
  await expect(page.getByTestId('planned-space')).toContainText('and 6.35 mm between parts')
  const slip = page.locator('.pick-slip')
  await expect(slip).toContainText('6.35 mm wide, parts 6.35 mm apart')
  await expect(slip).toContainText('Top and bottom, reaching in 15 mm')

  // Kept after a refresh, with the section open because it is in use.
  await page.waitForTimeout(500)
  await page.reload()
  await expect(form(page).getByLabel('Clamps reach in')).toHaveValue('15')
  await expect(form(page).getByLabel('Cutter size')).toBeVisible()
})

test('a mistake in the closed section opens it and takes focus', async ({ page }) => {
  await page.goto('/')
  await fillPart(page, PART)
  await openTooling(page)
  await form(page).getByLabel('Cutter size').fill('big')
  await openTooling(page)
  await expect(form(page).getByLabel('Cutter size')).toBeHidden()
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(form(page).getByLabel('Cutter size')).toBeFocused()
})

for (const width of [1440, 768, 360, 320]) {
  test(`the open section fits at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openSample(page)
    await openTooling(page)
    await form(page).getByLabel('Cutter size').fill('6.35')
    await form(page).getByLabel('Clamps sit on').selectOption({ label: 'All four edges' })
    await form(page).getByLabel('Clamps reach in').fill('20')
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/cutter-${width}.png`, fullPage: true })
  })
}
