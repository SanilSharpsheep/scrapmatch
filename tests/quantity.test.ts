import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { explainMatch, explainRejection, explainTight } from '../src/domain/explain'
import { layoutDrawing } from '../src/domain/layout'
import { areaOf, checkPiece, findMatches, isNearMiss, isTight, place, roomAcrossPieces } from '../src/domain/match'
import { parseQuantity } from '../src/domain/units'
import { estimateValueCents } from '../src/domain/value'
import { piece, request } from './helpers'

describe('several identical parts', () => {
  it('counts a grid with gaps, worked out by hand', () => {
    // 200 wide with 5 margins leaves 190. 60 + 3 + 60 + 3 + 60 = 186 fits, a fourth does not.
    // 100 high leaves 90. 40 + 3 + 40 = 83 fits, a third does not.
    const req = request({ width: '60', height: '40', quantity: '6', gap: '3' })
    const m = checkPiece(piece(200, 100), req)
    if (m.kind !== 'match') throw new Error('expected a match')
    expect([m.placement.columns, m.placement.rows, m.placement.capacity]).toEqual([3, 2, 6])
    expect([m.residualXUm, m.residualYUm]).toEqual([4000, 7000])
    expect(m.utilization).toBeCloseTo((6 * 60 * 40) / 20_000, 12)
    expect(estimateValueCents(req)).toBe(432) // 6 x 2,400 = 14,400 mm², the same as the sample part
    expect(checkPiece(piece(200, 100), { ...req, quantity: 7 })).toMatchObject({ reason: 'quantity', closest: { capacity: 6 } })
  })

  it('treats a gap that only just fits, and one micrometer more', () => {
    const at = (gap: string) => checkPiece(piece(123, 40), request({ width: '60', height: '40', margin: '0', quantity: '2', gap }))
    expect(at('3').kind).toBe('match')
    expect(at('3.001')).toMatchObject({ reason: 'quantity', closest: { capacity: 1 } })
  })

  it('ignores the gap for one part and leaves the sample untouched', () => {
    expect(request({ gap: 'nonsense' }).gapUm).toBe(0)
    const { matches } = findMatches(sampleInventory(), request({ allowRotation: true, quantity: '1' }))
    expect(matches.map((m) => [m.stock.displayId, m.residualXUm])).toEqual([['AL-014', 10_000], ['AL-021', 60_000]])
  })

  it('says how far the pieces go together when no single piece is enough', () => {
    const req = request({ allowRotation: true, quantity: '4' })
    const result = findMatches(sampleInventory(), req)
    expect(result.matches).toEqual([])
    expect(roomAcrossPieces(result)).toBe(2)
    const r = result.rejections[0]
    expect(explainRejection(r, req)).toMatch(/^Room for 1 of 4/)
  })

  it('reports when turning would make room for all of them', () => {
    // 80 wide usable: 60 x 40 goes 1 across and 4 down. Turned it goes 2 across and 3 down.
    const req = request({ width: '60', height: '40', margin: '0', quantity: '5', gap: '0' })
    const stock = piece(80, 180)
    expect(checkPiece(stock, req)).toMatchObject({ reason: 'quantity', rotationWouldFit: true, closest: { capacity: 4 } })
    expect(checkPiece(stock, { ...req, allowRotation: true })).toMatchObject({ kind: 'match', orientation: 90, placement: { capacity: 6 } })
  })

  it('explains itself', () => {
    const req = request({ width: '60', height: '40', quantity: '4', gap: '3' })
    const [m] = findMatches([piece(200, 100, { displayId: 'AL-9' })], req).matches
    expect(explainMatch(m, req)).toBe('Keep the parts as entered. All 4 fit on AL-9 at 60 × 40 mm each. There is room for 6 in a simple grid.')
  })

  it('accepts only sensible counts', () => {
    expect(parseQuantity(' 12 ')).toEqual({ ok: true, value: 12 })
    for (const bad of ['', '0', '-1', '1.5', '201', '1e2', 'two']) expect(parseQuantity(bad).ok).toBe(false)
  })

  it('agrees with placing parts one at a time, and never overlaps or crosses the margin', () => {
    let seed = 77
    const random = (max: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return Math.floor((seed / 2 ** 32) * max)
    }
    let matched = 0
    for (let i = 0; i < 1500; i++) {
      const stock = piece(20 + random(200), 20 + random(200))
      const req = request({
        width: String(5 + random(40)), height: String(5 + random(40)), margin: String(random(6)),
        quantity: String(1 + random(12)), gap: String(random(5)), allowRotation: random(2) === 1,
      })
      const p = place(stock, req, 0)
      const count = (space: number, part: number) => {
        let [n, used] = [0, part]
        while (used <= space) { n += 1; used += req.gapUm + part }
        return n
      }
      const across = count(stock.widthUm - 2 * req.marginUm, req.widthUm)
      const down = count(stock.heightUm - 2 * req.marginUm, req.heightUm)
      expect(p.capacity).toBe(across * down)

      const result = checkPiece(stock, req)
      if (result.kind === 'match') {
        matched += 1
        expect(result.residualXUm).toBeGreaterThanOrEqual(0)
        expect(result.residualYUm).toBeGreaterThanOrEqual(0)
        expect(checkPiece(stock, { ...req, allowRotation: true }).kind).toBe('match')
        if (req.quantity > 1) expect(checkPiece(stock, { ...req, quantity: req.quantity - 1 }).kind).toBe('match')
        const d = layoutDrawing(stock, req, { width: 700, height: 440 }, { shown: result.orientation, comparing: false })
        const { cells } = d.parts[result.orientation]!
        expect(cells).toHaveLength(req.quantity)
        const gapPx = (req.gapUm / 1000) * d.scale - 1e-6
        cells.forEach((a, m) => {
          expect(a.x).toBeGreaterThanOrEqual(d.usable.x - 1e-6)
          expect(a.y + a.h).toBeLessThanOrEqual(d.usable.y + d.usable.h + 1e-6)
          for (const b of cells.slice(m + 1)) {
            expect(a.x + a.w + gapPx <= b.x || b.x + b.w + gapPx <= a.x || a.y + a.h + gapPx <= b.y || b.y + b.h + gapPx <= a.y).toBe(true)
          }
        })
      }
    }
    expect(matched).toBeGreaterThan(300)
  })
})

