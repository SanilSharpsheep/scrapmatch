import { Camera, Ruler, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { makeThumbnail, PHOTO_TYPES, PhotoProblem } from '../data/photo'
import { StoreProblem } from '../data/rules'
import { formatLength, formatSize, formatThickness, lengthText } from '../domain/inches'
import { isMaterialKey, materialLabel, nextDisplayId } from '../domain/materials'
import { MAX_ID_LENGTH, MAX_NAME_LENGTH, STOCK_ROUNDING, maybeMillimeters, sameLocation, validateStock, type Errors, type StockDraft } from '../domain/request'
import type { Reuse, Stock, StockInput } from '../domain/types'
import { focusFirstError, focusInView, focusSoon } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { Dialog } from './Dialog'
import { MaterialField, TextField } from './Field'
import { Photo } from './Photo'
import { PhotoMeasure } from './PhotoMeasure'

interface Props {
  /** Leave out to add a new piece. */
  stock?: Stock
  /** Set when adding what was left after a cut. */
  leftoverOf?: Reuse
  takenIds: string[]
  /** Places already in use, to suggest and to match spelling with. */
  locations: string[]
  note?: string
  /** another is true for Save and add another, which keeps the dialog open. */
  onSave: (input: StockInput, another?: boolean) => Promise<void>
  onClose: () => void
}

export function StockEditor({ stock, leftoverOf, takenIds, locations, note, onSave, onClose }: Props) {
  const unit = useUnit()
  const [draft, setDraft] = useState<StockDraft>(() => ({
    unit,
    ...(stock
      ? {
          displayId: stock.displayId,
          materialKey: stock.materialKey,
          thickness: lengthText(stock.thicknessUm, unit, STOCK_ROUNDING.thickness),
          width: lengthText(stock.widthUm, unit, STOCK_ROUNDING.width),
          height: lengthText(stock.heightUm, unit, STOCK_ROUNDING.height),
          bin: stock.bin,
        }
      : leftoverOf
        ? {
            displayId: nextDisplayId(leftoverOf.stock.materialKey, takenIds),
            materialKey: leftoverOf.stock.materialKey,
            thickness: lengthText(leftoverOf.stock.thicknessUm, unit, STOCK_ROUNDING.thickness),
            width: '',
            height: '',
            bin: leftoverOf.stock.bin,
          }
        : { displayId: '', materialKey: '', thickness: '', width: '', height: '', bin: '' }),
  }))
  const [ownId, setOwnId] = useState(Boolean(stock))
  const [photo, setPhoto] = useState<Blob | undefined>(stock?.photo)
  const [sizeFrom, setSizeFrom] = useState(stock?.sizeFrom)
  const [measuring, setMeasuring] = useState(false)
  const [photoState, setPhotoState] = useState<{ busy?: boolean; error?: string }>({})
  const [errors, setErrors] = useState<Errors<StockDraft>>({})
  const [problem, setProblem] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState<string>()
  /** Set while asking whether inches were meant to be millimeters. */
  const [asking, setAsking] = useState<{ mm: NonNullable<ReturnType<typeof maybeMillimeters>>; another: boolean }>()
  const question = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (asking) focusInView(question.current)
  }, [asking])
  const saveStarted = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const change = (field: keyof StockDraft, value: string) => {
    const next = { ...draft, [field]: value }
    // Suggest an ID from the material until the person types their own.
    if (field === 'materialKey' && !ownId) {
      next.displayId = isMaterialKey(value) ? nextDisplayId(value, takenIds) : ''
    }
    // Editing one dimension does not verify both. Only the ruler action clears the estimate.
    if (field === 'displayId') setOwnId(value.trim() !== '')
    setDraft(next)
    setAsking(undefined)
    if (Object.keys(errors).length > 0) {
      const checked = validateStock(next)
      setErrors(checked.ok ? {} : checked.errors)
    }
  }
  const field = (name: Exclude<keyof StockDraft, 'unit'>) => ({
    id: `stock-${name}`,
    value: draft[name],
    error: errors[name],
    onChange: (value: string) => change(name, value),
  })

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return
    setPhotoState({ busy: true })
    try {
      setPhoto(await makeThumbnail(file))
      setPhotoState({})
    } catch (error) {
      setPhotoState({
        error: error instanceof PhotoProblem ? error.message : 'That photo could not be used. Choose another one.',
      })
    }
  }

  /** The sizes were just edited, or this is a new piece. Opening an old piece to change its shelf should not ask again. */
  const sizesTyped = (value: Pick<StockInput, 'thicknessUm' | 'widthUm' | 'heightUm'>) =>
    !stock || value.thicknessUm !== stock.thicknessUm || value.widthUm !== stock.widthUm || value.heightUm !== stock.heightUm

  /** answer is what the person said about the units: use these millimeters, or keep the inches. */
  const submit = async (another = false, answer?: 'inches' | NonNullable<ReturnType<typeof maybeMillimeters>>) => {
    if (saveStarted.current) return
    const checked = validateStock(draft)
    if (!checked.ok) {
      setErrors(checked.errors)
      focusFirstError(form.current)
      return
    }
    const mm = answer || sizeFrom ? undefined : maybeMillimeters(draft)
    if (mm && sizesTyped(checked.value)) {
      setAsking({ mm: leftoverOf ? { ...mm, thicknessUm: checked.value.thicknessUm } : mm, another })
      return
    }
    const value = {
      ...checked.value,
      ...(typeof answer === 'object' ? answer : {}),
      // Only for new pieces, so an edit can still fix the spelling of a place.
      bin: stock ? checked.value.bin : sameLocation(checked.value.bin, locations),
    }
    setAsking(undefined)
    saveStarted.current = true
    setSaving(true)
    setProblem(undefined)
    try {
      await onSave({ ...value, ...(photo ? { photo } : {}), ...(sizeFrom ? { sizeFrom } : {}) }, another)
      if (another) {
        // Keep what pieces cut from one sheet usually share. Clear what is different each time.
        const taken = [...takenIds, checked.value.displayId]
        setDraft((old) => ({
          ...old,
          displayId: isMaterialKey(old.materialKey) ? nextDisplayId(old.materialKey, taken) : '',
          thickness: lengthText(value.thicknessUm, unit, STOCK_ROUNDING.thickness),
          bin: value.bin,
          width: '',
          height: '',
        }))
        setOwnId(false)
        setPhoto(undefined)
        setSizeFrom(undefined)
        setPhotoState({})
        setErrors({})
        setJustSaved(checked.value.displayId)
        saveStarted.current = false
        setSaving(false)
        window.requestAnimationFrame(() => focusInView(form.current?.querySelector<HTMLInputElement>('#stock-width')))
      }
    } catch (error) {
      if (error instanceof StoreProblem && error.code === 'duplicate-id') {
        setErrors({ displayId: error.message })
        focusFirstError(form.current)
      } else {
        setProblem(error instanceof StoreProblem ? error.message : 'Something went wrong, so nothing was saved. Your entries are still here.')
      }
      saveStarted.current = false
      setSaving(false)
    }
  }

  return (
    <>
    <Dialog title={stock ? `Edit ${stock.displayId}` : leftoverOf ? `Add what is left of ${leftoverOf.stock.displayId}` : 'Add piece'} onClose={onClose} wide>
      <form
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {note && <p className="notice notice-sample">{note}</p>}
        <p className="visually-hidden" role="status">{justSaved ? `${justSaved} saved.` : ''}</p>
        {justSaved && (
          <p className="notice notice-sample" data-testid="saved-another">
            {justSaved} saved. Material, thickness and location are kept for the next piece.
          </p>
        )}
        <div className="measure-help">
          <MeasureFigure />
          <p>
            <strong>Measure one clear rectangle.</strong> Pick the largest rectangle with no holes, cuts or damage
            inside it. The rest of the piece is ignored.
          </p>
        </div>
        <div className="form-grid">
          {leftoverOf ? (
            <p className="span-2">
              Same material as {leftoverOf.stock.displayId}: <strong>{materialLabel(leftoverOf.stock.materialKey)}</strong>,{' '}
              <strong>{formatThickness(leftoverOf.stock.thicknessUm, unit)}</strong> thick. It was{' '}
              {formatSize(leftoverOf.stock.widthUm, leftoverOf.stock.heightUm, unit)} {unit} before the cut.
            </p>
          ) : (
            <MaterialField {...field('materialKey')} label="Material" className="span-2" />
          )}
          <TextField {...field('displayId')} label="Piece ID" maxLength={MAX_ID_LENGTH} hint="Write this on the piece" className={`mono-input ${leftoverOf ? 'span-2' : ''}`} />
          {!leftoverOf && <TextField {...field('thickness')} label="Thickness" unit={unit} numeric hint={unit === 'in' ? 'Like 1/8 or 0.125' : '⅛ inch is 3.175 mm'} />}
          <TextField {...field('width')} label="Clear width ↔" unit={unit} numeric />
          <TextField {...field('height')} label="Clear height ↕" unit={unit} numeric />
          <div className="span-2 estimate-row">
            {sizeFrom ? (
              <>
                <p className="notice notice-warning">Estimated from a photo. Measure it with a ruler before anyone cuts it.</p>
                <button type="button" className="button small" onClick={() => { setSizeFrom(undefined); focusSoon('stock-estimate') }}>
                  I checked it with a ruler
                </button>
              </>
            ) : (
              <button type="button" id="stock-estimate" className="button small" onClick={() => setMeasuring(true)}>
                <Ruler size={16} aria-hidden="true" /> No ruler? Estimate from a photo
              </button>
            )}
          </div>
          <TextField {...field('bin')} label="Location" className="span-2" maxLength={MAX_NAME_LENGTH} suggestions={locations} hint="For example, Rack B / Bin 2" />
          <div className="field span-2 photo-field">
            <span className="field-label" id="photo-label">
              Photo <span className="quiet">(optional)</span>
            </span>
            <div className="photo-row">
              {photo && <Photo blob={photo} alt="The piece being saved" className="photo-large" />}
              <div className="photo-buttons">
                <button type="button" id="stock-photo" className="button" disabled={photoState.busy} onClick={() => fileInput.current?.click()}>
                  <Camera size={18} aria-hidden="true" />
                  {photoState.busy ? 'Preparing photo' : photo ? 'Change photo' : photoState.error ? 'Try another photo' : 'Choose photo'}
                </button>
                {photo && (
                  <button type="button" className="button" onClick={() => { setPhoto(undefined); setPhotoState({}); focusSoon('stock-photo') }}>
                    <Trash2 size={18} aria-hidden="true" /> Remove photo
                  </button>
                )}
              </div>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="visually-hidden"
              tabIndex={-1}
              aria-labelledby="photo-label"
              onChange={(event) => {
                const file = event.target.files?.[0]
                // Clearing the input lets the same file be picked again after an error.
                event.target.value = ''
                void choosePhoto(file)
              }}
            />
            <p className="field-error" role="alert">
              {photoState.error}
            </p>
            <p className="field-hint">This photo helps you recognize the piece. It does not set the size.</p>
          </div>
        </div>
        {problem && (
          <p className="notice notice-warning" role="alert">
            {problem}
          </p>
        )}
        {asking && (
          <div ref={question} className="notice notice-warning unit-question" role="group" aria-labelledby="unit-question" tabIndex={-1} data-testid="unit-question">
            <p id="unit-question">
              <strong>Did you mean millimeters?</strong> You typed {draft.width} × {draft.height} in, {draft.thickness} in thick. That is very big for a scrap piece.
            </p>
            <div className="button-row">
              <button type="button" className="button" onClick={() => void submit(asking.another, asking.mm)}>
                Yes, save {sizeInOwnUnits(asking.mm, draft)}
              </button>
              <button type="button" className="button" onClick={() => void submit(asking.another, 'inches')}>
                No, it is in inches
              </button>
            </div>
            <p className="quiet">Or fix the numbers above.</p>
          </div>
        )}
        <div className="dialog-actions">
          <button type="submit" className="button primary" disabled={saving || photoState.busy}>
            {saving ? 'Saving' : 'Save'}
          </button>
          {!stock && !leftoverOf && (
            <button type="button" className="button" disabled={saving || photoState.busy} onClick={() => void submit(true)}>
              Save and add another
            </button>
          )}
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
    {measuring && (
      <PhotoMeasure
        onClose={() => setMeasuring(false)}
        onUse={(size, file) => {
          setDraft((old) => ({ ...old, ...size }))
          setErrors((old) => ({ ...old, width: undefined, height: undefined }))
          setSizeFrom('photo')
          // The question was about the old numbers.
          setAsking(undefined)
          focusSoon('stock-width')
          setMeasuring(false)
          if (!photo) void choosePhoto(file)
        }}
      />
    )}
    </>
  )
}

