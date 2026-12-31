import { useAutoAnimate } from '@formkit/auto-animate/react'
import { useState, type MouseEvent } from 'react'
import { explainRejection } from '../domain/explain'
import { canDraw, isNearThickness } from '../domain/match'
import type { MatchResult, PartRequest, Rejection, Stock } from '../domain/types'
import { longestSide } from '../domain/layout'
import { formatSize } from '../domain/inches'
import { formatPercent } from '../domain/units'
import { focusInView } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { MiniShape } from './MiniShape'

const FIRST = 6

interface Props {
  result: MatchResult
  request: PartRequest
  selectedId?: string
  onSelect: (stockId: string) => void
  /** Search again with the thickness this piece was saved with. */
  onThickness: (stock: Stock) => void
  onFound: (stock: Stock) => void
}

export function MatchList({ result, request, selectedId, onSelect, onThickness, onFound }: Props) {
  const { matches, rejections } = result
  const unit = useUnit()
  // Rows slide to their new places when the answer changes. It keeps still if the device asks for less motion.
  const [fits] = useAutoAnimate<HTMLFieldSetElement>({ duration: 260 })
  const [misses] = useAutoAnimate<HTMLUListElement>({ duration: 260 })
  const open = rejections.filter((r) => r.reason !== 'used')
  const used = rejections.filter((r) => r.reason === 'used')
  const spanUm = longestSide([...matches, ...open].map((x) => x.stock).concat())

  return (
    <div className="lists">
      {matches.length > 0 && (
        <fieldset className="panel list-panel" ref={fits}>
          <legend>
            {matches.length === 1 ? '1 piece fits' : `${matches.length} pieces fit`}
            {matches.length > 1 && <span className="quiet">, smallest first</span>}
          </legend>
          <Limited items={matches} noun="matches">
            {(match, index) => (
              <label key={match.stock.id} className="row row-match">
                <input
                  type="radio"
                  name="match"
                  value={match.stock.id}
                  checked={match.stock.id === selectedId}
                  onChange={() => onSelect(match.stock.id)}
                />
                <span className="rank">{index + 1}</span>
                <MiniShape stock={match.stock} placement={match.placement} request={request} spanUm={spanUm} />
                <span className="row-main">
                  <span className="row-title">
                    <span className="mono">{match.stock.displayId}</span> in {match.stock.bin}
                  </span>
                  <span className="quiet">
                    {formatSize(match.stock.widthUm, match.stock.heightUm, unit)} {unit},{' '}
                    {match.orientation === 90 ? 'turned 90°' : 'as entered'}
                  </span>
                </span>
                <span className="row-figure">
                  {formatPercent(match.utilization)} <span className="quiet">used</span>
                </span>
              </label>
            )}
          </Limited>
        </fieldset>
      )}

      {(open.length > 0 || used.length > 0) && (
        <section className="panel list-panel" aria-labelledby="rejected-title">
          <h3 id="rejected-title">Why others didn't fit</h3>
          <ul ref={misses}>
            <Limited items={open} noun="pieces" inList>
              {(rejection) => (
                <li key={rejection.stock.id} className={`row ${rejection.stock.id === selectedId ? 'is-selected' : ''}`}>
                  <MiniShape
                    stock={rejection.stock}
                    placement={canDraw(rejection) ? rejection.closest : undefined}
                    request={request}
                    spanUm={spanUm}
                  />
                  <span className="row-main">
                    <span className="row-title">
                      <span className="mono">{rejection.stock.displayId}</span> in {rejection.stock.bin}
                    </span>
                    <span className="quiet">{explainRejection(rejection, request, unit)}</span>
                    {canDraw(rejection) && rejection.rotationWouldFit && (
                      <span className="unlock">{request.quantity > 1 ? 'All would fit if turned 90°.' : 'Would fit if turned 90°.'}</span>
                    )}
                    {isNearThickness(rejection, request) && (
                      <span className="unlock">Almost the same, so it may be the same sheet. It would fit. Measure it to be sure.</span>
                    )}
                  </span>
                  {isNearThickness(rejection, request) && (
                    <button
                      type="button"
                      className="button small"
                      aria-label={`Use thickness of ${rejection.stock.displayId}`}
                      onClick={() => onThickness(rejection.stock)}
                    >
                      Use thickness
                    </button>
                  )}
                  {rejection.reason === 'missing' && (
                    <button type="button" className="button small" aria-label={`Found it: ${rejection.stock.displayId}, from the list`} onClick={() => onFound(rejection.stock)}>
                      Found it
                    </button>
                  )}
                  {canDraw(rejection) && <ShowButton rejection={rejection} onSelect={onSelect} active={rejection.stock.id === selectedId} />}
                </li>
              )}
            </Limited>
          </ul>
          {used.length > 0 && (
            <p className="quiet used-line">
              Already used: {used.slice(0, 12).map((r) => r.stock.displayId).join(', ')}
              {used.length > 12 && ` and ${used.length - 12} more`}
            </p>
          )}
        </section>
      )}
    </div>
  )
}

function ShowButton({ rejection, onSelect, active }: { rejection: Rejection; onSelect: (id: string) => void; active: boolean }) {
  return (
    <button
      type="button"
      className="button small"
      aria-pressed={active}
      aria-label={`Show ${rejection.stock.displayId} in the drawing`}
      onClick={() => onSelect(rejection.stock.id)}
    >
      Show
    </button>
  )
}

/** Keeps a long inventory readable: the first few rows, then a button for the rest. */
function Limited<T>({ items, noun, inList, children }: { items: T[]; noun: string; /** Inside a ul, where everything has to be an li. */ inList?: boolean; children: (item: T, index: number) => React.ReactNode }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, FIRST)
  const showAll = (event: MouseEvent<HTMLButtonElement>) => {
    const list = event.currentTarget.closest('fieldset, ul')
    setAll(true)
    // This button goes away, so carry on at the first row it brought in.
    window.setTimeout(() => {
      const row = list?.querySelectorAll<HTMLElement>('.row')[FIRST]
      if (row) row.tabIndex = -1
      focusInView(row?.querySelector('input') ?? row)
    }, 0)
  }
  const more = (
    <button type="button" className="button small more" onClick={showAll}>
      Show all {items.length} {noun}
    </button>
  )
  return (
    <>
      {shown.map(children)}
      {items.length > shown.length && (inList ? <li>{more}</li> : more)}
    </>
  )
}
