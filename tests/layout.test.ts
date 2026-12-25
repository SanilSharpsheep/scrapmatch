import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { gridSizeMm, layoutDrawing } from '../src/domain/layout'
import type { Orientation } from '../src/domain/types'
import { piece, request } from './helpers'

const al014 = sampleInventory()[0]
const desktop = { width: 720, height: 440 }

describe('drawing geometry', () => {
  it('centers the turned part 10 mm from every outer edge of AL-014', () => {
    const d = layoutDrawing(al014, request(), desktop, { shown: 90, comparing: false })
    const part = d.parts[90]!.box
    expect((part.x - d.stock.x) / d.scale).toBeCloseTo(10, 9)
    expect((part.y - d.stock.y) / d.scale).toBeCloseTo(10, 9)
    expect((d.stock.x + d.stock.w - part.x - part.w) / d.scale).toBeCloseTo(10, 9)
  })

  it('draws the overhang at exactly the reported shortfall', () => {
    const d = layoutDrawing(al014, request(), desktop, { shown: 0, comparing: false })
    const { box, placement } = d.parts[0]!
    const over = (box.x + box.w - (d.usable.x + d.usable.w)) / d.scale
    expect(over).toBeCloseTo(placement.shortWidthUm / 1000, 9)
    expect(over).toBeCloseTo(90, 9)
  })

  it('keeps the same scale for both orientations, so comparing never zooms', () => {
    const a = layoutDrawing(al014, request(), desktop, { shown: 0, comparing: false })
    const b = layoutDrawing(al014, request(), desktop, { shown: 90, comparing: true })
    expect(a).toEqual(b)
  })

  const shapes: [string, number, number, Parameters<typeof request>[0]][] = [
    ['sample', 100, 200, {}],
    ['long thin stock', 3000, 12, { width: '2900', height: '8', margin: '0' }],
    ['tall thin stock', 12, 3000, { width: '8', height: '2900', margin: '1' }],
    ['square part', 300, 300, { width: '50', height: '50' }],
    ['exact fit', 190, 90, {}],
    ['long decimals', 9999.999, 1234.567, { width: '9000.125', height: '1000.875' }],
    ['tiny', 1.5, 0.5, { width: '1', height: '0.25', margin: '0' }],
  ]
  for (const [name, w, h, changes] of shapes) {
    for (const frame of [desktop, { width: 278, height: 300 }]) {
      for (const shown of [0, 90] as Orientation[]) {
        it(`never stretches or overflows: ${name}, ${frame.width}px wide, ${shown}°`, () => {
          const stock = piece(w, h)
          const d = layoutDrawing(stock, request(changes), frame, { shown, comparing: false })
          expect(d.stock.w / stock.widthUm).toBeCloseTo(d.stock.h / stock.heightUm, 12)
          const drawn = [d.stock, d.parts[shown]?.box ?? d.stock]
          for (const b of drawn) {
            expect(b.x).toBeGreaterThanOrEqual(0)
            expect(b.y).toBeGreaterThanOrEqual(0)
            expect(b.x + b.w).toBeLessThanOrEqual(frame.width + 0.001)
            expect(b.y + b.h).toBeLessThanOrEqual(frame.height + 0.001)
          }
        })
      }
    }
  }

  it('picks round grid sizes that stay visible', () => {
    for (const scale of [0.02, 0.3, 1.7, 2, 40]) {
      const grid = gridSizeMm(scale)
      expect(grid * scale).toBeGreaterThanOrEqual(16)
      expect(grid * scale).toBeLessThan(41)
    }
    expect(gridSizeMm(1.7)).toBe(10)
  })
})
