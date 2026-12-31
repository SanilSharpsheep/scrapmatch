import { clampLabel, describeEdges } from '../domain/cutter'
import { explainMatch } from '../domain/explain'
import { materialLabel } from '../domain/materials'
import { formatPosition, partPositions, setupChecks, zeroWords, type Zero } from '../domain/setup'
import type { Match, PartRequest } from '../domain/types'
import { formatLength, formatSize, formatThickness } from '../domain/inches'
import { useUnit } from '../lib/unit'
import { PrintDrawing } from './FitDiagram'

/** Only appears on paper. Take it to the rack, then to the machine. */
export function PickSlip({ match, request, zero, sample }: { match: Match; request: PartRequest; zero: Zero; sample: boolean }) {
  const { stock, placement } = match
  const unit = useUnit()
  const positions = partPositions(match, request, zero)
  const many = positions.length > 1
  return (
    <div className="pick-slip" aria-hidden="true">
      <h1>
        Pick {stock.displayId} from {stock.bin}
      </h1>
      {sample && <p className="slip-sample">Sample data. This piece is fictional.</p>}
      <p>{explainMatch(match, request, unit)}</p>
      <PrintDrawing stock={stock} request={request} shown={match.orientation} zero={zero} />
      <dl>
        <div><dt>Part</dt><dd>{request.quantity > 1 && `${request.quantity} × `}{request.partName}</dd></div>
        <div><dt>Material</dt><dd>{materialLabel(stock.materialKey)}, {formatThickness(stock.thicknessUm, unit)}</dd></div>
        <div><dt>Clear area</dt><dd>{formatSize(stock.widthUm, stock.heightUm, unit)} {unit}{stock.sizeFrom && ', estimated from a photo. Measure it first.'}</dd></div>
        <div><dt>Part as placed</dt><dd>{formatSize(placement.partWidthUm, placement.partHeightUm, unit)} {unit}{match.orientation === 90 ? ', turned 90°' : ''}</dd></div>
        {request.cutterUm || request.clampUm ? (
          <div><dt>Edge space</dt><dd>{describeEdges(request, unit)}</dd></div>
        ) : (
          <div><dt>Edge margin</dt><dd>{formatLength(request.marginUm, unit)} {unit} per side</dd></div>
        )}
        {request.cutterUm && <div><dt>Cutter</dt><dd>{formatLength(request.cutterUm, unit)} {unit} wide{request.quantity > 1 && `, parts ${formatLength(request.gapUm, unit)} ${unit} apart`}</dd></div>}
        {request.clampUm && request.clampSides && <div><dt>Clamps</dt><dd>{clampLabel(request.clampSides)}, reaching in {formatLength(request.clampUm, unit)} {unit}</dd></div>}
      </dl>
      <p>☐ Piece found &nbsp; ☐ Material checked &nbsp; ☐ Thickness measured &nbsp; ☐ Clear area measured</p>
      <section className="slip-setup">
        <h2>At the machine</h2>
        <p>
          Zero is the {zeroWords(zero)} corner of the <strong>clear area</strong>, as drawn. That may not be the corner of the piece, so mark it
          first. X goes right and Y goes up. {many ? 'Each position is a part’s' : 'The position is the part’s'} own bottom left corner, in{' '}
          {unit === 'in' ? 'inches' : 'mm'}.{many && ' Parts are numbered left to right, then down.'}
        </p>
        <ul className={`slip-positions${many ? ' many' : ''}`}>
          {positions.map(({ n, xUm, yUm }) => (
            <li key={n}>
              <strong>{many ? `Part ${n}` : 'Part'}</strong> X {formatPosition(xUm, unit)} &nbsp;Y {formatPosition(yUm, unit)}
            </li>
          ))}
        </ul>
        {request.cutterUm && <p>These are the edges of the finished part. The middle of the cutter runs {formatPosition(request.cutterUm / 2, unit)} {unit} outside them.</p>}
        <ul className="slip-checks">
          {setupChecks(request, zero, unit).map((check) => (
            <li key={check}>☐ {check}</li>
          ))}
        </ul>
      </section>
      <p>Size check only. Verify the actual piece, material and usable area before fabrication. Drawing is not to a printed scale.</p>
    </div>
  )
}
