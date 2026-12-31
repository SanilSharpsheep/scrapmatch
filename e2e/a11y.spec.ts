/**
 * Automated accessibility scan of the key screens. It finds some problems,
 * not all: a clean run does not prove WCAG 2.2 AA. Check keyboard order,
 * focus, zoom and contrast over pictures by hand as well.
 */
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, heading, openSample, rotation, test } from './helpers'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function scan(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const found = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect.soft(found, state).toEqual([])
}

for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 360, height: 740 }]] as const) {
  test(`axe: key screens, ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Try sample project' })).toBeVisible()
    await scan(page, 'first visit')

    await openSample(page)
    await scan(page, 'sample result')

    await page.getByRole('radio', { name: 'in, inches' }).check()
    await expect(page.getByText('Dimensions in inches.')).toBeVisible()
    await scan(page, 'sample result in inches')
    await page.getByRole('radio', { name: 'mm, millimeters' }).check()

    await rotation(page).check()
    await expect(page.getByTestId('fit-status')).toHaveText('Fits turned 90°')
    await page.getByRole('button', { name: 'Mark as used' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await scan(page, 'confirm dialog')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Not there: AL-014' }).click()
    await expect(page.getByTestId('not-there')).toBeVisible()
    await scan(page, 'a piece that was not there')

    await page.getByRole('link', { name: 'Inventory' }).click()
    await expect(page.getByRole('button', { name: 'Add piece', exact: true })).toBeVisible()
    await scan(page, 'inventory')
    await page.getByRole('button', { name: 'Add piece', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await scan(page, 'add piece dialog')
    await page.keyboard.press('Escape')

    await page.getByRole('link', { name: 'History' }).click()
    await expect(page).toHaveURL(/#history/)
    await scan(page, 'history')
  })

  test(`axe: cutter and clamps, ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openSample(page)
    await page.getByText('Cutter, clamps and zero (optional)').click()
    await page.getByLabel('Cutter size').fill('6.35')
    await page.getByLabel('Clamps sit on').selectOption({ label: 'Left and right' })
    await scan(page, 'cutter and clamps with a mistake')
    await page.getByLabel('Clamps reach in').fill('20')
    await scan(page, 'cutter and clamps')
  })
}

test('keyboard focus moves on when the pressed button goes away', async ({ page }) => {
  await openSample(page)
  await page.getByTestId('turn-offer').getByRole('button').press('Enter')
  await expect(heading(page)).toHaveText('Check B2 first')
  await expect(heading(page)).toBeFocused()
  const replay = page.getByRole('button', { name: 'Play comparison' })
  await replay.press('Enter')
  await expect(replay).toBeFocused()
})
