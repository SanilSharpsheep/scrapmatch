import { formatLargeArea } from '../domain/inches'
import { formatUsd } from '../domain/units'
import { useUnit } from '../lib/unit'
import { isOnRack } from '../domain/look'
import { areaOf } from '../domain/match'
import type { Reuse, Stock } from '../domain/types'
import { totalReuse } from '../domain/value'

/** Three facts about the rack, added up from the records below. */
export function InventorySummary({ stock, history, sample }: { stock: Stock[]; history: Reuse[]; sample: boolean }) {
  const available = stock.filter(isOnRack)
  const totals = totalReuse(history)
  const unit = useUnit()
  return (
    <dl className="panel summary-strip" aria-label={sample ? 'Sample summary' : 'Summary'}>
      <div>
        <dt>On the rack</dt>
        <dd>
          {available.length} {available.length === 1 ? 'piece' : 'pieces'}
        </dd>
        <dd className="quiet">{formatLargeArea(available.reduce((sum, s) => sum + areaOf(s), 0), unit)} of clear area</dd>
      </div>
      <div>
        <dt>Reused so far</dt>
        <dd>
          {totals.count} {totals.count === 1 ? 'piece' : 'pieces'}
        </dd>
        <dd className="quiet">{formatLargeArea(totals.areaUm2, unit)} of parts</dd>
      </div>
      <div>
        <dt>Estimated value of those parts</dt>
        <dd>{totals.valueCents === undefined ? 'No prices yet' : formatUsd(totals.valueCents)}</dd>
        <dd className="quiet">{totals.pricedOnly ? 'Priced entries only, not money saved' : 'Not the same as money saved'}</dd>
      </div>
    </dl>
  )
}
