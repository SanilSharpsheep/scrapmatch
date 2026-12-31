import type { ReactNode } from 'react'
import { MATERIALS } from '../domain/materials'

interface Shared {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  className?: string
}

const describedBy = (id: string, error?: string, hint?: ReactNode, unit?: string) =>
  [unit && `${id}-unit`, error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined

function Wrapper({ id, label, error, hint, className = '', children }: Shared & { children: ReactNode }) {
  return (
    <div className={`field ${className} ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  )
}

export function TextField({
  value,
  onChange,
  unit,
  numeric,
  required = true,
  maxLength,
  suggestions,
  ...shared
}: Shared & {
  value: string
  onChange: (value: string) => void
  unit?: string
  numeric?: boolean
  required?: boolean
  maxLength?: number
  /** Offered by the browser while typing. Anything else can still be typed. */
  suggestions?: string[]
}) {
  const { id, error, hint } = shared
  return (
    <Wrapper {...shared}>
      <div className={`control ${unit ? 'has-unit' : ''}`}>
        <input
          id={id}
          type="text"
          // Number keypads on phones often have no "/" or space, which 3 1/2 needs.
          inputMode={numeric && unit !== 'in' ? 'decimal' : undefined}
          className={numeric ? 'numeric' : undefined}
          value={value}
          maxLength={maxLength}
          list={suggestions?.length ? `${id}-list` : undefined}
          autoComplete="off"
          aria-required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint, unit)}
          onChange={(e) => onChange(e.target.value)}
        />
        {unit && <span className="unit" id={`${id}-unit`}>{unit}</span>}
        {suggestions && suggestions.length > 0 && (
          <datalist id={`${id}-list`}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </div>
    </Wrapper>
  )
}

export function MaterialField({ value, onChange, ...shared }: Shared & { value: string; onChange: (value: string) => void }) {
  const { id, error, hint } = shared
  return (
    <Wrapper {...shared}>
      <div className="control">
        <select
          id={id}
          value={value}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Choose a material</option>
          {MATERIALS.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
    </Wrapper>
  )
}

export function SelectField({ value, onChange, options, none, ...shared }: Shared & {
  value: string
  onChange: (value: string) => void
  options: { key: string; label: string }[]
  /** The words for picking nothing. */
  none: string
}) {
  const { id, error, hint } = shared
  return (
    <Wrapper {...shared}>
      <div className="control">
        <select id={id} value={value} aria-describedby={describedBy(id, error, hint)} onChange={(e) => onChange(e.target.value)}>
          <option value="">{none}</option>
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </Wrapper>
  )
}

export function RotationSwitch({ id, checked, onChange }: { id: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="switch" htmlFor={id}>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden="true" />
      <span>Allow 90° rotation</span>
    </label>
  )
}
