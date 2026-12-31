import { Camera } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { openPhoto, PHOTO_TYPES, PhotoProblem, type OpenedPhoto } from '../data/photo'
import { estimateSize, REFERENCES, type Point, type Quad } from '../domain/perspective'
import { formatEstimate } from '../domain/inches'
import { arrangeHandles } from '../domain/handles'
import { useElementSize } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { Dialog } from './Dialog'

interface Props {
  /** The size as text, in the unit on screen. */
  onUse: (size: { width: string; height: string }, file: File) => void
  onClose: () => void
}

const CORNERS = ['top left', 'top right', 'bottom right', 'bottom left']
const ZOOMS = [1, 2, 4]
const LOUPE = 120
const LOUPE_ZOOM = 2.5

/**
 * Estimate a size from a photo that also shows a sheet of paper. The person
 * marks the corners, so nothing is recognized or guessed. The maths is in
 * domain/perspective.ts.
 */
export function PhotoMeasure({ onUse, onClose }: Props) {
  const [file, setFile] = useState<File>()
  const [photo, setPhoto] = useState<OpenedPhoto>()
  const [error, setError] = useState<string>()
  /** Kept here, so choosing another photo does not quietly change the paper back. */
  const [referenceKey, setReferenceKey] = useState<string>(REFERENCES[0].key)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo])

  const generation = useRef(0)
  useEffect(() => () => { generation.current++ }, [])

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return
    const current = ++generation.current
    setError(undefined)
    setPhoto(undefined)
    setFile(undefined)
    try {
      const next = await openPhoto(chosen)
      if (current !== generation.current) {
        URL.revokeObjectURL(next.url)
        return
      }
      setPhoto(next)
      setFile(chosen)
      setError(undefined)
    } catch (problem) {
      if (current !== generation.current) return
      setError(problem instanceof PhotoProblem ? problem.message : 'That photo could not be used. Choose another one.')
    }
  }

  return (
    <Dialog title="Estimate size from a photo" onClose={onClose} wide>
      {!photo || !file ? (
        <>
          <ol className="steps">
            <li>Lay a sheet of paper flat beside the piece. Keep both fully in the picture.</li>
            <li>Take the photo from straight above.</li>
            <li>Mark the corners of the paper and of the clear rectangle.</li>
          </ol>
          <p>You get an estimate with a margin of error. It is quicker than a ruler, not better than one.</p>
          <p className="field-error" role="alert">
            {error}
          </p>
          <div className="dialog-actions">
            <button type="button" className="button primary" onClick={() => input.current?.click()}>
              <Camera size={18} aria-hidden="true" /> Choose photo
            </button>
            <button type="button" className="button" onClick={onClose}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <CornerTool key={photo.url} photo={photo} referenceKey={referenceKey} onReference={setReferenceKey} onUse={(size) => onUse(size, file)} onClose={onClose} onOther={() => input.current?.click()} />
      )}
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Photo to measure from"
        onChange={(event) => {
          const chosen = event.target.files?.[0]
          event.target.value = ''
          void choose(chosen)
        }}
      />
    </Dialog>
  )
}

interface Corner extends Point {
  /** Photo pixels covered by one screen pixel when it was placed. 0 = not placed yet. */
  precision: number
}

const startAt = (photo: OpenedPhoto): Corner[] => {
  const box = (x: number, y: number, w: number, h: number) =>
    [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => ({ x: px * photo.width, y: py * photo.height, precision: 0 }))
  return [...box(0.08, 0.25, 0.34, 0.5), ...box(0.58, 0.25, 0.3, 0.5)]
}
const asQuad = (corners: Corner[]): Quad => corners as unknown as Quad

