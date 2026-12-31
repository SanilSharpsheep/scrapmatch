import { isMissing } from '../domain/look'
import type { Stock } from '../domain/types'
import { prefersReducedMotion, useIsNarrow } from '../lib/hooks'
import { CutStage } from './CutStage'
import { hasWebGL } from './webgl'
import { stageLayout } from '../domain/stage'

/** Past this many pieces the labels are too small to read on a phone. */
const PHONE_CROWD = 12

/** The whole rack in 3D. Pressing a piece does what the List view's edit button does. */
export function RackStage({ stock, onPick, onList }: { stock: Stock[]; onPick: (id: string) => void; onList?: () => void }) {
  const narrow = useIsNarrow()
  if (!hasWebGL()) return <p className="notice notice-warning">This browser cannot draw 3D. The List and Rack views show the same pieces.</p>
  const { hidden, pieces } = stageLayout(stock)
  if (pieces.length === 0) {
    return (
      <div className="panel empty" role="status">
        <h2>No available pieces</h2>
        <p>Every piece here is {stock.some(isMissing) ? 'used or was not found' : 'marked used'}, so there is nothing to draw. Add a piece, or switch to List view to see {stock.some(isMissing) ? 'them' : 'the used ones'}.</p>
        {onList && (
          <button type="button" className="button" onClick={onList}>
            Show List view
          </button>
        )}
      </div>
    )
  }
  const crowded = narrow && pieces.length > PHONE_CROWD
  return (
    <figure className="hero-stage">
      <div className="stage-canvas tall">
        <CutStage stock={stock} playKey={0} still={prefersReducedMotion()} onPick={onPick} />
      </div>
      <figcaption>
        <span>
          {pieces.length} available {pieces.length === 1 ? 'piece' : 'pieces'} to scale. Press one to edit it. List view works with a keyboard.
          {hidden > 0 && ` ${hidden} more ${hidden === 1 ? 'is' : 'are'} in List view.`}
          {crowded && ' The labels are small on a phone with this many pieces. List view is easier to read.'}
        </span>
        {onList && (hidden > 0 || crowded) && (
          <button type="button" className="button small" onClick={onList}>
            Show List view
          </button>
        )}
      </figcaption>
    </figure>
  )
}
