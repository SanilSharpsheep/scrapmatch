import { Plus, Undo2 } from 'lucide-react'
import type { Reuse, Stock } from '../domain/types'
import { EmptyArt } from './EmptyArt'
import { formatLargeArea, formatSize, formatSmallArea } from '../domain/inches'
import { formatUsd } from '../domain/units'
import { useUnit } from '../lib/unit'
import { totalReuse } from '../domain/value'

interface Props {
  history: Reuse[]
  stock: Stock[]
  sample: boolean
  onUndo: (reuse: Reuse) => void
  onLeftover: (reuse: Reuse) => void
}

const when = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })

export function ReuseHistory({ history, stock, sample, onUndo, onLeftover }: Props) {
  const totals = totalReuse(history)
  const unit = useUnit()
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 id="view-title" tabIndex={-1}>
            History
          </h1>
          <p className="quiet">Only pieces you confirmed as used appear here. Looking at a match never counts.</p>
        </div>
      </header>

      {history.length === 0 ? (
        <div className="panel empty empty-first">
          <EmptyArt kind="cut" />
          <h2>Nothing reused yet</h2>
          <p>Find a match, then choose "Mark as used" to record it.</p>
          <a className="button primary" href="#find">
            Find a piece
          </a>
        </div>
      ) : (
        <>
          <section className="panel totals" aria-label={sample ? 'Sample totals' : 'Your totals'}>
            <h2>{sample ? 'Sample totals' : 'Your totals'}</h2>
            <dl>
              <div>
                <dt>Pieces reused</dt>
                <dd>{totals.count}</dd>
              </div>
              <div>
                <dt>Part area reused</dt>
                <dd>{formatLargeArea(totals.areaUm2, unit)}</dd>
              </div>
              <div>
                <dt>Estimated material value{totals.pricedOnly && ', priced entries only'}</dt>
                <dd>{totals.valueCents === undefined ? 'No prices entered' : formatUsd(totals.valueCents)}</dd>
              </div>
            </dl>
            <p className="quiet">
              Estimated value is the approximate replacement value of the part area at the price in the form when each piece was marked as used. It does
              not prove money was saved.
            </p>
          </section>

          <ul className="panel history-list">
            {history.map((entry) => (
              <li key={entry.id} className="history-row">
                <div>
                  <h2>
                    {(entry.request.quantity ?? 1) > 1 && `${entry.request.quantity} × `}
                    {entry.request.partName}
                  </h2>
                  <p>
                    <span className="mono">{entry.stock.displayId}</span> from {entry.stock.bin},{' '}
                    {entry.orientation === 90 ? 'turned 90°' : 'as entered'}
                  </p>
                  <p className="quiet">
                    <time dateTime={new Date(entry.at).toISOString()}>{when.format(entry.at)}</time>
                  </p>
                  {leftoversOf(stock, entry).length > 0 && (
                    <p>
                      Leftover saved:{' '}
                      <span className="mono">
                        {leftoversOf(stock, entry)
                          .map((s) => s.displayId)
                          .join(', ')}
                      </span>
                    </p>
                  )}
                </div>
                <p>
                  <span className="mono">{formatSize(entry.request.widthUm, entry.request.heightUm, unit)} {unit}</span>
                  <span className="quiet">{formatSmallArea(entry.partAreaUm2, unit)} reused</span>
                </p>
                <p>
                  {entry.estimatedValueCents === undefined ? (
                    <span className="quiet">No price entered</span>
                  ) : (
                    <>
                      <span className="mono">{formatUsd(entry.estimatedValueCents)}</span>
                      <span className="quiet">estimated value</span>
                    </>
                  )}
                </p>
                <div className="button-row">
                  <button type="button" className="button small" aria-label={`Add what is left of ${entry.stock.displayId}`} onClick={() => onLeftover(entry)}>
                    <Plus size={16} aria-hidden="true" /> Leftover
                  </button>
                  <button type="button" className="button small" aria-label={`Undo reuse of ${entry.stock.displayId}`} onClick={() => onUndo(entry)}>
                    <Undo2 size={16} aria-hidden="true" /> Undo
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

const leftoversOf = (stock: Stock[], entry: Reuse): Stock[] => stock.filter((s) => s.cutFrom === entry.id)
