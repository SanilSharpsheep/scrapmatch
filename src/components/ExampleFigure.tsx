import { SAMPLE_REQUEST, sampleInventory } from '../data/sample'
import { findMatches, place } from '../domain/match'
import { validateRequest } from '../domain/request'
import type { Orientation } from '../domain/types'
import { describeShortfall } from '../domain/explain'
import { formatLength, formatSize } from '../domain/inches'
import { useUnit } from '../lib/unit'

/** The first-visit preview. Drawn from the sample data by the real engine. */
export function ExampleFigure() {
  const unit = useUnit()
  const parsed = validateRequest({ ...SAMPLE_REQUEST, allowRotation: true })
  if (!parsed.ok) return null
  const request = parsed.value
  const [best] = findMatches(sampleInventory(), request).matches
  if (!best) return null
  const { stock } = best
  const mm = (um: number) => um / 1000
  const margin = mm(request.marginUm)
  const [w, h] = [mm(stock.widthUm), mm(stock.heightUm)]
  const gap = 44
  const second = margin + mm(request.widthUm) + gap

  const drawing = (orientation: Orientation, x0: number) => {
    const p = place(stock, request, orientation)
    const [pw, ph] = [mm(p.partWidthUm), mm(p.partHeightUm)]
    const x = x0 + (p.shortWidthUm ? margin : (w - pw) / 2)
    const y = (h - ph) / 2
    return (
      <g>
        <rect x={x0} y={0} width={w} height={h} className="d-stock-fill" />
        <rect x={x0} y={0} width={w} height={h} fill="url(#example-hatch)" />
        <rect x={x0} y={0} width={w} height={h} className="d-stock-edge" />
        <rect x={x0 + margin} y={margin} width={w - 2 * margin} height={h - 2 * margin} className="d-margin" />
        <rect x={x} y={y} width={pw} height={ph} className={p.fits ? 'd-part-fill' : 'd-misfit-fill'} />
        {p.shortWidthUm > 0 && (
          <rect x={x0 + w - margin} y={y} width={mm(p.shortWidthUm)} height={ph} fill="url(#example-over)" />
        )}
        <rect x={x} y={y} width={pw} height={ph} className={p.fits ? 'd-part-edge' : 'd-misfit-edge'} />
      </g>
    )
  }
  const before = place(stock, request, 0)
  const box = { w: second + w + 4, h: h + 4 }

  return (
    <figure className="example panel">
      <figcaption>
        <strong>Example</strong> A {formatSize(request.widthUm, request.heightUm, unit)} {unit} plate and one{' '}
        {formatSize(stock.widthUm, stock.heightUm, unit)} {unit} offcut, keeping {formatLength(request.marginUm, unit)} {unit} clear at the edges.
      </figcaption>
      <div className="example-body" style={{ maxWidth: `${(270 * box.w) / box.h}px` }}>
      <svg viewBox={`-2 -2 ${box.w} ${box.h}`} role="img" aria-label="Two drawings at the same scale. As entered, the plate sticks out of the offcut. Turned 90 degrees, it fits inside.">
        <defs>
          <pattern id="example-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" className="d-hatch" />
          </pattern>
          <pattern id="example-over" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="5" className="d-over-hatch" />
          </pattern>
        </defs>
        {drawing(0, 0)}
        {drawing(best.orientation, second)}
      </svg>
      <div className="example-labels" style={{ gridTemplateColumns: `${second}fr ${w}fr` }}>
        <p>
          <strong>As entered</strong> Doesn't fit. The offcut is {describeShortfall(before, unit)} after the margin.
        </p>
        <p>
          <strong>Turned 90°</strong> Fits inside the margin.
        </p>
      </div>
      </div>
    </figure>
  )
}
