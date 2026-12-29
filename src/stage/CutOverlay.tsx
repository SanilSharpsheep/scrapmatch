import { Box, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { materialLabel } from '../domain/materials'
import type { Match, PartRequest, Stock } from '../domain/types'
import { prefersReducedMotion } from '../lib/hooks'
import { CutStage } from './CutStage'
import { hasWebGL } from './webgl'

interface Props {
  stock: Stock[]
  match: Match
  request: PartRequest
  fitIds: string[]
  /** True while the flat drawing is doing its own comparison. */
  paused: boolean
}

/**
 * The answer in 3D, laid over the drawing when asked for: the piece comes off the
 * rack and the part is traced onto it. The measured drawing is what shows first.
 */
export function CutOverlay({ stock, match, request, fitIds, paused }: Props) {
  const signature = [match.stock.id, match.orientation, request.widthUm, request.heightUm, request.quantity, request.gapUm].join()
  const animate = !prefersReducedMotion()
  const [asked, setAsked] = useState('')
  // Once the part has changed, the preview is over. Changing it back must not replay it.
  if (asked !== '' && asked !== signature) setAsked('')
  // Each button replaces the other, so keyboard focus is handed across.
  const toggle = useRef<HTMLButtonElement>(null)
  const pressed = useRef(false)
  useEffect(() => {
    if (pressed.current) toggle.current?.focus()
    pressed.current = false
  }, [asked])
  const show = (value: string) => {
    pressed.current = true
    setAsked(value)
  }
  const close = () => show('')

  if (!hasWebGL()) return null
  if (paused) return null
  if (asked !== signature) {
    return (
      <button type="button" ref={toggle} className="button small stage-open" onClick={() => show(signature)}>
        <Box size={16} aria-hidden="true" /> Watch it in 3D
      </button>
    )
  }
  return (
    <figure className="stage-overlay">
      <div className="stage-canvas">
        <CutStage stock={stock} match={match} request={request} fitIds={fitIds} playKey={1} still={!animate} />
      </div>
      <figcaption>
        <span>
          {match.stock.displayId}, {materialLabel(match.stock.materialKey)}. 3D preview, nothing is cut.
        </span>
        <button type="button" ref={toggle} className="button small" onClick={close}>
          <X size={16} aria-hidden="true" /> Show drawing
        </button>
      </figcaption>
    </figure>
  )
}