function CornerTool({ photo, referenceKey, onReference, onUse, onClose, onOther }: {
  photo: OpenedPhoto
  /** What lies beside the piece. */
  referenceKey: string
  onReference: (key: string) => void
  onUse: (size: { width: string; height: string }) => void
  onClose: () => void
  onOther: () => void
}) {
  const unit = useUnit()
  const [corners, setCorners] = useState(() => startAt(photo))
  const [active, setActive] = useState<number | null>(null)
  const [zoom, setZoom] = useState(1)
  const [stage, size] = useElementSize<HTMLDivElement>()
  const [selected, setSelected] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const grab = useRef<{ dx: number; dy: number; moved: boolean } | null>(null)

  const perScreenPx = size && size.width > 0 ? photo.width / size.width : 1
  const placed = corners.filter((c) => c.precision > 0).length
  const reference = REFERENCES.find((r) => r.key === referenceKey) ?? REFERENCES[0]
  // Corners placed on a small, zoomed-out picture are less exact, and the margin says so.
  const cornerError = Math.max(2, ...corners.map((c) => c.precision))
  const estimate =
    placed === 8 ? estimateSize(reference, asQuad(corners.slice(0, 4)), asQuad(corners.slice(4)), cornerError) : undefined

  const move = (index: number, x: number, y: number) =>
    setCorners((old) =>
      old.map((c, i) =>
        i === index
          ? {
              x: Math.min(photo.width, Math.max(0, x)),
              y: Math.min(photo.height, Math.max(0, y)),
              precision: perScreenPx,
            }
          : c,
      ),
    )
  const toPhoto = (event: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect()
    return { x: (event.clientX - box.left) * perScreenPx, y: (event.clientY - box.top) * perScreenPx }
  }
  const onKey = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!step) return
    event.preventDefault()
    setSelected(null)
    const far = event.shiftKey ? 10 : 1
    move(index, corners[index].x + step[0] * far * perScreenPx, corners[index].y + step[1] * far * perScreenPx)
    // Zoomed in, the corner can leave the part of the photo that shows, so follow it.
    const handle = event.currentTarget
    requestAnimationFrame(() => handle.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
  }

  // While a corner is dragged, its handle is placed first so it sits right on the corner, under the
  // finger. The others make room for it.
  const pinned = dragging ? active : null
  const order = corners.map((_, i) => i).sort((a, b) => Number(b === pinned) - Number(a === pinned))
  const arranged = arrangeHandles(
    order.map((i) => ({ x: corners[i].x / perScreenPx, y: corners[i].y / perScreenPx })),
    size?.width ?? photo.width, size?.height ?? photo.height,
  )
  const handles = order.map((_, k) => arranged[order.indexOf(k)])

  const points = (from: number) => corners.slice(from, from + 4).map((c) => `${c.x},${c.y}`).join(' ')
  const usable = estimate !== undefined && !estimate.crooked && estimate.safeWidthMm > 0 && estimate.safeHeightMm > 0

  const fill = estimate && {
    width: formatEstimate(estimate.safeWidthMm, unit, 'down'),
    height: formatEstimate(estimate.safeHeightMm, unit, 'down'),
  }

  return (
    <>
      <div className="measure-controls">
        <div className="field">
          <label htmlFor="measure-reference">What is beside the piece?</label>
          <div className="control">
            <select id="measure-reference" value={referenceKey} onChange={(e) => onReference(e.target.value)}>
              {REFERENCES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <fieldset className="zoom">
          <legend>Zoom</legend>
          {ZOOMS.map((z) => (
            <button key={z} type="button" className="button small" aria-pressed={zoom === z} onClick={() => setZoom(z)}>
              {z === 1 ? 'Fit' : `${z}×`}
            </button>
          ))}
        </fieldset>
      </div>
      <p className="measure-key">
        Drag the <strong className="key-paper">dashed corners onto the paper</strong> and the{' '}
        <strong className="key-piece">solid corners onto the clear rectangle</strong>. Or tap a handle, then tap its destination. Zoom in for precision.
      </p>

      <div className="stage-scroll">
        <div className="stage" ref={stage} style={{ width: `${zoom * 100}%`, aspectRatio: `${photo.width} / ${photo.height}` }}>
          <svg viewBox={`0 0 ${photo.width} ${photo.height}`} aria-hidden="true"
            onPointerUp={(event) => {
              if (selected === null || !event.isPrimary) return
              const at = toPhoto(event)
              move(selected, at.x, at.y)
              setSelected(null)
            }}
          >
            <image href={photo.url} width={photo.width} height={photo.height} />
            <polygon points={points(0)} className="quad-paper" />
            <polygon points={points(4)} className="quad-piece" />
            {handles.map((h, i) => h.offset && (
              <g key={i} className="corner-leader">
                <line x1={corners[i].x} y1={corners[i].y} x2={h.x * perScreenPx} y2={h.y * perScreenPx} />
                <circle cx={corners[i].x} cy={corners[i].y} r={3 * perScreenPx} />
              </g>
            ))}
          </svg>
          {corners.map((c, i) => (
            <button
              key={i}
              type="button"
              className={`corner ${i < 4 ? 'corner-paper' : 'corner-piece'} ${c.precision > 0 ? 'is-placed' : ''}`}
              style={{ left: handles[i].x, top: handles[i].y, '--handle': `${handles[i].size}px` } as CSSProperties}
              aria-pressed={selected === i}
              onClick={(event) => {
                if (!event.detail || !grab.current?.moved) setSelected(selected === i ? null : i)
              }}
              aria-label={`${i < 4 ? 'Paper' : 'Piece'}, ${CORNERS[i % 4]} corner. ${c.precision > 0 ? 'Placed' : 'Not placed'}. Use the arrow keys to move it.`}
              onKeyDown={onKey(i)}
              onPointerDown={(event) => {
                if (!event.isPrimary) return
                event.currentTarget.setPointerCapture(event.pointerId)
                // Keep the distance between the finger and the centre of the handle. A handle moved aside
                // from its corner brings the corner with it, so the corner lands where the handle is dropped.
                const at = toPhoto(event)
                const handle = { x: handles[i].x * perScreenPx, y: handles[i].y * perScreenPx }
                grab.current = { dx: handle.x - at.x, dy: handle.y - at.y, moved: false }
                setActive(i)
              }}
              onPointerMove={(event) => {
                if (active !== i || !grab.current || !event.isPrimary) return
                grab.current.moved = true
                setDragging(true)
                setSelected(null)
                const at = toPhoto(event)
                move(i, at.x + grab.current.dx, at.y + grab.current.dy)
              }}
              onPointerUp={() => {
                setActive(null)
                setDragging(false)
              }}
              onPointerCancel={() => {
                setActive(null)
                setDragging(false)
              }}
            />
          ))}
        </div>
      </div>
      {active !== null && size && (
        <div
          className={`loupe ${corners[active].x > photo.width / 2 ? 'loupe-left' : 'loupe-right'}`}
          aria-hidden="true"
          style={{
            backgroundImage: `url(${photo.url})`,
            backgroundSize: `${size.width * LOUPE_ZOOM}px ${size.height * LOUPE_ZOOM}px`,
            backgroundPosition: `${LOUPE / 2 - (corners[active].x / perScreenPx) * LOUPE_ZOOM}px ${LOUPE / 2 - (corners[active].y / perScreenPx) * LOUPE_ZOOM}px`,
          }}
        />
      )}

      <div className="measure-result" role="status" data-testid="estimate">
        {selected !== null && (
          <p>Tap the {CORNERS[selected % 4]} corner of the {selected < 4 ? 'paper' : 'piece'}.</p>
        )}
        {placed < 8 ? (
          <p>{placed} of 8 corners placed.</p>
        ) : !estimate ? (
          <p>The corners cross or line up. Put them in order around each shape.</p>
        ) : estimate.crooked ? (
          <p>The marked shape is not close to a rectangle. Check the solid corners, and that everything lies flat.</p>
        ) : (
          <>
            <p className="measure-size">
              About <span className="mono">{formatEstimate(estimate.widthMm, unit, 'nearest')} × {formatEstimate(estimate.heightMm, unit, 'nearest')}</span> {unit}
            </p>
            <p className="quiet">
              Could be off by {formatEstimate(estimate.widthErrorMm, unit, 'up')} {unit === 'in' ? 'inch' : 'mm'} in width and {formatEstimate(estimate.heightErrorMm, unit, 'up')} {unit === 'in' ? 'inch' : 'mm'} in height,
              so ScrapMatch fills in the smaller size.
            </p>
          </>
        )}
      </div>
      <div className="dialog-actions">
        <button
          type="button"
          className="button primary"
          disabled={!usable}
          onClick={() => fill && onUse(fill)}
        >
          {usable && fill ? `Use ${fill.width} × ${fill.height} ${unit}` : 'Use this size'}
        </button>
        <button type="button" className="button" onClick={onOther}>
          Another photo
        </button>
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  )
}
