import { Check, Printer, RotateCw, SearchX, X } from 'lucide-react'
import type { Ref } from 'react'
import { edgeWord, hasEdgeSpace } from '../domain/cutter'
import { describePlacement, describeShortfall, explainMatch, explainRejection, explainTight } from '../domain/explain'
import { defaultOrientation, isNearMiss, isSquare, isTight, place, type MissingFit } from '../domain/match'
import { materialLabel } from '../domain/materials'
import type { Zero } from '../domain/setup'
import type { Match, Orientation, PartRequest, Placement, SizeRejection, Stock } from '../domain/types'
import { formatLength, formatSize, formatThickness } from '../domain/inches'
import { formatPercent, formatUsd } from '../domain/units'
import { useUnit } from '../lib/unit'
import { estimateValueCents } from '../domain/value'
import { RotationSwitch } from './Field'
import { CutOverlay } from '../stage/CutOverlay'
import { FitDiagram } from './FitDiagram'
import { NotThere } from './NotThere'
import { RollingPercent } from './RollingNumber'

export interface ViewState {
  orientation: Orientation
  turning: boolean
  /** True while the staged before-and-after is playing. */
  playing: boolean
}

interface Props {
  headingRef: Ref<HTMLHeadingElement>
  request: PartRequest
  inventory: Stock[]
  /** Every piece that fits, so the 3D view can light them. */
  fitIds: string[]
  /** Either a piece that fits, or a near miss being looked at. */
  subject: Match | SizeRejection
  /** 0 for the best match. */
  rank: number
  /** False when the better match has the same area and is only listed first. */
  smallerFits: boolean
  /** How many pieces fit in all. */
  total: number
  /** The next bigger piece that also fits, if there is one. */
  keeps?: Match
  /** With rotation off, the smaller piece that turning the part would allow. */
  turnFor?: Match
  /** Space beside the part, when it is small and nobody has said how wide the cutter is. */
  cutterRoomUm?: number
  onCutter: () => void
  /** Other things worth knowing, shown right under the answer. */
  nudges?: React.ReactNode
  priceSource: string
  /** Set when the search used a piece's thickness in place of the typed one. */
  thicknessNote?: string
  /** Marks the corner the setup sheet measures from. */
  zero?: Zero
  view: ViewState | null
  onView: (orientation: Orientation) => void
  onReplay: () => void
  /** The offer goes away once it is taken, so focus moves to the new answer. */
  onTurn: () => void
  onRotation: (on: boolean) => void
  /** Ask for fewer parts, so this piece can hold them all. */
  onQuantity: (quantity: number) => void
  onUse: () => void
  /** Pieces that would fit, but were not in their place. */
  missing: MissingFit[]
  /** Someone looked, and this piece was not there. */
  onNotThere: () => void
  onFound: (stock: Stock) => void
}

