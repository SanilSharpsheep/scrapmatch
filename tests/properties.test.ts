/**
 * Rules that must hold for any input, tried on generated cases (fast-check).
 * When one fails, the report prints { seed, path } and the smallest failing
 * case. To replay it, pass them as the second argument of fc.assert:
 *   await fc.assert(prop, { seed: 123, path: '0:1:2', endOnFailure: true })
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { MemoryStore, type StoreData } from '../src/data/store'
import { readList } from '../src/data/transfer'
import { layoutDrawing } from '../src/domain/layout'
import { lengthText, parseLength, type Rounding } from '../src/domain/inches'
import { areaOf, checkPiece } from '../src/domain/match'
import type { StockInput } from '../src/domain/types'
import { formatMm, MAX_LENGTH_UM, parseMm } from '../src/domain/units'
import { piece, request } from './helpers'

const read = (store: MemoryStore): StoreData => {
  const state = store.getState()
  if (state.status !== 'ready') throw new Error('not ready')
  return state.data
}

const size = fc.integer({ min: 1, max: 400 })
const job = fc.record({
  stockW: size, stockH: size, partW: size, partH: size,
  margin: fc.integer({ min: 0, max: 20 }),
  gap: fc.integer({ min: 0, max: 20 }),
  quantity: fc.integer({ min: 1, max: 30 }),
  allowRotation: fc.boolean(),
  cutter: fc.integer({ min: 0, max: 13 }),
  clamp: fc.integer({ min: 0, max: 40 }),
  clampSides: fc.constantFrom('', 'left-right', 'top-bottom', 'all'),
})
type Job = typeof job extends fc.Arbitrary<infer T> ? T : never

const build = (j: Job) => ({
  stock: piece(j.stockW, j.stockH),
  req: request({
    width: String(j.partW), height: String(j.partH), margin: String(j.margin),
    gap: String(j.gap), quantity: String(j.quantity), allowRotation: j.allowRotation,
    cutter: String(j.cutter), clamp: String(j.clamp), clampSides: j.clampSides,
  }),
})

describe('regression: 70 × 50 part typed as 50 × 70 on a 100 × 60 sheet', () => {
  const typed = { width: '50', height: '70', margin: '0' }
  it('fits only when turning is allowed', () => {
    const sheet = piece(100, 60)
    expect(checkPiece(sheet, request({ ...typed, allowRotation: true }))).toMatchObject({
      kind: 'match', orientation: 90, residualXUm: 30_000, residualYUm: 10_000,
    })
    expect(checkPiece(sheet, request({ ...typed, allowRotation: false }))).toMatchObject({
      kind: 'rejection', reason: 'size', rotationWouldFit: true,
    })
  })
})

describe('placements', () => {
  it('every drawn part of a reported fit is inside the margin and apart from the others', async () => {
    let fitted = 0
    await fc.assert(
      fc.property(job, (j) => {
        const { stock, req } = build(j)
        const match = checkPiece(stock, req)
        if (match.kind !== 'match') return
        fitted += 1
        const drawing = layoutDrawing(stock, req, { width: 800, height: 600 }, { shown: match.orientation, comparing: false })
        const cells = drawing.parts[match.orientation]!.cells
        const { usable, scale } = drawing
        const gap = (req.gapUm / 1000) * scale
        const slack = 1e-6 // screen pixels, for floating point only
        expect(cells).toHaveLength(req.quantity)
        // The path of the cutter around every part stays on the piece and off the clamps.
        // Worked out here from what was typed, not from the engine's own numbers.
        const clampX = j.clampSides === 'left-right' || j.clampSides === 'all' ? j.clamp : 0
        const clampY = j.clampSides === 'top-bottom' || j.clampSides === 'all' ? j.clamp : 0
        for (const c of cells) {
          expect((c.x - drawing.stock.x) / scale - j.cutter).toBeGreaterThanOrEqual(clampX - 1e-6)
          expect((c.y - drawing.stock.y) / scale - j.cutter).toBeGreaterThanOrEqual(clampY - 1e-6)
          expect((c.x + c.w - drawing.stock.x) / scale + j.cutter).toBeLessThanOrEqual(j.stockW - clampX + 1e-6)
          expect((c.y + c.h - drawing.stock.y) / scale + j.cutter).toBeLessThanOrEqual(j.stockH - clampY + 1e-6)
        }
        if (cells.length > 1) expect(req.gapUm).toBeGreaterThanOrEqual(j.cutter * 1000)
        for (const [i, a] of cells.entries()) {
          expect(a.x).toBeGreaterThanOrEqual(usable.x - slack)
          expect(a.y).toBeGreaterThanOrEqual(usable.y - slack)
          expect(a.x + a.w).toBeLessThanOrEqual(usable.x + usable.w + slack)
          expect(a.y + a.h).toBeLessThanOrEqual(usable.y + usable.h + slack)
          for (const b of cells.slice(i + 1)) {
            const apartX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w))
            const apartY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h))
            expect(Math.max(apartX, apartY)).toBeGreaterThanOrEqual(gap - slack)
          }
        }
      }),
      { numRuns: 2000, seed: 20261227 },
    )
    expect(fitted).toBeGreaterThan(100) // the generator really does produce fits
  })
})

describe('typed sizes', () => {
  it('reads back exactly what it writes, for every allowed size', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: MAX_LENGTH_UM }), (um) => {
        expect(parseMm(formatMm(um))).toEqual({ ok: true, value: um })
      }),
    )
  })

  it.each(['', ' ', 'NaN', 'Infinity', '-Infinity', '-1', '1e3', '0x10', '0', '10000.001', '9'.repeat(400)])(
    'refuses %j',
    (text) => {
      expect(parseMm(text).ok).toBe(false)
    },
  )
})

describe('inches and thickness', () => {
  it('an inch box reads back the exact size it was filled with', async () => {
    const rounding = fc.constantFrom<Rounding>('up', 'down', 'nearest')
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 9_999_980 }), rounding, (um, way) => {
        expect(parseLength(lengthText(um, 'in', way), 'in', way)).toEqual({ ok: true, value: um })
      }),
      { numRuns: 1000 },
    )
  })

  it('a piece of another thickness is never a fit, however close', async () => {
    const off = fc.integer({ min: -50, max: 50 }).filter((d) => d !== 0)
    await fc.assert(
      fc.property(off, fc.boolean(), (difference, allowRotation) => {
        const stock = piece(500, 500, { thicknessUm: 3175 + difference })
        const req = request({ width: '10', height: '10', margin: '0', allowRotation })
        expect(checkPiece(stock, req)).toMatchObject({ kind: 'rejection', reason: 'thickness' })
      }),
    )
  })
})

const inventory = fc.uniqueArray(
  fc.record({ n: fc.integer({ min: 1, max: 40 }), w: size, h: size }),
  { selector: (p) => p.n, minLength: 1, maxLength: 12 },
)
type Row = { n: number; w: number; h: number }
const input = ({ n, w, h }: Row): StockInput => ({
  displayId: `AL-${n}`, materialKey: 'aluminum-6061-t6', thicknessUm: 3175,
  widthUm: w * 1000, heightUm: h * 1000, bin: 'A1',
})

describe('importing the same thing twice', () => {
  it('a plain list adds each piece once', async () => {
    await fc.assert(
      fc.property(inventory, async (rows) => {
        const file = JSON.stringify({
          app: 'scrapmatch', version: 1,
          pieces: rows.map((r) => ({
            displayId: `AL-${r.n}`, materialKey: 'aluminum-6061-t6', thickness: '3.175',
            width: String(r.w), height: String(r.h), bin: 'A1',
          })),
        })
        const { pieces } = await readList(file)
        const store = new MemoryStore('temporary')
        await store.addMany(pieces)
        const before = read(store).stock
        const again = await store.addMany(pieces)
        expect(again.added).toEqual([])
        expect(again.skipped).toHaveLength(rows.length)
        expect(read(store).stock).toEqual(before)
      }),
      { numRuns: 50 },
    )
  })

  it('combining a teammate list a second time changes nothing', async () => {
    await fc.assert(
      fc.property(inventory, async (rows) => {
        const theirs = new MemoryStore('temporary')
        await theirs.addMany(rows.map(input))
        const mine = new MemoryStore('temporary')
        await mine.combine(structuredClone(read(theirs)))
        const before = structuredClone(read(mine))
        const report = await mine.combine(structuredClone(read(theirs)))
        expect(Object.values(report).flat()).toEqual([])
        expect(read(mine)).toEqual(before)
      }),
      { numRuns: 50 },
    )
  })
})

describe('cutting, saving leftovers and undoing', () => {
  it('never saves more area than the cut left, and undo restores the rack', async () => {
    const scrap = fc.array(fc.record({ w: size, h: size }), { maxLength: 6 })
    await fc.assert(
      fc.property(size, size, scrap, async (w, h, scraps) => {
        const store = new MemoryStore('temporary')
        const whole = await store.addStock(input({ n: 1, w: w + 10, h: h + 10 }))
        const reuse = await store.confirmReuse(whole, request({ width: String(w), height: String(h), margin: '0' }))
        for (const [i, s] of scraps.entries()) {
          await store.addStock(input({ n: i + 2, ...s }), reuse.id).catch((e: unknown) => {
            expect(e).toMatchObject({ code: 'leftover' })
          })
        }
        const kept = read(store).stock.filter((s) => s.cutFrom === reuse.id)
        const keptArea = kept.reduce((sum, s) => sum + areaOf(s), 0)
        expect(keptArea).toBeLessThanOrEqual(areaOf(whole) - reuse.partAreaUm2)

        await store.undoReuse(reuse.id)
        expect(read(store).history).toEqual([])
        expect(read(store).stock.map((s) => [s.id, s.status])).toEqual([[whole.id, 'available']])
      }),
      { numRuns: 200 },
    )
  })
})
