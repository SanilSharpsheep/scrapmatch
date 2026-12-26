import { Search } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { focusFirstError } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { MAX_NAME_LENGTH, needsGap, type Errors, type RequestDraft } from '../domain/request'
import { MaterialField, RotationSwitch, TextField } from './Field'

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
  const field = (name: Exclude<keyof RequestDraft, 'allowRotation' | 'unit'>) => ({
    id: `part-${name}`,
    value: draft[name],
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
        <TextField {...field('partName')} label="Part name" className="span-all" maxLength={MAX_NAME_LENGTH} />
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
        <TextField {...field('price')} label={priceLabel} unit="USD / m²" numeric required={false} className="span-2" hint={unit === 'in' && '$1 per square foot is $10.76 per m²'} />
      </div>
      <button type="submit" className="button primary full">
        <Search size={18} aria-hidden="true" /> Find matches
      </button>
    </form>
  )
}
