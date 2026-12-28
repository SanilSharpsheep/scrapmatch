import { useId } from 'react'
import { edgeKey, edgeSpace, edgeWord, hasEdgeSpace } from '../domain/cutter'
import { layoutDrawing, type Box, type DrawingLayout, type PartBox } from '../domain/layout'
import { describePlacement } from '../domain/explain'
import { materialLabel } from '../domain/materials'
import type { Zero } from '../domain/setup'
import type { Orientation, PartRequest, Placement, Stock } from '../domain/types'
import { formatLength, formatShortfall, formatSize } from '../domain/inches'
import { useElementSize } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { materialPatternId } from '../lib/materialTone'

interface Props {
  stock: Stock
  request: PartRequest
  shown: Orientation
  /** Marks the corner that positions are measured from. */
  zero?: Zero
  comparing: boolean
  /** True during the short moment between the two orientations. */
  turning: boolean
}

export function FitDiagram({ stock, request, shown, zero, comparing, turning }: Props) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const unit = useUnit()
  const layout = size && layoutDrawing(stock, request, size, { shown, comparing, unit })
  const placement = layout?.parts[shown]?.placement
  const tiny = placement && layout && smallOverhang(placement, layout.scale)

  return (
    <div className="drawing">
      <div className="drawing-frame" ref={ref}>
        {layout && size && (
          <Drawing {...{ stock, request, shown, zero, turning, layout }} width={size.width} height={size.height} />
        )}
      </div>
      {tiny && layout && <EdgeDetail overUm={tiny.overUm} marginUm={tiny.axis === 'width' ? edgeSpace(request).xUm : edgeSpace(request).yUm} axis={tiny.axis} scale={layout.scale} />}
      <Legend request={request} zero={zero !== undefined} misfit={placement ? !placement.fits : false} gridMm={layout?.gridMm} />
    </div>
  )
}

/** The same drawing at a fixed size, for paper. */
export function PrintDrawing({ stock, request, shown, zero }: Pick<Props, 'stock' | 'request' | 'shown' | 'zero'>) {
  const size = { width: 620, height: 330 }
  const unit = useUnit()
  const layout = layoutDrawing(stock, request, size, { shown, comparing: false, unit })
  return <Drawing {...{ stock, request, shown, zero, layout, ...size }} turning={false} />
}

