import { Search } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { focusFirstError } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { CLAMP_SIDES, describeEdges, isClampSides } from '../domain/cutter'
import { formatLength } from '../domain/inches'
import { OTHER_ZEROS } from '../domain/setup'
import { MAX_NAME_LENGTH, needsGap, plannedSpace, type Errors, type RequestDraft } from '../domain/request'
import { MaterialField, RotationSwitch, SelectField, TextField } from './Field'

interface Props {
  heading?: ReactNode
  draft: RequestDraft
  errors: Errors<RequestDraft>
  priceLabel: string
  onChange: (change: Partial<RequestDraft>) => void
  /** Returns true when the form was valid. */
  onSubmit: () => boolean
}

export function RequestForm({ heading, draft, errors, priceLabel, onChange, onSubmit }: Props) {
  const form = useRef<HTMLFormElement>(null)
  const unit = useUnit()
  // Closed until someone wants it, so the usual form stays short.
  const [opened, setOpened] = useState<boolean | null>(null)
  const planned = plannedSpace(draft)
  const clamped = isClampSides(draft.clampSides)
  const field = (name: Exclude<keyof RequestDraft, 'allowRotation' | 'unit'>) => ({
    id: `part-${name}`,
    value: draft[name] ?? '',
    error: errors[name],
    onChange: (value: string) => onChange({ [name]: value }),
  })
  return (
    <form
      ref={form}
      className="panel request"
      aria-label="Part to match"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!onSubmit()) focusFirstError(form.current)
      }}
    >
      {heading}
      <div className="form-grid">
        <TextField {...field('partName')} label="Part name (optional)" required={false} className="span-all" maxLength={MAX_NAME_LENGTH} />
        <MaterialField {...field('materialKey')} label="Material" className="span-2" />
        <TextField {...field('thickness')} label="Thickness" unit={unit} numeric hint={unit === 'in' ? 'Like 1/8 or 0.125' : '⅛ inch is 3.175'} />
        <TextField {...field('quantity')} label="How many" numeric hint="Identical parts" />
        <TextField {...field('width')} label="Width ↔" unit={unit} numeric />
        <TextField {...field('height')} label="Height ↕" unit={unit} numeric />
        {needsGap(draft) ? (
          <>
            <TextField {...field('margin')} label="Edge margin" unit={unit} numeric hint="Kept at every edge" />
            <TextField {...field('gap')} label="Gap between" unit={unit} numeric hint="From part to part" />
          </>
        ) : (
          <TextField
            {...field('margin')}
            label="Edge margin per side"
            unit={unit}
            numeric
            className="span-2 short"
            hint="Empty space kept at every edge"
          />
        )}
        <div className="span-2 switch-row">
          <RotationSwitch id="part-rotation" checked={draft.allowRotation} onChange={(allowRotation) => onChange({ allowRotation })} />
        </div>
        <TextField {...field('price')} label={priceLabel} unit={unit === 'in' ? 'USD / ft²' : 'USD / m²'} numeric required={false} className="span-2" />
        <details
          className="span-all tooling"
          open={Boolean(errors.cutter || errors.clamp) || (opened ?? Boolean(draft.cutter || clamped || draft.zero))}
          onToggle={(event) => setOpened(event.currentTarget.open)}
        >
          <summary>Cutter, clamps and zero (optional)</summary>
          <div className="tooling-fields">
            <TextField {...field('cutter')} label="Cutter size" unit={unit} numeric required={false} hint={unit === 'in' ? 'Like 1/4 or 0.25' : '¼ inch is 6.35'} />
            <SelectField {...field('clampSides')} label="Clamps sit on" options={CLAMP_SIDES} none="No clamps" />
            {clamped && (
              <TextField {...field('clamp')} label="Clamps reach in" unit={unit} numeric className="span-2" hint="From the edge of the piece to the end of the clamp" />
            )}
            <SelectField {...field('zero')} label="Zero corner" options={OTHER_ZEROS} none="Bottom left" className="span-2" hint="The setup sheet measures from here" />
          </div>
          {planned && (
            <p className="tooling-note" data-testid="planned-space">
              Keeps {describeEdges(planned, unit)}
              {needsGap(draft) && `, and ${formatLength(planned.gapUm, unit)} ${unit} between parts`}.
            </p>
          )}
        </details>
      </div>
      <button type="submit" className="button primary full">
        <Search size={18} aria-hidden="true" /> Find matches
      </button>
    </form>
  )
}
