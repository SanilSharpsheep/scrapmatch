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

test('the word that swings in never covers the buttons in the top bar', async ({ page }) => {
  for (const width of [1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    for (const who of [null, '{"name":"Alex","team":"Test team"}']) {
      await page.goto('/')
      await page.evaluate((who) => (who ? localStorage.setItem('scrapmatch.profile', who) : localStorage.clear()), who)
      await page.reload()
      await page.locator('h1 em').waitFor()
      // Every moment of the swing, not just the ones a test happens to catch.
      const covered = await page.evaluate(() => {
        const swing = document.querySelector('h1 em')!.getAnimations()[0]
        swing.pause()
        const found: string[] = []
        for (let t = 0; t <= 1150; t += 50) {
          swing.currentTime = t
          for (const el of document.querySelectorAll('.top button, .top .unit-switch label, .top a')) {
            const b = el.getBoundingClientRect()
            const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
            if (!hit || !el.contains(hit)) found.push(`${el.textContent} at ${t} ms`)
          }
        }
        return found
      })
      expect(covered, `${width} px wide, ${who ? 'signed in' : 'signed out'}`).toEqual([])
    }
  }
})

test('the tour speaks in the unit on screen', async ({ page }) => {
  await page.goto('/#sample')
  await page.getByRole('radio', { name: 'in, inches' }).check({ force: true })
  await page.getByRole('button', { name: 'Guided tour' }).click()
  await expect(page.locator(popover)).toContainText('a 7.087 × 3.15 in plate from 1/8 in aluminum')
  await expect(page.locator(popover)).not.toContainText('mm')
})

test('a tour that is still loading does not open on another page', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  await page.route(/driver/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/#sample')
  await page.getByRole('button', { name: 'Guided tour' }).click()
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await expect(page.locator('#view-title')).toHaveText('Inventory')
  release()
  await page.waitForTimeout(2500)
  await expect(page.locator(popover)).toHaveCount(0)
})

test.describe('when part of the app cannot be downloaded', () => {
  test.use({ allow: /Failed to (load|fetch)|dynamically imported|module script|preload|error occurred|Safety/i })

  test('the tour says so', async ({ page }) => {
    await page.route(/driver/, (route) => route.abort())
    await page.goto('/#sample')
    await page.getByRole('button', { name: 'Guided tour' }).click()
    await expect(page.getByTestId('notice')).toContainText('The tour could not load')
  })

  test('the page stays up without the 3D view', async ({ page }) => {
    await page.route(/Stage3D/, (route) => route.abort())
    await page.goto('/')
    await expect(page.getByText('The 3D view could not load')).toBeVisible()
    await page.getByRole('button', { name: 'Try sample project' }).click()
    await page.getByRole('button', { name: 'Watch it in 3D' }).click()
    await expect(page.getByText('The 3D view could not load')).toBeVisible()
    await page.getByRole('button', { name: 'Show drawing' }).click()
    await expect(heading(page)).toHaveText('Check A1 first')
    await page.getByRole('link', { name: 'Inventory', exact: true }).click()
    await page.getByText('3D', { exact: true }).click()
    await expect(page.getByText('The 3D view could not load')).toBeVisible()
    await page.getByText('List', { exact: true }).click()
    await expect(page.getByRole('button', { name: 'Edit AL-014' })).toBeVisible()
  })
})
