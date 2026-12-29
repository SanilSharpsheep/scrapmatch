import { describe, expect, it } from 'vitest'
import { availableThicknesses, checkPiece, findMatches } from '../src/domain/match'
import type { PartRequest, Stock } from '../src/domain/types'
import { piece, request } from './helpers'

const ids = (stock: Stock[], req: PartRequest) =>
  findMatches(stock, req).matches.map((m) => m.stock.displayId)

describe('eligibility', () => {
  it('fits exactly with zero margin', () => {
    expect(checkPiece(piece(180, 80), request({ margin: '0' }))).toMatchObject({
      kind: 'match', residualXUm: 0, residualYUm: 0, utilization: 1,
    })
  })

  it('rejects a margin that uses up the whole piece, including exactly', () => {
    expect(checkPiece(piece(250, 150), request({ margin: '75' }))).toMatchObject({ reason: 'margin', usableHeightUm: 0 })
    expect(checkPiece(piece(250, 150), request({ margin: '500' }))).toMatchObject({ reason: 'margin' })
  })

  it('keeps grades of the same metal apart', () => {
    expect(checkPiece(piece(250, 150, { materialKey: 'aluminum-5052-h32' }), request())).toMatchObject({ reason: 'material' })
  })

  it('keeps 3.175 and 3.2 mm apart', () => {
    expect(checkPiece(piece(250, 150, { thicknessUm: 3200 }), request())).toMatchObject({ reason: 'thickness' })
    expect(checkPiece(piece(250, 150, { thicknessUm: 3200 }), request({ thickness: '3.2' })).kind).toBe('match')
  })

  it('skips used pieces before any other check', () => {
    expect(checkPiece(piece(250, 150, { status: 'used', materialKey: 'hdpe' }), request())).toMatchObject({ reason: 'used' })
  })

  it('handles an empty inventory and an inventory with no fits', () => {
    expect(findMatches([], request())).toEqual({ matches: [], rejections: [], unlockedByRotation: 0 })
    expect(findMatches([piece(50, 50)], request({ allowRotation: true })).matches).toEqual([])
  })

  it('handles the largest allowed sizes exactly', () => {
    const req = request({ width: '10000', height: '9999.999', margin: '0' })
    expect(checkPiece(piece(10_000, 10_000), req)).toMatchObject({ kind: 'match', residualXUm: 0, residualYUm: 1 })
  })
})

describe('orientation', () => {
  it('lists a piece once and prefers 0 degrees when both ways fit', () => {
    const { matches } = findMatches([piece(400, 400)], request({ allowRotation: true }))
    expect(matches).toHaveLength(1)
    expect(matches[0].orientation).toBe(0)
  })

  it('never tries to turn a square part', () => {
    const square = { width: '80', height: '80' }
    const miss = checkPiece(piece(89, 300), request({ ...square, allowRotation: true }))
    expect(miss).toMatchObject({ reason: 'size', rotationWouldFit: false })
    expect(miss.kind === 'rejection' && miss.reason === 'size' && miss.closest.orientation).toBe(0)
    expect(checkPiece(piece(90, 300), request({ ...square, allowRotation: true }))).toMatchObject({ orientation: 0 })
  })

  it('reports both directions when the piece is too small both ways', () => {
    const r = checkPiece(piece(100, 60), request())
    if (r.kind !== 'rejection' || r.reason !== 'size') throw new Error('expected size')
    expect([r.closest.shortWidthUm, r.closest.shortHeightUm]).toEqual([90_000, 30_000])
  })
})

