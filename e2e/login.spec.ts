import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { addPiece, expect, heading, pageOverflow, test } from './helpers'

test.use({ signedIn: false, contextOptions: { reducedMotion: 'reduce' } })

const card = (page: Page) => page.locator('.login-card')

async function setUp(page: Page, pin = '') {
  await page.getByLabel('Your name', { exact: true }).fill('Alex')
  await page.getByLabel('Team').fill('Test team')
  if (pin) await page.getByLabel('PIN (optional)').fill(pin)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('button', { name: /your profile/ })).toBeVisible()
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: /your profile/ }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(card(page)).toBeVisible()
  await expect(page.locator('#login-title')).toBeFocused()
}

test('first visit asks who you are, then keeps you signed in', async ({ page }) => {
  await page.goto('/#inventory')
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByText('Enter your name.')).toBeVisible()
  await expect(page.getByLabel('Your name', { exact: true })).toBeFocused()
  await setUp(page)
  await expect(page.locator('#view-title')).toHaveText('Inventory')
  await page.reload()
  await expect(page.locator('#view-title')).toHaveText('Inventory')
})

test('the sample needs no profile', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try sample project' }).click()
  await expect(heading(page)).toHaveText('Check A1 first')
  await page.getByRole('button', { name: 'Back to my inventory' }).click()
  await expect(card(page)).toBeVisible()

  await page.goto('about:blank')
  await page.goto('/#sample')
  await expect(heading(page)).toHaveText('Check A1 first')
})

test('a PIN is asked for after signing out, and forgetting it keeps the pieces', async ({ page }) => {
  await page.goto('/')
  await setUp(page, '4821')
  await addPiece(page)
  await signOut(page)
  await page.reload()
  await page.getByLabel('PIN', { exact: true }).fill('0000')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('That PIN does not match.')).toBeVisible()
  await page.getByLabel('PIN', { exact: true }).fill('4821')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('button', { name: /your profile/ })).toBeVisible()

  await signOut(page)
  await page.getByRole('button', { name: 'Not you, or forgot the PIN?' }).click()
  await page.getByRole('button', { name: 'Remove this profile' }).click()
  // Focus moves to the new form's heading. Typing before that would go nowhere.
  await expect(page.locator('#login-title')).toBeFocused()
  // The button that was pressed is gone, so focus lands on the new heading.
  await expect(page.locator('#login-title')).toBeFocused()
  await expect(page.getByText('1 piece is already saved in this browser.')).toBeVisible()
  await setUp(page)
  await page.getByRole('link', { name: 'Inventory' }).click()
  await expect(page.getByText('AL-001').first()).toBeVisible()
})

test('a PIN is asked for again in a new tab, and signing out reaches other tabs', async ({ page, context }) => {
  await page.goto('/')
  await setUp(page, '4821')
  const tab = await context.newPage()
  await tab.goto('/')
  await tab.getByLabel('PIN', { exact: true }).fill('4821')
  await tab.getByRole('button', { name: 'Sign in' }).click()
  await signOut(tab)
  await expect(card(page)).toBeVisible()
})

test('a scanned label can be read signed out; keeping it asks who you are', async ({ page }) => {
  await page.goto('/#piece?id=AL-001&m=aluminum-6061-t6&t=3.175&w=100&h=200&b=Shelf%202')
  await page.getByRole('button', { name: 'Add to this device' }).click()
  await setUp(page)
  await page.getByRole('button', { name: 'Add to this device' }).click()
  await expect(page.getByTestId('notice')).toContainText('AL-001 added')
})

