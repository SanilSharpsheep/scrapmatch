import { expect, test as base, type Page } from '@playwright/test'

/** Runs in the page: a fictional profile, unless one is there already. */
export const setProfile = () => {
  if (!localStorage.getItem('scrapmatch.profile')) localStorage.setItem('scrapmatch.profile', '{"name":"Alex","team":"Test team"}')
}

/** Every journey fails if the page logs an error, throws, or calls another site. */
export const test = base.extend<{ watch: void; signedIn: boolean; allow: RegExp | null }>({
  /** Most journeys start past the login page. The login journeys turn this off. */
  signedIn: [true, { option: true }],
  /** Messages a journey causes on purpose, such as a file that will not load. */
  allow: [null, { option: true }],
  context: async ({ context, signedIn }, provide) => {
    if (signedIn) await context.addInitScript(setProfile)
    await provide(context)
  },
  watch: [
    async ({ page, baseURL, allow }, use) => {
      const problems: string[] = []
      page.on('console', (m) => {
        // Software WebGL in a headless browser notes its own speed when the trace takes a
        // screenshot of the 3D rack. That one driver message is not from the app.
        if (m.text().includes('GL Driver Message (OpenGL, Performance,')) return
        if (m.type() === 'error' || m.type() === 'warning') problems.push(`console: ${m.text()}`)
      })
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
      page.on('request', (r) => {
        const url = r.url()
        if (!url.startsWith(baseURL!) && !/^(blob|data|ws):/.test(url)) problems.push(`outside request: ${url}`)
      })
      await use()
      expect(problems.filter((p) => !allow?.test(p))).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export const heading = (page: Page) => page.locator('#result-title')
export const rotation = (page: Page) => page.locator('#part-rotation')
/** The drawing on screen. The hidden print slip has its own copy. */
export const diagram = (page: Page) => page.locator('.sheet').getByTestId('fit-diagram')
export const textVersion = (page: Page) => page.getByTestId('diagram-text')

export async function openSample(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Try sample project' }).click()
  await expect(heading(page)).toHaveText('Check A1 first')
}

export interface PieceFields {
  material?: string
  id?: string
  thickness?: string
  width?: string
  height?: string
  location?: string
}

export async function fillPiece(page: Page, f: PieceFields) {
  const dialog = page.getByRole('dialog')
  if (f.material) await dialog.getByLabel('Material').selectOption({ label: f.material })
  if (f.id) await dialog.getByLabel('Piece ID').fill(f.id)
  if (f.thickness !== undefined) await dialog.getByLabel('Thickness').fill(f.thickness)
  if (f.width !== undefined) await dialog.getByLabel('Clear width').fill(f.width)
  if (f.height !== undefined) await dialog.getByLabel('Clear height').fill(f.height)
  if (f.location !== undefined) await dialog.getByLabel('Location').fill(f.location)
}

export const PLATE: PieceFields = {
  material: 'Aluminum 6061-T6',
  thickness: '3.175',
  width: '100',
  height: '200',
  location: 'Rack B / Bin 2',
}

export async function addPiece(page: Page, fields: PieceFields = PLATE) {
  await page.getByRole('button', { name: 'Add piece', exact: true }).click()
  await fillPiece(page, fields)
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Focus moves to the message. Typing before that would go nowhere.
  await expect(page.getByTestId('notice')).toBeFocused()
}

export async function fillPart(page: Page, f: Partial<Record<'name' | 'material' | 'thickness' | 'width' | 'height' | 'margin' | 'price', string>>) {
  const form = page.getByRole('form', { name: 'Part to match' })
  if (f.name !== undefined) await form.getByLabel('Part name').fill(f.name)
  if (f.material) await form.getByLabel('Material', { exact: true }).selectOption({ label: f.material })
  if (f.thickness !== undefined) await form.getByLabel('Thickness').fill(f.thickness)
  if (f.width !== undefined) await form.getByLabel('Width').fill(f.width)
  if (f.height !== undefined) await form.getByLabel('Height').fill(f.height)
  if (f.margin !== undefined) await form.getByLabel('Edge margin').fill(f.margin)
  if (f.price !== undefined) await form.getByLabel(/price/).fill(f.price)
}

export const PART = { name: 'Sensor plate', material: 'Aluminum 6061-T6', thickness: '3.175', width: '180', height: '80', margin: '5' }

export const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
