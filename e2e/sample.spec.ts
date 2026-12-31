import { diagram, expect, heading, openSample, pageOverflow, rotation, test, textVersion } from './helpers'

test('sample journey: rotate, compare, use, undo, reset', async ({ page }) => {
  await openSample(page)
  await expect(page.getByTestId('utilization')).toHaveText('38.4%')
  await expect(page.getByTestId('residual')).toHaveText('60 × 60')
  await expect(page.getByTestId('value')).toHaveText('$4.32')
  await expect(textVersion(page)).toHaveText(
    'AL-021 in A1. The part as entered is 180 × 80 mm and the usable area is 240 × 140 mm inside the margin. It fits.',
  )
  await expect(page.getByTestId('turn-offer')).toContainText('A smaller piece fits if you turn the part.')

  // Turning rotation on first shows the miss, then the fit. No false fit between.
  // This view only holds for about a second, so start looking before the press.
  await Promise.all([
    expect(page.getByTestId('fit-status')).toHaveText("Doesn't fit as entered: 90 mm too narrow after margin"),
    expect(page.getByRole('button', { name: 'Mark as used' })).toBeDisabled(),
    rotation(page).check(),
  ])
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await expect(page.getByTestId('utilization')).toHaveText('72%')
  await expect(page.getByTestId('residual')).toHaveText('10 × 10')
  await expect(page.getByTestId('value')).toHaveText('$4.32')
  await expect(textVersion(page)).toHaveText(
    'AL-014 in B2. The part turned 90° is 80 × 180 mm and the usable area is 90 × 190 mm inside the margin. It fits.',
  )
  await expect(page.getByRole('img', { name: 'Camera mount plate on AL-014' })).toBeVisible()

  // Compare orientations by hand. A preview that doesn't fit cannot be used.
  await page.getByRole('radio', { name: /As entered/ }).check()
  await expect(page.getByTestId('fit-status')).toContainText("Doesn't fit")
  await expect(page.getByRole('button', { name: 'Mark as used' })).toBeDisabled()
  await page.getByRole('radio', { name: /Turned 90°/ }).check()
  await page.getByRole('button', { name: 'Play comparison' }).click()
  await expect(page.getByTestId('fit-status')).toContainText("Doesn't fit")
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')

  // Choosing the second piece redraws it, and changing the part goes back to the best.
  await page.getByRole('radio', { name: /AL-021/ }).check()
  await expect(heading(page)).toHaveText('Option 2: check A1')
  await page.getByLabel(/price/).fill('250')
  await expect(heading(page)).toHaveText('Option 2: check A1')
  await page.getByLabel(/price/).fill('300.00')
  await page.getByRole('form').getByLabel('Width').fill('179')
  await expect(heading(page)).toHaveText('Check B2 first')
  await page.getByRole('form').getByLabel('Width').fill('180')

  // The near miss can be inspected but never confirmed.
  await page.getByRole('button', { name: 'Show AL-033 in the drawing' }).click()
  await expect(heading(page)).toHaveText("AL-033 doesn't fit")
  await expect(page.getByTestId('edge-detail')).toContainText('1 mm over')
  await expect(page.getByRole('button', { name: 'Mark as used' })).toHaveCount(0)
  await page.getByRole('radio', { name: /AL-014/ }).check()

  await page.getByRole('button', { name: 'Mark as used' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mark AL-014 as used?' })
  await expect(dialog).toContainText('The whole piece leaves your available stock.')
  await dialog.getByRole('button', { name: 'Yes, mark as used' }).click()
  await expect(page.getByTestId('notice')).toBeFocused()
  await expect(heading(page)).toHaveText('Check A1 first')
  await expect(page.getByRole('group', { name: '1 piece fits' })).toBeVisible()

  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Sample totals' })).toContainText('0.0144 m²')
  await page.getByRole('button', { name: 'Undo reuse of AL-014' }).click()
  await expect(page.getByText('Nothing reused yet')).toBeVisible()
  await page.getByRole('link', { name: 'Find a piece', exact: true }).first().click()
  await expect(page.getByRole('group', { name: /2 pieces fit/ })).toBeVisible()

  await page.getByRole('button', { name: 'Reset sample' }).click()
  await expect(rotation(page)).not.toBeChecked()
  await expect(heading(page)).toHaveText('Check A1 first')
})

test('sample by keyboard only', async ({ page }) => {
  await page.goto('/')
  const tabTo = async (name: string | RegExp, role: 'button' | 'switch' | 'radio') => {
    const target = page.getByRole(role, { name }).first()
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      if (await target.evaluate((el) => el === document.activeElement)) return
    }
    throw new Error(`Could not reach ${String(name)} with Tab`)
  }
  await tabTo('Try sample project', 'button')
  await page.keyboard.press('Enter')
  await expect(heading(page)).toBeFocused()
  await tabTo('Allow 90° rotation', 'switch')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await tabTo('Mark as used', 'button')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Mark as used' })).toBeFocused()
  await tabTo(/Turned 90°/, 'radio')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('fit-status')).toContainText("Doesn't fit as entered")
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: 'Mark as used' }).focus()
  await page.keyboard.press('Enter')
  await tabTo('Yes, mark as used', 'button')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('notice')).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('notice')).toContainText('AL-014 is available again in B2.')
})

