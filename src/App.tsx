import { CircleCheck, Plus, Route, RotateCcw, TriangleAlert, UserRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Blueprint } from './components/Blueprint'
import { DeleteDialog, UndoDialog, UseDialog } from './components/ConfirmDialogs'
import { FindView, type Finder } from './components/FindView'
import { Inventory } from './components/Inventory'
import { MaterialSprite } from './components/MaterialArt'
import { InventorySummary } from './components/InventorySummary'
import { LabelsPanel } from './components/Labels'
import { LoginPage } from './components/LoginPage'
import { ProfileDialog } from './components/ProfileDialog'
import { ReuseHistory } from './components/ReuseHistory'
import { compareWithHere } from './components/scanned'
import { ScannedPiece } from './components/ScannedPiece'
import { ShareList } from './components/ShareList'
import { StockEditor } from './components/StockEditor'
import { UnitSwitch } from './components/UnitSwitch'
import { PROFILE, ProfileStore, SIGNED_OUT } from './data/profile'
import { StoreProblem } from './data/rules'
import { SAMPLE_REQUEST, sampleInventory } from './data/sample'
import { MemoryStore, PersonalStore, type Store } from './data/store'
import type { Unit } from './domain/inches'
import { isLabelHash, readLabelHash } from './domain/label'
import { convertDraft, EMPTY_REQUEST, isBlank } from './domain/request'
import { isMissing, isOnRack } from './domain/look'
import type { Match, PartRequest, Reuse, Stock } from './domain/types'
import { focusInView, focusSoon, useStoreState } from './lib/hooks'
import { endTour, startTour } from './lib/tour'
import { rememberedUnit, rememberUnit, UnitContext } from './lib/unit'

const VIEWS = { find: 'Find a piece', inventory: 'Inventory', history: 'History' } as const
/** 'piece' is what opens after scanning a label. It has no tab of its own. */
type View = keyof typeof VIEWS | 'piece'

const currentHash = () => window.location.hash.slice(1)
const toView = (hash: string): View => (Object.hasOwn(VIEWS, hash) ? (hash as View) : isLabelHash(hash) ? 'piece' : 'find')

const SAVED_NOTE = 'Saved in this browser on this device. Clearing site data can remove your inventory.'

type DialogState =
  | { kind: 'edit'; stock?: Stock; leftoverOf?: Reuse }
  | { kind: 'undo'; reuse: Reuse }
  | { kind: 'delete'; stock: Stock }
  | { kind: 'use'; match: Match; request: PartRequest }
  | { kind: 'profile' }

type Notice = { text: string; undo?: Reuse; problem?: boolean; id: number }

const startSample = () => new MemoryStore('sample', sampleInventory())
const emptyFinder = (unit: Unit): Finder => ({ draft: convertDraft(EMPTY_REQUEST, unit), submitted: false, attempted: false, selectedId: null })
const sampleFinder = (unit: Unit): Finder => ({ draft: convertDraft(SAMPLE_REQUEST, unit), submitted: true, attempted: true, selectedId: null })

