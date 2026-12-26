import type { Unit } from '../domain/inches'

const UNITS = { mm: 'millimeters', in: 'inches' } as const

export function UnitSwitch({ unit, onChange }: { unit: Unit; onChange: (unit: Unit) => void }) {
  return (
    <fieldset className="unit-switch">
      <legend className="visually-hidden">Units</legend>
      {(Object.keys(UNITS) as Unit[]).map((u) => (
        <label key={u} title={`Show sizes in ${UNITS[u]}`}>
          <input type="radio" name="unit" value={u} checked={unit === u} onChange={() => onChange(u)} aria-label={`${u}, ${UNITS[u]}`} />
          {u}
        </label>
      ))}
    </fieldset>
  )
}
