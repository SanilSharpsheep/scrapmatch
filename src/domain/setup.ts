import { clampLabel, edgeSpace } from './cutter'
import { formatLength, UM_PER_INCH, type Unit } from './inches'
import { blockOf } from './match'
import type { Match, PartRequest } from './types'

/**
 * The setup sheet: where each part sits, measured from the corner of the clear
 * area that the machine is zeroed on. X grows to the right and Y grows upward,
 * the way most CNC routers and mills count, so a corner on the right or at the
 * top gives negative numbers.
 */

export type Zero = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right'

export const DEFAULT_ZERO: Zero = 'bottom-left'
export const OTHER_ZEROS: { key: Zero; label: string }[] = [
  { key: 'bottom-right', label: 'Bottom right' },
  { key: 'top-left', label: 'Top left' },
  { key: 'top-right', label: 'Top right' },
]
/** Anything else, such as an empty or damaged draft, means the usual corner. */
export const readZero = (value: string | undefined): Zero => OTHER_ZEROS.find((z) => z.key === value)?.key ?? DEFAULT_ZERO
export const zeroWords = (zero: Zero): string => zero.replace('-', ' ')

export interface Position {
  /** The number on the drawing. */
  n: number
  /** The part's own bottom left corner. */
  xUm: number
  yUm: number
}

/** The same places the drawing shows: the block of parts in the middle of the usable area. */
export function partPositions(match: Match, request: PartRequest, zero: Zero): Position[] {
  const { stock, placement: p } = match
  const { count, columns } = blockOf(p, request)
  const edge = edgeSpace(request)
  // Rounded down to a whole micrometer, once, so the steps between parts stay exact.
  const left = edge.xUm + Math.floor(match.residualXUm / 2)
  const top = edge.yUm + Math.floor(match.residualYUm / 2)
  const originX = zero.endsWith('right') ? stock.widthUm : 0
  const originY = zero.startsWith('top') ? stock.heightUm : 0
  return Array.from({ length: count }, (_, i) => ({
    n: i + 1,
    xUm: left + (i % columns) * (p.partWidthUm + request.gapUm) - originX,
    yUm: stock.heightUm - top - Math.floor(i / columns) * (p.partHeightUm + request.gapUm) - p.partHeightUm - originY,
  }))
}

/** For typing into a machine: plain decimals, never fractions, with an ordinary minus sign. */
export const formatPosition = (um: number, unit: Unit): string =>
  (unit === 'mm' ? um / 1000 : um / UM_PER_INCH).toFixed(unit === 'mm' ? 3 : 4)

/** What to check at the machine. Only things the sheet knows about, plus what it can never know. */
export function setupChecks(request: PartRequest, zero: Zero, unit: Unit): string[] {
  const size = (um: number) => `${formatLength(um, unit)} ${unit}`
  return [
    'No old holes, screws or damage where the parts go',
    request.cutterUm ? `Cutter measured: ${size(request.cutterUm)} wide` : 'Cutter fits in the space around the parts',
    request.clampUm && request.clampSides
      ? `Clamps on ${request.clampSides === 'all' ? 'all four edges' : `the ${clampLabel(request.clampSides).toLowerCase()} edges`}, reaching in no more than ${size(request.clampUm)}`
      : 'Piece held down, with nothing in the way of the cutter',
    `Machine zeroed on the ${zeroWords(zero)} corner of the clear area`,
    'Dry run above the piece: the cutter and its holder miss every clamp',
  ]
}
