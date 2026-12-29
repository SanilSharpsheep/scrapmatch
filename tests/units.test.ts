import { describe, expect, it } from 'vitest'
import { nextDisplayId } from '../src/domain/materials'
import { validateRequest } from '../src/domain/request'
import type { Reuse } from '../src/domain/types'
import { formatM2, formatMm, formatPercent, formatUsd, parseMm, parsePrice } from '../src/domain/units'
import { estimateValueCents, totalReuse } from '../src/domain/value'
import { SAMPLE_REQUEST } from '../src/data/sample'
import { request } from './helpers'

const mm = (text: string, allowZero = false) => {
  const r = parseMm(text, { allowZero })
  return r.ok ? r.value : r.error
}

describe('reading millimeters', () => {
  it.each([
    ['3.175', 3175], ['3.2', 3200], ['180', 180_000], ['  80 ', 80_000],
    ['.5', 500], ['12.', 12_000], ['007', 7000], ['0.001', 1], ['10000', 10_000_000], ['10000.000', 10_000_000],
  ])('reads %j as %i µm', (text, um) => expect(mm(text)).toBe(um))

  it.each([
    ['', /Enter a number/], ['   ', /Enter a number/], ['0', /above 0/], ['0.000', /above 0/], ['-5', /not negative/],
    ['3.1755', /3 decimal/], ['1e3', /digits only/], ['Infinity', /digits only/], ['NaN', /digits only/],
    ['3,175', /point for decimals/], ['1/8', /decimal instead of a fraction/], ['180mm', /digits only/], ['.', /digits only/],
    ['1.2.3', /digits only/], ['+5', /digits only/], ['10000.001', /10,000/], ['9'.repeat(400), /10,000/],
  ])('refuses %j', (text, message) => expect(mm(text)).toMatch(message))

  it('allows zero only for the margin', () => {
    expect(mm('0', true)).toBe(0)
    expect(mm('', true)).toMatch(/Enter a number/)
    expect(mm('-0', true)).toMatch(/not negative/)
  })

  it('writes the same number back', () => {
    for (const um of [1, 10, 500, 3175, 3200, 80_000, 189_999, 10_000_000]) {
      expect(parseMm(formatMm(um))).toEqual({ ok: true, value: um })
    }
  })
})

describe('prices and values', () => {
  it('treats blank and zero differently', () => {
    expect(parsePrice('')).toEqual({ ok: true, value: undefined })
    expect(parsePrice('  ')).toEqual({ ok: true, value: undefined })
    expect(parsePrice('0')).toEqual({ ok: true, value: 0 })
    expect(estimateValueCents(request({ price: '' }))).toBeUndefined()
    expect(estimateValueCents(request({ price: '0' }))).toBe(0)
  })

  it('checks the price format and the upper limit', () => {
    expect(parsePrice('$300.5')).toEqual({ ok: true, value: 30_050 })
    expect(parsePrice('100000')).toEqual({ ok: true, value: 10_000_000 })
    for (const bad of ['100000.01', '1.005', '-1', '1e2', 'free']) expect(parsePrice(bad).ok).toBe(false)
  })

  it('rounds half a cent up and stays exact at the limits', () => {
    // 100 x 50 mm = 0.005 m². At $1.00 that is exactly half a cent.
    const half = { width: '100', height: '50' }
    expect(estimateValueCents(request({ ...half, price: '1.00' }))).toBe(1)
    expect(estimateValueCents(request({ ...half, price: '0.99' }))).toBe(0)
    expect(estimateValueCents(request({ width: '10000', height: '10000', price: '100000' }))).toBe(1_000_000_000)
  })

  it('adds rounded cents and flags missing prices', () => {
    const entry = (cents?: number) => ({ partAreaUm2: 14_400_000_000, estimatedValueCents: cents }) as Reuse
    expect(totalReuse([])).toEqual({ count: 0, areaUm2: 0, valueCents: undefined, pricedOnly: false })
    expect(totalReuse([entry(432), entry(1)])).toMatchObject({ count: 2, valueCents: 433, pricedOnly: false })
    expect(totalReuse([entry(432), entry()])).toMatchObject({ valueCents: 432, pricedOnly: true })
    expect(totalReuse([entry()])).toMatchObject({ valueCents: undefined, pricedOnly: false })
    expect(formatM2(totalReuse([entry()]).areaUm2)).toBe('0.0144')
    expect(formatUsd(432)).toBe('$4.32')
  })
})

describe('percent labels', () => {
  it('never rounds to a false 100% or 0%', () => {
    expect(formatPercent(0.72)).toBe('72%')
    expect(formatPercent(0.384)).toBe('38.4%')
    expect(formatPercent(1)).toBe('100%')
    expect(formatPercent(0.99999)).toBe('99.9%')
    expect(formatPercent(0.0001)).toBe('less than 0.1%')
  })
})

describe('the whole form', () => {
  it('collects every error at once and trims names', () => {
    const bad = validateRequest({ ...SAMPLE_REQUEST, partName: 'x'.repeat(81), materialKey: 'steel', width: '0', margin: '' })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(['margin', 'materialKey', 'partName', 'width'])
    expect(request({ partName: '  Plate  ' }).partName).toBe('Plate')
  })

  it('does not need a part name', () => {
    expect(request({ partName: '' }).partName).toBe('Unnamed part')
    expect(request({ partName: '   ' }).partName).toBe('Unnamed part')
  })

  it('picks the next unused ID for a material', () => {
    expect(nextDisplayId('aluminum-6061-t6', [])).toBe('AL-001')
    expect(nextDisplayId('aluminum-6061-t6', ['AL-014', 'al-033', 'AC-900', 'Big plate'])).toBe('AL-034')
  })
})