test('reduced motion goes straight to the answer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openSample(page)
  await rotation(page).check()
  expect(await page.getByTestId('fit-status').textContent()).toBe('Fits turned 90°')
  expect(await diagram(page).getAttribute('data-shown')).toBe('90')
})

test('changing the part by 1 mm moves the answer and warns about the tight fit', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await expect(page.getByTestId('tight')).toHaveCount(0)
  await page.getByRole('form').getByLabel('Height').fill('79')
  await expect(heading(page)).toHaveText('Check C4 first')
  await expect(page.getByTestId('utilization')).toHaveText('76.1%')
  await expect(page.getByTestId('tight')).toContainText('0 mm to spare in width')
})

test('the setup sheet prints the selected piece, fully drawn', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', 'yes')
  })
  await openSample(page)
  await page.getByRole('button', { name: 'Print setup sheet' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes')
  await page.emulateMedia({ media: 'print' })
  const slip = page.locator('.pick-slip')
  await expect(slip).toBeVisible()
  await expect(slip).toContainText('Pick AL-021 from A1')
  await expect(slip).toContainText('Sample data. This piece is fictional.')
  expect(await slip.locator('.d-stock').evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  expect(await slip.locator('.d-stock').evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
})

test('a link ending in #sample opens the sample', async ({ page }) => {
  await page.goto('/#sample')
  await expect(heading(page)).toHaveText('Check A1 first')
  await expect(page.getByRole('complementary', { name: 'Sample mode' })).toContainText('Sample data')
})

for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 740]]) {
  test(`no sideways scrolling or clipped labels at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openSample(page)
    await expect(heading(page)).toBeInViewport()
    if (width === 1440) {
      // Safari rounds sizes a little differently, by less than a tenth of a pixel.
      await expect(diagram(page)).toBeInViewport({ ratio: 0.999 })
      await expect(page.getByRole('button', { name: 'Find matches' })).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole('button', { name: 'Play comparison' })).toBeInViewport({ ratio: 1 })
    }
    const check = async () => {
      // The list slides in for a moment, and WebKit counts that as page width.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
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
    await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
    await check()
    // Awkward shapes: very long, very thin, long decimals, long unbroken name.
    const form = page.getByRole('form')
    await form.getByLabel('Part name').fill('Electronicsmountingbracketwithaverylongunbrokenname')
    await form.getByLabel('Width').fill('9999.999')
    await form.getByLabel('Height').fill('1.125')
    await page.getByRole('button', { name: 'Show AL-014 in the drawing' }).click()
    await check()
    await form.getByLabel('Width').fill('1')
    await form.getByLabel('Height').fill('1')
    await form.getByLabel('Edge margin').fill('0')
    await check()
    for (const name of ['Inventory', 'History']) {
      await page.getByRole('link', { name, exact: true }).click()
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
    }
    await page.getByRole('button', { name: 'Add piece', exact: true }).click()
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
  })
}

test('the rack lights up the pieces that fit and selects a piece for the drawing', async ({ page }) => {
  await openSample(page)
  const rack = page.getByRole('region', { name: 'Your rack with the pieces that fit lit up' })
  await expect(rack.getByRole('button', { name: /AL-021 in A1.*fits.*38\.4% used.*best/ })).toBeVisible()
  await expect(rack.getByRole('button', { name: /AL-014 in B2.*does not fit/ })).toBeVisible()
  // Choosing a piece that does not fit shows why, in the same drawing.
  await rack.getByRole('button', { name: /AL-014 in B2/ }).click()
  await expect(heading(page)).toHaveText("AL-014 doesn't fit")
})

test('the inventory can be shown as a rack drawn to scale', async ({ page }) => {
  await openSample(page)
  await page.getByRole('link', { name: 'Inventory', exact: true }).click()
  await page.locator('label', { hasText: 'Rack' }).click()
  const rack = page.getByRole('region', { name: 'Rack' })
  await expect(rack.getByRole('button')).toHaveCount(5)
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
})

test('the first page rack is a picture, and its heading touches the top of the page', async ({ page }) => {
  // Without WebGL the first page shows the flat rack. With it, a 3D one (tested below).
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof original
  })
  await page.goto('/')
  await expect(page.locator('.intro-rack .rack-piece')).toHaveCount(5)
  await expect(page.locator('.intro-rack button:not([disabled])')).toHaveCount(0)
  expect(await page.locator('.top').evaluate((bar) => bar.getBoundingClientRect().top)).toBe(0)
})

test('on a phone the form comes before the pictures, and the tab order matches', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y
  const [buttons, form, rack, example] = [await top('.intro .button-row'), await top('.request'), await top('.intro-rack'), await top('.example')]
  expect(buttons).toBeLessThan(form)
  expect(form).toBeLessThan(rack)
  expect(rack).toBeLessThan(example)
  expect(form).toBeLessThan(844)
  await page.getByRole('button', { name: 'Add my first piece' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Part name')).toBeFocused() // still the first stop after the buttons
})

test('the bin tag only shows on an answer that names a bin', async ({ page }) => {
  const tag = heading(page).locator('.bin-tag')
  await openSample(page)
  await expect(tag).toHaveText('A1')
  await page.getByRole('region', { name: /^Your rack/ }).getByRole('button', { name: /AL-014 in B2/ }).click()
  await expect(heading(page)).toHaveText("AL-014 doesn't fit")
  await expect(tag).toHaveCount(0)
})

test('the drawing shows first, and the 3D preview opens only when asked', async ({ page }) => {
  await openSample(page)
  await expect(page.locator('.stage-overlay')).toHaveCount(0)
  await page.getByRole('button', { name: 'Watch it in 3D' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Show drawing' })).toBeFocused()
  await expect(page.locator('.stage-overlay canvas')).toBeVisible()
  await expect(page.getByText('3D preview, nothing is cut.')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('.stage-overlay')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Watch it in 3D' })).toBeFocused()
})

test('the first page acts out the engine answer in 3D, in the chosen unit', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.intro-rack canvas')).toBeVisible()
  const verdict = page.locator('.stage-verdict')
  await expect(verdict).toContainText('AL-014 in B2: 180 × 80 mm part turned 90°, uses 72%', { timeout: 15_000 })
  await page.getByRole('radio', { name: 'in, inches' }).check({ force: true })
  await expect(verdict).toContainText(/in part turned 90°/)
  await expect(verdict).not.toContainText('mm')
})

test('the near-miss hint under the answer follows the chosen unit', async ({ page }) => {
  await openSample(page)
  await rotation(page).check()
  await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
  await expect(page.locator('.nudge-near')).toContainText('1 mm too narrow')
  await page.getByRole('radio', { name: 'in, inches' }).check({ force: true })
  await expect(page.locator('.nudge-near')).toContainText(' in too narrow')
  await expect(page.locator('.nudge-near')).not.toContainText('mm')
})

test('the drawing gives back the room when its row gets shorter again', async ({ page }) => {
  await openSample(page)
  const height = () => page.locator('.drawing-frame').evaluate((frame) => Math.round(frame.getBoundingClientRect().height))
  const drawn = () => diagram(page).evaluate((drawing) => Math.round(drawing.getBoundingClientRect().height))
  await expect.poll(async () => (await height()) - (await drawn())).toBe(0)
  const first = await height()
  const row = page.locator('.title-block')
  await row.evaluate((side) => (side as HTMLElement).style.setProperty('min-height', '900px'))
  await expect.poll(drawn).toBeGreaterThan(first + 100)
  await row.evaluate((side) => (side as HTMLElement).style.removeProperty('min-height'))
  await expect.poll(height).toBe(first)
  await expect.poll(drawn).toBe(first)
})
