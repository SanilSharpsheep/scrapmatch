import { clampReach, edgeSpace } from './cutter.ts'
import { isMissing, isOnRack } from './look.ts'
import type {
  Look,
  MaterialKey,
  Match,
  MatchResult,
  Orientation,
  PartRequest,
  Placement,
  Rejection,
  SizeRejection,
  Stock,
} from './types'

/**
 * The matching engine. Pure functions: same input, same answer, no screen,
 * no storage, no clock. That is what makes it easy to test and to explain.
 */

/** Lay the part on a piece in one orientation and measure what happens. */
export function place(stock: Stock, request: PartRequest, orientation: Orientation): Placement {
  const turned = orientation === 90
  const partWidthUm = turned ? request.heightUm : request.widthUm
  const partHeightUm = turned ? request.widthUm : request.heightUm
  const edge = edgeSpace(request)
  const usableWidthUm = stock.widthUm - 2 * edge.xUm
  const usableHeightUm = stock.heightUm - 2 * edge.yUm
  const shortWidthUm = Math.max(0, partWidthUm - usableWidthUm)
  const shortHeightUm = Math.max(0, partHeightUm - usableHeightUm)
  // A margin that eats the whole piece leaves nothing to place a part on.
  const fits = usableWidthUm > 0 && usableHeightUm > 0 && shortWidthUm === 0 && shortHeightUm === 0
  // Each part after the first also needs a gap. Adding one gap to the space
  // and one to every part makes that a plain division.
  const across = (space: number, part: number) =>
    fits ? Math.floor((space + request.gapUm) / (part + request.gapUm)) : 0
  const columns = across(usableWidthUm, partWidthUm)
  const rows = across(usableHeightUm, partHeightUm)
  const capacity = columns * rows
  return {
    orientation,
    partWidthUm,
    partHeightUm,
    usableWidthUm,
    usableHeightUm,
    shortWidthUm,
    shortHeightUm,
    fits,
    columns,
    rows,
    capacity,
    holdsAll: fits && capacity >= request.quantity,
  }
}

/** The block of parts actually laid out: full rows first, then the rest. */
export function blockOf(p: Placement, request: PartRequest) {
  const count = Math.max(1, Math.min(request.quantity, p.capacity))
  const columns = Math.max(1, Math.min(count, p.columns))
  const rows = Math.ceil(count / columns)
  return {
    count,
    columns,
    rows,
    widthUm: columns * p.partWidthUm + (columns - 1) * request.gapUm,
    heightUm: rows * p.partHeightUm + (rows - 1) * request.gapUm,
  }
}

export const isSquare = (request: PartRequest): boolean => request.widthUm === request.heightUm

/** Rejections with a placement worth drawing. */
export const canDraw = (r: Rejection): r is SizeRejection => r.reason === 'size' || r.reason === 'quantity'

const missBy = (p: Placement): number => p.shortWidthUm + p.shortHeightUm

/** Check one piece. The checks run in a fixed order and stop at the first failure. */
export function checkPiece(stock: Stock, request: PartRequest): Match | Rejection {
  const reject = { kind: 'rejection', stock } as const

  if (stock.status !== 'available') return { ...reject, reason: 'used' }
  // Before anything about size, so nobody is asked to measure a piece that is not there.
  if (isMissing(stock)) return { ...reject, reason: 'missing', look: stock.look! }
  if (stock.materialKey !== request.materialKey) {
    return { ...reject, reason: 'material', needs: request.materialKey, has: stock.materialKey }
  }
  if (stock.thicknessUm !== request.thicknessUm) {
    return { ...reject, reason: 'thickness', needsUm: request.thicknessUm, hasUm: stock.thicknessUm }
  }

  const asEntered = place(stock, request, 0)
  const { usableWidthUm, usableHeightUm } = asEntered
  if (usableWidthUm <= 0 || usableHeightUm <= 0) {
    return { ...reject, reason: 'margin', usableWidthUm, usableHeightUm }
  }

  // Turning a square changes nothing, so it is never tried twice.
  const turned = isSquare(request) ? undefined : place(stock, request, 90)
  const allowedTurn = request.allowRotation ? turned : undefined

  const fitting = asEntered.holdsAll ? asEntered : allowedTurn?.holdsAll ? allowedTurn : undefined
  if (fitting) {
    const block = blockOf(fitting, request)
    return {
      kind: 'match',
      stock,
      orientation: fitting.orientation,
      placement: fitting,
      residualXUm: usableWidthUm - block.widthUm,
      residualYUm: usableHeightUm - block.heightUm,
      utilization: (areaOf(request) * request.quantity) / areaOf(stock),
      code: fitting.orientation === 0 ? 'fits-as-entered' : 'fits-turned',
    }
  }

  const rotationWouldFit = !request.allowRotation && turned?.holdsAll === true
  if (asEntered.fits || allowedTurn?.fits) {
    const roomier = allowedTurn && allowedTurn.capacity > asEntered.capacity ? allowedTurn : asEntered
    return { ...reject, reason: 'quantity', closest: roomier, rotationWouldFit }
  }

  const closest = allowedTurn && missBy(allowedTurn) < missBy(asEntered) ? allowedTurn : asEntered
  return { ...reject, reason: 'size', closest, rotationWouldFit }
}

export const areaOf = (shape: { widthUm: number; heightUm: number }): number =>
  shape.widthUm * shape.heightUm

const compareIds = (a: Stock, b: Stock): number =>
  a.displayId.localeCompare(b.displayId, 'en', { numeric: true }) || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1)