export function ResultPanel({ headingRef, request, inventory, fitIds, subject, rank, smallerFits, total, keeps, turnFor, cutterRoomUm, onCutter, nudges, priceSource, thicknessNote, zero, view, onView, onReplay, onTurn, onRotation, onQuantity, onUse, missing, onNotThere, onFound }: Props) {
  const { stock } = subject
  const unit = useUnit()
  const match = subject.kind === 'match' ? subject : undefined
  const shown = view?.orientation ?? defaultOrientation(subject)
  const placement = place(stock, request, shown)
  const canTurn = !isSquare(request)
  const previewing = match !== undefined && shown !== match.orientation
  const valueCents = estimateValueCents(request)

  return (
    <section className="result" aria-labelledby="result-title">
      <header className={`result-head${match ? ' names-bin' : ''}`}>
        <h2 id="result-title" ref={headingRef} tabIndex={-1}>
          <Title subject={subject} rank={rank} request={request} />
        </h2>
        {match && (
          <div className="result-actions">
            <button type="button" className="button primary" disabled={previewing} onClick={onUse}>
              <Check size={18} aria-hidden="true" /> Mark as used
            </button>
            <button type="button" className="button" disabled={previewing} onClick={() => window.print()}>
              <Printer size={18} aria-hidden="true" /> Print setup sheet
            </button>
          </div>
        )}
        <p className="why">
          {subject.kind === 'match' ? explainMatch(subject, request, unit) : explainRejection(subject, request, unit)}
        </p>
        {turnFor && (
          <div className="notice turn-offer" data-testid="turn-offer">
            <p>
              <strong>A smaller piece fits if you turn the part.</strong> {turnFor.stock.displayId} in {turnFor.stock.bin} would be{' '}
              {formatPercent(turnFor.utilization)} used, and {stock.displayId} stays whole.
            </p>
            <button type="button" className="button" onClick={onTurn}>
              <RotateCw size={18} aria-hidden="true" /> Allow rotation
            </button>
          </div>
        )}
        {match && (
          <p className="quiet">
            {/* The offer above already compares the pieces, so it takes the place of this line. */}
            {rank > 0 ? (smallerFits ? 'A smaller piece also fits.' : 'Another piece with the same area also fits.') : turnFor ? '' : missing.length > 0 ? (total === 1 ? 'The only one left that fits.' : 'Smallest one left that fits.') : total === 1 ? 'The only piece that fits.' : 'Smallest piece that fits.'}
            {keeps && !(turnFor && rank === 0) &&
              ` ${keeps.stock.displayId} would be ${formatPercent(keeps.utilization)} used, and stays available for a bigger part.`}
            {nudges}
          </p>
        )}
        {!match && nudges && <p className="quiet">{nudges}</p>}
        {match && (
          <p className="look-line">
            <span>Can't find it in {stock.bin}?</span>{' '}
            <button type="button" className="button small" aria-label={`Not there: ${stock.displayId}`} onClick={onNotThere}>
              <SearchX size={16} aria-hidden="true" /> Not there
            </button>
          </p>
        )}
        <NotThere missing={missing} onFound={onFound} />
        {thicknessNote && (
          <p className="notice notice-warning result-note" data-testid="thickness-note">
            {thicknessNote}
          </p>
        )}
        {stock.sizeFrom && (
          <p className="notice notice-warning result-note" data-testid="estimated">
            The size of {stock.displayId} was estimated from a photo. Measure it with a ruler before you cut.
          </p>
        )}
        {match && isTight(match) && (
          <p className="notice notice-warning result-note" data-testid="tight">
            {explainTight(match, unit)}
          </p>
        )}
        {cutterRoomUm !== undefined && (
          <div className="notice notice-warning result-note cutter-hint" data-testid="cutter-hint">
            <p>
              Only {formatLength(cutterRoomUm, unit)} {unit} beside the part for a cutter. Add its size to check that it fits.
            </p>
            <button type="button" className="button small" onClick={onCutter}>
              Add cutter size
            </button>
          </div>
        )}
        {subject.kind === 'rejection' && isNearMiss(subject) && (
          <p className="notice notice-warning result-note" data-testid="near-miss">
            That is close. Measure the piece again, because a small measuring error could change this answer.
          </p>
        )}
        {subject.kind === 'rejection' && subject.reason === 'quantity' && (
          <p className="result-note">
            <button type="button" className="button small" onClick={() => onQuantity(subject.closest.capacity)}>
              Look for {subject.closest.capacity} instead of {request.quantity}
            </button>
          </p>
        )}
      </header>

      <div className="sheet">
        <div className="sheet-drawing">
          <div className="sheet-tools">
            <StatusChip placement={placement} quantity={request.quantity} edge={hasEdgeSpace(request) ? edgeWord(request) : undefined} allowed={shown === 0 || request.allowRotation} />
            <div className="mobile-switch">
              <RotationSwitch id="part-rotation-near-drawing" checked={request.allowRotation} onChange={onRotation} />
            </div>
          </div>
          <div className="drawing-stack">
            {/* A light passes over the drawing once for each new answer. */}
            {match && <span key={`${stock.id}:${match.orientation}`} className="scan-light" aria-hidden="true" />}
            <FitDiagram
              stock={stock}
              request={request}
              shown={shown}
              zero={match && zero}
              comparing={view !== null}
              turning={view?.turning ?? false}
            />
            {match && (
              <CutOverlay
                stock={inventory}
                match={match}
                request={request}
                fitIds={fitIds}
                paused={view !== null || previewing}
              />
            )}
          </div>
          {canTurn && (
            <div className="compare">
              <fieldset>
                <legend>Compare orientations</legend>
                {([0, 90] as const).map((orientation) => {
                  const p = place(stock, request, orientation)
                  return (
                    <label key={orientation} className="segment">
                      <input
                        type="radio"
                        name="orientation"
                        checked={shown === orientation}
                        onChange={() => onView(orientation)}
                      />
                      <span className="segment-body">
                        <span>{orientation === 0 ? 'As entered' : 'Turned 90°'}</span>
                        <span className={p.holdsAll ? 'ok' : 'no'}>
                          {orientationNote(p, request)}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </fieldset>
              <button type="button" className="button small" onClick={onReplay}>
                <RotateCw size={16} aria-hidden="true" /> Play comparison
              </button>
            </div>
          )}
        </div>

        <div className="title-block">
          {/* The written version of the drawing, for screen readers and for anyone who prefers text. */}
          <p className="visually-hidden" data-testid="diagram-text">
            {`${stock.displayId} in ${stock.bin}. ${describePlacement(placement, request, unit)}`}
          </p>
          <dl>
            <Cell label="Piece" wide={false}>
              <span className="mono big">{stock.displayId}</span>
            </Cell>
            <Cell label="Location" wide={false}>
              <span className="big">{stock.bin}</span>
            </Cell>
            {match && (
              <Cell label="Piece area used">
                <span className="big figure">
                  <RollingPercent value={match.utilization} text={formatPercent(match.utilization)} testId="utilization" />
                </span>
                <span className="meter" aria-hidden="true">
                  <span style={{ width: `${match.utilization * 100}%` }} />
                </span>
              </Cell>
            )}
            <Cell label="Material">
              {materialLabel(stock.materialKey)}, <span className="mono">{formatThickness(stock.thicknessUm, unit)}</span>
            </Cell>
            <Cell label="Clear area" half="first">
              <span className="mono">{formatSize(stock.widthUm, stock.heightUm, unit)}</span> {unit}
            </Cell>
            <Cell label={`Inside ${edgeWord(request)}`} half="second">
              <span className="mono">{formatSize(placement.usableWidthUm, placement.usableHeightUm, unit)}</span> {unit}
            </Cell>
            <Cell label={`${request.quantity > 1 ? 'Each part' : 'Part'}, ${shown === 90 ? 'turned 90°' : 'as entered'}`} half={match && !previewing ? 'first' : undefined}>
              <span className="mono">{formatSize(placement.partWidthUm, placement.partHeightUm, unit)}</span> {unit}
            </Cell>
            {match && !previewing ? (
              <>
                <Cell label="Space left inside" half="second">
                  <span className="mono" data-testid="residual">
                    {formatSize(match.residualXUm, match.residualYUm, unit)}
                  </span>{' '}
                  {unit}, so <span className="mono">{formatSize(match.residualXUm / 2, match.residualYUm / 2, unit)}</span> each side
                </Cell>
                <Cell label="Estimated material value">
                  {valueCents === undefined ? (
                    'Add a price to estimate value'
                  ) : (
                    <>
                      <span className="mono" data-testid="value">
                        {formatUsd(valueCents)}
                      </span>{' '}
                      <span className="quiet">
                        at {priceSource}
                      </span>
                    </>
                  )}
                </Cell>
              </>
            ) : (
              <Cell label="Result">
                {placement.holdsAll ? 'Fits this way round' : placement.fits ? `Room for ${placement.capacity} of ${request.quantity}` : `Doesn't fit. Piece is ${describeShortfall(placement, unit)}`}
              </Cell>
            )}
          </dl>
          <p className="size-note">
            Size check only. Verify the actual piece, material and usable area before fabrication.
          </p>
        </div>
      </div>
    </section>
  )
}

/** `half` pairs two cells side by side on phones. */
function Cell({ label, children, wide = true, half }: {
  label: string
  children: React.ReactNode
  wide?: boolean
  half?: 'first' | 'second'
}) {
  return (
    <div className={`cell ${wide ? 'wide' : ''} ${half ? `half ${half}` : ''}`}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** The bin stands out like the tag on the shelf, because that is what someone walks over to find. */
function Title({ subject, rank, request }: { subject: Match | SizeRejection; rank: number; request: PartRequest }) {
  const { displayId, bin } = subject.stock
  if (subject.kind !== 'match') return subject.reason === 'quantity' ? `${displayId} can't hold all ${request.quantity}` : `${displayId} doesn't fit`
  const tag = <span key={`${bin}:${displayId}`} className="bin-tag">{bin}</span>
  return rank === 0 ? <>Check {tag} first</> : <>Option {rank + 1}: check {tag}</>
}

function orientationNote(p: Placement, request: PartRequest): string {
  if (!p.fits) return "Doesn't fit"
  if (!p.holdsAll) return `${p.capacity} of ${request.quantity} fit`
  return p.orientation === 90 && !request.allowRotation ? 'Would fit, rotation is off' : 'Fits'
}

function StatusChip({ placement: p, quantity, edge, allowed }: {
  placement: Placement
  quantity: number
  /** What to call the space at the edges, when there is any. */
  edge?: string
  allowed: boolean
}) {
  const unit = useUnit()
  const way = p.orientation === 90 ? 'turned 90°' : 'as entered'
  const good = p.holdsAll && allowed
  const text = !p.fits
    ? `Doesn't fit ${way}: ${describeShortfall(p, unit)}${edge ? ` after ${edge}` : ''}`
    : !p.holdsAll
      ? `Only ${p.capacity} of ${quantity} fit ${way}`
      : !allowed
        ? `Would fit ${way}, but rotation is off`
        : quantity > 1
          ? `All ${quantity} fit ${way}`
          : `Fits ${way}`
  return (
    <p key={text} className={`chip ${good ? 'chip-ok' : 'chip-no'}`} data-testid="fit-status">
      {good ? <Check size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
      {text}
    </p>
  )
}
