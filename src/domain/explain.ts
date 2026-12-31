import { describeEdges, edgeCause, edgeWord, hasEdgeSpace } from './cutter'
import { formatDifferent, formatLength, formatShortfall, formatSize, type Unit } from './inches'
import { lookDate } from './look'
import { materialLabel } from './materials'
import type { Match, PartRequest, Placement, Rejection } from './types'

/** Plain sentences built from the engine's numbers. Nothing here decides a fit. Sizes are in mm unless told otherwise. */

const spaceIn = (p: Placement, request: PartRequest, unit: Unit): string =>
  `${formatSize(p.usableWidthUm, p.usableHeightUm, unit)} ${unit}${hasEdgeSpace(request) ? ` inside the ${edgeWord(request)}` : ' clear'}`

export function explainMatch(match: Match, request: PartRequest, unit: Unit = 'mm'): string {
  const p = match.placement
  const size = `${formatSize(p.partWidthUm, p.partHeightUm, unit)} ${unit}`
  if (request.quantity > 1) {
    const way = match.code === 'fits-turned' ? 'Turn the parts 90°.' : 'Keep the parts as entered.'
    const extra = p.capacity > request.quantity ? ` There is room for ${p.capacity} in a simple grid.` : ''
    return `${way} All ${request.quantity} fit on ${match.stock.displayId} at ${size} each.${extra}`
  }
  const lead =
    match.code === 'fits-turned'
      ? `Turn the part 90°. It needs ${size}.`
      : `Keep the part as entered. It needs ${size}.`
  return `${lead} ${match.stock.displayId} has ${spaceIn(p, request, unit)}.`
}

/** "1 mm too narrow", "20 mm too short", or both. Describes the piece, not the part. */
export function describeShortfall(p: Placement, unit: Unit = 'mm'): string {
  const parts: string[] = []
  if (p.shortWidthUm > 0) parts.push(`${formatShortfall(p.shortWidthUm, unit)} ${unit} too narrow`)
  if (p.shortHeightUm > 0) parts.push(`${formatShortfall(p.shortHeightUm, unit)} ${unit} too short`)
  return parts.join(' and ')
}

export function explainRejection(rejection: Rejection, request: PartRequest, unit: Unit = 'mm'): string {
  switch (rejection.reason) {
    case 'used':
      return 'Already marked as used.'
    case 'missing':
      return `Not in ${rejection.look.bin} when someone looked on ${lookDate(rejection.look)}.`
    case 'material':
      return `Wrong material. This is ${materialLabel(rejection.has)}. The part needs ${materialLabel(rejection.needs)}.`
    case 'thickness': {
      const [has, needs] = formatDifferent(rejection.hasUm, rejection.needsUm, unit)
      return `Wrong thickness. This is ${has}. The part needs exactly ${needs}.`
    }
    case 'margin':
      return edgeCause(request, rejection) === 'the margin'
        ? `A ${formatLength(request.marginUm, unit)} ${unit} margin on every side leaves no usable area on this piece.`
        : `Keeping ${describeEdges(request, unit)} for ${edgeCause(request, rejection)} leaves no usable area on this piece.`
    case 'quantity': {
      const p = rejection.closest
      const turned = p.orientation === 90 ? ', even with the parts turned' : ''
      return `Room for ${p.capacity} of ${request.quantity}${turned}. Each part needs ${formatSize(p.partWidthUm, p.partHeightUm, unit)} ${unit} and this has ${formatSize(p.usableWidthUm, p.usableHeightUm, unit)} ${unit}.`
    }
    case 'size': {
      const p = rejection.closest
      const turned = p.orientation === 90 ? ', even with the part turned' : ''
      const after = hasEdgeSpace(request) ? ` after ${edgeWord(request)}` : ''
      return `${sentence(describeShortfall(p, unit))}${after}${turned}. The part needs ${formatSize(p.partWidthUm, p.partHeightUm, unit)} ${unit} and this has ${formatSize(p.usableWidthUm, p.usableHeightUm, unit)} ${unit}.`
    }
  }
}

/** After a search borrows a piece's thickness, says so, because the part was typed with another one. */
export function explainBorrowedThickness(displayId: string, usedUm: number, typedUm: number, unit: Unit = 'mm'): string {
  const [used, typed] = formatDifferent(usedUm, typedUm, unit)
  return `Searched at ${used}, the thickness of ${displayId}. You typed ${typed}, so pieces saved with that thickness are left out.`
}

/** The written version of the drawing. */
export function describePlacement(p: Placement, request: PartRequest, unit: Unit = 'mm'): string {
  const way = p.orientation === 90 ? 'turned 90°' : 'as entered'
  const size = `The part ${way} is ${formatSize(p.partWidthUm, p.partHeightUm, unit)} ${unit}`
  const room = `the usable area is ${formatSize(p.usableWidthUm, p.usableHeightUm, unit)} ${unit}${hasEdgeSpace(request) ? ` inside the ${edgeWord(request)}` : ''}`
  return `${size} and ${room}. ${p.fits ? (request.quantity === 1 ? 'It fits.' : p.holdsAll ? `All ${request.quantity} fit.` : `Only ${p.capacity} of ${request.quantity} fit.`) : `It doesn't fit: the piece is ${describeShortfall(p, unit)}.`}`
}

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** What to say when a fit has almost nothing to spare. */
export function explainTight(match: Match, unit: Unit = 'mm'): string {
  const { residualXUm: x, residualYUm: y } = match
  const spare = x <= y ? `${formatLength(x, unit)} ${unit} to spare in width` : `${formatLength(y, unit)} ${unit} to spare in height`
  return `Tight fit, with ${spare}. Measure the piece again before you cut.`
}
