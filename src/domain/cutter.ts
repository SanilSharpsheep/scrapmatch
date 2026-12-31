import { formatLength, formatSize, type Unit } from './inches.ts'
import type { ClampSides, PartRequest } from './types'

/**
 * What a cutter and clamps do to the empty space around a part.
 *
 * To cut a part free, the cutter goes around its outside and removes a path as
 * wide as itself. That path has to stay on the piece and off the clamps.
 */

type Space = Pick<PartRequest, 'marginUm' | 'cutterUm' | 'clampUm' | 'clampSides'>

export const CLAMP_SIDES: { key: ClampSides; label: string }[] = [
  { key: 'left-right', label: 'Left and right' },
  { key: 'top-bottom', label: 'Top and bottom' },
  { key: 'all', label: 'All four edges' },
]
export const isClampSides = (value: unknown): value is ClampSides => CLAMP_SIDES.some((s) => s.key === value)
export const clampLabel = (sides: ClampSides): string => CLAMP_SIDES.find((s) => s.key === sides)!.label

/** How far the clamps reach in, per side: x is left and right, y is top and bottom. */
export function clampReach({ clampUm = 0, clampSides }: Space): { xUm: number; yUm: number } {
  return {
    xUm: clampSides === 'left-right' || clampSides === 'all' ? clampUm : 0,
    yUm: clampSides === 'top-bottom' || clampSides === 'all' ? clampUm : 0,
  }
}

/** Empty space kept per side. The typed margin still counts when it is bigger, and is never added on top. */
export function edgeSpace(request: Space): { xUm: number; yUm: number } {
  const reach = clampReach(request)
  const keep = (clampUm: number) => Math.max(request.marginUm, clampUm + (request.cutterUm ?? 0))
  return { xUm: keep(reach.xUm), yUm: keep(reach.yUm) }
}

export const hasEdgeSpace = (request: Space): boolean => {
  const { xUm, yUm } = edgeSpace(request)
  return xUm > 0 || yUm > 0
}

const isPlain = (request: Space): boolean => !request.cutterUm && !request.clampUm

/** The word for the space at the edges: just a margin, or one that a cutter or clamps had a say in. */
export const edgeWord = (request: Space): string => (isPlain(request) ? 'margin' : 'edge space')

/** What decided the edge space, so a person knows which box to change. */
export function edgeCause(request: Space, left: { usableWidthUm: number; usableHeightUm: number }): string {
  const { xUm, yUm } = edgeSpace(request)
  // Only the direction that ran out of room matters.
  const failed = [...(left.usableWidthUm <= 0 ? [xUm] : []), ...(left.usableHeightUm <= 0 ? [yUm] : [])]
  if (failed.every((um) => um === request.marginUm)) return 'the margin'
  return request.cutterUm && request.clampUm ? 'the cutter and clamps' : request.cutterUm ? 'the cutter' : 'the clamps'
}

/** "5 mm at every edge", or "26.35 mm at left and right, 6.35 mm at top and bottom". */
export function describeEdges(request: Space, unit: Unit): string {
  const { xUm, yUm } = edgeSpace(request)
  const size = (um: number) => `${formatLength(um, unit)} ${unit}`
  return xUm === yUm ? `${size(xUm)} at every edge` : `${size(xUm)} at left and right, ${size(yUm)} at top and bottom`
}

/** The drawing key, kept short: "5 mm edge margin" or "26.35 × 6.35 mm edge space". */
export function edgeKey(request: Space, unit: Unit): string {
  const { xUm, yUm } = edgeSpace(request)
  return `${xUm === yUm ? formatLength(xUm, unit) : formatSize(xUm, yUm, unit)} ${unit} edge ${isPlain(request) ? 'margin' : 'space'}`
}
