import { clampReach, edgeSpace } from './cutter'
import { formatLength, type Unit } from './inches'
import { blockOf, isSquare, place } from './match'
import type { Orientation, PartRequest, Placement, Stock } from './types'

/**
 * Works out where everything goes in the drawing, in screen pixels.
 * One scale is used for both directions, so shapes are never stretched.
 */

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface PartBox {
  placement: Placement
  /** Around all the parts. The same as the only cell when there is one part. */
  box: Box
  /** One box per part, left to right, then down. */
  cells: Box[]
}

export interface DrawingLayout {
  /** Pixels per millimeter, the same across and down. */
  scale: number
  /** Everything that must stay visible, including any overhang. */
  bounds: Box
  stock: Box
  usable: Box
  /** The strips under the clamps. */
  clamps: Box[]
  /** Width of the path the cutter removes, in pixels. */
  cutter: number
  parts: Partial<Record<Orientation, PartBox>>
  gridMm: number
}

const LABEL_CHAR = 9.7
const DIMENSION_GAP = 34

/** Round grid size (1, 2, 5, 10, 20...) that stays comfortably visible. */
export function gridSizeMm(scale: number): number {
  const target = 16 / scale
  const power = 10 ** Math.floor(Math.log10(target))
  for (const step of [1, 2, 5, 10]) if (step * power >= target) return step * power
  return 10 * power
}

const INCH_STEPS = [1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 3, 6, 12, 24, 36, 60, 120]

/** The same idea with sizes found on an inch ruler or a tape measure. */
export function gridSizeInches(scale: number): number {
  const target = 16 / scale / 25.4
  return INCH_STEPS.find((step) => step >= target) ?? 120 * Math.ceil(target / 120)
}

/**
 * A part that fits is centered. A part that is too long starts at the margin
 * line instead, so the bit that sticks out is exactly the reported shortfall.
 */
const startMm = (stockMm: number, partMm: number, marginMm: number, short: number): number =>
  short > 0 ? marginMm : (stockMm - partMm) / 2

export function layoutDrawing(
  stock: Stock,
  request: PartRequest,
  frame: { width: number; height: number },
  options: { shown: Orientation; comparing: boolean; unit?: Unit },
): DrawingLayout {
  const { unit = 'mm' } = options
  const mm = (um: number) => um / 1000
  const edge = edgeSpace(request)
  const [marginX, marginY] = [mm(edge.xUm), mm(edge.yUm)]
  const reach = clampReach(request)
  const [clampX, clampY] = [Math.min(mm(reach.xUm), mm(stock.widthUm) / 2), Math.min(mm(reach.yUm), mm(stock.heightUm) / 2)]
  const stockW = mm(stock.widthUm)
  const stockH = mm(stock.heightUm)

  const orientations: Orientation[] = isSquare(request) ? [0] : [0, 90]
  const inMm = orientations.map((orientation) => {
    const placement = place(stock, request, orientation)
    const block = blockOf(placement, request)
    const w = mm(block.widthUm)
    const h = mm(block.heightUm)
    return {
      orientation,
      placement,
      block,
      x: startMm(stockW, w, marginX, placement.shortWidthUm),
      y: startMm(stockH, h, marginY, placement.shortHeightUm),
      w,
      h,
    }
  })

  const pad = {
    top: DIMENSION_GAP + 14,
    bottom: DIMENSION_GAP + 14,
    left: DIMENSION_GAP + formatLength(stock.heightUm, unit).length * LABEL_CHAR,
    right:
      DIMENSION_GAP +
      Math.max(...inMm.map((p) => formatLength(p.placement.partHeightUm, unit).length)) * LABEL_CHAR,
  }
  const room = {
    w: Math.max(24, frame.width - pad.left - pad.right),
    h: Math.max(24, frame.height - pad.top - pad.bottom),
  }
  const fitFor = (parts: typeof inMm) => {
    const w = Math.max(stockW, ...parts.map((p) => p.x + p.w))
    const h = Math.max(stockH, ...parts.map((p) => p.y + p.h))
    return { w, h, scale: Math.min(room.w / w, room.h / h) }
  }

  // Keep both orientations in the frame so the scale holds still while
  // comparing. Only for extreme shapes do we zoom in on the one being shown.
  const both = fitFor(inMm)
  const single = fitFor(inMm.filter((p) => p.orientation === options.shown))
  const view = options.comparing || both.scale >= single.scale * 0.5 ? both : single

  const { scale } = view
  const originX = pad.left + (room.w - view.w * scale) / 2
  const originY = pad.top + (room.h - view.h * scale) / 2
  const toPx = (x: number, y: number, w: number, h: number): Box => ({
    x: originX + x * scale,
    y: originY + y * scale,
    w: w * scale,
    h: h * scale,
  })

  return {
    scale,
    bounds: toPx(0, 0, view.w, view.h),
    stock: toPx(0, 0, stockW, stockH),
    usable: toPx(marginX, marginY, Math.max(0, stockW - 2 * marginX), Math.max(0, stockH - 2 * marginY)),
    clamps: [
      ...(clampX > 0 ? [toPx(0, 0, clampX, stockH), toPx(stockW - clampX, 0, clampX, stockH)] : []),
      // The corners already belong to the left and right strips.
      ...(clampY > 0 ? [toPx(clampX, 0, stockW - 2 * clampX, clampY), toPx(clampX, stockH - clampY, stockW - 2 * clampX, clampY)] : []),
    ],
    cutter: mm(request.cutterUm ?? 0) * scale,
    parts: Object.fromEntries(
      inMm.map((p) => {
        const w = mm(p.placement.partWidthUm)
        const h = mm(p.placement.partHeightUm)
        const gap = mm(request.gapUm)
        const cells = Array.from({ length: p.block.count }, (_, i) =>
          toPx(p.x + (i % p.block.columns) * (w + gap), p.y + Math.floor(i / p.block.columns) * (h + gap), w, h),
        )
        return [p.orientation, { placement: p.placement, box: toPx(p.x, p.y, p.w, p.h), cells }]
      }),
    ),
    gridMm: unit === 'in' ? gridSizeInches(scale) * 25.4 : gridSizeMm(scale),
  }
}

/** Sets one shared scale for a list of small outlines. */
export const longestSide = (shapes: { widthUm: number; heightUm: number }[]): number =>
  Math.max(1, ...shapes.map((s) => Math.max(s.widthUm, s.heightUm)))
