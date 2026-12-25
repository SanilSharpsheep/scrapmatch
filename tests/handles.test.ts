import { describe, expect, it } from 'vitest'
import { arrangeHandles } from '../src/domain/handles'

describe('photo targets at Fit zoom', () => {
  it.each([[232, 124], [320, 240], [540, 390], [320, 510]])(
    'separates all eight targets at %i by %i, including coincident corners',
    (width, height) => {
      for (const [x, y] of [[0, 0], [width / 2, height / 2], [width, height]]) {
        const points = Array.from({ length: 8 }, () => Object.freeze({ x, y }))
        const handles = arrangeHandles(points, width, height)
        expect(handles).toHaveLength(8)
        for (const [i, h] of handles.entries()) {
          expect(h.size).toBeGreaterThanOrEqual(24)
          expect(Math.min(h.x, h.y, width - h.x, height - h.y)).toBeGreaterThanOrEqual(h.size / 2)
          for (const next of handles.slice(i + 1)) {
            const distance = Math.max(Math.abs(next.x - h.x), Math.abs(next.y - h.y))
            expect(distance).toBeGreaterThanOrEqual((h.size + next.size) / 2)
          }
        }
      }
    },
  )

  it('leaves isolated handles centered at their exact image coordinates', () => {
    const points = [{ x: 60.25, y: 35.5 }, { x: 170, y: 108 }]
    expect(arrangeHandles(points, 300, 180)).toEqual(points.map((p) => ({ ...p, size: 44, offset: false })))
  })
})
