import { materialLabel } from './materials'
import type { Match, PartRequest, Placement, Rejection } from './types'
import { formatMm, formatSize } from './units'

/** Plain sentences built from the engine's numbers. Nothing here decides a fit. */

const spaceIn = (p: Placement, request: PartRequest): string =>
  `${formatSize(p.usableWidthUm, p.usableHeightUm)} mm${request.marginUm > 0 ? ' inside the margin' : ' clear'}`

export function explainMatch(match: Match, request: PartRequest): string {
  const p = match.placement
  const size = `${formatSize(p.partWidthUm, p.partHeightUm)} mm`
  if (request.quantity > 1) {
    const way = match.code === 'fits-turned' ? 'Turn the parts 90°.' : 'Keep the parts as entered.'
    const extra = p.capacity > request.quantity ? ` There is room for ${p.capacity} in a simple grid.` : ''
    return `${way} All ${request.quantity} fit on ${match.stock.displayId} at ${size} each.${extra}`
  }
  const lead =
    match.code === 'fits-turned'
      ? `Turn the part 90°. It needs ${size}.`
      : `Keep the part as entered. It needs ${size}.`
  return `${lead} ${match.stock.displayId} has ${spaceIn(p, request)}.`
}

/** "1 mm too narrow", "20 mm too short", or both. Describes the piece, not the part. */
export function describeShortfall(p: Placement): string {
  const parts: string[] = []
  if (p.shortWidthUm > 0) parts.push(`${formatMm(p.shortWidthUm)} mm too narrow`)
  if (p.shortHeightUm > 0) parts.push(`${formatMm(p.shortHeightUm)} mm too short`)
  return parts.join(' and ')
}

export function explainRejection(rejection: Rejection, request: PartRequest): string {
  switch (rejection.reason) {
    case 'used':
      return 'Already marked as used.'
    case 'material':
      return `Wrong material. This is ${materialLabel(rejection.has)}. The part needs ${materialLabel(rejection.needs)}.`
    case 'thickness':
      return `Wrong thickness. This is ${formatMm(rejection.hasUm)} mm. The part needs exactly ${formatMm(rejection.needsUm)} mm.`
    case 'margin':
      return `A ${formatMm(request.marginUm)} mm margin on every side leaves no usable area on this piece.`
    case 'quantity': {
      const p = rejection.closest
      const turned = p.orientation === 90 ? ', even with the parts turned' : ''
      return `Room for ${p.capacity} of ${request.quantity}${turned}. Each part needs ${formatSize(p.partWidthUm, p.partHeightUm)} mm and this has ${formatSize(p.usableWidthUm, p.usableHeightUm)} mm.`
    }
    case 'size': {
      const p = rejection.closest
      const turned = p.orientation === 90 ? ', even with the part turned' : ''
      const after = request.marginUm > 0 ? ' after margin' : ''
      return `${sentence(describeShortfall(p))}${after}${turned}. The part needs ${formatSize(p.partWidthUm, p.partHeightUm)} mm and this has ${formatSize(p.usableWidthUm, p.usableHeightUm)} mm.`
    }
  }
}

/** The written version of the drawing. */
export function describePlacement(p: Placement, request: PartRequest): string {
  const way = p.orientation === 90 ? 'turned 90°' : 'as entered'
  const size = `The part ${way} is ${formatSize(p.partWidthUm, p.partHeightUm)} mm`
  const room = `the usable area is ${formatSize(p.usableWidthUm, p.usableHeightUm)} mm${request.marginUm > 0 ? ' inside the margin' : ''}`
  return `${size} and ${room}. ${p.fits ? (request.quantity === 1 ? 'It fits.' : p.holdsAll ? `All ${request.quantity} fit.` : `Only ${p.capacity} of ${request.quantity} fit.`) : `It doesn't fit: the piece is ${describeShortfall(p)}.`}`
}

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** What to say when a fit has almost nothing to spare. */
export function explainTight(match: Match): string {
  const { residualXUm: x, residualYUm: y } = match
  const spare = x <= y ? `${formatMm(x)} mm to spare in width` : `${formatMm(y)} mm to spare in height`
  return `Tight fit, with ${spare}. Measure the piece again before you cut.`
}
