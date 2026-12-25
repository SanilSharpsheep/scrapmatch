import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { explainMatch, explainRejection } from '../src/domain/explain'
import { checkPiece, findMatches } from '../src/domain/match'
import { formatPercent } from '../src/domain/units'
import { estimateValueCents } from '../src/domain/value'
import { piece, request } from './helpers'

const ids = (list: { stock: { displayId: string } }[]) => list.map((x) => x.stock.displayId)
const rejected = (result: ReturnType<typeof findMatches>, id: string) => {
  const found = result.rejections.find((r) => r.stock.displayId === id)
  if (!found) throw new Error(`${id} was not rejected`)
  return found
}

describe('sample fixture, rotation off', () => {
  const req = request()
  const result = findMatches(sampleInventory(), req)

  it('gives exactly AL-021 at 0 degrees', () => {
    expect(ids(result.matches)).toEqual(['AL-021'])
    const [best] = result.matches
    expect(best.orientation).toBe(0)
    expect([best.placement.usableWidthUm, best.placement.usableHeightUm]).toEqual([240_000, 140_000])
    expect([best.residualXUm, best.residualYUm]).toEqual([60_000, 60_000])
    expect(best.utilization).toBeCloseTo(0.384, 12)
    expect(formatPercent(best.utilization)).toBe('38.4%')
  })

  it('reports that rotation would unlock one piece without using it', () => {
    expect(result.unlockedByRotation).toBe(1)
    const r = rejected(result, 'AL-014')
    expect(r).toMatchObject({ reason: 'size', rotationWouldFit: true })
    expect(r.reason === 'size' && r.closest.orientation).toBe(0)
    expect(r.reason === 'size' && r.closest.shortWidthUm).toBe(90_000)
  })

  it('names the first failed check for the other pieces', () => {
    expect(rejected(result, 'AL-042')).toMatchObject({ reason: 'thickness', needsUm: 3175, hasUm: 3200 })
    expect(rejected(result, 'AC-005')).toMatchObject({ reason: 'material', has: 'acrylic' })
    expect(rejected(result, 'AL-033')).toMatchObject({ reason: 'size', rotationWouldFit: false })
  })
})

describe('sample fixture, rotation on', () => {
  const req = request({ allowRotation: true })
  const result = findMatches(sampleInventory(), req)

  it('puts AL-014 at 90 degrees ahead of AL-021', () => {
    expect(ids(result.matches)).toEqual(['AL-014', 'AL-021'])
    const [best, second] = result.matches
    expect(best.stock.bin).toBe('B2')
    expect(best.orientation).toBe(90)
    expect([best.placement.usableWidthUm, best.placement.usableHeightUm]).toEqual([90_000, 190_000])
    expect([best.placement.partWidthUm, best.placement.partHeightUm]).toEqual([80_000, 180_000])
    expect([best.residualXUm, best.residualYUm]).toEqual([10_000, 10_000])
    expect(best.utilization).toBeCloseTo(0.72, 12)
    expect(formatPercent(best.utilization)).toBe('72%')
    expect(second.orientation).toBe(0)
  })

  it('still misses AL-033 by exactly 1 mm when turned', () => {
    const r = rejected(result, 'AL-033')
    if (r.reason !== 'size') throw new Error('expected a size rejection')
    expect(r.closest.orientation).toBe(90)
    expect([r.closest.shortWidthUm, r.closest.shortHeightUm]).toEqual([1000, 0])
    expect(explainRejection(r, req)).toBe(
      '1 mm too narrow after margin, even with the part turned. The part needs 80 × 180 mm and this has 79 × 200 mm.',
    )
  })

  it('explains the winner in plain words', () => {
    expect(explainMatch(result.matches[0], req)).toBe(
      'Turn the part 90°. It needs 80 × 180 mm. AL-014 has 90 × 190 mm inside the margin.',
    )
  })

  it('values the part footprint at $4.32 no matter which piece is used', () => {
    expect(estimateValueCents(req)).toBe(432)
    expect(estimateValueCents(request())).toBe(432)
  })
})

describe('the fixture is computed, not stored', () => {
  it('follows a changed dimension', () => {
    // 181 mm long needs 181 of the 190 available, so AL-014 still fits with 9 left.
    const longer = findMatches(sampleInventory(), request({ allowRotation: true, width: '181' }))
    expect(ids(longer.matches)).toEqual(['AL-014', 'AL-021'])
    expect(longer.matches[0].residualYUm).toBe(9000)
    expect(longer.matches[0].utilization).toBeCloseTo((181 * 80) / 20_000, 12)

    // 190.001 mm is one micrometer past the limit, so only the big piece is left.
    const past = findMatches(sampleInventory(), request({ allowRotation: true, width: '190.001' }))
    expect(ids(past.matches)).toEqual(['AL-021'])

    // 79 mm wide lets the near miss in. 89 x 210 is smaller than 100 x 200, so it wins.
    const thinner = findMatches(sampleInventory(), request({ allowRotation: true, height: '79' }))
    expect(ids(thinner.matches)).toEqual(['AL-033', 'AL-014', 'AL-021'])
  })

  it('takes a fresh 190 x 90 piece as an exact fit, and rejects 189.999', () => {
    const exact = checkPiece(piece(190, 90), request())
    expect(exact).toMatchObject({ kind: 'match', orientation: 0, residualXUm: 0, residualYUm: 0 })

    const tooSmall = checkPiece(piece(189.999, 90), request())
    expect(tooSmall).toMatchObject({ kind: 'rejection', reason: 'size', rotationWouldFit: false })
    if (tooSmall.kind === 'rejection' && tooSmall.reason === 'size') {
      expect(tooSmall.closest.shortWidthUm).toBe(1)
    }
  })
})
