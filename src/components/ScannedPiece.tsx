import { Plus } from 'lucide-react'
import type { StockState } from './scanned'
import { materialLabel } from '../domain/materials'
import type { LabelDetails } from '../domain/label'
import type { Stock } from '../domain/types'
import { formatSize, formatThickness } from '../domain/inches'
import { useUnit } from '../lib/unit'
import { MiniShape } from './MiniShape'
import { Photo } from './Photo'

/** What a phone shows after scanning a label. */
export function ScannedPiece({ details, here, onAdd, onFound }: {
  /** undefined when the code was damaged or not made by ScrapMatch. */
  details?: LabelDetails
  /** What this device knows about a piece with the same ID. */
  here: StockState
  onAdd: () => void
  onFound: (stock: Stock) => void
}) {
  const unit = useUnit()
  if (!details) {
    return (
      <div className="page scanned">
        <div className="panel empty">
          <h1 id="view-title" tabIndex={-1}>
            That label could not be read
          </h1>
          <p>The code may be damaged, or it was not printed by ScrapMatch. Look the piece up by the ID written on it.</p>
          <a className="button primary" href="#inventory">
            Open inventory
          </a>
        </div>
      </div>
    )
  }
  // This device's own record is newer than paper, so it wins when there is one.
  const shown = here.stock ?? details
  const size = Math.max(shown.widthUm, shown.heightUm)
  return (
    <div className="page scanned">
      <article className="panel scanned-card">
        {here.stock?.photo ? (
          <Photo blob={here.stock.photo} alt={`Photo of ${shown.displayId}`} className="scanned-photo" />
        ) : (
          <MiniShape stock={shown} spanUm={size} size={120} />
        )}
        <div>
          <h1 id="view-title" className="mono" tabIndex={-1}>
            {shown.displayId}
          </h1>
          <p className="scanned-size">
            <span className="mono">{formatSize(shown.widthUm, shown.heightUm, unit)}</span> {unit} clear area
          </p>
          <p>
            {materialLabel(shown.materialKey)}, {formatThickness(shown.thicknessUm, unit)} thick
          </p>
          <p>Belongs in {shown.bin}</p>
          {shown.sizeFrom && <p className="unlock-warn">Size estimated from a photo</p>}
        </div>
        <p className={`notice ${here.warn ? 'notice-warning' : ''}`} data-testid="scan-status">
          {here.message}
        </p>
        <div className="button-row">
          {!here.stock && (
            <button type="button" className="button primary" onClick={onAdd}>
              <Plus size={18} aria-hidden="true" /> Add to this device
            </button>
          )}
          {here.stock && here.missing && (
            <button type="button" className="button primary" onClick={() => here.stock && onFound(here.stock)}>
              Found it
            </button>
          )}
          <a className={`button ${here.stock && !here.missing ? 'primary' : ''}`} href="#find">
            Find a piece for a part
          </a>
        </div>
        <p className="size-note">Size check only. Verify the actual piece, material and usable area before fabrication.</p>
      </article>
    </div>
  )
}
