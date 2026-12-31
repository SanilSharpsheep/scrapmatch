/**
 * Geometry and timing for the 3D rack. Pure functions, so the animation can be
 * checked without a graphics card. Nothing here changes what fits: that is
 * match.ts alone.
 */
import { isOnRack } from './look'
import { blockOf } from './match'
import type { Match, PartRequest, Stock } from './types'

/** One 3D unit is 100 mm. */
export const UM_PER_UNIT = 100_000
export const STAGE_LIMIT = 36
const GAP = 0.35
const SHELF_GAP = 0.65

export interface StagePiece {
  stock: Stock
  /** Center, in 3D units. The whole rack is centered on 0, 0. */
  x: number
  y: number
  w: number
  h: number
}

export interface StageShelf {
  y: number
  bins: { label: string; x: number; w: number }[]
}

export interface StageLayout {
  pieces: StagePiece[]
  shelves: StageShelf[]
  width: number
  height: number
  /** Available pieces that did not fit on screen. */
  hidden: number
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })

/** Every available piece on shelves, ordered by bin, all at the same scale. */
export function stageLayout(stock: readonly Stock[], opts: { keep?: readonly string[] } = {}): StageLayout {
  const available = stock.filter(isOnRack)
  const keep = new Set(opts.keep)
  const chosen = [...available]
    .sort((a, b) => Number(keep.has(b.id)) - Number(keep.has(a.id)))
    .slice(0, STAGE_LIMIT)
    .sort((a, b) => byName(a.bin, b.bin) || byName(a.displayId, b.displayId))
  if (chosen.length === 0) return { pieces: [], shelves: [], width: 0, height: 0, hidden: 0 }

  const sized = chosen.map((s) => ({ stock: s, w: s.widthUm / UM_PER_UNIT, h: s.heightUm / UM_PER_UNIT }))
  const area = sized.reduce((sum, p) => sum + (p.w + GAP) * (p.h + SHELF_GAP), 0)
  // Aim for a rack about twice as wide as it is tall.
  const rowWidth = Math.max(...sized.map((p) => p.w), Math.sqrt(area * 2.2))

  const rows: (typeof sized)[] = [[]]
  let used = 0
  for (const p of sized) {
    if (used > 0 && used + p.w > rowWidth) {
      rows.push([])
      used = 0
    }
    rows[rows.length - 1].push(p)
    used += p.w + GAP
  }

  const widthOf = (row: typeof sized) => row.reduce((sum, p) => sum + p.w + GAP, -GAP)
  const width = Math.max(...rows.map(widthOf))
  const height = rows.reduce((sum, row) => sum + Math.max(...row.map((p) => p.h)) + SHELF_GAP, 0)

  const pieces: StagePiece[] = []
  const shelves: StageShelf[] = []
  let top = height / 2
  for (const row of rows) {
    const floor = top - Math.max(...row.map((p) => p.h))
    const bins: StageShelf['bins'] = []
    let left = -widthOf(row) / 2
    for (const p of row) {
      pieces.push({ stock: p.stock, x: left + p.w / 2, y: floor + p.h / 2, w: p.w, h: p.h })
      const last = bins[bins.length - 1]
      if (last?.label === p.stock.bin) {
        const start = last.x - last.w / 2
        last.w = left + p.w - start
        last.x = start + last.w / 2
      } else bins.push({ label: p.stock.bin, x: left + p.w / 2, w: p.w })
      left += p.w + GAP
    }
    shelves.push({ y: floor, bins })
    top = floor - SHELF_GAP
  }
  return { pieces, shelves, width, height, hidden: available.length - chosen.length }
}

/** A rectangle from its lower left corner, y pointing up. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Where each part is cut, measured in µm from the middle of the piece. Matches the flat drawing. */
export function cutRects(match: Match, request: PartRequest): Rect[] {
  const p = match.placement
  const block = blockOf(p, request)
  return Array.from({ length: block.count }, (_, i) => {
    const column = i % block.columns
    const row = Math.floor(i / block.columns)
    return {
      x: -block.widthUm / 2 + column * (p.partWidthUm + request.gapUm),
      y: block.heightUm / 2 - row * (p.partHeightUm + request.gapUm) - p.partHeightUm,
      w: p.partWidthUm,
      h: p.partHeightUm,
    }
  })
}

export type Point = [number, number]

/** The part of the outlines cut so far (0 to 1), and where the laser is. */
export function tracePath(rects: readonly Rect[], progress: number): { segments: [Point, Point][]; head: Point } {
  const edges = rects.flatMap(({ x, y, w, h }): [Point, Point][] => {
    const corners: Point[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
    return corners.map((c, i) => [c, corners[(i + 1) % 4]])
  })
  const length = ([a, b]: [Point, Point]) => Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])
  let left = edges.reduce((sum, e) => sum + length(e), 0) * Math.min(1, Math.max(0, progress))
  const segments: [Point, Point][] = []
  let head: Point = edges[0]?.[0] ?? [0, 0]
  for (const edge of edges) {
    if (left <= 0) break
    const [a, b] = edge
    const t = Math.min(1, left / length(edge))
    head = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    segments.push([a, head])
    left -= length(edge)
  }
  return { segments, head }
}

export const CUT_SECONDS = 4.2

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => v * v * (3 - 2 * v)

/** Slide the piece out, turn the part if it has to be turned, trace it, then lift it free. */
export const cutTimeline = (seconds: number) => ({
  present: ease(clamp(seconds / 1)),
  turn: ease(clamp((seconds - 1.05) / 0.7)),
  trace: clamp((seconds - 1.85) / 1.6),
  lift: ease(clamp((seconds - 3.5) / 0.7)),
})
