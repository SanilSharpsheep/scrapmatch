import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { longestSide } from '../domain/layout'
import { isMissing, isOnRack, lookDate } from '../domain/look'
import { MATERIALS, materialLabel } from '../domain/materials'
import type { Stock } from '../domain/types'
import { formatSize, formatThickness } from '../domain/inches'
import { focusSoon } from '../lib/hooks'
import { useUnit } from '../lib/unit'
import { EmptyArt } from './EmptyArt'
import { RackStage } from '../stage/RackStage'
import { Rack } from './Rack'
import { MiniShape } from './MiniShape'
import { Photo } from './Photo'

type Status = 'available' | 'missing' | 'used'
const statusOf = (s: Stock): Status => (isMissing(s) ? 'missing' : s.status)
const TAGS = { available: ['tag-ok', 'Available'], missing: ['tag-missing', 'Not found'], used: ['tag-used', 'Used'] } as const

interface Props {
  stock: Stock[]
  savedNote: string
  summary: React.ReactNode
  onAdd: () => void
  onEdit: (stock: Stock) => void
  onDelete: (stock: Stock) => void
  onFound: (stock: Stock) => void
  onSample?: () => void
  /** The panel for moving pieces. Left out for sample data. */
  movePanel?: React.ReactNode
}

export function Inventory({ stock, savedNote, summary, onAdd, onEdit, onDelete, onFound, onSample, movePanel }: Props) {
  const [search, setSearch] = useState('')
  const unit = useUnit()
  const [material, setMaterial] = useState('')
  const [status, setStatus] = useState<'' | Status>('')
  const [view, setView] = useState<'list' | 'rack' | '3d'>('list')
  const query = search.trim().toLowerCase()
  const sorted = [...stock].sort((a, b) => a.displayId.localeCompare(b.displayId, 'en', { numeric: true }))
  const shown = sorted.filter(
    (s) =>
      (!material || s.materialKey === material) &&
      (!status || statusOf(s) === status) &&
      (!query || s.displayId.toLowerCase().includes(query) || s.bin.toLowerCase().includes(query) || materialLabel(s.materialKey).toLowerCase().includes(query)),
  )
  const spanUm = longestSide(stock)
  const available = stock.filter(isOnRack).length
  const missing = stock.filter(isMissing).length

  const offRack = shown.filter((s) => !isOnRack(s))
  const offRackWord = offRack.every((s) => s.status === 'used') ? 'used' : offRack.every(isMissing) ? 'missing' : 'used or missing'

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 id="view-title" tabIndex={-1}>
            Inventory
          </h1>
          <p className="quiet">{savedNote}</p>
        </div>
      </header>

      {stock.length === 0 ? (
        <div className="panel empty empty-first">
          <EmptyArt kind="rack" />
          <h2>No pieces yet</h2>
          <p>Pick an offcut from the rack, measure its largest clear rectangle, and add it with the bin it lives in.</p>
          <div className="button-row">
            <button type="button" className="button primary" onClick={onAdd}>
              Add my first piece
            </button>
            {onSample && (
              <button type="button" className="button" onClick={onSample}>
                Try sample project
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {summary}
          <div className="filters" role="search">
            <div className="field">
              <label htmlFor="inventory-search">Search by ID, location or material</label>
              <div className="control">
                <input id="inventory-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="inventory-material">Material</label>
              <div className="control">
                <select id="inventory-material" value={material} onChange={(e) => setMaterial(e.target.value)}>
                  <option value="">All materials</option>
                  {MATERIALS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="inventory-status">Status</label>
              <div className="control">
                <select id="inventory-status" value={status} onChange={(e) => setStatus(e.target.value as '' | Status)}>
                  <option value="">All pieces</option>
                  <option value="available">Available</option>
                  <option value="missing">Not found</option>
                  <option value="used">Used</option>
                </select>
              </div>
            </div>
            <p className="quiet filter-count" role="status">
              {shown.length === stock.length
                ? `${stock.length} ${stock.length === 1 ? 'piece' : 'pieces'}, ${available} available${missing ? `, ${missing} not found` : ''}`
                : `Showing ${shown.length} of ${stock.length}`}
            </p>
          </div>

          <fieldset className="rack-toggle">
            <legend className="visually-hidden">View</legend>
            {(['list', 'rack', '3d'] as const).map((v) => (
              <label key={v}>
                <input type="radio" name="inventory-view" value={v} checked={view === v} onChange={() => setView(v)} />
                {v === 'list' ? 'List' : v === 'rack' ? 'Rack' : '3D'}
              </label>
            ))}
          </fieldset>

          {shown.length === 0 ? (
            <div className="panel empty">
              <h2>Nothing matches that search</h2>
              <button type="button" className="button" onClick={() => { setSearch(''); setMaterial(''); setStatus(''); focusSoon('inventory-search') }}>
                Clear search
              </button>
            </div>
          ) : view === '3d' ? (
            <RackStage
              stock={shown}
              onList={() => setView('list')}
              onPick={(id) => {
                const s = shown.find((x) => x.id === id)
                if (s) onEdit(s)
              }}
            />
          ) : view === 'rack' ? (
            <>
              <Rack
                stock={shown}
                label="Rack view of available pieces"
                onSelect={(id) => {
                  const s = shown.find((x) => x.id === id)
                  if (s) onEdit(s)
                }}
              />
              {offRack.length > 0 && (
                <p className="quiet">
                  {offRack.length === 1 ? `1 ${offRackWord} piece is` : `${offRack.length} ${offRackWord} pieces are`} not on the rack. Switch to List to see {offRack.length === 1 ? 'it' : 'them'}.
                </p>
              )}
            </>
          ) : (
            <ul className="panel stock-list">
              {shown.map((s) => (
                <li key={s.id} className={`stock-row ${s.status === 'used' ? 'is-used' : isMissing(s) ? 'is-missing' : ''}`}>
                  {s.photo ? (
                    <Photo blob={s.photo} alt={`Photo of ${s.displayId}`} className="stock-photo" />
                  ) : (
                    <MiniShape stock={s} spanUm={spanUm} size={56} />
                  )}
                  <div className="stock-id">
                    <h2 className="mono">{s.displayId}</h2>
                    <p>{s.bin}</p>
                    {isMissing(s) && <p className="unlock-warn">Not there on {lookDate(s.look!)}</p>}
                  </div>
                  <p className="stock-material">
                    {materialLabel(s.materialKey)}
                    <span className="quiet">{formatThickness(s.thicknessUm, unit)} thick</span>
                  </p>
                  <p className="stock-size">
                    <span className="mono">{formatSize(s.widthUm, s.heightUm, unit)} {unit}</span>
                    <span className={s.sizeFrom ? 'unlock-warn' : 'quiet'}>{s.sizeFrom ? 'estimated from a photo' : 'width × height'}</span>
                  </p>
                  <p className="stock-status">
                    <span className={`tag ${TAGS[statusOf(s)][0]}`}>{TAGS[statusOf(s)][1]}</span>
                  </p>
                  <div className="stock-actions">
                    {s.status === 'used' ? (
                      <a href="#history" className="button small">
                        Undo in History
                      </a>
                    ) : (
                      <>
                        {isMissing(s) && (
                          <button type="button" className="button small" aria-label={`Found it: ${s.displayId}`} onClick={() => onFound(s)}>
                            Found it
                          </button>
                        )}
                        <button type="button" className="button icon" aria-label={`Edit ${s.displayId}`} title="Edit" onClick={() => onEdit(s)}>
                          <Pencil size={18} aria-hidden="true" />
                        </button>
                        <button type="button" className="button icon" aria-label={`Delete ${s.displayId}`} title="Delete" onClick={() => onDelete(s)}>
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {movePanel}
    </div>
  )
}
