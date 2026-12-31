import { Route } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { describeShortfall, explainBorrowedThickness, explainMatch } from '../domain/explain'
import { formatThickness, lengthText, type Unit } from '../domain/inches'
import { areaOf, availableThicknesses, canDraw, CUTTER_ROOM_UM, defaultOrientation, findMatches, isNearMiss, missingFits, roomAcrossPieces, roomBeside, smallerIfTurned, type MissingFit } from '../domain/match'
import { isOnRack } from '../domain/look'
import { PART_ROUNDING, validateRequest, type RequestDraft } from '../domain/request'
import { readZero } from '../domain/setup'
import type { Match, MatchResult, Orientation, PartRequest, SizeRejection, Stock } from '../domain/types'
import { formatPercent } from '../domain/units'
import { materialLabel } from '../domain/materials'
import { focusInView, prefersReducedMotion } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { HeroStage } from '../stage/HeroStage'
import { ExampleFigure } from './ExampleFigure'
import { Rack } from './Rack'
import { MatchList } from './MatchList'
import { NotThere } from './NotThere'
import { PickSlip } from './PickSlip'
import { RequestForm } from './RequestForm'
import { ResultPanel, type ViewState } from './ResultPanel'

export interface Finder {
  draft: RequestDraft
  /** True after the first valid search. */
  submitted: boolean
  /** True after any press of Find matches, which is when errors may show. */
  attempted: boolean
  /** What the person picked from the list. null means "show the best". */
  selectedId: string | null
  /** Set by Use thickness: whose thickness is in the form, and what the person had typed. */
  borrowed?: { stockId: string; typedUm: number }
}

interface Props {
  finder: Finder
  setFinder: (update: (old: Finder) => Finder) => void
  inventory: Stock[]
  sample: boolean
  samplePrice: string
  onAdd: () => void
  onSample: () => void
  onTour: () => void
  onUse: (match: Match, request: PartRequest) => void
  /** Say whether a piece was in its place. False when that could not be saved. */
  onLook: (stock: Stock, found: boolean) => Promise<boolean>
}

/** The next piece's button lands where this one was, so a double press must not set that one aside too. */
const LOOK_AGAIN_MS = 800
/** Shorter for Found it, so a wrong press can be taken back quickly. */
const FOUND_AGAIN_MS = 400

/** How long the "doesn't fit" view holds before the part is shown turned. */
const HOLD_MS = 1100
const TURN_MS = 800