describe('questions a judge might ask', () => {
  it('1 mm changes the answer: 180 x 79 moves to the piece that just missed', () => {
    const [best] = findMatches(sampleInventory(), request({ allowRotation: true, height: '79' })).matches
    expect([best.stock.displayId, best.stock.bin, best.orientation]).toEqual(['AL-033', 'C4', 90])
    expect(best.utilization).toBeCloseTo(0.7608, 4)
    expect(isTight(best)).toBe(true)
    expect(explainTight(best)).toBe('Tight fit, with 0 mm to spare in width. Measure the piece again before you cut.')
  })

  it('warns about near misses only', () => {
    const { rejections } = findMatches(sampleInventory(), request({ allowRotation: true }))
    expect(rejections.filter(isNearMiss).map((r) => r.stock.displayId)).toEqual(['AL-033'])
  })

  it('known limit: smallest first does not think about tomorrow', () => {
    const long = piece(100, 200, { displayId: 'LONG' })
    const square = piece(150, 150, { displayId: 'SQUARE' })
    const today = findMatches([long, square], request({ width: '80', height: '80' })).matches
    expect(today.map((m) => m.stock.displayId)).toEqual(['LONG', 'SQUARE'])
    expect(areaOf(long)).toBeLessThan(areaOf(square))
    // Only the long piece can do this later job, so a person may pick option 2 today.
    const tomorrow = findMatches([long, square], request({ width: '90', height: '190', allowRotation: true })).matches
    expect(tomorrow.map((m) => m.stock.displayId)).toEqual(['LONG'])
  })
})
