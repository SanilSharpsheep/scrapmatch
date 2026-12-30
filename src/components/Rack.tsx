import { Fragment, useMemo, type CSSProperties } from 'react'
import type { MatchResult, Stock } from '../domain/types'
import { formatSize } from '../domain/inches'
import { formatPercent } from '../domain/units'
import { materialLabel } from '../domain/materials'
import { useElementSize } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { materialPatternId } from '../lib/materialTone'
import { rackLayout } from '../lib/rackLayout'
import './rack.css'

interface Props {
  stock: Stock[]
  result?: MatchResult
  selectedId?: string | null
  onSelect?: (id: string) => void
  /** Pieces that cannot be opened in the drawing are shown, but not pressable. Without onSelect, none are. */
  canSelect?: (id: string) => boolean
  label?: string
}

/** The ID as it fits on the piece. The full ID is always in the tooltip and the accessible name. */
function stampFor(id: string, w: number, h: number): string | undefined {
  const room = Math.floor((w - 10) / 6.1)
  if (h < 22 || room < 6) return undefined
  return id.length <= room ? id : `${id.slice(0, room - 1)}…`
}

export function Rack({ stock, result, selectedId, onSelect, canSelect, label }: Props) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const unit = useUnit()
  const width = size?.width ?? 320
  const maxWidthPx = Math.max(120, width - 24)
  const maxPiecePx = Math.max(60, Math.min(220, maxWidthPx))
  const shelves = useMemo(() => rackLayout(stock, { maxWidthPx, maxPiecePx }), [stock, maxWidthPx, maxPiecePx])

  const rankOf = new Map<string, number>()
  result?.matches.forEach((m, i) => rankOf.set(m.stock.id, i + 1))
  const matchOf = new Map(result?.matches.map((m) => [m.stock.id, m]))
  const rejected = new Set(result?.rejections.map((r) => r.stock.id))

  const offsets = shelves.map((_, i) => shelves.slice(0, i).reduce((sum, sh) => sum + sh.items.length, 0))
  return (
    <section aria-label={label ?? 'Rack'} className="rack" ref={ref}>
      {shelves.length === 0 ? (
        <p className="rack-empty">No available pieces to show on the rack.</p>
      ) : (
        shelves.map((shelf, si) => (
          <div className="rack-shelf" key={shelf.bin}>
            <div className="rack-pieces" style={{ width: shelf.width, height: shelf.height }}>
              {shelf.items.map((item, ii) => {
                const s = item.stock
                const rank = rankOf.get(s.id)
                const isRejected = rejected.has(s.id)
                const match = matchOf.get(s.id)
                const selected = selectedId === s.id
                const base = `${s.displayId} in ${s.bin}, ${formatSize(s.widthUm, s.heightUm, unit)} ${unit === 'in' ? 'inches' : 'millimeters'}`
                const state = match
                  ? `, fits, ${formatPercent(match.utilization)} used, rank ${rank}${rank === 1 ? ', best' : ''}`
                  : isRejected
                    ? ', does not fit'
                    : ''
                const locked = !onSelect || (canSelect ? !canSelect(s.id) : false)
                const name = `${base}${state}`
                const stamp = stampFor(s.displayId, item.w, item.h)
                const delay = Math.min((offsets[si] ?? 0) + ii, 24) * 25
                return (
                  <Fragment key={s.id}>
                  <button
                    type="button"
                    className={`rack-piece${locked ? ' is-locked' : ''}${match ? ' is-match' : ''}${isRejected ? ' is-dim' : ''}${selected ? ' is-selected' : ''}`}
                    style={{ left: item.x, top: item.y, width: item.w, height: item.h, animationDelay: `${delay}ms`, '--turn': (offsets[si] ?? 0) + ii } as CSSProperties}
                    aria-label={name}
                    aria-pressed={locked || !result ? undefined : selected}
                    disabled={locked}
                    title={`${name}. ${materialLabel(s.materialKey)}`}
                    onClick={() => onSelect?.(s.id)}
                  >
                    <svg width={item.w} height={item.h} viewBox={`0 0 ${item.w} ${item.h}`} aria-hidden="true" focusable="false">
                      <rect x="0" y="0" width={item.w} height={item.h} fill={`url(#${materialPatternId(s.materialKey)})`} />
                      {match && (
                        <rect x="1" y="1" width={Math.max(0, item.w - 2)} height={Math.max(0, item.h - 2)} fill="none" className="rack-edge-under" />
                      )}
                      <rect
                        x="1"
                        y="1"
                        width={Math.max(0, item.w - 2)}
                        height={Math.max(0, item.h - 2)}
                        fill="none"
                        className={match ? 'rack-edge rack-edge-match' : 'rack-edge'}
                      />
                      {stamp && (
                        <text x="5" y={item.h - 6} className="rack-stamp">
                          {stamp}
                        </text>
                      )}
                    </svg>
                  </button>
                  {rank !== undefined && (
                    <span className="rack-badge" aria-hidden="true" style={{ left: item.x + item.w, top: item.y }}>
                      {rank}
                      {rank === 1 && <span className="rack-best"> Best</span>}
                    </span>
                  )}
                  </Fragment>
                )
              })}
            </div>
            <div className="rack-rail">
              <span className="rack-plate" title={shelf.bin}>{shelf.bin}</span>
            </div>
          </div>
        ))
      )}
    </section>
  )
}