export function FindView({ finder, setFinder, inventory, sample, samplePrice, onAdd, onSample, onTour, onUse, onLook }: Props) {
  const { draft, submitted, attempted, selectedId } = finder
  const unit = useUnit()
  const heading = useRef<HTMLHeadingElement>(null)
  const [focusResult, setFocusResult] = useState(sample ? 1 : 0)
  const [view, setView] = useState<ViewState | null>(null)
  /** Which answer the preview belongs to, so it never carries over to another one. */
  const [viewedFor, setViewedFor] = useState('')
  const timers = useRef<number[]>([])

  // Everything below is worked out fresh from the form and the inventory.
  // Nothing is remembered, so an old answer can never be left on screen.
  const checked = useMemo(() => validateRequest(draft), [draft])
  const request = submitted && checked.ok ? checked.value : undefined
  const result = useMemo(() => (request ? findMatches(inventory, request) : undefined), [inventory, request])

  const lookedAt = useRef(0)
  /** The button goes away with the answer, so focus moves on once the new answer is there. */
  const refocus = useRef(false)
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    // Count from when the new answer is there. On a slow phone that is a while after the press.
    lookedAt.current = Date.now()
    setFocusResult((n) => n + 1)
  }, [inventory])
  const look = async (stock: Stock, found: boolean) => {
    if (refocus.current || Date.now() - lookedAt.current < (found ? FOUND_AGAIN_MS : LOOK_AGAIN_MS)) return
    lookedAt.current = Date.now()
    stopPlayback()
    refocus.current = true
    if (!(await onLook(stock, found))) {
      refocus.current = false
      lookedAt.current = 0
    }
    // Back to the best answer, whether that is the piece that turned up or the next one.
    else setFinder((old) => ({ ...old, selectedId: null }))
  }

  const stopPlayback = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
    setView(null)
  }
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  /** Show the other way round first, then the final way. */
  const playTurn = (final: Orientation) => {
    stopPlayback()
    const other: Orientation = final === 90 ? 0 : 90
    setView({ orientation: other, turning: false, playing: true })
    timers.current = [
      window.setTimeout(() => setView({ orientation: final, turning: true, playing: true }), HOLD_MS),
      window.setTimeout(() => setView(null), HOLD_MS + TURN_MS),
    ]
  }

  useEffect(() => {
    if (focusResult === 0 || !heading.current) return
    heading.current.focus()
    // On a phone the form sits above the answer, so bring the answer to the top.
    if (window.matchMedia('(max-width: 700px)').matches) heading.current.scrollIntoView({ block: 'start' })
  }, [focusResult])

  /** On a phone the form, the answer and the list are stacked. Bring the answer into view without moving focus. */
  const revealResult = () => {
    if (!window.matchMedia('(max-width: 700px)').matches) return
    window.requestAnimationFrame(() => {
      const el = heading.current
      if (!el) return
      const top = el.getBoundingClientRect().top
      // Already near the top of the screen: leave it alone.
      if (top >= 0 && top < window.innerHeight * 0.4) return
      el.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    })
  }

  const change = (update: Partial<RequestDraft>, borrowed?: Finder['borrowed']) => {
    stopPlayback()
    const next = { ...draft, ...update }
    // Names, prices and the zero corner cannot change a fit, so they keep the current selection.
    const affectsFit = Object.keys(update).some((key) => !['partName', 'price', 'zero'].includes(key))
    setFinder((old) => ({
      ...old,
      draft: next,
      selectedId: affectsFit ? null : old.selectedId,
      // Typing a thickness makes it the person's own again.
      borrowed: update.thickness === undefined ? old.borrowed : borrowed,
    }))
    // Only the switch. Scrolling while someone types would take the box away from them.
    if (submitted && update.allowRotation !== undefined) revealResult()
    if (update.allowRotation && submitted && !prefersReducedMotion()) {
      const parsed = validateRequest(next)
      if (parsed.ok && findMatches(inventory, parsed.value).matches[0]?.orientation === 90) playTurn(90)
    }
  }
  /** From a button that disappears when it is pressed, so keyboard focus moves to the new answer. */
  const allowTurning = () => {
    change({ allowRotation: true })
    setFocusResult((n) => n + 1)
  }
  const borrowThickness = (stock: Stock) => {
    if (!request) return
    const typedUm = finder.borrowed?.typedUm ?? request.thicknessUm
    change(
      { thickness: lengthText(stock.thicknessUm, unit, PART_ROUNDING.thickness) },
      typedUm === stock.thicknessUm ? undefined : { stockId: stock.id, typedUm },
    )
    setFocusResult((n) => n + 1)
  }
  /** Pressing Find matches makes everything in the form the person's own, so a note about an earlier search goes. */
  const submit = (): boolean => {
    stopPlayback()
    setFinder((old) => ({ ...old, attempted: true, submitted: old.submitted || checked.ok, borrowed: checked.ok ? undefined : old.borrowed }))
    if (checked.ok) setFocusResult((n) => n + 1)
    return checked.ok
  }
  const select = (stockId: string) => {
    stopPlayback()
    setFinder((old) => ({ ...old, selectedId: stockId }))
    revealResult()
  }
  const showFromList = (stockId: string) => {
    select(stockId)
    const isMiss = result?.rejections.some((r) => r.stock.id === stockId)
    if (isMiss) setFocusResult((n) => n + 1)
  }

  /** Open the optional part of the form and put the cursor in the cutter box. */
  const askCutter = () => {
    const box = document.getElementById('part-cutter')
    box?.closest('details')?.setAttribute('open', '')
    focusInView(box)
  }

  const form = (heading: React.ReactNode) => (
    <RequestForm
      heading={heading}
      draft={draft}
      errors={attempted && !checked.ok ? checked.errors : {}}
      priceLabel={sample && draft.price === samplePrice ? 'Sample price (optional)' : 'Material price (optional)'}
      onChange={change}
      onSubmit={submit}
    />
  )

  if (!submitted) {
    const available = inventory.filter(isOnRack).length
    return (
      <div className="finder finder-start">
        <section className="intro">
          <h1 id="view-title" tabIndex={-1}>
            Which offcut <em>fits?</em>
          </h1>
          <p>
            Enter the rectangle you need. ScrapMatch checks every offcut you have measured, tries the part turned 90° if
            you allow it, and tells you which bin to check first.
          </p>
          <div className="button-row">
            <button type="button" className="button primary large" onClick={onSample}>
              Try sample project
            </button>
            <button type="button" className="button large tour-button" onClick={onTour}>
              <Route size={18} aria-hidden="true" /> 30-second tour
            </button>
            <button type="button" className="button large" onClick={onAdd}>
              {inventory.length === 0 ? 'Add my first piece' : 'Add a piece'}
            </button>
          </div>
          <HeroStage />
          {inventory.length > 0 && (
            <p className="quiet">
              {available === 1 ? '1 piece is' : `${available} pieces are`} available in your inventory.
            </p>
          )}
        </section>
        {form(<h2 className="form-title">Part you need</h2>)}
        <ExampleFigure />
      </div>
    )
  }

  const subject = result && pickSubject(result, selectedId)
  const answer = subject ? `${subject.stock.id}:${defaultOrientation(subject)}` : ''
  if (answer !== viewedFor) {
    setViewedFor(answer)
    if (view && !view.playing) setView(null)
  }
  // Left out if that piece was deleted or its thickness was edited since.
  const lender = finder.borrowed && inventory.find((s) => s.id === finder.borrowed?.stockId && s.thicknessUm === request?.thicknessUm)
  const thicknessNote =
    lender && finder.borrowed && explainBorrowedThickness(lender.displayId, lender.thicknessUm, finder.borrowed.typedUm, unit)
  const missing = result && request ? missingFits(result, request) : []
  const nearMiss = result?.rejections.find((r) => isNearMiss(r))
  const rank = result && subject?.kind === 'match' ? result.matches.indexOf(subject) : 0
  const turnFor = request && result?.matches[0] && subject?.kind === 'match' ? smallerIfTurned(inventory, request, result.matches[0]) : undefined
  // A typed 0 counts as an answer: a laser or a shear needs no room.
  const cutterRoomUm = request && subject?.kind === 'match' && !draft.cutter?.trim() ? roomBeside(subject, request) : undefined
  const keeps =
    result && subject?.kind === 'match'
      ? result.matches.slice(rank + 1).find((m) => areaOf(m.stock) > areaOf(subject.stock))
      : undefined

  return (
    <div className="finder">
      <div className="finder-form">
        {form(
          <h1 id="view-title" className="form-title" tabIndex={-1}>
            Which offcut fits?
          </h1>,
        )}
      </div>
      <div className="finder-result">
        <p className="visually-hidden" role="status">
          {announce(result, request, unit, missing.length > 0)}
          {missing.length > 0 && ` ${missing[0].stock.displayId} would fit, but it was not in ${missing[0].stock.bin}.`}
          {thicknessNote && ` ${thicknessNote}`}
        </p>
        {!request || !result ? (
          <section className="panel empty">
            <h2 ref={heading} tabIndex={-1}>
              Finish the form to see matches
            </h2>
            <p>One or more fields need fixing. Results come back as soon as every field is valid.</p>
          </section>
        ) : subject ? (
          <>
            <ResultPanel
              headingRef={heading}
              request={request}
              inventory={inventory}
              fitIds={result.matches.map((m) => m.stock.id)}
              subject={subject}
              rank={rank}
              smallerFits={rank > 0 && areaOf(result.matches[0].stock) < areaOf(subject.stock)}
              total={result.matches.length}
              keeps={keeps}
              turnFor={turnFor}
              cutterRoomUm={cutterRoomUm !== undefined && cutterRoomUm < CUTTER_ROOM_UM ? cutterRoomUm : undefined}
              onCutter={askCutter}
              nudges={
                result.matches.length > 0 && (
                  <>
                    {result.unlockedByRotation > 0 && !turnFor && (
                      <span className="nudge">
                        <span>{plural(result.unlockedByRotation, 'more piece fits', 'more pieces fit')} if the part can be turned.</span>{' '}
                        <button type="button" className="nudge-button" onClick={allowTurning}>
                          Allow rotation
                        </button>
                      </span>
                    )}
                    {nearMiss?.reason === 'size' && nearMiss.stock.id !== subject.stock.id && (
                      <span className="nudge nudge-near">
                        <span>
                          {nearMiss.stock.displayId} in {nearMiss.stock.bin} is only {describeShortfall(nearMiss.closest, unit)}. Measure it
                          again if it matters.
                        </span>{' '}
                        <button type="button" className="nudge-button" onClick={() => showFromList(nearMiss.stock.id)}>
                          See the miss
                        </button>
                      </span>
                    )}
                  </>
                )
              }
              priceSource={sample && draft.price === samplePrice ? 'sample price' : 'your price'}
              thicknessNote={thicknessNote}
              // Shown once someone is setting up a machine, so the usual drawing stays clean.
              zero={request.cutterUm || request.clampUm || draft.zero ? readZero(draft.zero) : undefined}
              view={view}
              onView={(orientation) => {
                stopPlayback()
                if (orientation !== defaultOrientation(subject)) setView({ orientation, turning: false, playing: false })
              }}
              onReplay={() => playTurn(defaultOrientation(subject))}
              onTurn={allowTurning}
              onRotation={(allowRotation) => change({ allowRotation })}
              onQuantity={(quantity) => {
                change({ quantity: String(quantity) })
                setFocusResult((n) => n + 1)
              }}
              onUse={() => subject.kind === 'match' && onUse(subject, request)}
              missing={missing}
              onNotThere={() => void look(subject.stock, false)}
              onFound={(stock) => void look(stock, true)}
            />
            {subject.kind === 'match' && <PickSlip match={subject} request={request} zero={readZero(draft.zero)} sample={sample} />}
          </>
        ) : (
          <NoMatch
            headingRef={heading}
            result={result}
            request={request}
            thicknessNote={thicknessNote}
            inventory={inventory}
            missing={missing}
            onFound={(stock) => void look(stock, true)}
            onThickness={borrowThickness}
            onAllowRotation={allowTurning}
            onAdd={onAdd}
            onSample={sample ? undefined : onSample}
          />
        )}
        {request && result && inventory.some(isOnRack) && (
          <section className="panel rack-panel" aria-label="Your rack">
            <h3>The rack, to scale</h3>
            <Rack
              stock={inventory}
              result={result}
              selectedId={subject?.stock.id}
              canSelect={(id) => result.matches.some((m) => m.stock.id === id) || result.rejections.some((r) => r.stock.id === id && canDraw(r))}
              onSelect={showFromList}
              label="Your rack with the pieces that fit lit up"
            />
          </section>
        )}
        {request && result && <MatchList key={sample ? 'sample' : 'own'} result={result} request={request} selectedId={subject?.stock.id} onSelect={showFromList} onThickness={borrowThickness} onFound={(stock) => void look(stock, true)} />}
      </div>
    </div>
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function pickSubject(result: MatchResult, selectedId: string | null): Match | SizeRejection | undefined {
  const match = result.matches.find((m) => m.stock.id === selectedId)
  if (match) return match
  const miss = result.rejections.find((r): r is SizeRejection => r.stock.id === selectedId && canDraw(r))
  return miss ?? result.matches[0]
}

function announce(result: MatchResult | undefined, request: PartRequest | undefined, unit: Unit, someMissing: boolean): string {
  if (!result || !request) return 'The form needs fixing before matches can be shown.'
  const [best] = result.matches
  if (!best) return someMissing ? 'Nothing else fits this part.' : 'No piece fits this part.'
  return `${plural(result.matches.length, 'piece fits', 'pieces fit')}. Best match is ${best.stock.displayId} in ${best.stock.bin}. ${explainMatch(best, request, unit)} It uses ${formatPercent(best.utilization)} of the piece.`
}

function NoMatch({ headingRef, result, request, thicknessNote, inventory, missing, onFound, onThickness, onAllowRotation, onAdd, onSample }: {
  headingRef: React.Ref<HTMLHeadingElement>
  result: MatchResult
  request: PartRequest
  thicknessNote?: string
  inventory: Stock[]
  missing: MissingFit[]
  onFound: (stock: Stock) => void
  onThickness: (stock: Stock) => void
  onAllowRotation: () => void
  onAdd: () => void
  onSample?: () => void
}) {
  const n = result.unlockedByRotation
  const room = roomAcrossPieces(result)
  const one = missing.length > 0 ? 'No other piece' : 'No single piece'
  const nothingLeft = inventory.length > 0 && !inventory.some(isOnRack)
  const allUsed = nothingLeft && inventory.every((s) => s.status === 'used')
  const unit = useUnit()
  const { quantity } = request
  const thicknesses = availableThicknesses(inventory, request.materialKey)
  const exact = thicknesses.some((t) => t.thicknessUm === request.thicknessUm)
  // Still offered when a borrowed thickness fits nothing either, so nobody gets stuck on it.
  const others = thicknesses
    .filter((t) => t.thicknessUm !== request.thicknessUm)
    .map((t) => ({ ...t, fits: findMatches(inventory, { ...request, thicknessUm: t.thicknessUm }).matches.length }))
  return (
    <section className="panel empty">
      <h2 ref={headingRef} tabIndex={-1}>
        {inventory.length === 0 ? 'Your inventory is empty' : room > 0 ? `${one} holds all ${quantity}` : missing.length > 0 ? 'Nothing else fits this part' : 'No piece fits this part'}
      </h2>
      <p>
        {inventory.length === 0
          ? 'Add an offcut to check it against this part, or see how matching works with sample data.'
          : nothingLeft
            ? `Every piece in this inventory is already marked as used${allUsed ? '' : ' or not found'}.`
            : n > 0
              ? room > 0
                ? `${missing.length > 0 ? 'No other piece' : 'No piece'} holds all ${quantity} the way the part was entered, but turning it would help.`
                : `${missing.length > 0 ? 'Nothing else' : 'Nothing'} fits the way the part was entered, but turning it would help.`
              : room >= quantity
                ? `Used together, the pieces below have room for ${room}. Choose Show on one to plan part of the job from it.`
                : room > 0
                  ? `Used together, the pieces below have room for ${room}. ${missing.length > 0 ? 'Unless a missing piece turns up, you' : 'You'} would need new stock for ${quantity - room} more.`
              : 'The reasons are listed below. Check the closest ones by hand, or add another piece.'}
      </p>
      {thicknessNote && (
        <p className="notice notice-warning result-note" data-testid="thickness-note">
          {thicknessNote}
        </p>
      )}
      <NotThere missing={missing} onFound={onFound} />
      {!nothingLeft && inventory.length > 0 && (!exact || others.length > 0) && (
        <div className="thickness-options" data-testid="thickness-options">
          {others.length === 0 ? (
            <p>You have no available {materialLabel(request.materialKey)} pieces. Check the material, or add one.</p>
          ) : (
            <>
              <p>
                {exact
                  ? `Other thicknesses of ${materialLabel(request.materialKey)} you have:`
                  : `No available ${materialLabel(request.materialKey)} piece is ${formatThickness(request.thicknessUm, unit)} thick. Thicknesses you have:`}
              </p>
              <ul className="chip-row">
                {others.map((t) => (
                  <li key={t.thicknessUm}>
                    <button
                      type="button"
                      className="button small"
                      aria-label={`${formatThickness(t.thicknessUm, unit)}, ${t.fits === 0 ? 'none fit' : plural(t.fits, 'piece fits', 'pieces fit')}. Search again at this thickness`}
                      onClick={() => onThickness(t.example)}
                    >
                      {formatThickness(t.thicknessUm, unit)}: <span className="quiet">{t.fits === 0 ? 'none fit' : plural(t.fits, 'fits', 'fit')}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="quiet">Pick one to search again at that thickness. Check that the part can really be made from it.</p>
            </>
          )}
        </div>
      )}
      <div className="button-row">
        {n > 0 && (
          <button type="button" className="button primary" onClick={onAllowRotation}>
            Allow rotation to unlock {plural(n, 'more piece', 'more pieces')}
          </button>
        )}
        <button type="button" className={`button ${n > 0 ? '' : 'primary'}`} onClick={onAdd}>
          Add a piece
        </button>
        {inventory.length === 0 && onSample && (
          <button type="button" className="button" onClick={onSample}>
            Try sample project
          </button>
        )}
      </div>
    </section>
  )
}

/** A first look at the idea: the sample rack with the offcut that fits the sample part lit up. */
