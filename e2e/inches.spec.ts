import type { Page } from '@playwright/test'
import { addPiece, diagram, expect, fillPart, fillPiece, heading, openSample, pageOverflow, PLATE, rotation, test, textVersion } from './helpers'

const units = (page: Page, unit: 'mm' | 'in') => page.getByRole('radio', { name: unit === 'in' ? 'in, inches' : 'mm, millimeters' })
const INCH_PLATE = { ...PLATE, thickness: '1/8', width: '6 1/8', height: '4' }

test('inches from start to finish: add, match, use, refresh, switch back', async ({ page }) => {
  await page.goto('/')
  await units(page, 'in').check()
  await addPiece(page, INCH_PLATE)

  // 6 1/8 less 1/16 at each side is exactly 6, so this has to fit.
  await fillPart(page, { name: 'Bracket', material: 'Aluminum 6061-T6', thickness: '.125', width: '6"', height: '3-1/2', margin: '1/16', price: '300' })
  await page.getByRole('button', { name: 'Find matches' }).click()
  await expect(heading(page)).toHaveText('Check Rack B / Bin 2 first')
  await expect(page.locator('.why')).toHaveText('Keep the part as entered. It needs 6 × 3 1/2 in. AL-001 has 6 × 3 7/8 in inside the margin.')
  await expect(page.getByTestId('tight')).toContainText('0 in to spare in width')
  await expect(textVersion(page)).toContainText('The part as entered is 6 × 3 1/2 in')
  await expect(page.getByText('Dimensions in inches.')).toBeVisible()
  await expect(page.getByRole('region', { name: /Your rack with/ }).getByRole('button')).toHaveAccessibleName(/6 1\/8 × 4 inches/)
  // Nothing on the page is still in millimeters. The price is, on purpose, and says so.
  expect(await page.locator('main').innerText()).not.toMatch(/\bmm\b/)

  await page.getByRole('button', { name: 'Mark as used' }).click()
  await expect(page.getByRole('dialog')).toContainText('6 × 3 1/2 in, as entered')
  await page.getByRole('button', { name: 'Yes, mark as used' }).click()
  await page.getByRole('button', { name: 'Add what is left' }).click()
  await expect(page.getByRole('dialog')).toContainText('1/8 in thick. It was 6 1/8 × 4 in before the cut.')
  await fillPiece(page, { width: '6', height: '3/8' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  // The choice, the piece and the half-finished form all come back in inches.
  await page.waitForTimeout(500)
  await page.reload()
  await expect(units(page, 'in')).toBeChecked()
  await expect(page.getByLabel('Width')).toHaveValue('6"')
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.locator('.history-list')).toContainText('21 in² reused')
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await expect(page.getByText('6 × 3/8 in')).toBeVisible()
  await expect(page.locator('.summary-strip')).toContainText('ft² of parts')

  await units(page, 'mm').check()
  await expect(page.getByText('155.575 × 101.6 mm')).toBeVisible()
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await expect(page.getByLabel('Width')).toHaveValue('152.4')
})

test('switching units never changes the part, and saving an untouched piece never changes its size', async ({ page }) => {
  await page.goto('/')
  await addPiece(page, { ...PLATE, width: '123.457', height: '99.999' })
  await units(page, 'in').check()
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.getByRole('button', { name: 'Edit AL-001' }).click()
  await expect(page.getByLabel('Thickness')).toHaveValue('1/8')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await units(page, 'mm').check()
  await expect(page.getByText('123.457 × 99.999 mm')).toBeVisible()

  await openSample(page)
  await rotation(page).check()
  await expect(heading(page)).toHaveText('Check B2 first')
  await units(page, 'in').check()
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(page.getByTestId('utilization')).toHaveText('72%')
  await expect(page.getByTestId('value')).toHaveText('$4.32')
  await expect(page.locator('#part-thickness')).toHaveValue('1/8')
  await page.getByRole('button', { name: 'Show AL-033 in the drawing' }).click()
  await expect(page.getByTestId('edge-detail')).toContainText('0.039 in over')
  await page.getByRole('button', { name: 'Reset sample' }).click()
  await expect(page.locator('#part-thickness')).toHaveValue('1/8')
  await units(page, 'mm').check()
  await expect(page.locator('#part-width')).toHaveValue('180')
  await expect(page.locator('#part-height')).toHaveValue('80')
  await expect(page.locator('#part-margin')).toHaveValue('5')
})

test('a missing space in a fraction is explained, not guessed', async ({ page }) => {
  await openSample(page)
  await units(page, 'in').check()
  await page.locator('#part-width').fill('31/2')
  await expect(page.getByText('Put a space before the fraction, like 3 1/2.')).toBeVisible()
  await page.locator('#part-width').fill('3 1/2')
  await expect(page.locator('.why')).toContainText('3 1/2')
  // A phone's number pad may have no slash or space.
  await expect(page.locator('#part-width')).not.toHaveAttribute('inputmode', 'decimal')
  await expect(page.locator('#part-quantity')).toHaveAttribute('inputmode', 'decimal')
  await units(page, 'mm').check()
  await expect(page.locator('#part-width')).toHaveAttribute('inputmode', 'decimal')
})

test('a photo estimate fills in inches, rounded down', async ({ page }) => {
  await page.goto('/')
  await units(page, 'in').check()
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, { ...INCH_PLATE, width: '', height: '' })
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1800
    c.height = 1300
    c.getContext('2d')!.fillRect(0, 0, 1800, 1300)
    return c.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button', { name: 'No ruler? Estimate from a photo' }).click()
  const tool = page.getByRole('dialog', { name: 'Estimate size from a photo' })
  await tool.getByLabel('Photo to measure from').setInputFiles({ name: 'rack.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await expect(tool.getByText('0 of 8 corners placed.')).toBeVisible()
  // Letter paper beside a 100 x 200 mm piece, at 4 pixels per millimeter.
  const truth = [[100, 90], [963.6, 90], [963.6, 1207.6], [100, 1207.6], [1200, 200], [1600, 200], [1600, 1000], [1200, 1000]]
  const stage = (await tool.locator('.stage').boundingBox())!
  for (const [i, [x, y]] of truth.entries()) {
    const at = (await tool.locator('.corner').nth(i).boundingBox())!
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(stage.x + (x / 1800) * stage.width, stage.y + (y / 1300) * stage.height, { steps: 4 })
    await page.mouse.up()
  }
  await expect(tool.getByTestId('estimate')).toContainText(/About (3|4)( \d+\/\d+)? × (7|8)( \d+\/\d+)? in/)
  await expect(tool.getByTestId('estimate')).toContainText(/off by \d+\/\d+ inch in width/)
  await tool.getByRole('button', { name: /^Use 3 \d+\/\d+ × 7 \d+\/\d+ in$/ }).click()
  await expect(page.getByLabel('Clear width')).toHaveValue(/^3 \d+\/\d+$/)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await expect(page.locator('.stock-size')).toContainText(/3 \d+\/\d+ × 7 \d+\/\d+ in/)
})

for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 740]]) {
  test(`inches at ${width} × ${height}: no sideways scrolling or clipped labels`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openSample(page)
    await units(page, 'in').check()
    // The switch must not cost a typical phone an extra row.
    if (width === 390) {
      const [brand, add] = [await page.locator('.brand').boundingBox(), await page.locator('.top .add').boundingBox()]
      expect(Math.abs(brand!.y - add!.y)).toBeLessThan(12)
    }
    const check = async () => {
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
      const clipped = await diagram(page).evaluate((svg) => {
        const frame = svg.getBoundingClientRect()
        return [...svg.querySelectorAll('.d-stock text, .is-shown text')]
          .filter((t) => {
            const b = t.getBoundingClientRect()
            return b.left < frame.left - 0.5 || b.right > frame.right + 0.5 || b.top < frame.top - 0.5 || b.bottom > frame.bottom + 0.5
          })
          .map((t) => t.textContent)
      })
      expect(clipped).toEqual([])
    }
    await check()
    await page.getByRole('switch', { name: 'Allow 90° rotation' }).last().check()
    await check()
    const form = page.getByRole('form')
    for (const [w, h] of [['3 13/64', '6 61/64'], ['393 5/8', '1/64'], ['12 63/64', '12 63/64']]) {
      await form.getByLabel('Width').fill(w)
      await form.getByLabel('Height').fill(h)
      await page.getByRole('button', { name: /^Show AL-/ }).first().click()
      await check()
    }
    for (const name of ['Inventory', 'History']) {
      await page.getByRole('link', { name, exact: true }).click()
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
    }
    await page.getByRole('button', { name: 'Add piece', exact: true }).click()
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
  })
}
