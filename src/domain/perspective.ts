/**
 * Working out real sizes from a photo.
 *
 * A camera squashes a flat surface in a predictable way. If four corners of
 * something with a known size are visible (a sheet of paper), there is
 * exactly one transformation from photo pixels to real millimeters. Solve for
 * it, then run the corners of the scrap through the same transformation.
 *
 * It only holds for things lying flat in the same plane as the paper, and it
 * is only as good as the corners a person marks. So the answer always comes
 * with a margin of error, and the app never treats it as a measurement.
 */

export interface Point {
  x: number
  y: number
}
/** Corners in order: top left, top right, bottom right, bottom left. */
export type Quad = readonly [Point, Point, Point, Point]

export const REFERENCES = [
  { key: 'letter', label: 'Letter paper', longMm: 279.4, shortMm: 215.9 },
  { key: 'a4', label: 'A4 paper', longMm: 297, shortMm: 210 },
  { key: 'card', label: 'Bank or ID card (cover the details)', longMm: 85.6, shortMm: 53.98 },
] as const
export type Reference = (typeof REFERENCES)[number]

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/** Solve 8 equations with 8 unknowns by elimination. Returns undefined when there is no single answer. */
function solve(rows: number[][]): number[] | undefined {
  const n = rows.length
  for (let col = 0; col < n; col++) {
    let best = col
    for (let r = col + 1; r < n; r++) if (Math.abs(rows[r][col]) > Math.abs(rows[best][col])) best = r
    if (Math.abs(rows[best][col]) < 1e-10) return undefined
    ;[rows[col], rows[best]] = [rows[best], rows[col]]
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = rows[r][col] / rows[col][col]
      for (let c = col; c <= n; c++) rows[r][c] -= factor * rows[col][c]
    }
  }
  return rows.map((row, i) => row[n] / row[i])
}

/** The transformation that sends each `from` corner exactly to its `to` corner. */
export function mapBetween(from: Quad, to: Quad): ((p: Point) => Point) | undefined {
  // Work in numbers near 1, so big pixel counts do not swamp the arithmetic.
  const s = Math.max(1e-9, ...from.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]))
  const rows: number[][] = []
  from.forEach((p, i) => {
    const [x, y] = [p.x / s, p.y / s]
    const { x: u, y: v } = to[i]
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v])
  })
  const h = solve(rows)
  if (!h) return undefined
  return (p) => {
    const [x, y] = [p.x / s, p.y / s]
    const w = h[6] * x + h[7] * y + 1
    return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w }
  }
}

/** True when the corners go around in order without crossing, and none is flat. */
export function isProperQuad(q: Quad): boolean {
  const turns = q.map((p, i) => {
    const [a, b] = [q[(i + 1) % 4], q[(i + 2) % 4]]
    return (a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x)
  })
  const area = turns.reduce((sum, t) => sum + Math.abs(t), 0) / 4
  return area > 100 && (turns.every((t) => t > area * 0.02) || turns.every((t) => t < -area * 0.02))
}

function sizeOnce(reference: Reference, paper: Quad, piece: Quad): { width: number; height: number; skew: number } | undefined {
  // The longer pair of sides in the photo is taken as the paper's long side.
  const across = distance(paper[0], paper[1]) + distance(paper[3], paper[2])
  const down = distance(paper[0], paper[3]) + distance(paper[1], paper[2])
  const [w, h] = across >= down ? [reference.longMm, reference.shortMm] : [reference.shortMm, reference.longMm]
  const toMm = mapBetween(paper, [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }])
  if (!toMm) return undefined
  const [a, b, c, d] = piece.map(toMm)
  const sides = [distance(a, b), distance(d, c), distance(a, d), distance(b, c)]
  if (!sides.every(Number.isFinite)) return undefined
  // A real rectangle has equal opposite sides and equal diagonals.
  const skew = Math.max(
    Math.abs(sides[0] - sides[1]),
    Math.abs(sides[2] - sides[3]),
    Math.abs(distance(a, c) - distance(b, d)),
  )
  // The shorter side of each pair, because the clear rectangle has to fit inside.
  return { width: Math.min(sides[0], sides[1]), height: Math.min(sides[2], sides[3]), skew }
}

export interface Estimate {
  widthMm: number
  heightMm: number
  /** Plus or minus, for each direction. */
  widthErrorMm: number
  heightErrorMm: number
  /** Whole millimeters, rounded down past the margin of error. */
  safeWidthMm: number
  safeHeightMm: number
  /** The marked shape is too far from a rectangle to trust. */
  crooked: boolean
}

/** Marking a corner by eye is rarely better than this many photo pixels. */
const CORNER_ERROR_PX = 2
/** Lens bend, paper that is not quite flat, and a piece that sits a little higher. */
const SETUP_ERROR = 0.01

/**
 * Estimate the size, then nudge every corner a little in each direction to
 * see how much the answer moves. That gives the margin of error.
 */
export function estimateSize(reference: Reference, paper: Quad, piece: Quad, cornerErrorPx = CORNER_ERROR_PX): Estimate | undefined {
  if (!isProperQuad(paper) || !isProperQuad(piece)) return undefined
  const base = sizeOnce(reference, paper, piece)
  if (!base) return undefined
  let varW = 0
  let varH = 0
  for (const which of ['paper', 'piece'] as const) {
    for (let i = 0; i < 4; i++) {
      for (const axis of ['x', 'y'] as const) {
        const nudge = (q: Quad): Quad =>
          q.map((p, k) => (k === i ? { ...p, [axis]: p[axis] + cornerErrorPx } : p)) as unknown as Quad
        const moved = sizeOnce(reference, which === 'paper' ? nudge(paper) : paper, which === 'piece' ? nudge(piece) : piece)
        if (!moved) return undefined
        varW += (moved.width - base.width) ** 2
        varH += (moved.height - base.height) ** 2
      }
    }
  }
  // Twice the typical error covers about 19 cases in 20.
  const error = (variance: number, size: number) => 2 * Math.sqrt(variance) + size * SETUP_ERROR
  const widthErrorMm = error(varW, base.width)
  const heightErrorMm = error(varH, base.height)
  return {
    widthMm: base.width,
    heightMm: base.height,
    widthErrorMm,
    heightErrorMm,
    safeWidthMm: Math.max(0, Math.floor(base.width - widthErrorMm)),
    safeHeightMm: Math.max(0, Math.floor(base.height - heightErrorMm)),
    crooked: base.skew > Math.max(5, 3 * Math.max(widthErrorMm, heightErrorMm)),
  }
}