export function App() {
  const [personal] = useState(() => new PersonalStore())
  const [temporary, setTemporary] = useState<MemoryStore | null>(null)
  const [sample, setSample] = useState<MemoryStore | null>(() => (currentHash() === 'sample' ? startSample() : null))
  /** Goes up with every fresh sample, so nothing from the last one stays on screen. */
  const [sampleRun, setSampleRun] = useState(0)
  const store: Store = sample ?? temporary ?? personal

  const [unit, setUnit] = useState(rememberedUnit)
  const [view, setView] = useState<View>(() => toView(currentHash()))
  const [scanned, setScanned] = useState(() => readLabelHash(currentHash()))
  const [ownFinder, setOwnFinder] = useState<Finder>(() => emptyFinder(unit))
  const [exampleFinder, setExampleFinder] = useState<Finder>(() => sampleFinder(unit))
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const [profiles] = useState(() => new ProfileStore())
  const [profile, setProfile] = useState(() => profiles.read())
  const signedIn = profile.status === 'in'
  /** Set when someone who is signed out asks to keep a scanned piece. */
  const [askedIn, setAskedIn] = useState(false)
  // The sample and a scanned label are open to anyone. The device's own list asks who you are.
  const gated = !sample && !signedIn && (view !== 'piece' || askedIn)

  // Signing out in one tab signs out the others.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      // null means everything was cleared. Other keys, like the unit, are not about who is signed in.
      if (event.key !== null && event.key !== PROFILE && event.key !== SIGNED_OUT) return
      const next = profiles.read()
      setProfile(next)
      if (next.status !== 'in') {
        // The sample is open to anyone, so what someone is doing there stays.
        setDialog((open) => (sample && open?.kind !== 'profile' ? open : null))
        if (!sample) setNotice(null)
      }
      // The profile was removed in another tab, so this one lets go of what that person was typing too.
      if (event.key === PROFILE && event.newValue === null) setOwnFinder((old) => emptyFinder(old.draft.unit ?? 'mm'))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [profiles, sample])
  const refreshProfile = () => {
    setProfile(profiles.read())
    setAskedIn(false)
    setNotice(null)
    setDialog(null)
  }

  const state = useStoreState(store)
  const personalState = useStoreState(personal)
  const data = state.status === 'ready' ? state.data : { stock: [], history: [], removed: [] }

  useEffect(() => {
    personal.open()
    return () => personal.close()
  }, [personal])

  const openSample = useCallback(() => {
    setSample(startSample())
    setSampleRun((n) => n + 1)
    setExampleFinder(sampleFinder(unit))
    setNotice(null)
    setDialog(null)
    window.location.hash = 'find'
  }, [unit])
  /** The tour always starts from a fresh sample, so what it says matches what is on screen. */
  const takeTour = () => {
    openSample()
    void startTour(unit).then((ok) => {
      if (!ok) tell('The tour could not load. Check your internet connection, refresh the page and try again.', { problem: true })
    })
  }
  // The tour points at the answer on the Find page, so it ends when that page goes away.
  const onTourPage = sample !== null && view === 'find'
  useEffect(() => {
    if (onTourPage) return endTour
  }, [onTourPage])
  const leaveSample = () => {
    setSample(null)
    setNotice(null)
    focusSoon('view-title')
  }

  /** What is typed in both forms is rewritten in the new unit, so the parts stay the same size. */
  const changeUnit = (next: Unit) => {
    setUnit(next)
    rememberUnit(next)
    const convert = (old: Finder): Finder => ({ ...old, draft: convertDraft(old.draft, next) })
    setOwnFinder(convert)
    setExampleFinder(convert)
  }

  // Simple page switching with the part of the address after "#". A link that
  // ends in #sample opens the sample straight away, which is handy for judges.
  const firstView = useRef(true)
  useEffect(() => {
    const onHash = () => {
      if (currentHash() === 'sample') {
        // Take #sample out of the way, or the Back button would keep landing on it.
        window.history.replaceState(null, '', '#find')
        setView('find')
        openSample()
      } else {
        // A label is about this device's own list, never the sample.
        if (isLabelHash(currentHash())) setSample(null)
        setView(toView(currentHash()))
        setScanned(readLabelHash(currentHash()))
        // The Back button should not leave a dialog floating over another page.
        setDialog(null)
        setNotice(null)
        setAskedIn(false)
      }
    }
    if (currentHash() === 'sample') window.history.replaceState(null, '', '#find')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [openSample])
  useEffect(() => {
    document.title = `${gated ? 'Sign in' : view === 'piece' ? 'Scanned label' : VIEWS[view]} | ScrapMatch`
    if (firstView.current) firstView.current = false
    else focusInView(document.getElementById('view-title'))
  }, [view, gated])

  // Remember the half-finished personal form between visits.
  const draftReady = useRef(false)
  /** An empty form that was always empty must not replace what another tab saved. */
  const draftHadText = useRef(false)
  useEffect(() => {
    void personal.loadDraft().then((draft) => {
      if (draft) {
        setOwnFinder((old) =>
          isBlank(old.draft) ? { ...old, draft: convertDraft({ ...EMPTY_REQUEST, ...draft }, old.draft.unit ?? 'mm') } : old,
        )
      }
      draftReady.current = true
    })
  }, [personal])
  useEffect(() => {
    if (!isBlank(ownFinder.draft)) draftHadText.current = true
    if (!draftReady.current || !draftHadText.current) return
    const timer = window.setTimeout(() => void personal.saveDraft(ownFinder.draft), 300)
    return () => window.clearTimeout(timer)
  }, [personal, ownFinder.draft])

  const tell = (text: string, extra: Partial<Notice> = {}) => setNotice({ text, id: Date.now(), ...extra })
  /** A teammate may have moved or renamed the piece since the cut. */
  const pieceOf = (reuse: Reuse) => data.stock.find((s) => s.id === reuse.stockId) ?? reuse.stock
  const leftoversOf = (reuse: Reuse) => data.stock.filter((s) => s.cutFrom === reuse.id)
  const undoNow = async (reuse: Reuse) => {
    const now = pieceOf(reuse)
    const { also } = await store.undoReuse(reuse.id)
    setDialog(null)
    if (also?.length) tell(`Undone, but ${now.displayId} stays used. It was also cut for "${also[0].request.partName}" on another device.`, { problem: true })
    else tell(`${now.displayId} is available again in ${now.bin}.`)
  }
  const undo = async (reuse: Reuse) => {
    // Undoing also removes saved leftovers, so ask first when there are any.
    if (leftoversOf(reuse).length > 0) {
      setDialog({ kind: 'undo', reuse })
      return
    }
    try {
      await undoNow(reuse)
    } catch (error) {
      tell(error instanceof StoreProblem ? error.message : 'That could not be undone. Nothing was changed.', { problem: true })
    }
  }
  const look = async (stock: Stock, found: boolean): Promise<boolean> => {
    try {
      await store.noteLook(stock, found)
      setNotice(null)
      return true
    } catch (error) {
      tell(error instanceof StoreProblem ? error.message : 'That could not be saved. Nothing was changed.', { problem: true })
      return false
    }
  }
  const putBack = async (stock: Stock) => {
    if (await look(stock, true)) tell(`${stock.displayId} is back on the rack in ${stock.bin}.`)
  }
  const addLeftover = (reuse: Reuse) => setDialog({ kind: 'edit', leftoverOf: reuse })

  const loading = state.status === 'loading'
  const broken = personalState.status === 'failed' && !temporary && !sample
  /** The pages before any answer sit on the blueprint. Working pages stay on paper. */
  const front = gated || (view === 'find' && !(sample ? exampleFinder : ownFinder).submitted)
  const savedNote = sample
    ? 'Sample pieces are fictional and stay separate from your own.'
    : temporary
      ? 'Temporary session. These pieces disappear when you close or refresh this page.'
      : SAVED_NOTE

  return (
    <UnitContext value={unit}>
      <MaterialSprite />
      {front && <Blueprint />}
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); focusInView(document.getElementById('view-title')) }}>
        Skip to content
      </a>
      <header className={`top${signedIn ? ' has-who' : ''}`}>
        <a className="brand" href="#find" aria-label="ScrapMatch, find a piece">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <rect x="4" y="2" width="24" height="28" rx="2" className="brand-stock" />
            <rect x="9" y="11" width="11" height="14" className="brand-part" />
          </svg>
          ScrapMatch
        </a>
        {gated ? <span className="top-space" /> : <nav aria-label="Main">
          {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((key) => (
            <a key={key} href={`#${key}`} aria-current={view === key ? 'page' : undefined}>
              {VIEWS[key]}
            </a>
          ))}
        </nav>}
        <UnitSwitch unit={unit} onChange={changeUnit} />
        {!gated && (sample || signedIn) && (
          <button type="button" className="button add" onClick={() => setDialog({ kind: 'edit' })} disabled={broken || loading}>
            <Plus size={18} aria-hidden="true" />
            <span>Add<span className="add-more"> piece</span></span>
          </button>
        )}
        {profile.status === 'in' && (
          <button type="button" className="button who" title={`${profile.name}, ${profile.team}`} onClick={() => setDialog({ kind: 'profile' })}>
            <UserRound size={18} aria-hidden="true" />
            <span>{profile.name}<span className="visually-hidden">, your profile</span></span>
          </button>
        )}
      </header>

      {sample && (
        <aside className="mode-bar" aria-label="Sample mode">
          <p>
            <strong>Sample data</strong> <span>Fictional pieces, never saved. Refreshing takes you back to your own inventory.</span>
          </p>
          <div className="button-row">
            {view === 'find' && (
              <button type="button" id="guided-tour" className="button small" onClick={takeTour}>
                <Route size={16} aria-hidden="true" /> Guided tour
              </button>
            )}
            <button type="button" className="button small" onClick={openSample}>
              <RotateCcw size={16} aria-hidden="true" /> Reset sample
            </button>
            <button type="button" className="button small" onClick={leaveSample}>
              Back to my inventory
            </button>
          </div>
        </aside>
      )}
      {temporary && !sample && (
        <aside className="mode-bar mode-warning" aria-label="Temporary session">
          <p>
            <strong>Temporary session</strong> <span>Nothing is being saved. Pieces disappear when you close or refresh this page.</span>
          </p>
        </aside>
      )}
      {broken && personalState.status === 'failed' && (
        <aside className="mode-bar mode-warning" role="alert">
          <p>
            <strong>Storage unavailable</strong> <span>{personalState.message} Nothing was deleted.</span>
          </p>
          <div className="button-row">
            <button type="button" className="button small" onClick={() => personal.open()}>
              Try again
            </button>
            <button type="button" className="button small" onClick={() => setTemporary(new MemoryStore('temporary'))}>
              Use a temporary session
            </button>
          </div>
        </aside>
      )}

      <main id="main" className={front ? 'on-blueprint' : undefined}>
        {notice && (
          <NoticeBar key={notice.id} notice={notice} onUndo={undo} onLeftover={addLeftover} />
        )}
        {gated && (
          <LoginPage
            profile={profile}
            savedPieces={personalState.status === 'ready' ? personalState.data.stock.filter((s) => s.status === 'available').length : 0}
            onCreate={(input) => {
              profiles.create(input)
              refreshProfile()
            }}
            onSignIn={(pin) => {
              const ok = profiles.signIn(pin)
              if (ok) refreshProfile()
              return ok
            }}
            onForget={() => {
              profiles.forget()
              setProfile(profiles.read())
              // What this person was typing is not for the next one. Saved pieces and history stay.
              const empty = emptyFinder(unit)
              setOwnFinder(empty)
              void personal.saveDraft(empty.draft)
              focusSoon('login-title')
            }}
            onSample={openSample}
            onTour={takeTour}
          />
        )}
        {!gated && view === 'find' && (
          <FindView
            key={sample ? `sample-${sampleRun}` : 'own'}
            finder={sample ? exampleFinder : ownFinder}
            setFinder={sample ? setExampleFinder : setOwnFinder}
            inventory={data.stock}
            sample={sample !== null}
            samplePrice={convertDraft(SAMPLE_REQUEST, unit).price}
            onAdd={() => !broken && setDialog({ kind: 'edit' })}
            onSample={openSample}
            onTour={takeTour}
            onUse={(match, request) => setDialog({ kind: 'use', match, request })}
            onLook={look}
          />
        )}
        {!gated && view !== 'find' && loading && <p className="quiet page">Opening your inventory</p>}
        {!gated && view === 'piece' && !loading && (
          <ScannedPiece
            details={scanned}
            here={scanned ? compareWithHere(scanned, data.stock, unit) : { message: '', warn: true }}
            onAdd={async () => {
              if (!scanned) return
              if (!sample && !signedIn) return setAskedIn(true)
              try {
                await store.addStock(scanned)
                tell(`${scanned.displayId} added in ${scanned.bin}.${store.kind === 'personal' ? ' Saved in this browser.' : ''}`)
              } catch (error) {
                tell(error instanceof StoreProblem ? error.message : 'That piece could not be added.', { problem: true })
              }
            }}
            onFound={(stock) => (signedIn ? void putBack(stock) : setAskedIn(true))}
          />
        )}
        {!gated && view === 'inventory' && !loading && (
          <Inventory
            key={sample ? 'sample' : 'own'}
            stock={data.stock}
            savedNote={savedNote}
            summary={<InventorySummary stock={data.stock} history={data.history} sample={sample !== null} />}
            onAdd={() => !broken && setDialog({ kind: 'edit' })}
            onEdit={(stock) => setDialog({ kind: 'edit', stock })}
            onDelete={(stock) => setDialog({ kind: 'delete', stock })}
            onFound={(stock) => void putBack(stock)}
            onSample={sample ? undefined : openSample}
            movePanel={
              !sample &&
              !broken && (
                <>
                {data.stock.length > 0 && <LabelsPanel stock={data.stock.filter(isOnRack)} />}
                <ShareList
                  list={data}
                  onCombine={(theirs, reviewed) => store.combine(theirs, reviewed)}
                  onAddMany={(pieces) => store.addMany(pieces)}
                  onDone={(text, problem) => {
                    tell(text, { problem })
                    window.scrollTo({ top: 0 })
                  }}
                />
                </>
              )
            }
          />
        )}
        {!gated && view === 'history' && !loading && (
          <ReuseHistory
            history={data.history}
            stock={data.stock}
            sample={sample !== null}
            onUndo={undo}
            onLeftover={addLeftover}
          />
        )}
      </main>

      <footer className={`foot${front ? ' on-blueprint' : ''}${gated || (sample && view === 'inventory') ? ' foot-empty' : ''}`}>
        <p>{!gated && view !== 'inventory' && savedNote}</p>
        {!sample && !gated && (view !== 'find' || ownFinder.submitted) && (
          <button type="button" className="button small" onClick={openSample}>
            Try sample project
          </button>
        )}
      </footer>

      {dialog?.kind === 'edit' && (
        <StockEditor
          stock={dialog.stock}
          leftoverOf={dialog.leftoverOf}
          takenIds={[...data.stock.map((s) => s.displayId), ...data.history.map((h) => h.stock.displayId)]}
          locations={[...new Set(data.stock.map((s) => s.bin))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))}
          note={sample ? 'Sample data. This piece disappears when you reset or leave the sample.' : undefined}
          onClose={() => setDialog(null)}
          onSave={async (input, another) => {
            if (dialog.stock) await store.updateStock(dialog.stock.id, dialog.stock.revision, input)
            else await store.addStock(input, dialog.leftoverOf?.id)
            if (!another) setDialog(null)
            tell(
              `${input.displayId} ${dialog.stock ? 'updated' : 'added'} in ${input.bin}.${dialog.stock && isMissing(dialog.stock) ? (input.bin === dialog.stock.bin ? ' It is still marked as not found.' : ' It counts as on the rack again.') : ''}${store.kind === 'personal' ? ' Saved in this browser.' : ''}`,
            )
          }}
        />
      )}
      {dialog?.kind === 'profile' && profile.status === 'in' && (
        <ProfileDialog
          profile={profile}
          onClose={() => setDialog(null)}
          onSave={(input, pin) => {
            profiles.update(input, pin)
            refreshProfile()
            tell('Profile saved.')
          }}
          onSignOut={() => {
            profiles.signOut()
            refreshProfile()
            focusSoon('login-title', 'view-title')
          }}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog
          stock={dialog.stock}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await store.removeStock(dialog.stock.id, dialog.stock.revision)
            setDialog(null)
            tell(`${dialog.stock.displayId} deleted.`)
          }}
        />
      )}
      {dialog?.kind === 'undo' && (
        <UndoDialog
          reuse={dialog.reuse}
          piece={pieceOf(dialog.reuse)}
          leftovers={leftoversOf(dialog.reuse)}
          onClose={() => setDialog(null)}
          onConfirm={() => undoNow(dialog.reuse)}
        />
      )}
      {dialog?.kind === 'use' && (
        <UseDialog
          match={dialog.match}
          request={dialog.request}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const reuse = await store.confirmReuse(dialog.match.stock, dialog.request)
            setDialog(null)
            tell(`${reuse.stock.displayId} marked as used and recorded in History.`, { undo: reuse })
          }}
        />
      )}
    </UnitContext>
  )
}

/** Takes focus when it appears, so keyboard and screen reader users land on the outcome. */
function NoticeBar({ notice, onUndo, onLeftover }: {
  notice: Notice
  onUndo: (reuse: Reuse) => void
  onLeftover: (reuse: Reuse) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => focusInView(ref.current), [])
  return (
    <div ref={ref} tabIndex={-1} className={`notice notice-bar ${notice.problem ? 'notice-warning' : 'notice-ok'}`} data-testid="notice">
      {notice.problem ? <TriangleAlert className="notice-icon" size={22} aria-hidden="true" /> : <CircleCheck className="notice-icon" size={22} aria-hidden="true" />}
      <p>{notice.text}</p>
      {notice.undo && (
        <div className="button-row">
          <button type="button" className="button small" onClick={() => notice.undo && onUndo(notice.undo)}>
            Undo
          </button>
          <button type="button" className="button small" onClick={() => notice.undo && onLeftover(notice.undo)}>
            Add what is left
          </button>
        </div>
      )}
    </div>
  )
}
