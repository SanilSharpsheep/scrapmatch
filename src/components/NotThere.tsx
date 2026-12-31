import type { MissingFit } from '../domain/match'
import type { Stock } from '../domain/types'
import { lookDate } from '../domain/look'

const SHOWN = 3

/** Better answers that were not in their place. Each one stays a press away, which is also how a slip is undone. */
export function NotThere({ missing, onFound }: { missing: MissingFit[]; onFound: (stock: Stock) => void }) {
  if (missing.length === 0) return null
  const more = missing.length - SHOWN
  return (
    <ul className="notice notice-warning result-note not-there" data-testid="not-there">
      {missing.slice(0, SHOWN).map(({ stock, look }) => (
        <li key={stock.id}>
          <span>
            <strong>{stock.displayId}</strong> would fit, but it was not in {stock.bin} when someone looked on {lookDate(look)}.
          </span>
          <button type="button" className="button small" aria-label={`Found it: ${stock.displayId}`} onClick={() => onFound(stock)}>
            Found it
          </button>
        </li>
      ))}
      {more > 0 && <li>{more === 1 ? '1 more piece was' : `${more} more pieces were`} not found. See Inventory.</li>}
    </ul>
  )
}
