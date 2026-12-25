import type { Point } from './perspective'

interface Handle extends Point {
  size: number
  offset: boolean
}

const minSize = 26
const gap = 2

/** Work in CSS pixels only. Moving a hit area must never change the measured point. */
export function arrangeHandles(points: Point[], width: number, height: number): Handle[] {
  const placed: Handle[] = []
  const distance = (a: Point, b: Point) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
  const clamp = (value: number, extent: number, half: number) => Math.max(half, Math.min(extent - half, value))

  for (const point of points) {
    const nearest = Math.min(...points.filter((p) => p !== point).map((p) => distance(p, point)))
    const size = Math.max(minSize, Math.min(44, Math.floor(nearest) - gap))
    const start = { x: clamp(point.x, width, size / 2), y: clamp(point.y, height, size / 2) }
    const fits = (p: Point, side: number) => placed.every((h) => distance(p, h) >= (side + h.size) / 2 + gap)
    if (fits(start, size)) {
      placed.push({ ...start, size, offset: distance(point, start) > 0.5 })
      continue
    }
    // Nearest free position touches another handle or the boundary of the photo.
    const candidates = (axis: 'x' | 'y', extent: number) => [
      clamp(point[axis], extent, minSize / 2), minSize / 2, extent - minSize / 2,
      ...placed.flatMap((h) => {
        const step = (minSize + h.size) / 2 + gap
        return [h[axis] - step, h[axis] + step]
      }),
    ].filter((v) => v >= minSize / 2 && v <= extent - minSize / 2)
    let best = start
    let cost = Infinity
    for (const x of candidates('x', width)) {
      for (const y of candidates('y', height)) {
        const d = (x - point.x) ** 2 + (y - point.y) ** 2
        if (d < cost && fits({ x, y }, minSize)) {
          best = { x, y }
          cost = d
        }
      }
    }
    placed.push({ ...best, size: minSize, offset: true })
  }
  return placed
}
