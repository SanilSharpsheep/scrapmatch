import { formatM2, formatUsd } from '../domain/units'
import { areaOf } from '../domain/match'
import type { Reuse, Stock } from '../domain/types'
import { totalReuse } from '../domain/value'

/** Three facts about the rack, added up from the records below. */
export function InventorySummary({ stock, history, sample }: { stock: Stock[]; history: Reuse[]; sample: boolean }) {
  const available = stock.filter((s) => s.status === 'available')
  const totals = totalReuse(history)
  return (
    <dl className="panel summary-strip" aria-label={sample ? 'Sample summary' : 'Summary'}>
      <div>
        <dt>On the rack</dt>
        <dd>
          {available.length} {available.length === 1 ? 'piece' : 'pieces'}
        </dd>
        <dd className="quiet">{formatM2(available.reduce((sum, s) => sum + areaOf(s), 0))} m² of clear area</dd>
      </div>
      <div>
        <dt>Reused so far</dt>
        <dd>
          {totals.count} {totals.count === 1 ? 'piece' : 'pieces'}
        </dd>
        <dd className="quiet">{formatM2(totals.areaUm2)} m² of parts</dd>
      </div>
      <div>
        <dt>Estimated value of those parts</dt>
        <dd>{totals.valueCents === undefined ? 'No prices yet' : formatUsd(totals.valueCents)}</dd>
        <dd className="quiet">{totals.pricedOnly ? 'Priced entries only, not money saved' : 'Not the same as money saved'}</dd>
      </div>
    </dl>
  )
}
