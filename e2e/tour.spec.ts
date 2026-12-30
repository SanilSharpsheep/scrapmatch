import { expect, heading, test } from './helpers'

test.use({ signedIn: false })

const popover = '.driver-popover'

test('the guided tour shows the real answer changing, from the front page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Take the 30-second tour' }).click()
  const box = page.locator(popover)
  const next = box.locator('.driver-popover-next-btn')
  await expect(box).toContainText('The part you need')
  await expect(box).toContainText('1 of 6')
  await next.click()
  await expect(box).toContainText('Where to look first')
  await expect(heading(page)).toHaveText('Check A1 first')
  await next.click()
  await expect(box).toContainText('It spotted something better')
  await box.getByRole('button', { name: 'Turn the part' }).click()
  await expect(box).toContainText('Same part, smaller piece')
  // What the tour says has to match what the app worked out.
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(page.getByTestId('utilization')).toHaveText('72%')
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await expect(box).toContainText('uses 72% of it')
  await next.click()
  await expect(box).toContainText('misses by only 1 mm')
  await expect(page.getByText('1 mm too narrow after margin, even with the part turned.')).toBeVisible()
  await next.click()
  await expect(box).toContainText('measure before you cut')
  await box.getByRole('button', { name: 'Try it myself' }).click()
  await expect(box).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Mark as used' })).toBeEnabled()
})

test('the tour closes with Escape, and starts from a fresh sample every time', async ({ page }) => {
  await page.goto('/#sample')
  await page.getByTestId('turn-offer').getByRole('button').click()
  await expect(heading(page)).toHaveText('Check B2 first')
  await page.getByRole('button', { name: 'Guided tour' }).click()
  await expect(page.locator(popover)).toContainText('The part you need')
  await expect(heading(page)).toHaveText('Check A1 first')
  await page.keyboard.press('Escape')
  await expect(page.locator(popover)).toHaveCount(0)
})

test('leaving the page ends the tour', async ({ page }) => {
  await page.goto('/#sample')
  await page.getByRole('button', { name: 'Guided tour' }).click()
  await expect(page.locator(popover)).toBeVisible()
  await page.evaluate(() => (window.location.hash = 'inventory'))
  await expect(page.locator(popover)).toHaveCount(0)
  await expect(page.locator('#view-title')).toHaveText('Inventory')
})

test('the tour fits on a phone', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Take the 30-second tour' }).click()
  for (let step = 1; step <= 6; step++) {
    const box = page.locator(popover)
    await expect(box).toContainText(`${step} of 6`)
    const at = (await box.boundingBox())!
    expect(at.x).toBeGreaterThanOrEqual(0)
    expect(at.x + at.width).toBeLessThanOrEqual(360)
    expect(at.y).toBeGreaterThanOrEqual(0)
    expect(at.y + at.height).toBeLessThanOrEqual(640)
    if (step < 6) await box.locator('.driver-popover-next-btn').click()
  }
  await page.close()
})

test('the rolling number shows what the text says, and is not read twice', async ({ page }) => {
  await page.goto('/#sample')
  const cell = page.locator('.figure')
  await expect(page.getByTestId('utilization')).toHaveText('38.4%')
  await expect(cell.locator('[aria-hidden="true"]')).toHaveCount(1)
})

test('the front page sits on the blueprint, and the working pages do not', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.blueprint')).toBeVisible()
  await page.getByRole('button', { name: 'Try sample project' }).click()
  await expect(heading(page)).toHaveText('Check A1 first')
  await expect(page.locator('.blueprint')).toHaveCount(0)
})