describe('ranking', () => {
  it('puts the smallest piece first', () => {
    const big = piece(500, 500, { displayId: 'A-1' })
    const small = piece(190, 90, { displayId: 'Z-9' })
    expect(ids([big, small], request())).toEqual(['Z-9', 'A-1'])
  })

  it('breaks equal areas by orientation, then by ID in number order', () => {
    const turned = piece(100, 200, { displayId: 'AL-1' })
    const ten = piece(200, 100, { displayId: 'AL-10' })
    const two = piece(200, 100, { displayId: 'AL-2' })
    expect(ids([turned, ten, two], request({ allowRotation: true }))).toEqual(['AL-2', 'AL-10', 'AL-1'])
  })

  it('lists the nearest misses first, then other reasons', () => {
    const stock = [
      piece(250, 150, { displayId: 'E', materialKey: 'hdpe' }),
      piece(100, 150, { displayId: 'A' }),
      piece(250, 150, { displayId: 'D', thicknessUm: 3200 }),
      piece(189, 150, { displayId: 'B' }),
    ]
    expect(findMatches(stock, request()).rejections.map((r) => r.stock.displayId)).toEqual(['B', 'A', 'D', 'E'])
  })

  it('ignores price completely', () => {
    const stock = [piece(100, 200), piece(250, 150), piece(190, 90)]
    const prices = ['', '0', '1.5', '99999.99']
    const orders = prices.map((price) => ids(stock, request({ allowRotation: true, price })))
    for (const order of orders) expect(order).toEqual(orders[0])
  })
})

/**
 * Compare the engine with a second, deliberately different way of checking
 * fit, over thousands of made-up cases. A fixed seed keeps it repeatable.
 */
describe('rules that must hold for any input', () => {
  let seed = 20261216
  const random = (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * max)
  }
  const cases = Array.from({ length: 4000 }, () => {
    const w = 1 + random(60)
    return {
      stock: piece(1 + random(60), 1 + random(60)),
      req: request({
        width: String(w),
        height: String(random(5) === 0 ? w : 1 + random(60)),
        margin: String(random(8)),
        allowRotation: random(2) === 1,
      }),
    }
  })

  const oracle = (s: Stock, r: PartRequest) => {
    const options = [[r.widthUm, r.heightUm]]
    if (r.allowRotation) options.push([r.heightUm, r.widthUm])
    return options.some(([w, h]) => w + 2 * r.marginUm <= s.widthUm && h + 2 * r.marginUm <= s.heightUm)
  }

  it('agrees with an independent check', () => {
    let fits = 0
    for (const { stock, req } of cases) {
      const isMatch = checkPiece(stock, req).kind === 'match'
      expect(isMatch).toBe(oracle(stock, req))
      if (isMatch) fits += 1
    }
    expect(fits).toBeGreaterThan(300)
    expect(fits).toBeLessThan(3700)
  })

  it('never creates a fit by increasing the margin', () => {
    for (const { stock, req } of cases) {
      if (checkPiece(stock, { ...req, marginUm: req.marginUm + 1000 }).kind === 'match') {
        expect(checkPiece(stock, req).kind).toBe('match')
      }
    }
  })

  it('never loses a fit by allowing rotation, and predicts unlocks correctly', () => {
    for (const { stock, req } of cases) {
      const off = checkPiece(stock, { ...req, allowRotation: false })
      const on = checkPiece(stock, { ...req, allowRotation: true })
      if (off.kind === 'match') expect(on.kind).toBe('match')
      else if (off.reason === 'size') expect(off.rotationWouldFit).toBe(on.kind === 'match')
    }
  })
})

describe('thicknesses on offer', () => {
  it('lists available pieces of one material by thickness, thinnest first', () => {
    const stock = [
      piece(250, 150, { id: 'a', thicknessUm: 3175 }),
      piece(250, 150, { id: 'b', thicknessUm: 1588 }),
      piece(250, 150, { id: 'c', thicknessUm: 3175 }),
      piece(250, 150, { id: 'd', thicknessUm: 2000, materialKey: 'acrylic' }),
      piece(250, 150, { id: 'e', thicknessUm: 6350, status: 'used' }),
    ]
    const found = availableThicknesses(stock, 'aluminum-6061-t6')
    expect(found.map((t) => [t.thicknessUm, t.count])).toEqual([[1588, 1], [3175, 2]])
  })
})
