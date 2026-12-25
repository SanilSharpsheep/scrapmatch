import { describe, expect, it } from 'vitest'
import { rackLayout } from '../src/lib/rackLayout'
import { piece } from './helpers'

const opts = { maxWidthPx: 400, maxPiecePx: 200 }

describe('rackLayout', () => {
  it('uses one shared scale and never exceeds maxPiecePx', () => {
    const big = piece(400, 200, { bin: 'A1' })
    const small = piece(100, 50, { bin: 'A1' })
    const [shelf] = rackLayout([big, small], opts)
    const b = shelf!.items.find((i) => i.stock === big)!
    const s = shelf!.items.find((i) => i.stock === small)!
    expect(b.w).toBeCloseTo(200)
    expect(b.w / big.widthUm).toBeCloseTo(s.w / small.widthUm)
    expect(b.h / big.heightUm).toBeCloseTo(s.h / small.heightUm)
  })

  it('does not upscale beyond maxPiecePx for tiny stock', () => {
    const [shelf] = rackLayout([piece(10, 5, { bin: 'A1' })], opts)
    expect(shelf!.items[0]!.w).toBeCloseTo(200)
  })

  it('groups by bin in numeric-aware order', () => {
    const shelves = rackLayout(
      [piece(50, 50, { bin: 'B10' }), piece(50, 50, { bin: 'B2' }), piece(50, 50, { bin: 'A1' })],
      opts,
    )
    expect(shelves.map((s) => s.bin)).toEqual(['A1', 'B2', 'B10'])
  })

  it('wraps to a new row when exceeding maxWidthPx', () => {
    const items = [piece(100, 100, { bin: 'A1' }), piece(100, 100, { bin: 'A1' }), piece(100, 100, { bin: 'A1' })]
    const [shelf] = rackLayout([...items, piece(200, 100, { bin: 'Z' })], { maxWidthPx: 250, maxPiecePx: 200 })
    const ys = new Set(shelf!.items.map((i) => i.y))
    expect(ys.size).toBeGreaterThan(1)
    expect(shelf!.items[0]!.x).toBe(0)
    expect(Math.max(...shelf!.items.map((i) => i.x + i.w))).toBeLessThanOrEqual(250)
  })

  it('stands every piece on its shelf, so nothing floats', () => {
    const [shelf] = rackLayout([piece(100, 200, { bin: 'A1' }), piece(100, 50, { bin: 'A1' })], opts)
    expect(shelf!.items.map((i) => i.y + i.h)).toEqual([shelf!.height, shelf!.height])
  })

  it('excludes used pieces', () => {
    const shelves = rackLayout([piece(50, 50, { bin: 'A1', status: 'used' }), piece(50, 50, { bin: 'B1' })], opts)
    expect(shelves.map((s) => s.bin)).toEqual(['B1'])
    expect(rackLayout([piece(50, 50, { status: 'used' })], opts)).toEqual([])
  })

  it('clamps tiny pieces to at least 6px', () => {
    const [shelf] = rackLayout([piece(1000, 1000, { bin: 'A1' }), piece(1, 1, { bin: 'A1' })], opts)
    const tiny = shelf!.items.find((i) => i.stock.widthUm === 1000)!
    expect(tiny.w).toBe(6)
    expect(tiny.h).toBe(6)
  })
})
