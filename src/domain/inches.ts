import { formatM2, formatMm, MAX_LENGTH_UM, MAX_PRICE_CENTS, parseDecimal, parseMm, parsePrice, withoutDollar, type Parsed } from './units.ts'

/**
 * Inches, typed and shown. Everything is still stored in whole micrometers.
 *
 * One inch is exactly 25,400 µm, but 1/16 inch is 1587.5 µm, so some inch sizes
 * land between two whole numbers. They are rounded once, when they are typed:
 *
 *   piece width and height     up
 *   part, edge margin and gap  down
 *   thickness                  to the nearest
 *
 * That way a part that fits exactly on paper is never refused because of the
 * rounding. Each number moves by less than 1 µm, far less than a ruler can show.
 * The matching rules themselves have no tolerance.
 */

export type Unit = 'mm' | 'in'
export type Rounding = 'up' | 'down' | 'nearest'

export const UM_PER_INCH = 25_400
/** The finest fraction shown. */
const SIXTY_FOURTH_UM = UM_PER_INCH / 64
/** Rounding can leave a sum a few micrometers off a neat fraction. This close still counts as the fraction. */
const SNAP_UM = 5
const MAX_DECIMALS = 5

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

/** top / bottom inches in whole micrometers, using whole-number math all the way. */
function toUm(top: number, bottom: number, rounding: Rounding): number {
  const scaled = top * UM_PER_INCH
  const rest = scaled % bottom
  const down = (scaled - rest) / bottom
  if (rest === 0 || rounding === 'down') return down
  return rounding === 'up' || rest * 2 >= bottom ? down + 1 : down
}