/** "300 × 150 mm, 3 mm thick". A size that stayed in inches is shown in inches. */
function sizeInOwnUnits(mm: Pick<StockInput, 'thicknessUm' | 'widthUm' | 'heightUm'>, draft: StockDraft): string {
  const typed = validateStock(draft)
  const inches = typed.ok ? typed.value : undefined
  const sides = inches?.widthUm === mm.widthUm && inches.heightUm === mm.heightUm ? 'in' : 'mm'
  const thick = inches?.thicknessUm === mm.thicknessUm ? 'in' : 'mm'
  return `${formatSize(mm.widthUm, mm.heightUm, sides)} ${sides}, ${formatLength(mm.thicknessUm, thick)} ${thick} thick`
}

/** An irregular scrap with a hole, and the rectangle to measure beside them. */
function MeasureFigure() {
  return (
    <svg viewBox="0 0 120 84" width="120" height="84" aria-hidden="true">
      <path d="M4 10 L88 4 L88 26 L116 30 L112 78 L10 80 Z" className="help-scrap" />
      <circle cx="101" cy="46" r="6" className="help-hole" />
      <rect x="12" y="12" width="74" height="63" className="help-clear" />
      <path d="M12 70 H86 M18 12 V75" className="help-lines" />
    </svg>
  )
}
