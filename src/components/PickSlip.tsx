import { explainMatch } from '../domain/explain'
import { materialLabel } from '../domain/materials'
import type { Match, PartRequest } from '../domain/types'
import { formatMm, formatSize } from '../domain/units'
import { PrintDrawing } from './FitDiagram'

/** Only appears on paper. Take it to the rack. */
export function PickSlip({ match, request, sample }: { match: Match; request: PartRequest; sample: boolean }) {
  const { stock, placement } = match
  return (
    <div className="pick-slip" aria-hidden="true">
      <h1>
        Pick {stock.displayId} from {stock.bin}
      </h1>
      {sample && <p className="slip-sample">Sample data. This piece is fictional.</p>}
      <p>{explainMatch(match, request)}</p>
      <PrintDrawing stock={stock} request={request} shown={match.orientation} />
      <dl>
        <div><dt>Part</dt><dd>{request.quantity > 1 && `${request.quantity} × `}{request.partName}</dd></div>
        <div><dt>Material</dt><dd>{materialLabel(stock.materialKey)}, {formatMm(stock.thicknessUm)} mm</dd></div>
        <div><dt>Clear area</dt><dd>{formatSize(stock.widthUm, stock.heightUm)} mm{stock.sizeFrom && ', estimated from a photo. Measure it first.'}</dd></div>
        <div><dt>Part as placed</dt><dd>{formatSize(placement.partWidthUm, placement.partHeightUm)} mm{match.orientation === 90 ? ', turned 90°' : ''}</dd></div>
        <div><dt>Edge margin</dt><dd>{formatMm(request.marginUm)} mm per side</dd></div>
      </dl>
      <p>☐ Piece found &nbsp; ☐ Material checked &nbsp; ☐ Thickness measured &nbsp; ☐ Clear area measured</p>
      <p>Size check only. Verify the actual piece, material and usable area before fabrication. Drawing is not to a printed scale.</p>
    </div>
  )
}
