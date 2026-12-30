import type { Page } from '@playwright/test'
import { addPiece, expect, fillPart, fillPiece, heading, openSample, PART, PLATE, test } from './helpers'

/** Slips a first-time user made while trying 1.10. */

const units = (page: Page, unit: 'mm' | 'in') => page.getByRole('radio', { name: unit === 'in' ? 'in, inches' : 'mm, millimeters' })

test('a smaller piece that needs turning is offered with a real button, above Mark as used on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSample(page)
  const offer = page.getByTestId('turn-offer')
  await expect(offer).toContainText('AL-014 in B2 would be 72% used, and AL-021 stays whole.')
  const button = offer.getByRole('button', { name: 'Allow rotation' })
  await expect(button).toBeInViewport({ ratio: 1 })
  expect((await button.boundingBox())!.y).toBeLessThan((await page.getByRole('button', { name: 'Mark as used' }).boundingBox())!.y)
  await button.click()
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(offer).toHaveCount(0)
})

test('millimeters typed as inches are questioned, and either answer saves', async ({ page }) => {
  await page.goto('/')
  await units(page, 'in').check()
  await page.getByRole('button', { name: 'Add my first piece' }).click()
  await fillPiece(page, { ...PLATE, thickness: '3', width: '300', height: '150' })
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Save and add another' }).click()
  const question = page.getByTestId('unit-question')
  await expect(question).toBeFocused()
  await expect(question).toContainText('Did you mean millimeters?')
  // Changing a number takes the question back.
  await dialog.getByLabel('Clear height').fill('151')
  await expect(question).toHaveCount(0)
  await dialog.getByLabel('Clear height').fill('150')
  await dialog.getByRole('button', { name: 'Save and add another' }).click()
  await question.getByRole('button', { name: 'Yes, save 300 × 150 mm, 3 mm thick' }).click()
  await expect(page.getByTestId('saved-another')).toContainText('AL-001 saved')

  // The kept thickness is now right, so the next piece is not questioned.
  await fillPiece(page, { width: '12', height: '6' })
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)

  // A real 10 foot sheet can still be saved, and moving it later asks nothing.
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, { ...PLATE, thickness: '1/8', width: '120', height: '48' })
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await question.getByRole('button', { name: 'No, it is in inches' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.getByRole('button', { name: /Edit AL-003/ }).click()
  await dialog.getByLabel('Location').fill('Wall')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await units(page, 'mm').check()
  await expect(page.getByText('300 × 150 mm')).toBeVisible()
  await expect(page.getByText('3048 × 1219.2 mm')).toBeVisible()
})

test('Find matches starts fresh, so the note about an earlier thickness goes', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, thickness: '1.5', width: '300', height: '300' })
  await fillPart(page, PART)
  await page.getByRole('button', { name: 'Find matches' }).click()
  await page.getByTestId('thickness-options').getByRole('button', { name: /^1\.5 mm/ }).click()
  await expect(page.getByTestId('thickness-note')).toBeVisible()
  await fillPart(page, { width: '100' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await expect(page.getByTestId('thickness-note')).toHaveCount(0)
})

test('little room beside the part brings up the cutter, until a size is typed', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, width: '190', height: '90' })
  await fillPart(page, { ...PART, margin: '0' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  const hint = page.getByTestId('cutter-hint')
  await expect(hint).toContainText('Only 5 mm beside the part')
  await hint.getByRole('button', { name: 'Add cutter size' }).click()
  const box = page.getByLabel('Cutter size')
  await expect(box).toBeFocused()
  await box.fill('0')
  await expect(hint).toHaveCount(0)
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await box.fill('6.35')
  await expect(page.getByText('No piece fits this part').or(page.getByText("AL-001 doesn't fit")).first()).toBeVisible()
})

test('a location typed another way lands on the shelf that is already there', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, location: 'Shelf 1' })
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await expect(page.locator('#stock-bin-list option')).toHaveCount(1)
  await fillPiece(page, { ...PLATE, location: 'shelf1' })
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('AL-002 added in Shelf 1.')).toBeVisible()
  // An edit is taken as typed, so a name can still be corrected.
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.getByRole('button', { name: /Edit AL-002/ }).click()
  await fillPiece(page, { location: 'SHELF 1' })
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('AL-002 updated in SHELF 1.')).toBeVisible()
})

test('backing out of the photo picker keeps the form and what was typed', async ({ page }) => {
  await openSample(page)
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  const width = page.getByRole('dialog', { name: 'Add piece' }).getByLabel('Clear width')
  await width.fill('123')
  // The event a browser sends when someone closes the picker without choosing.
  const backOut = () => page.locator('dialog[open]').last().locator('input[type=file]').dispatchEvent('cancel', { bubbles: true })
  await backOut()
  await expect(width).toHaveValue('123')
  await page.getByRole('button', { name: /Estimate from a photo/ }).click()
  await backOut()
  await expect(page.getByRole('dialog', { name: 'Estimate size from a photo' })).toBeVisible()
  // Escape still closes one window at a time.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Estimate size from a photo' })).toHaveCount(0)
  await expect(width).toHaveValue('123')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