/** Smallest piece first, then "as entered" before "turned", then ID order. */
export const compareMatches = (a: Match, b: Match): number =>
  areaOf(a.stock) - areaOf(b.stock) || a.orientation - b.orientation || compareIds(a.stock, b.stock)

export function findMatches(inventory: readonly Stock[], request: PartRequest): MatchResult {
  const matches: Match[] = []
  const rejections: Rejection[] = []
  for (const stock of inventory) {
    const outcome = checkPiece(stock, request)
    if (outcome.kind === 'match') matches.push(outcome)
    else rejections.push(outcome)
  }
  matches.sort(compareMatches)
  // Nearest misses first, because those are the ones worth double-checking by hand.
  const order = { quantity: 0, size: 1, margin: 2, thickness: 3, material: 4, missing: 5, used: 6 }
  const near = new Set(rejections.filter((r) => isNearThickness(r, request)))
  const distance = (r: Rejection) =>
    r.reason === 'size' ? missBy(r.closest) : r.reason === 'quantity' ? -r.closest.capacity : 0
  rejections.sort(
    (a, b) => Number(near.has(b)) - Number(near.has(a)) || order[a.reason] - order[b.reason] || distance(a) - distance(b) || compareIds(a.stock, b.stock),
  )
  const unlockedByRotation = rejections.filter((r) => canDraw(r) && r.rotationWouldFit).length
  return { matches, rejections, unlockedByRotation }
}

/** The way round to draw first: the one that fits, or the one that came closest. */
export const defaultOrientation = (subject: Match | SizeRejection): Orientation =>
  subject.kind === 'match' ? subject.orientation : subject.closest.orientation

/**
 * With rotation off: the smaller piece that would be the answer if the part
 * could be turned. Nothing when turning would not save a bigger piece.
 */
export function smallerIfTurned(inventory: readonly Stock[], request: PartRequest, best: Match): Match | undefined {
  if (request.allowRotation) return undefined
  const [turned] = findMatches(inventory, { ...request, allowRotation: true }).matches
  return turned && areaOf(turned.stock) < areaOf(best.stock) ? turned : undefined
}

/** Less than this much to spare, both sides together, deserves a warning. */
export const TIGHT_UM = 2000

export const isTight = (match: Match): boolean => Math.min(match.residualXUm, match.residualYUm) < TIGHT_UM

/** The widest common router bit, 3/8 inch. Less room than this beside a part, and the cutter may not fit. */
export const CUTTER_ROOM_UM = 9525

/** Clear space on the tighter pair of sides, from the part to the edge of the piece or to the clamps, with the part in the middle. */
export function roomBeside(match: Match, request: PartRequest): number {
  const edge = edgeSpace(request)
  const reach = clampReach(request)
  return Math.floor(Math.min(match.residualXUm / 2 + edge.xUm - reach.xUm, match.residualYUm / 2 + edge.yUm - reach.yUm))
}

/** A miss so small that measuring the piece again could change the answer. */
export const isNearMiss = (r: Rejection): boolean => r.reason === 'size' && missBy(r.closest) <= TIGHT_UM

/**
 * The same sheet can be typed several ways: 3/16 inch is 4.763 mm, and people write
 * 4.76 mm or 0.188 inch. This covers millimeters rounded to two decimals and inches
 * rounded to three (up to 0.0127 mm), and nothing looser.
 */
export const SAME_SHEET_UM = 13

/**
 * True when only a tiny difference in thickness stands in the way. It is still
 * refused. This just lets the screen say so, and a person decide.
 */
export const isNearThickness = (r: Rejection, request: PartRequest): boolean =>
  r.reason === 'thickness' &&
  Math.abs(r.hasUm - r.needsUm) <= SAME_SHEET_UM &&
  checkPiece(r.stock, { ...request, thicknessUm: r.hasUm }).kind === 'match'

export interface MissingFit {
  stock: Stock
  look: Look
}

/** Pieces that would be answers if they had been where they belong, best first. */
export function missingFits(result: MatchResult, request: PartRequest): MissingFit[] {
  const fits = result.rejections.flatMap((r) => {
    if (r.reason !== 'missing') return []
    const match = checkPiece({ ...r.stock, look: undefined }, request)
    return match.kind === 'match' ? [{ match, stock: r.stock, look: r.look }] : []
  })
  return fits.sort((a, b) => compareMatches(a.match, b.match)).map(({ stock, look }) => ({ stock, look }))
}

/** How many parts the pieces can hold between them when no single piece holds all. */
export const roomAcrossPieces = (result: MatchResult): number =>
  result.rejections.reduce((sum, r) => sum + (r.reason === 'quantity' ? r.closest.capacity : 0), 0)

export interface ThicknessOption {
  thicknessUm: number
  /** Available pieces of this material at this thickness. */
  count: number
  /** One of them, whose thickness a search can borrow. */
  example: Stock
}

/** The thicknesses that available pieces of one material come in, thinnest first. */
export function availableThicknesses(inventory: Stock[], materialKey: MaterialKey): ThicknessOption[] {
  const found = new Map<number, ThicknessOption>()
  for (const s of inventory) {
    if (!isOnRack(s) || s.materialKey !== materialKey) continue
    const have = found.get(s.thicknessUm)
    if (have) have.count += 1
    else found.set(s.thicknessUm, { thicknessUm: s.thicknessUm, count: 1, example: s })
  }
  return [...found.values()].sort((a, b) => a.thicknessUm - b.thicknessUm)
}
