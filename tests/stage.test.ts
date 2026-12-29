import { describe, expect, it } from 'vitest'
import { findMatches } from '../src/domain/match'
import { validateRequest } from '../src/domain/request'
import { CUT_SECONDS, cutRects, cutTimeline, stageLayout, tracePath } from '../src/domain/stage'
import { SAMPLE_REQUEST, sampleInventory } from '../src/data/sample'

const sample = (over = {}) => {
  const parsed = validateRequest({ ...SAMPLE_REQUEST, ...over })
  if (!parsed.ok) throw new Error('bad sample')
  return { request: parsed.value, result: findMatches(sampleInventory(), parsed.value) }
}

describe('stageLayout', () => {
  it('places every available piece once, to one scale, without overlaps', () => {
    const stock = sampleInventory()
    const { pieces } = stageLayout(stock)
    expect(pieces.map((p) => p.stock.displayId).sort()).toEqual(stock.map((s) => s.displayId).sort())
    for (const p of pieces) expect(p.w / p.h).toBeCloseTo(p.stock.widthUm / p.stock.heightUm)
    for (const a of pieces)
      for (const b of pieces)
        if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2).toBe(true)
  })
  it('leaves used pieces off the shelves', () => {
    const stock = sampleInventory()
    stock[0] = { ...stock[0], status: 'used' }
    expect(stageLayout(stock).pieces).toHaveLength(stock.length - 1)
  })
  it('keeps the wanted piece when a very large inventory is trimmed', () => {
    const [one] = sampleInventory()
    const many = Array.from({ length: 80 }, (_, i) => ({ ...one, id: `p${i}`, displayId: `AL-${i}` }))
    const { pieces, hidden } = stageLayout(many, { keep: ['p79'] })
    expect(pieces.some((p) => p.stock.id === 'p79')).toBe(true)
    expect(pieces.length + hidden).toBe(80)
  })
  it('handles an empty rack', () => expect(stageLayout([]).pieces).toEqual([]))
})

describe('cutRects', () => {
  it('centers the turned sample plate inside AL-014', () => {
    const { request, result } = sample({ allowRotation: true })
    expect(cutRects(result.matches[0], request)).toEqual([{ x: -40000, y: -90000, w: 80000, h: 180000 }])
  })
  it('gives one outline per part, all inside the margin', () => {
    const { request, result } = sample({ quantity: '2', width: '80', height: '40' })
    const match = result.matches[0]
    const rects = cutRects(match, request)
    expect(rects).toHaveLength(2)
    for (const r of rects) {
      expect(Math.abs(r.x) <= match.stock.widthUm / 2 - request.marginUm).toBe(true)
      expect(r.x + r.w).toBeLessThanOrEqual(match.stock.widthUm / 2 - request.marginUm)
      expect(r.y + r.h).toBeLessThanOrEqual(match.stock.heightUm / 2 - request.marginUm)
    }
  })
})

describe('tracePath', () => {
  const rect = { x: 0, y: 0, w: 2, h: 1 }
  it('draws nothing at the start and the whole outline at the end', () => {
    expect(tracePath([rect], 0).segments).toEqual([])
    expect(tracePath([rect], 1).segments).toHaveLength(4)
  })
  it('puts the laser head where the drawn line stops', () => {
    expect(tracePath([rect], 0.5).head).toEqual([2, 1])
  })
})

describe('cutTimeline', () => {
  it('runs present, turn, trace, then lift, and ends complete', () => {
    expect(cutTimeline(0)).toEqual({ present: 0, turn: 0, trace: 0, lift: 0 })
    expect(cutTimeline(1.8).turn).toBe(1)
    expect(cutTimeline(1.8).trace).toBe(0)
    expect(cutTimeline(2.5).present).toBe(1)
    expect(cutTimeline(CUT_SECONDS)).toEqual({ present: 1, turn: 1, trace: 1, lift: 1 })
  })
})
