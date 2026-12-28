import { RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Rack } from '../components/Rack'
import { SAMPLE_REQUEST, sampleInventory } from '../data/sample'
import { canDraw, findMatches } from '../domain/match'
import { describeShortfall } from '../domain/explain'
import { validateRequest } from '../domain/request'
import type { MatchResult, Stock } from '../domain/types'
import { formatSize, type Unit } from '../domain/inches'
import { formatPercent } from '../domain/units'
import { useUnit } from '../lib/unit'
import { prefersReducedMotion } from '../lib/hooks'
import { CutStage } from './CutStage'
import { hasWebGL } from './webgl'

const STEP_MS = 850

/** The engine's answer for one piece, in a few words. */
function verdict(stock: Stock, result: MatchResult, unit: Unit): string {
  const match = result.matches.find((m) => m.stock.id === stock.id)
  if (match) {
    const way = match.orientation === 90 ? 'fits turned 90°' : 'fits as entered'
    return match === result.matches[0] ? `${way}, smallest that fits` : `${way}, but bigger than needed`
  }
  const miss = result.rejections.find((r) => r.stock.id === stock.id)
  if (!miss) return ''
  if (canDraw(miss)) return `no: ${describeShortfall(miss.closest, unit)}`
  return miss.reason === 'thickness' ? 'no: wrong thickness' : miss.reason === 'material' ? 'no: wrong material' : 'no'
}

/** First visit: the real engine picks from the sample rack, and the answer is acted out. */
export function HeroStage() {
  const unit = useUnit()
  const { stock, request, result } = useMemo(() => {
    const stock = sampleInventory()
    const parsed = validateRequest({ ...SAMPLE_REQUEST, allowRotation: true })
    if (!parsed.ok) return { stock, request: undefined, result: undefined }
    return { stock, request: parsed.value, result: findMatches(stock, parsed.value) }
  }, [])
  const [playKey, setPlayKey] = useState(1)
  const still = prefersReducedMotion()
  const [step, setStep] = useState(() => (still || !hasWebGL() ? stock.length : 0))
  // The 3D code loads only once the picture is on screen and the page is idle,
  // and the demo waits while it is scrolled away. On a phone it starts below the form.
  const figure = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState(false)
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!figure.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting)
        if (entry.isIntersecting) setSeen(true)
      },
      { threshold: 0.25 },
    )
    observer.observe(figure.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!seen) return
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(() => setReady(true), { timeout: 1200 })
      return () => window.cancelIdleCallback(id)
    }
    const timer = setTimeout(() => setReady(true), 300)
    return () => clearTimeout(timer)
  }, [seen])
  // Check the pieces one at a time, then act out the answer.
  useEffect(() => {
    if (!ready || !visible || step >= stock.length) return
    const timer = window.setTimeout(() => setStep((n) => n + 1), STEP_MS)
    return () => window.clearTimeout(timer)
  }, [ready, visible, step, stock.length, playKey])
  const match = result?.matches[0]
  if (!match || !request || !result) return null
  const scanning = step < stock.length ? stock[step] : undefined

  return (
    <figure className="intro-rack hero-stage" ref={figure}>
      {hasWebGL() ? (
        <div className="stage-canvas">
          {!ready && <div className="stage-loading">Loading the 3D rack</div>}
          {ready && <CutStage
            stock={stock}
            match={scanning ? undefined : match}
            request={request}
            fitIds={scanning ? [] : result.matches.map((m) => m.stock.id)}
            scanId={scanning?.id}
            playKey={playKey}
            still={still}
          />}
          {ready && <p className="stage-verdict" aria-hidden="true">
            <strong>{(scanning ?? match.stock).displayId}</strong>{' '}
            {scanning
              ? verdict(scanning, result, unit)
              : `in ${match.stock.bin}: ${formatSize(request.widthUm, request.heightUm, unit)} ${unit} part ${match.orientation === 90 ? 'turned 90°' : 'as entered'}, uses ${formatPercent(match.utilization)}`}
          </p>}
        </div>
      ) : (
        <Rack stock={stock} result={result} label="Sample rack, drawn to scale. Fictional pieces." />
      )}
      <figcaption>
        <span>
          Live demo on a fictional rack. A {formatSize(request.widthUm, request.heightUm, unit)} {unit} plate, turned if needed, goes on{' '}
          {match.stock.displayId} in {match.stock.bin} and uses {formatPercent(match.utilization)} of it.
        </span>
        {hasWebGL() && !still && (
          <button type="button" className="button small" onClick={() => {
              setStep(0)
              setPlayKey((n) => n + 1)
            }}>
            <RotateCcw size={16} aria-hidden="true" /> Replay
          </button>
        )}
      </figcaption>
    </figure>
  )
}
