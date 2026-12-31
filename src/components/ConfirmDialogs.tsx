import { useRef, useState } from 'react'
import { StoreProblem } from '../data/rules'
import { materialLabel } from '../domain/materials'
import type { Match, PartRequest, Reuse, Stock } from '../domain/types'
import { formatSize, formatThickness } from '../domain/inches'
import { formatUsd } from '../domain/units'
import { useUnit } from '../lib/unit'
import { estimateValueCents } from '../domain/value'
import { Dialog } from './Dialog'

/** Runs one action at most once at a time, and turns failures into a message. */
function useOnce(action: () => Promise<void>) {
  const started = useRef(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const run = async () => {
    // A ref changes immediately, so a fast double click cannot slip past it.
    if (started.current) return
    started.current = true
    setBusy(true)
    try {
      await action()
    } catch (error) {
      setProblem(error instanceof StoreProblem ? error.message : 'Something went wrong. Nothing was changed.')
      setBusy(false)
    }
  }
  return { run, busy, problem }
}

export function UseDialog({ match, request, onConfirm, onClose }: {
  match: Match
  request: PartRequest
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const { stock, placement } = match
  const unit = useUnit()
  const { run, busy, problem } = useOnce(onConfirm)
  const value = estimateValueCents(request)
  return (
    <Dialog title={`Mark ${stock.displayId} as used?`} onClose={onClose}>
      <dl className="summary">
        <div>
          <dt>Part</dt>
          <dd>
            {request.quantity > 1 && `${request.quantity} × `}
            {request.partName}
          </dd>
        </div>
        <div>
          <dt>Placement</dt>
          <dd>
            <span className="mono">{formatSize(placement.partWidthUm, placement.partHeightUm, unit)}</span> {unit},{' '}
            {match.orientation === 90 ? 'turned 90°' : 'as entered'}
          </dd>
        </div>
        <div>
          <dt>Piece</dt>
          <dd>
            <span className="mono">{stock.displayId}</span>, {materialLabel(stock.materialKey)}, {formatThickness(stock.thicknessUm, unit)}
          </dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{stock.bin}</dd>
        </div>
        {value !== undefined && (
          <div>
            <dt>Estimated value</dt>
            <dd className="mono">{formatUsd(value)}</dd>
          </div>
        )}
      </dl>
      <p>
        The whole piece leaves your available stock. If something useful is left after cutting, you can measure it and
        add it next.
      </p>
      {problem && (
        <p className="notice notice-warning" role="alert">
          {problem}
        </p>
      )}
      <div className="dialog-actions">
        {problem ? (
          <button type="button" className="button primary" onClick={onClose}>
            Back to updated matches
          </button>
        ) : (
          <>
            <button type="button" className="button primary" disabled={busy} onClick={() => void run()}>
              Yes, mark as used
            </button>
            <button type="button" className="button" onClick={onClose}>
              Cancel
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}

export function DeleteDialog({ stock, onConfirm, onClose }: { stock: Stock; onConfirm: () => Promise<void>; onClose: () => void }) {
  const unit = useUnit()
  const { run, busy, problem } = useOnce(onConfirm)
  return (
    <Dialog title={`Delete ${stock.displayId}?`} onClose={onClose}>
      <p>
        This removes the {formatSize(stock.widthUm, stock.heightUm, unit)} {unit} piece in {stock.bin}
        {stock.photo ? ' and its photo' : ''}. It cannot be undone.
      </p>
      {problem && (
        <p className="notice notice-warning" role="alert">
          {problem}
        </p>
      )}
      <div className="dialog-actions">
        {!problem && (
          <button type="button" className="button danger" disabled={busy} onClick={() => void run()}>
            Delete piece
          </button>
        )}
        <button type="button" className="button" onClick={onClose}>
          {problem ? 'Close' : 'Keep piece'}
        </button>
      </div>
    </Dialog>
  )
}

/** Shown only when undoing would also remove leftovers that were saved. */
export function UndoDialog({ reuse, piece, leftovers, onConfirm, onClose }: {
  reuse: Reuse
  /** The piece as it is now, which may have moved since the cut. */
  piece: Pick<Stock, 'displayId' | 'bin'>
  leftovers: Stock[]
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const { run, busy, problem } = useOnce(onConfirm)
  const names = leftovers.map((s) => s.displayId).join(', ')
  return (
    <Dialog title={`Undo ${piece.displayId}?`} onClose={onClose}>
      <p>
        {reuse.also?.length
          ? `${piece.displayId} stays used, because it was also cut for "${reuse.also[0].request.partName}" on another device.`
          : `${piece.displayId} goes back to ${piece.bin} as a whole piece.`}{' '}
        {names && `What was saved as its leftover is removed: ${names}.`}
      </p>
      {problem && (
        <p className="notice notice-warning" role="alert">
          {problem}
        </p>
      )}
      <div className="dialog-actions">
        {!problem && (
          <button type="button" className="button primary" disabled={busy} onClick={() => void run()}>
            Undo{names && ` and remove ${names}`}
          </button>
        )}
        <button type="button" className="button" onClick={onClose}>
          {problem ? 'Close' : 'Cancel'}
        </button>
      </div>
    </Dialog>
  )
}
