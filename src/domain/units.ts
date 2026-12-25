/**
 * Turning typed text into exact whole numbers, and back into text.
 *
 * Why not parseFloat? Computers store most decimals approximately
 * (0.1 + 0.2 is not exactly 0.3). We split the text at the decimal point and
 * pad the fraction to three digits instead: "3.175" -> "3" and "175" -> 3175 µm.
 */

export const MAX_LENGTH_MM = 10_000
export const MAX_LENGTH_UM = MAX_LENGTH_MM * 1000
/** Upper bound for a price: $100,000.00 per square meter. Catches typing slips. */
export const MAX_PRICE_CENTS = 10_000_000

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error })

/** Shared reader for "12", "12.5", ".5" and "12." with a limit on decimals. */
function parseDecimal(text: string, decimals: number): Parsed<number> {
  const t = text.trim()
  if (/^-/.test(t)) return fail('Use a number that is not negative.')
  if (/^\d*,\d+$/.test(t)) return fail('Use a point for decimals, like 3.175.')
  if (/^\d+\s*\/\s*\d+$/.test(t)) return fail('Type a decimal instead of a fraction, like 3.175.')
  const found = /^(\d*)(?:\.(\d*))?$/.exec(t)
  if (!found || (!found[1] && !found[2])) return fail('Use digits only, like 180 or 3.175.')
  const whole = found[1] || '0'
  const fraction = found[2] ?? ''
  if (fraction.length > decimals) return fail(`Use at most ${decimals} decimal places.`)
  // Anything this long is far past every limit, so stop before precision is lost.
  if (whole.replace(/^0+/, '').length > 9) return { ok: true, value: Number.MAX_SAFE_INTEGER }
  return { ok: true, value: Number(whole + fraction.padEnd(decimals, '0')) }
}

/** Parse millimeters into whole micrometers. */
export function parseMm(text: string, options: { allowZero?: boolean } = {}): Parsed<number> {
  if (text.trim() === '') return fail('Enter a number in millimeters.')
  const parsed = parseDecimal(text, 3)
  if (!parsed.ok) return parsed
  if (parsed.value === 0 && !options.allowZero) return fail('Enter a number above 0.')
  if (parsed.value > MAX_LENGTH_UM) return fail('Enter 10,000 mm or less.')
  return parsed
}

export const MAX_QUANTITY = 200

/** Parse a count of parts: a whole number, nothing else. */
export function parseQuantity(text: string): Parsed<number> {
  const t = text.trim()
  if (!/^\d{1,9}$/.test(t) || Number(t) < 1 || Number(t) > MAX_QUANTITY) {
    return fail(`Enter a whole number from 1 to ${MAX_QUANTITY}.`)
  }
  return { ok: true, value: Number(t) }
}

/** Parse US dollars into whole cents. Blank means "no price", which is not the same as 0. */
export function parsePrice(text: string): Parsed<number | undefined> {
  if (text.trim() === '') return { ok: true, value: undefined }
  const parsed = parseDecimal(text.trim().replace(/^\$\s*/, ''), 2)
  if (!parsed.ok) return parsed
  if (parsed.value > MAX_PRICE_CENTS) return fail('Enter $100,000 per m² or less.')
  return parsed
}

/** 3175 -> "3.175", 180000 -> "180". Exact, never rounded. */
export function formatMm(exactUm: number): string {
  // Half of an odd micrometer has nothing useful to show, so drop it.
  const um = Math.floor(exactUm)
  const whole = Math.floor(um / 1000)
  const fraction = String(um % 1000).padStart(3, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : String(whole)
}

export const formatSize = (widthUm: number, heightUm: number): string =>
  `${formatMm(widthUm)} × ${formatMm(heightUm)}`

/** At most one decimal, and never a rounded 100% or 0% that is not really true. */
export function formatPercent(ratio: number): string {
  const rounded = Math.round(ratio * 1000) / 10
  if (rounded >= 100 && ratio < 1) return '99.9%'
  if (rounded <= 0 && ratio > 0) return 'less than 0.1%'
  return `${rounded}%`
}

export const formatUsd = (cents: number): string =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** Areas are kept in µm². 1 mm² is a million of them, 1 m² is a million million. */
export const formatMm2 = (um2: number): string =>
  (um2 / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 })

export const formatM2 = (um2: number): string =>
  (um2 / 1e12).toLocaleString('en-US', { maximumFractionDigits: 4 })