for (const [width, height] of [[320, 640], [360, 740], [390, 844], [768, 1024], [1440, 900]] as const) {
  test(`login and header fit, and pass axe, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(card(page)).toBeVisible()
    const scan = async (state: string) => {
      expect.soft(await pageOverflow(page), state).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
      expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), state).toEqual([])
    }
    await scan('new profile')
    await setUp(page, '4821')
    await scan('signed in')
    await page.getByRole('button', { name: /your profile/ }).click()
    await scan('profile dialog')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await scan('returning')
  })
}

test('on a phone the sample button is on the first screen, above the form', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const sample = page.getByRole('button', { name: 'Try sample project' })
  const start = page.getByRole('button', { name: 'Start', exact: true })
  const box = (await sample.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(844)
  expect(box.y).toBeLessThan((await start.boundingBox())!.y)
})

test('the hazard edge never covers the unit switch or Add piece', async ({ page }) => {
  await page.goto('/')
  await setUp(page)
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 900 })
    const edge = await page.locator('.top').evaluate((el) => el.getBoundingClientRect().bottom - 4)
    for (const target of [page.locator('.unit-switch'), page.getByRole('button', { name: 'Add piece', exact: true })]) {
      const box = (await target.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(edge)
    }
    const add = (await page.getByRole('button', { name: 'Add piece', exact: true }).boundingBox())!
    expect(add.height).toBeLessThan(52)
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0)
  }
})

test('"Not you?" moves focus to the warning, and "Keep it" moves it back', async ({ page }) => {
  await page.goto('/')
  await setUp(page)
  await signOut(page)
  const other = page.getByRole('button', { name: 'Not you?' })
  await other.click()
  await expect(page.locator('#login-replace')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Remove this profile' })).toBeFocused()
  await page.getByRole('button', { name: 'Keep it' }).click()
  await expect(other).toBeFocused()
})

test('the Tab key reaches the sample first on a phone and last on a computer', async ({ page }) => {
  await page.goto('/')
  const sample = page.getByRole('button', { name: 'Try sample project' })
  const name = page.getByLabel('Your name', { exact: true })
  await page.getByRole('button', { name: 'Start', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(sample).toBeFocused()

  await name.fill('Alex')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.login-sample.first')).toBeVisible()
  await sample.focus()
  await page.keyboard.press('Tab')
  await expect(name).toBeFocused()
  // Turning a tablet moves the button. What is typed stays.
  await expect(name).toHaveValue('Alex')
})

test('a long name does not make the page wider', async ({ page }) => {
  await page.goto('/')
  await setUp(page)
  await page.getByRole('button', { name: /your profile/ }).click()
  await page.getByRole('dialog').getByLabel('Your name').fill('Bartholomew-Alexander Featherstonehaugh')
  await page.getByRole('dialog').getByRole('button', { name: /^Save/ }).click()
  await expect(page.getByRole('button', { name: /^Bartholomew-Alexander Featherstonehaugh.*your profile$/ })).toBeVisible()
  for (const width of [1440, 1101, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await pageOverflow(page), `at ${width} px`).toBeLessThanOrEqual(0)
  }
})

test('removing a profile clears the half-typed part, here and in other tabs, but keeps the pieces', async ({ page, context }) => {
  await page.goto('/')
  await setUp(page)
  await addPiece(page)
  const part = (p: Page) => p.getByRole('form', { name: 'Part to match' }).getByLabel('Part name')
  await part(page).fill('Secret part')
  // The form is saved shortly after typing stops, and the new tab starts from what was saved.
  await page.waitForTimeout(1500)
  const tab = await context.newPage()
  await tab.goto('/')
  await expect(part(tab)).toHaveValue('Secret part')

  await signOut(page)
  // Signing out alone keeps it for the same person.
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(part(page)).toHaveValue('Secret part')
  await signOut(page)
  await page.getByRole('button', { name: 'Not you?' }).click()
  await page.getByRole('button', { name: 'Remove this profile' }).click()
  // Focus moves to the new form's heading. Typing before that would go nowhere.
  await expect(page.locator('#login-title')).toBeFocused()
  await setUp(page)
  await expect(part(page)).toHaveValue('')
  await expect(part(tab)).toHaveValue('')
  await page.reload()
  await expect(part(page)).toHaveValue('')
  await page.getByRole('link', { name: 'Inventory' }).click()
  await expect(page.getByText('AL-001').first()).toBeVisible()
})

test.describe('touch screens', () => {
  test.use({ hasTouch: true })
  test('the whole header fits at every phone and tablet width', async ({ page }) => {
    await page.goto('/')
    await setUp(page)
    for (const width of [360, 375, 390, 451, 600, 744, 767, 768, 776, 800, 819, 820, 834, 1024]) {
      await page.setViewportSize({ width, height: 900 })
      const who = (await page.getByRole('button', { name: /your profile/ }).boundingBox())!
      expect(who.x + who.width, `at ${width} px`).toBeLessThanOrEqual(width - 12)
      // One row on a tablet, two on anything narrower.
      const tall = (await page.locator('.top').boundingBox())!.height
      expect(tall, `at ${width} px`).toBeLessThanOrEqual(width >= 768 ? 72 : 116)
      expect(await pageOverflow(page), `at ${width} px`).toBeLessThanOrEqual(0)
    }
  })
})