function Drawing({
  stock,
  request,
  shown,
  zero,
  turning,
  layout,
  width,
  height,
}: Omit<Props, 'comparing'> & { layout: DrawingLayout; width: number; height: number }) {
  const id = useId()
  const unit = useUnit()
  const url = (name: string) => `url(#${id}${name})`
  const grid = layout.gridMm * layout.scale
  const current = layout.parts[shown]?.placement
  const stockSize = formatSize(stock.widthUm, stock.heightUm, unit)

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-labelledby={`${id}title ${id}desc`}
      data-testid="fit-diagram"
      data-shown={shown}
    >
      <title id={`${id}title`}>{`${request.partName} on ${stock.displayId}`}</title>
      <desc id={`${id}desc`}>
        {`${stock.displayId} in ${stock.bin}, ${materialLabel(stock.materialKey)}, ${stockSize} ${unit}. ${current ? describePlacement(current, request, unit) : ''}`}
      </desc>
      <defs>
        <pattern id={`${id}grid`} width={grid} height={grid} patternUnits="userSpaceOnUse" x={layout.stock.x} y={layout.stock.y}>
          <path d={`M ${grid} 0 H 0 V ${grid}`} className="d-grid" />
        </pattern>
        <pattern id={`${id}hatch`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="9" className="d-hatch" />
        </pattern>
        <pattern id={`${id}clamp`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" className="d-clamp-hatch" />
        </pattern>
        <pattern id={`${id}over`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <line x1="0" y1="0" x2="0" y2="7" className="d-over-hatch" />
        </pattern>
      </defs>

      <rect width={width} height={height} fill={url('grid')} />

      <g key={stock.id} className="d-stock">
        <rect {...rect(layout.stock)} className="d-stock-fill" />
        <rect {...rect(layout.stock)} fill={`url(#${materialPatternId(stock.materialKey)})`} />
        <rect {...rect(layout.stock)} className="d-stock-edge" />
        {layout.clamps.map((clamp, i) => (
          <g key={i} data-testid="clamp">
            <rect {...rect(clamp)} className="d-clamp" />
            <rect {...rect(clamp)} fill={url('clamp')} />
          </g>
        ))}
        {hasEdgeSpace(request) && <rect {...rect(layout.usable)} className="d-margin" />}
        <DimensionX box={layout.stock} edge={layout.bounds.y} side="above" label={formatLength(stock.widthUm, unit)} tone="stock" />
        <DimensionY box={layout.stock} edge={layout.bounds.x} side="left" label={formatLength(stock.heightUm, unit)} tone="stock" />
      </g>

      {([0, 90] as const).map((orientation) => {
        const part = layout.parts[orientation]
        return (
          part && (
            <PartLayer
              key={orientation}
              part={part}
              layout={layout}
              name={request.partName}
              overHatch={url('over')}
              visible={orientation === shown}
              turning={turning}
            />
          )
        )
      })}

      {zero && <ZeroMark x={layout.stock.x + (zero.endsWith('right') ? layout.stock.w : 0)} y={layout.stock.y + (zero.startsWith('bottom') ? layout.stock.h : 0)} />}
      {turning && <TurnArrow layout={layout} shown={shown} markerId={`${id}arrow`} />}
    </svg>
  )
}

/** The quartered circle machinists use for zero. */
function ZeroMark({ x, y }: { x: number; y: number }) {
  const r = 9
  return (
    <g transform={`translate(${x} ${y})`} className="d-zero" data-testid="zero-mark">
      <circle r={r} className="d-zero-back" />
      <path d={`M 0 0 V ${-r} A ${r} ${r} 0 0 1 ${r} 0 Z M 0 0 V ${r} A ${r} ${r} 0 0 1 ${-r} 0 Z`} />
      <circle r={r} className="d-zero-ring" />
    </g>
  )
}

const rect = (b: Box) => ({ x: b.x, y: b.y, width: b.w, height: b.h })

function PartLayer({
  part,
  layout,
  name,
  overHatch,
  visible,
  turning,
}: {
  part: PartBox
  layout: DrawingLayout
  name: string
  overHatch: string
  visible: boolean
  turning: boolean
}) {
  const { box, cells, placement: p } = part
  const many = cells.length > 1
  const unit = useUnit()
  const { usable, stock } = layout
  const tone = p.fits ? 'part' : 'misfit'
  const usableRight = usable.x + usable.w
  const usableBottom = usable.y + usable.h
  const overW = Math.max(0, p.shortWidthUm / 1000) * layout.scale
  const overH = Math.max(0, p.shortHeightUm / 1000) * layout.scale
  const inner = { w: p.fits ? box.w : box.w - overW, h: p.fits ? box.h : box.h - overH }
  const overWText = `${formatShortfall(p.shortWidthUm, unit)} over`
  const overHText = `${formatShortfall(p.shortHeightUm, unit)} over`
  const lines = turning || many ? [] : wrapName(name, inner.w - 16, inner.h - 12)
  // Dimensions sit just outside whichever sticks out further, the piece or the part.
  const right = Math.max(stock.x + stock.w, box.x + box.w)
  const bottom = Math.max(stock.y + stock.h, box.y + box.h)

  return (
    <g className={`d-layer ${visible ? 'is-shown' : ''}`} aria-hidden={!visible}>
      {p.fits &&
        layout.cutter > 0 &&
        cells.map((c, i) => (
          <rect key={i} x={c.x - layout.cutter} y={c.y - layout.cutter} width={c.w + 2 * layout.cutter} height={c.h + 2 * layout.cutter} rx={layout.cutter} className="d-cutter" data-testid="cutter-path" />
        ))}
      {cells.map((cell, i) => (
        <rect key={i} {...rect(cell)} className={`d-${tone}-fill`} />
      ))}
      {overW > 0 && <rect x={usableRight} y={box.y} width={overW} height={box.h} fill={overHatch} />}
      {overH > 0 && <rect x={box.x} y={usableBottom} width={box.w - overW} height={overH} fill={overHatch} />}
      {cells.map((cell, i) => (
        <rect key={i} {...rect(cell)} className={`d-${tone}-edge ${many ? 'd-part-many' : ''}`} />
      ))}
      {many &&
        !turning &&
        cells[0].w > 24 &&
        cells[0].h > 20 &&
        cells.map((cell, i) => (
          <text key={i} x={cell.x + cell.w / 2} y={cell.y + cell.h / 2 + 5} className="d-name d-name-part">
            {i + 1}
          </text>
        ))}
      {lines.map((line, i) => (
        <text
          key={i}
          x={box.x + inner.w / 2}
          y={box.y + inner.h / 2 + 5 + (i - (lines.length - 1) / 2) * NAME_LINE}
          className={`d-name d-name-${tone}`}
        >
          {line}
        </text>
      ))}
      {overW > Math.max(84, unit === 'in' ? overWText.length * 9.7 + 12 : 0) && box.h > 26 && (
        <OverLabel x={usableRight + overW / 2} y={box.y + box.h / 2} text={overWText} />
      )}
      {overH > 30 && box.w - overW > Math.max(90, unit === 'in' ? overHText.length * 9.7 + 12 : 0) && (
        <OverLabel x={box.x + (box.w - overW) / 2} y={usableBottom + overH / 2} text={overHText} />
      )}
      <DimensionX box={cells.findLast((c) => c.x === cells[0].x) ?? box} edge={bottom} side="below" label={formatLength(p.partWidthUm, unit)} tone={tone} />
      <DimensionY box={cells.findLast((c) => c.y === cells[0].y) ?? box} edge={right} side="right" label={formatLength(p.partHeightUm, unit)} tone={tone} />
    </g>
  )
}

const NAME_LINE = 20

/** Break a name between words so it fits, or leave it out. Never clip it. */
function wrapName(name: string, width: number, height: number): string[] {
  const fits = (text: string) => text.length * 8.4 <= width
  const lines: string[] = []
  for (const word of name.split(/\s+/)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && fits(joined)) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return lines.every(fits) && lines.length * NAME_LINE <= height ? lines : []
}

function OverLabel({ x, y, text }: { x: number; y: number; text: string }) {
  const w = text.length * 9.7 + 12
  return (
    <g>
      <rect x={x - w / 2} y={y - 13} width={w} height={26} rx={3} className="d-over-chip" />
      <text x={x} y={y + 5} className="d-dim d-dim-misfit">
        {text}
      </text>
    </g>
  )
}

/** Horizontal dimension: extension lines, arrows, and a number outside the shape. */
function DimensionX({ box, edge, side, label, tone }: DimensionProps<'above' | 'below'>) {
  const dir = side === 'above' ? -1 : 1
  const y = edge + dir * 20
  const from = side === 'above' ? box.y : box.y + box.h
  const x2 = box.x + box.w
  return (
    <g className={`d-dimension d-dimension-${tone}`}>
      <path d={`M ${box.x} ${from + dir * 3} V ${y + dir * 5} M ${x2} ${from + dir * 3} V ${y + dir * 5}`} className="d-extension" />
      <path d={`M ${box.x} ${y} H ${x2}`} />
      {box.w > 22 && <path d={`${arrow(box.x, y, 1, 0)} ${arrow(x2, y, -1, 0)}`} className="d-arrow" />}
      <text x={box.x + box.w / 2} y={side === 'above' ? y - 9 : y + 21} className={`d-dim d-dim-${tone}`}>
        {label}
      </text>
    </g>
  )
}

/** Vertical dimension. The number stays horizontal so nobody tilts their head. */
function DimensionY({ box, edge, side, label, tone }: DimensionProps<'left' | 'right'>) {
  const dir = side === 'left' ? -1 : 1
  const x = edge + dir * 20
  const from = side === 'left' ? box.x : box.x + box.w
  const y2 = box.y + box.h
  return (
    <g className={`d-dimension d-dimension-${tone}`}>
      <path d={`M ${from + dir * 3} ${box.y} H ${x + dir * 5} M ${from + dir * 3} ${y2} H ${x + dir * 5}`} className="d-extension" />
      <path d={`M ${x} ${box.y} V ${y2}`} />
      {box.h > 22 && <path d={`${arrow(x, box.y, 0, 1)} ${arrow(x, y2, 0, -1)}`} className="d-arrow" />}
      <text
        x={x + dir * 9}
        y={box.y + box.h / 2 + 5}
        className={`d-dim d-dim-${tone}`}
        style={{ textAnchor: side === 'left' ? 'end' : 'start' }}
      >
        {label}
      </text>
    </g>
  )
}

interface DimensionProps<Side> {
  box: Box
  edge: number
  side: Side
  label: string
  tone: 'stock' | 'part' | 'misfit'
}

/** A slim arrowhead with its tip at (x, y), pointing away from (dx, dy). */
function arrow(x: number, y: number, dx: number, dy: number): string {
  const [l, w] = [9, 2.6]
  return `M ${x} ${y} L ${x + dx * l + dy * w} ${y + dy * l + dx * w} L ${x + dx * l - dy * w} ${y + dy * l - dx * w} Z`
}

/** A quarter-circle arrow: this is the same part, seen the other way round. */
function TurnArrow({ layout, shown, markerId }: { layout: DrawingLayout; shown: Orientation; markerId: string }) {
  const part = layout.parts[shown]?.box
  if (!part) return null
  const cx = part.x + part.w / 2
  const cy = part.y + part.h / 2
  const r = Math.max(26, Math.min(64, Math.min(layout.stock.w, layout.stock.h) * 0.34))
  return (
    <g className="d-turn">
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 Z" className="d-turn-head" />
        </marker>
      </defs>
      <path d={`M ${cx + r} ${cy} A ${r} ${r} 0 0 1 ${cx} ${cy + r}`} pathLength={1} markerEnd={`url(#${markerId})`} />
    </g>
  )
}

function smallOverhang(p: Placement, scale: number): { axis: 'width' | 'height'; overUm: number } | undefined {
  const options = [
    { axis: 'width' as const, overUm: p.shortWidthUm },
    { axis: 'height' as const, overUm: p.shortHeightUm },
  ].filter((o) => o.overUm > 0)
  // Only useful when the overhang is the whole story and too thin to see.
  return options.length === 1 && (options[0].overUm / 1000) * scale < 10 ? options[0] : undefined
}

/** A magnified look at the edge, for misses too small to see at full view. */
function EdgeDetail({ overUm, marginUm, axis, scale }: { overUm: number; marginUm: number; axis: 'width' | 'height'; scale: number }) {
  const id = useId()
  const [limit, over, size] = [46, 26, 112]
  const unit = useUnit()
  const zoom = over / (overUm / 1000)
  const stockEdge = limit + (marginUm / 1000) * zoom
  return (
    <figure className="edge-detail" data-testid="edge-detail">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <defs>
          <clipPath id={`${id}c`}>
            <circle cx={size / 2} cy={size / 2} r={size / 2 - 2} />
          </clipPath>
          <pattern id={`${id}h`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="9" className="d-hatch" />
          </pattern>
          <pattern id={`${id}o`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="7" className="d-over-hatch" />
          </pattern>
        </defs>
        <g clipPath={`url(#${id}c)`}>
          <rect width={size} height={size} className="d-paper" />
          <g transform={axis === 'height' ? `matrix(0 1 1 0 0 0)` : undefined}>
            <rect width={Math.min(size, stockEdge)} height={size} className="d-stock-fill" />
            <rect width={Math.min(size, stockEdge)} height={size} fill={`url(#${id}h)`} />
            {stockEdge < size && <line x1={stockEdge} x2={stockEdge} y1="0" y2={size} className="d-stock-edge" />}
            <rect x="-4" y="34" width={limit + over + 4} height={size} className="d-misfit-fill" />
            <rect x={limit} y="34" width={over} height={size} fill={`url(#${id}o)`} />
            <rect x="-4" y="34" width={limit + over + 4} height={size} className="d-misfit-edge" />
            <line x1={limit} x2={limit} y1="0" y2={size} className="d-margin" />
          </g>
        </g>
        <circle cx={size / 2} cy={size / 2} r={size / 2 - 2} className="d-lens" />
      </svg>
      <figcaption>
        <strong>{formatShortfall(overUm, unit)} {unit} over</strong>
        <span>Edge enlarged about {Math.round(zoom / scale).toLocaleString('en-US')}×</span>
      </figcaption>
    </figure>
  )
}

function Legend({ request, zero, misfit, gridMm }: { request: PartRequest; zero: boolean; misfit: boolean; gridMm?: number }) {
  const unit = useUnit()
  return (
    <ul className="legend" aria-label="Drawing key">
      <li>
        <span className="swatch swatch-stock" /> Clear area of the piece
      </li>
      {hasEdgeSpace(request) && (
        <li>
          <span className="swatch swatch-margin" /> {edgeKey(request, unit)}
        </li>
      )}
      {request.clampUm && (
        <li>
          <span className="swatch swatch-clamp" /> Clamps
        </li>
      )}
      {request.cutterUm && !misfit && (
        <li>
          <span className="swatch swatch-cutter" /> {formatLength(request.cutterUm, unit)} {unit} cutter path
        </li>
      )}
      {misfit ? (
        <li>
          <span className="swatch swatch-over" /> Part, past the {hasEdgeSpace(request) ? `${edgeWord(request)} line` : 'edge'}
        </li>
      ) : (
        <li>
          <span className="swatch swatch-part" /> {request.quantity > 1 ? `Parts, ${formatLength(request.gapUm, unit)} ${unit} apart` : 'Part'}
        </li>
      )}
      {zero && (
        <li>
          <svg width="20" height="20" viewBox="-10 -10 20 20" aria-hidden="true">
            <ZeroMark x={0} y={0} />
          </svg>
          Zero corner
        </li>
      )}
      <li className="legend-note">
        Dimensions in {unit === 'in' ? 'inches' : 'mm'}. Scaled to fit{gridMm !== undefined && `, grid squares are ${unit === 'in' ? formatLength(gridMm * 1000, unit) : gridMm} ${unit}`}.
      </li>
    </ul>
  )
}