/** Reads 3.5, 3 1/2, 3-1/2, 1/2, ½ and 3½, with or without an inch mark. */
function parseInches(text: string, rounding: Rounding, allowZero: boolean): Parsed<number> {
  const t = text
    .replace(/[¼-¾⅐-⅞]/g, (c) => ` ${c.normalize('NFKC')}`)
    .replaceAll('⁄', '/')
    .replace(/(?:["”″]|''|in\.?|inch(?:es)?)\s*$/i, '')
    .trim()
  if (t === '') return fail('Enter a number in inches.')
  if (/^-/.test(t)) return fail('Use a number that is not negative.')
  if (/^\d*,\d+$/.test(t)) return fail('Use a point for decimals, like 3.5.')

  let whole: string
  let top: number
  let bottom: number
  const fraction = /^(?:(\d+)(?:\s+|\s*[-–]\s*))?(\d{1,4})\s*\/\s*(\d{1,4})$/.exec(t)
  if (fraction) {
    whole = fraction[1] ?? '0'
    ;[top, bottom] = [Number(fraction[2]), Number(fraction[3])]
    if (bottom < 2 || bottom > 64) return fail('Use a fraction with 2 to 64 on the bottom, like 3/16.')
    // "31/2" is probably 3 1/2 with the space missing. Reading it as 15.5 would be a bad surprise.
    if (top >= bottom) return fail('Put a space before the fraction, like 3 1/2.')
  } else {
    const decimal = /^(\d*)(?:\.(\d*))?$/.exec(t)
    if (!decimal || (!decimal[1] && !decimal[2])) return fail('Use a number like 3.5 or 3 1/2.')
    const digits = decimal[2] ?? ''
    if (digits.length > MAX_DECIMALS) return fail(`Use at most ${MAX_DECIMALS} decimal places.`)
    whole = decimal[1] || '0'
    top = Number(digits || '0')
    bottom = 10 ** digits.length
  }
  // Long numbers are far past the limit, so stop before precision is lost.
  const tooBig = fail('Enter 393.7 in or less.')
  if (whole.replace(/^0+/, '').length > 4) return tooBig
  const um = toUm(Number(whole) * bottom + top, bottom, rounding)
  if (um === 0 && !allowZero) return fail('Enter a number above 0.')
  return um > MAX_LENGTH_UM ? tooBig : { ok: true, value: um }
}

/** Read a typed length in either unit. Millimeters are already exact, so they never round. */
export function parseLength(
  text: string,
  unit: Unit,
  rounding: Rounding,
  { allowZero = false }: { allowZero?: boolean } = {},
): Parsed<number> {
  return unit === 'mm' ? parseMm(text, { allowZero }) : parseInches(text, rounding, allowZero)
}

/** 224 -> "3 1/2". Counts in 64ths of an inch. */
function fractionText(sixtyFourths: number): string {
  const whole = Math.floor(sixtyFourths / 64)
  let [top, bottom] = [sixtyFourths % 64, 64]
  if (top === 0) return String(whole)
  while (top % 2 === 0) [top, bottom] = [top / 2, bottom / 2]
  return whole ? `${whole} ${top}/${bottom}` : `${top}/${bottom}`
}

/** For reading: a fraction when it is one, otherwise a decimal. No unit in the text. */
export function formatLength(um: number, unit: Unit): string {
  if (unit === 'mm') return formatMm(um)
  const near = Math.round(um / SIXTY_FOURTH_UM)
  if (Math.abs(um - near * SIXTY_FOURTH_UM) <= SNAP_UM) return fractionText(near)
  const inches = um / UM_PER_INCH
  return String(Number(inches.toFixed(inches < 0.001 ? 4 : 3)))
}

export const formatSize = (widthUm: number, heightUm: number, unit: Unit = 'mm'): string =>
  `${formatLength(widthUm, unit)} × ${formatLength(heightUm, unit)}`

/** How far something misses. A real miss is never shown as 0. */
export const formatShortfall = (um: number, unit: Unit): string =>
  unit === 'in' && um < UM_PER_INCH / 1000 ? 'less than 0.001' : formatLength(um, unit)

/**
 * A sheet thickness, with its unit. Thickness has to match exactly, so in inches the
 * millimeters are added unless the text is a fraction that means exactly this size.
 * Without them, sheets saved as 4.76 and 4.763 mm would both just say "3/16 in".
 */
export function formatThickness(um: number, unit: Unit): string {
  const text = formatLength(um, unit)
  if (unit === 'mm') return `${text} mm`
  const typed = parseInches(text, 'nearest', false)
  const exact = !text.includes('.') && typed.ok && typed.value === um
  return exact ? `${text} in` : `${text} in (${formatMm(um)} mm)`
}

/** Two thicknesses being told apart. If they would look the same in inches, both get the exact millimeters. */
export function formatDifferent(aUm: number, bUm: number, unit: Unit): [string, string] {
  const [a, b] = [aUm, bUm].map((um) => formatLength(um, unit))
  return unit === 'in' && a === b && aUm !== bUm
    ? [`${a} in (${formatMm(aUm)} mm)`, `${b} in (${formatMm(bUm)} mm)`]
    : [formatThickness(aUm, unit), formatThickness(bUm, unit)]
}

/**
 * For a form box: text that reads back as exactly the same number of
 * micrometers, so opening and saving a piece can never change its size.
 */
export function lengthText(um: number, unit: Unit, rounding: Rounding): string {
  if (unit === 'mm') return formatMm(um)
  const same = (text: string) => {
    const back = parseInches(text, rounding, true)
    return back.ok && back.value === um
  }
  const fraction = fractionText(Math.round(um / SIXTY_FOURTH_UM))
  if (same(fraction)) return fraction
  // Five decimals are finer than a micrometer, so one of these always works.
  for (let places = 0; places <= MAX_DECIMALS; places++) {
    const below = Math.floor((um * 10 ** places) / UM_PER_INCH)
    for (const n of [below, below + 1]) {
      const text = (n / 10 ** places).toFixed(places)
      if (same(text)) return text
    }
  }
  return fraction
}

/** Rewrite typed text in the other unit. Blank or unreadable text is left as it was. */
export function convertText(text: string, from: Unit, to: Unit, rounding: Rounding): string {
  const parsed = parseLength(text, from, rounding, { allowZero: true })
  return parsed.ok ? lengthText(parsed.value, to, rounding) : text
}

/** A photo estimate is only good to a few millimeters, so inches go to a ruler mark. */
export function formatEstimate(mm: number, unit: Unit, rounding: Rounding): string {
  const step = unit === 'mm' ? 1 : UM_PER_INCH / 1000 / 32
  const steps = { up: Math.ceil, down: Math.floor, nearest: Math.round }[rounding](mm / step)
  return unit === 'mm' ? String(steps) : fractionText(steps * 2)
}

const area = (value: number, digits: number): string => value.toLocaleString('en-US', { maximumFractionDigits: digits })

/** One part, in mm² or square inches. */
export const formatSmallArea = (um2: number, unit: Unit): string =>
  unit === 'mm' ? `${area(um2 / 1e6, 1)} mm²` : `${area(um2 / UM_PER_INCH ** 2, 2)} in²`

/** A whole rack, in m² or square feet. */
export const formatLargeArea = (um2: number, unit: Unit): string =>
  unit === 'mm' ? `${formatM2(um2)} m²` : `${area(um2 / (12 * UM_PER_INCH) ** 2, 2)} ft²`

/**
 * Prices are saved per square meter, in whole cents. In inches people type them
 * per square foot, which is exactly 0.09290304 m². Four decimals of a dollar per
 * square foot are finer than a cent per square meter, so switching is exact.
 */
const FT2_PER_M2_TOP = 1_000_000
const FT2_PER_M2_BOTTOM = 9_290_304
const PRICE_DECIMALS = 4

/** From hundredths of a cent per ft² to whole cents per m², half a cent up. */
const toCentsPerM2 = (perFt2: number): number =>
  Math.floor((2 * perFt2 * FT2_PER_M2_TOP + FT2_PER_M2_BOTTOM) / (2 * FT2_PER_M2_BOTTOM))

/** Read a typed price. The answer is always whole cents per square meter, or undefined when blank. */
export function parsePriceIn(text: string, unit: Unit): Parsed<number | undefined> {
  if (unit === 'mm' || text.trim() === '') return parsePrice(text)
  const parsed = parseDecimal(withoutDollar(text), PRICE_DECIMALS)
  if (!parsed.ok) return parsed
  // The same limit as $100,000 per m².
  if (parsed.value > (MAX_PRICE_CENTS * FT2_PER_M2_BOTTOM) / FT2_PER_M2_TOP) return fail('Enter $9,290.30 per ft² or less.')
  return { ok: true, value: toCentsPerM2(parsed.value) }
}

/** Text that reads back as exactly the same price. */
export function priceText(centsPerM2: number, unit: Unit): string {
  if (unit === 'mm') return (centsPerM2 / 100).toFixed(2)
  const perFt2 = (centsPerM2 * FT2_PER_M2_BOTTOM) / FT2_PER_M2_TOP
  let text = ''
  for (let places = 2; places <= PRICE_DECIMALS; places++) {
    const step = 10 ** (PRICE_DECIMALS - places)
    const rounded = Math.round(perFt2 / step) * step
    text = (rounded / 10 ** PRICE_DECIMALS).toFixed(places)
    if (toCentsPerM2(rounded) === centsPerM2) break
  }
  return text
}

/** Rewrite a typed price for the other unit. Blank or unreadable text is left as it was. */
export function convertPrice(text: string, from: Unit, to: Unit): string {
  const parsed = parsePriceIn(text, from)
  return parsed.ok && parsed.value !== undefined ? priceText(parsed.value, to) : text
}
