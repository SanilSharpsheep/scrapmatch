import { describe, expect, it } from 'vitest'
import { estimateSize, isProperQuad, mapBetween, REFERENCES, type Point, type Quad } from '../src/domain/perspective'

const [LETTER, , CARD] = REFERENCES

/** A pretend camera looking down at a table. Tilts are in degrees. */
function camera({ tiltX = 0, tiltY = 0, spin = 0, heightMm = 700, focalPx = 3000 }) {
  const r = (d: number) => (d * Math.PI) / 180
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(r(tiltX)), Math.sin(r(tiltX)), Math.cos(r(tiltY)), Math.sin(r(tiltY)), Math.cos(r(spin)), Math.sin(r(spin))]
  return (x: number, y: number, z = 0): Point => {
    const [x1, y1] = [x * cz - y * sz, x * sz + y * cz]
    const [y2, z2] = [y1 * cx - z * sx, y1 * sx + z * cx]
    const [x3, z3] = [x1 * cy + z2 * sy, -x1 * sy + z2 * cy]
    const depth = heightMm - z3
    return { x: 2000 + (focalPx * x3) / depth, y: 1500 + (focalPx * y2) / depth }
  }
}
const box = (see: ReturnType<typeof camera>, x: number, y: number, w: number, h: number, z = 0): Quad =>
  [see(x, y, z), see(x + w, y, z), see(x + w, y + h, z), see(x, y + h, z)]

describe('sizes from a photo', () => {
  const views = { 'straight above': {}, tilted: { tiltX: 18, tiltY: -12 }, 'tilted and turned': { tiltX: 25, tiltY: 10, spin: 14 } }
  for (const [name, view] of Object.entries(views)) {
    it(`recovers the exact size when corners are exact, ${name}`, () => {
      const see = camera(view)
      const e = estimateSize(LETTER, box(see, -260, -130, 215.9, 279.4), box(see, 0, -100, 100, 200))!
      expect(e.widthMm).toBeCloseTo(100, 6)
      expect(e.heightMm).toBeCloseTo(200, 6)
      expect(e.crooked).toBe(false)
    })
  }

  it('works with the paper either way round and with a small card', () => {
    const see = camera({ tiltX: 10 })
    expect(estimateSize(LETTER, box(see, -290, -100, 279.4, 215.9), box(see, 10, 0, 150, 90))!.widthMm).toBeCloseTo(150, 6)
    expect(estimateSize(CARD, box(see, -120, 0, 85.6, 53.98), box(see, 0, 0, 100, 60))!.heightMm).toBeCloseTo(60, 6)
  })

  it('the margin of error covers real mistakes nearly every time, and the safe size is rarely too big', () => {
    let seed = 99
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
    const slip = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()) * 2
    const shaky = (q: Quad) => q.map((p) => ({ x: p.x + slip(), y: p.y + slip() })) as unknown as Quad
    let [inside, tooBig, worst] = [0, 0, 0]
    const runs = 3000
    for (let i = 0; i < runs; i++) {
      const see = camera({ tiltX: random() * 30 - 15, tiltY: random() * 30 - 15, spin: random() * 20 - 10 })
      const [w, h] = [40 + random() * 200, 40 + random() * 200]
      const e = estimateSize(LETTER, shaky(box(see, -260, -130, 215.9, 279.4)), shaky(box(see, 0, -100, w, h)))!
      if (Math.abs(e.widthMm - w) <= e.widthErrorMm && Math.abs(e.heightMm - h) <= e.heightErrorMm) inside += 1
      if (e.safeWidthMm > w || e.safeHeightMm > h) tooBig += 1
      worst = Math.max(worst, e.safeWidthMm - w, e.safeHeightMm - h)
    }
    expect(inside / runs).toBeGreaterThan(0.95)
    expect(tooBig / runs).toBeLessThan(0.01)
    expect(worst).toBeLessThan(2)
  })

  it('stays safe for thin stock that sits a little above the paper', () => {
    const see = camera({ tiltX: 8 })
    const e = estimateSize(LETTER, box(see, -260, -130, 215.9, 279.4), box(see, 0, -100, 100, 200, 3.175))!
    expect(e.widthMm).toBeGreaterThan(100) // closer to the camera, so it looks bigger
    expect(e.safeWidthMm).toBeLessThanOrEqual(100)
    expect(e.safeHeightMm).toBeLessThanOrEqual(200)
  })

  it('notices shapes that are not rectangles, and refuses crossed or squashed corners', () => {
    const see = camera({})
    const paper = box(see, -260, -130, 215.9, 279.4)
    const good = box(see, 0, -100, 100, 200)
    const pulled = [good[0], { x: good[1].x + 120, y: good[1].y }, good[2], good[3]] as const
    expect(estimateSize(LETTER, paper, pulled)!.crooked).toBe(true)
    const crossed = [good[0], good[2], good[1], good[3]] as const
    expect(isProperQuad(crossed)).toBe(false)
    expect(estimateSize(LETTER, paper, crossed)).toBeUndefined()
    const flat = [good[0], good[1], good[1], good[0]] as const
    expect(estimateSize(LETTER, flat, good)).toBeUndefined()
    expect(mapBetween(flat, good)).toBeUndefined()
  })
})
