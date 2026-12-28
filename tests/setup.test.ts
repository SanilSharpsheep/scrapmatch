import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { layoutDrawing } from '../src/domain/layout'
import { checkPiece } from '../src/domain/match'
import { formatPosition, partPositions, readZero, setupChecks, type Zero } from '../src/domain/setup'
import type { Match, PartRequest, Stock } from '../src/domain/types'
import { piece, request } from './helpers'

const fit = (stock: Stock, req: PartRequest): Match => {
  const m = checkPiece(stock, req)
  if (m.kind !== 'match') throw new Error('expected a match')
  return m
}
const xy = (m: Match, req: PartRequest, zero: Zero) => partPositions(m, req, zero).map((p) => [p.xUm / 1000, p.yUm / 1000])

describe('positions from the zero corner', () => {
  it('puts the sample part where a person would measure it', () => {
    // 250 x 150 piece, 180 x 80 part in the middle: 35 on each side, 35 above and below.
    const req = request()
    const m = fit(sampleInventory().find((s) => s.displayId === 'AL-021')!, req)
    expect(xy(m, req, 'bottom-left')).toEqual([[35, 35]])
    expect(xy(m, req, 'bottom-right')).toEqual([[-215, 35]])
    expect(xy(m, req, 'top-left')).toEqual([[35, -115]])
    expect(xy(m, req, 'top-right')).toEqual([[-215, -115]])
  })

  it('numbers parts across, then down, like the drawing', () => {
    // 200 x 100 with a 6.35 cutter leaves 187.3 across. Two parts take 126.35, three would take 192.7.
    const req = request({ width: '60', height: '40', margin: '0', gap: '0', quantity: '3', cutter: '6.35' })
    const m = fit(piece(200, 100), req)
    expect([m.placement.columns, m.placement.rows]).toEqual([2, 2])
    // Left: (200 - 126.35) / 2 = 36.825. Top row bottom edge: 100 - 6.825 - 40 = 53.175. Second row: 46.35 lower.
    expect(xy(m, req, 'bottom-left')).toEqual([[36.825, 53.175], [103.175, 53.175], [36.825, 6.825]])
  })

  it('uses the turned size when the part is turned', () => {
    const req = request({ allowRotation: true })
    const m = fit(sampleInventory().find((s) => s.displayId === 'AL-014')!, req)
    expect(m.orientation).toBe(90)
    expect(xy(m, req, 'bottom-left')).toEqual([[10, 10]])
  })

  it('agrees with the drawing, and from every corner describes the same places', async () => {
    const mm = fc.integer({ min: 1, max: 300 })
    let fitted = 0
    await fc.assert(
      fc.property(
        fc.record({ w: mm, h: mm, pw: fc.integer({ min: 1, max: 90 }), ph: fc.integer({ min: 1, max: 90 }), gap: fc.integer({ min: 0, max: 9 }), cutter: fc.integer({ min: 0, max: 9 }), clamp: fc.integer({ min: 0, max: 30 }), sides: fc.constantFrom('', 'left-right', 'top-bottom', 'all'), n: fc.integer({ min: 1, max: 20 }), turn: fc.boolean() }),
        (j) => {
          const stock = piece(j.w, j.h)
          const req = request({ width: String(j.pw), height: String(j.ph), margin: '2', gap: String(j.gap), cutter: String(j.cutter), clamp: String(j.clamp), clampSides: j.sides, quantity: String(j.n), allowRotation: j.turn })
          const m = checkPiece(stock, req)
          if (m.kind !== 'match') return
          fitted += 1
          const d = layoutDrawing(stock, req, { width: 800, height: 600 }, { shown: m.orientation, comparing: false })
          const { cells } = d.parts[m.orientation]!
          const from = (zero: Zero) => partPositions(m, req, zero)
          const base = from('bottom-left')
          expect(base).toHaveLength(cells.length)
          cells.forEach((c, i) => {
            expect(base[i].xUm / 1000).toBeCloseTo((c.x - d.stock.x) / d.scale, 2)
            expect(base[i].yUm / 1000).toBeCloseTo((d.stock.y + d.stock.h - c.y - c.h) / d.scale, 2)
            expect(Number.isInteger(base[i].xUm) && Number.isInteger(base[i].yUm)).toBe(true)
            expect(from('top-right')[i]).toEqual({ n: i + 1, xUm: base[i].xUm - stock.widthUm, yUm: base[i].yUm - stock.heightUm })
            expect(from('bottom-right')[i].xUm).toBe(base[i].xUm - stock.widthUm)
            expect(from('top-left')[i].yUm).toBe(base[i].yUm - stock.heightUm)
          })
        },
      ),
      { numRuns: 1500, seed: 20261228 },
    )
    expect(fitted).toBeGreaterThan(200)
  })

  it('writes numbers a machine can take', () => {
    expect(formatPosition(35_000, 'mm')).toBe('35.000')
    expect(formatPosition(-115_500, 'mm')).toBe('-115.500')
    expect(formatPosition(6350, 'in')).toBe('0.2500')
    expect(formatPosition(-1587, 'in')).toBe('-0.0625')
    expect(formatPosition(0, 'mm')).toBe('0.000')
  })

  it('falls back to the usual corner', () => {
    for (const odd of ['', undefined, 'middle', 'bottom-left']) expect(readZero(odd)).toBe('bottom-left')
    expect(readZero('top-right')).toBe('top-right')
  })

  it('checks only mention sizes the person gave', () => {
    expect(setupChecks(request(), 'bottom-left', 'mm').join()).not.toMatch(/\d/)
    const full = setupChecks(request({ cutter: '6.35', clampSides: 'top-bottom', clamp: '20' }), 'top-left', 'in').join('\n')
    expect(full).toContain('Cutter measured: 1/4 in wide')
    expect(full).toContain('Clamps on the top and bottom edges, reaching in no more than 0.787 in')
    expect(full).toContain('zeroed on the top left corner of the clear area')
  })
})
