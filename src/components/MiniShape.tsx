import { blockOf } from '../domain/match'
import { MAX_LENGTH_UM } from '../domain/units'
import { materialPatternId, toneOf } from '../lib/materialTone'
import type { PartRequest, Placement, Stock } from '../domain/types'

/** A tiny to-scale outline in the piece's own material. Every shape in a list shares one scale, so sizes compare. */
export function MiniShape({ stock, placement, request, spanUm, size = 52 }: {
  stock: Pick<Stock, 'widthUm' | 'heightUm' | 'materialKey'>
  placement?: Placement
  request?: PartRequest
  /** The longest side in the list, which sets the shared scale. */
  spanUm: number
  size?: number
}) {
  const scale = (size - 4) / Math.max(1, Math.min(spanUm, MAX_LENGTH_UM * 2))
  const block = placement && request && blockOf(placement, request)
  const at = (w: number, h: number) => {
    const [pw, ph] = [Math.max(1.5, w * scale), Math.max(1.5, h * scale)]
    return { x: (size - pw) / 2, y: (size - ph) / 2, width: pw, height: ph }
  }
  return (
    <svg className="mini" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      <rect {...at(stock.widthUm, stock.heightUm)} className="mini-stock" style={{ fill: `url(#${materialPatternId(stock.materialKey)}) ${toneOf(stock.materialKey).base}` }} />
      {placement && (
        <rect
          {...at(block?.widthUm ?? placement.partWidthUm, block?.heightUm ?? placement.partHeightUm)}
          className={placement.fits ? 'mini-part' : 'mini-misfit'}
        />
      )}
    </svg>
  )
}
