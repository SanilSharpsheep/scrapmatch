import Dexie, { liveQuery, type EntityTable } from 'dexie'
import type { MergeReport, Removed, TeamState } from '../domain/merge'
import type { RequestDraft } from '../domain/request'
import type { PartRequest, Reuse, Stock, StockInput } from '../domain/types'
import { afterLook } from '../domain/look'
import { newId } from '../lib/id'
import {
  checkLeftover,
  duplicateId,
  findCut,
  planCombine,
  planLook,
  planReuse,
  planUndo,
  requireEditable,
  sameDisplayId,
  StoreProblem,
} from './rules'

/** Stock, history (newest first), and markers for what was deleted. */
export type StoreData = TeamState

export type StoreState =
  | { status: 'loading' }
  | { status: 'ready'; data: StoreData }
  | { status: 'failed'; message: string }

/** What the screens need from a store. They never know which kind they have. */
export interface Store {
  readonly kind: 'personal' | 'sample' | 'temporary'
  getState(): StoreState
  subscribe(listener: () => void): () => void
  /** Pass a reuse ID when the new piece is what was left after that cut. */
  addStock(input: StockInput, cutFrom?: string): Promise<Stock>
  /** Add a group at once. Pieces whose ID is taken are skipped, never replaced. */
  addMany(inputs: StockInput[]): Promise<{ added: Stock[]; skipped: string[] }>
  updateStock(id: string, revision: number, input: StockInput): Promise<void>
  removeStock(id: string, revision: number): Promise<void>
  /** Say whether a piece was in its place. */
  noteLook(stock: Pick<Stock, 'id' | 'displayId' | 'revision'>, found: boolean): Promise<void>
  confirmReuse(stock: Pick<Stock, 'id' | 'displayId' | 'revision'>, request: PartRequest): Promise<Reuse>
  undoReuse(reuseId: string): Promise<Reuse>
  /** Combine with a teammate's list. All of it happens, or none of it. */
  combine(theirs: TeamState, reviewed?: TeamState): Promise<MergeReport>
}

const newStock = (input: StockInput, cutFrom?: string): Stock => ({
  ...input,
  ...(cutFrom ? { cutFrom } : {}),
  id: newId(),
  status: 'available',
  createdAt: Date.now(),
  changedAt: Date.now(),
  revision: 1,
})

/** A saved edit. Optional fields that were cleared have to disappear, not linger. */
function edited(current: Stock, input: StockInput): Stock {
  const now = afterLook(current)
  // Whoever moves a piece had it in their hands.
  const next: Stock = { ...current, ...input, changedAt: now, ...(input.bin === current.bin ? {} : { restoredAt: now }), revision: current.revision + 1 }
  if (!input.photo) delete next.photo
  if (!input.sizeFrom) delete next.sizeFrom
  return next
}

const sameBytes = (a: ArrayBuffer, b: ArrayBuffer): boolean => {
  if (a.byteLength !== b.byteLength) return false
  const [x, y] = [new Uint8Array(a), new Uint8Array(b)]
  return x.every((byte, i) => byte === y[i])
}

const marker = (id: string): Removed => ({ id, at: Date.now() })

/** Split a group into new pieces and ones whose ID is already taken. */
function planMany(existing: Stock[], inputs: StockInput[]): { added: Stock[]; skipped: string[] } {
  const taken = new Set(existing.map((s) => s.displayId.trim().toLowerCase()))
  const added: Stock[] = []
  const skipped: string[] = []
  for (const input of inputs) {
    const key = input.displayId.trim().toLowerCase()
    if (taken.has(key)) skipped.push(input.displayId)
    else added.push(newStock(input))
    taken.add(key)
  }
  return { added, skipped }
}

abstract class ObservableStore {
  #listeners = new Set<() => void>()
  #state: StoreState = { status: 'loading' }

  getState = (): StoreState => this.#state
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  protected setState(state: StoreState): void {
    this.#state = state
    for (const listener of this.#listeners) listener()
  }
}

/**
 * Sample data and temporary sessions. Lives in memory only and holds no
 * reference to the database, so resetting it cannot touch personal records.
 */
export class MemoryStore extends ObservableStore implements Store {
  readonly kind: 'sample' | 'temporary'
  #stock: Stock[]
  #history: Reuse[] = []
  #removed: Removed[] = []

  constructor(kind: 'sample' | 'temporary', stock: Stock[] = []) {
    super()
    this.kind = kind
    this.#stock = stock
    this.#publish()
  }

  #publish(): void {
    this.setState({ status: 'ready', data: { stock: [...this.#stock], history: [...this.#history], removed: [...this.#removed] } })
  }
  #find = (id: string) => this.#stock.find((s) => s.id === id)
  #leftoversOf = (reuseId: string) => this.#stock.filter((s) => s.cutFrom === reuseId)
  #replace(next: Stock): void {
    this.#stock = this.#stock.map((s) => (s.id === next.id ? next : s))
  }
  #requireFreeId(displayId: string, exceptId?: string): void {
    if (this.#stock.some((s) => s.id !== exceptId && sameDisplayId(s.displayId, displayId))) {
      throw duplicateId(displayId)
    }
  }

  async addStock(input: StockInput, cutFrom?: string): Promise<Stock> {
    this.#requireFreeId(input.displayId)
    if (cutFrom) checkLeftover(this.#history.find((r) => r.id === cutFrom), input, this.#leftoversOf(cutFrom))
    const stock = newStock(input, cutFrom)
    this.#stock = [...this.#stock, stock]
    this.#publish()
    return stock
  }
  async addMany(inputs: StockInput[]): Promise<{ added: Stock[]; skipped: string[] }> {
    const plan = planMany(this.#stock, inputs)
    this.#stock = [...this.#stock, ...plan.added]
    this.#publish()
    return plan
  }
  async updateStock(id: string, revision: number, input: StockInput): Promise<void> {
    const current = requireEditable(this.#find(id), revision)
    this.#requireFreeId(input.displayId, id)
    if (current.cutFrom) {
      const { cutFrom } = current
      checkLeftover(findCut(this.#history, cutFrom), input, this.#leftoversOf(cutFrom).filter((s) => s.id !== id))
    }
    this.#replace(edited(current, input))
    this.#publish()
  }
  async removeStock(id: string, revision: number): Promise<void> {
    requireEditable(this.#find(id), revision)
    this.#stock = this.#stock.filter((s) => s.id !== id)
    this.#removed.push(marker(id))
    this.#publish()
  }
  async noteLook(stock: Pick<Stock, 'id' | 'displayId' | 'revision'>, found: boolean): Promise<void> {
    this.#replace(planLook(this.#find(stock.id), stock, found))
    this.#publish()
  }
  async confirmReuse(stock: Pick<Stock, 'id' | 'displayId' | 'revision'>, request: PartRequest): Promise<Reuse> {
    const plan = planReuse(this.#find(stock.id), stock, request)
    this.#replace(plan.stock)
    this.#history = [plan.reuse, ...this.#history]
    this.#publish()
    return plan.reuse
  }
  async undoReuse(reuseId: string): Promise<Reuse> {
    const reuse = this.#history.find((r) => r.id === reuseId)
    const plan = planUndo(reuse, reuse && this.#find(reuse.stockId), this.#leftoversOf(reuseId))
    this.#replace(plan.restored)
    this.#stock = this.#stock.filter((s) => !plan.removeIds.includes(s.id))
    this.#history = this.#history.flatMap((r) => (r.id !== reuseId ? [r] : plan.next ? [plan.next] : [])).sort((a, b) => b.at - a.at)
    this.#removed.push(...[reuseId, ...plan.removeIds].map(marker))
    this.#publish()
    return reuse!
  }
  async combine(theirs: TeamState, reviewed?: TeamState): Promise<MergeReport> {
    const { state, report } = planCombine({ stock: this.#stock, history: this.#history, removed: this.#removed }, theirs, reviewed)
    this.#stock = state.stock
    this.#history = state.history.sort((a, b) => b.at - a.at)
    this.#removed = state.removed
    this.#publish()
    return report
  }
}

interface SavedDraft {
  key: 'request-draft'
  /** Version 1.3.0 saved none, and its prices were per square meter even in inches. */
  price?: 'follows-unit'
  draft: RequestDraft
}

/** How a photo is kept on disk. Safari's private windows refuse a Blob, but they do keep plain bytes. */
interface SavedPhoto {
  type: string
  bytes: ArrayBuffer
}
/** Pictures already turned into bytes. Reading them takes a moment, which a database transaction does not wait for. */
const photoBytes = new WeakMap<Blob, SavedPhoto>()

async function readPhotos(stock: { photo?: Blob }[]): Promise<void> {
  for (const { photo } of stock) {
    if (photo && !photoBytes.has(photo)) photoBytes.set(photo, { type: photo.type, bytes: await photo.arrayBuffer() })
  }
}
/** What goes on disk. A photo saved as a Blob by an older version stays one. */
const toDisk = (stock: Stock): Stock => {
  const saved = stock.photo && photoBytes.get(stock.photo)
  return saved ? { ...stock, photo: saved as unknown as Blob } : stock
}

type Database = Dexie & {
  stock: EntityTable<Stock, 'id'>
  history: EntityTable<Reuse, 'id'>
  settings: EntityTable<SavedDraft, 'key'>
  removed: EntityTable<Removed, 'id'>
}

export const DATABASE_NAME = 'scrapmatch'

/**
 * Browsers may clear saved data when space runs low or a site goes unused.
 * Once there is something worth keeping, ask the browser not to. It may say
 * no, which changes nothing, so the answer is not shown.
 */
function askToKeepData(): void {
  void navigator.storage?.persist?.().catch(() => undefined)
}

const storageFailure = (error: unknown, photo?: Blob): StoreProblem => {
  const name = error instanceof Error ? error.name : ''
  const inner = (error as { inner?: { name?: string } } | null)?.inner?.name
  return new StoreProblem(
    'storage',
    name === 'QuotaExceededError' || inner === 'QuotaExceededError'
      ? 'This browser is out of storage space, so nothing was saved. Remove some photos and try again.'
      : photo
        ? // Some private windows cannot keep pictures at all.
          'This browser could not save the piece with its photo. Remove the photo and save again, or try outside private browsing.'
        : 'This browser could not save the change. Your entries are still here, so you can try again.',
  )
}

/** Personal inventory in IndexedDB, the database built into every browser. */
export class PersonalStore extends ObservableStore implements Store {
  readonly kind = 'personal'
  #db: Database
  #subscription?: { unsubscribe(): void }
  /** Counts open attempts, so a slow old one cannot overwrite a newer one. */
  #attempt = 0
  /** One picture per piece, so the list does not load every photo again after each change. */
  #photos = new Map<string, Blob>()

  constructor() {
    super()
    this.#db = new Dexie(DATABASE_NAME) as Database
    this.#db.version(1).stores({
      stock: 'id, status, materialKey',
      history: 'id, at, stockId',
      settings: 'key',
    })
    // Version 2 added combining lists. Older pieces get a change time so they can take part.
    this.#db
      .version(2)
      .stores({ removed: 'id' })
      .upgrade((tx) =>
        tx.table<Stock>('stock').toCollection().modify((s) => {
          s.changedAt ??= s.createdAt
        }),
      )
    this.#db.stock.hook('reading', (stock) => this.#fromDisk(stock))
  }

  #fromDisk(stock: Stock): Stock {
    const saved = stock?.photo as Blob | SavedPhoto | undefined
    if (!saved || saved instanceof Blob) return stock
    const known = this.#photos.get(stock.id)
    const old = known && photoBytes.get(known)?.bytes
    if (known && old && sameBytes(old, saved.bytes)) return { ...stock, photo: known }
    const photo = new Blob([saved.bytes], { type: saved.type })
    photoBytes.set(photo, saved)
    this.#photos.set(stock.id, photo)
    return { ...stock, photo }
  }

  /**
   * Open the database, then watch it. Opening is its own step because
   * liveQuery stays silent when a database cannot be opened at all.
   */
  open(): void {
    this.close()
    const attempt = ++this.#attempt
    this.setState({ status: 'loading' })
    this.#db.open().then(
      () => attempt === this.#attempt && this.#watch(),
      () => attempt === this.#attempt && this.#fail(),
    )
  }
  close(): void {
    this.#attempt += 1
    this.#subscription?.unsubscribe()
    this.#subscription = undefined
  }
  /** liveQuery runs again after every change, including changes from other tabs. */
  #watch(): void {
    this.#subscription = liveQuery(() =>
      this.#db.transaction('r', this.#db.stock, this.#db.history, this.#db.removed, () => this.#readList()),
    ).subscribe({
      next: (data) => this.setState({ status: 'ready', data }),
      error: () => this.#fail(),
    })
  }
  // Read one consistent inventory snapshot, including concurrent edits from other tabs.
  async #readList(): Promise<TeamState> {
    return {
      stock: await this.#db.stock.toArray(),
      history: await this.#db.history.orderBy('at').reverse().toArray(),
      removed: await this.#db.removed.toArray(),
    }
  }
  #fail(): void {
    this.setState({
      status: 'failed',
      message: 'This browser is blocking saved data, so your inventory could not be opened.',
    })
  }

  /**
   * Run a group of changes as one transaction: either all of them happen or
   * none do. Known problems pass through; anything else is a storage failure.
   */
  async #write<T>(work: () => Promise<T>, photo?: Blob): Promise<T> {
    try {
      return await this.#db.transaction('rw', this.#db.stock, this.#db.history, this.#db.removed, work)
    } catch (error) {
      if (error instanceof StoreProblem) throw error
      throw storageFailure(error, photo)
    }
  }
  #leftoversOf(reuseId: string): Promise<Stock[]> {
    return this.#db.stock.filter((s) => s.cutFrom === reuseId).toArray()
  }
  async #requireFreeId(displayId: string, exceptId?: string): Promise<void> {
    const clash = await this.#db.stock
      .filter((s) => s.id !== exceptId && sameDisplayId(s.displayId, displayId))
      .first()
    if (clash) throw duplicateId(displayId)
  }

  async addStock(input: StockInput, cutFrom?: string): Promise<Stock> {
    await readPhotos([input])
    return this.#write(async () => {
      await this.#requireFreeId(input.displayId)
      if (cutFrom) checkLeftover(await this.#db.history.get(cutFrom), input, await this.#leftoversOf(cutFrom))
      const stock = newStock(input, cutFrom)
      await this.#db.stock.add(toDisk(stock))
      return stock
    }, input.photo).then((stock) => {
      askToKeepData()
      return stock
    })
  }
  async addMany(inputs: StockInput[]): Promise<{ added: Stock[]; skipped: string[] }> {
    await readPhotos(inputs)
    return this.#write(async () => {
      const plan = planMany(await this.#db.stock.toArray(), inputs)
      await this.#db.stock.bulkAdd(plan.added.map(toDisk))
      return plan
    })
  }
  async updateStock(id: string, revision: number, input: StockInput): Promise<void> {
    await readPhotos([input])
    return this.#write(async () => {
      const current = requireEditable(await this.#db.stock.get(id), revision)
      await this.#requireFreeId(input.displayId, id)
      if (current.cutFrom) {
        const siblings = (await this.#leftoversOf(current.cutFrom)).filter((s) => s.id !== id)
        checkLeftover(findCut(await this.#db.history.toArray(), current.cutFrom), input, siblings)
      }
      await this.#db.stock.put(toDisk(edited(current, input)))
    }, input.photo)
  }
  removeStock(id: string, revision: number): Promise<void> {
    return this.#write(async () => {
      requireEditable(await this.#db.stock.get(id), revision)
      await this.#db.stock.delete(id)
      await this.#db.removed.put(marker(id))
    })
  }
  noteLook(stock: Pick<Stock, 'id' | 'displayId' | 'revision'>, found: boolean): Promise<void> {
    return this.#write(async () => {
      await this.#db.stock.put(toDisk(planLook(await this.#db.stock.get(stock.id), stock, found)))
    })
  }
  confirmReuse(stock: Pick<Stock, 'id' | 'displayId' | 'revision'>, request: PartRequest): Promise<Reuse> {
    return this.#write(async () => {
      const plan = planReuse(await this.#db.stock.get(stock.id), stock, request)
      await this.#db.stock.put(toDisk(plan.stock))
      await this.#db.history.add(plan.reuse)
      return plan.reuse
    })
  }
  undoReuse(reuseId: string): Promise<Reuse> {
    return this.#write(async () => {
      const reuse = await this.#db.history.get(reuseId)
      const plan = planUndo(
        reuse,
        reuse && (await this.#db.stock.get(reuse.stockId)),
        await this.#leftoversOf(reuseId),
      )
      await this.#db.stock.put(toDisk(plan.restored))
      await this.#db.stock.bulkDelete(plan.removeIds)
      await this.#db.history.delete(reuseId)
      if (plan.next) await this.#db.history.put(plan.next)
      await this.#db.removed.bulkPut([reuseId, ...plan.removeIds].map(marker))
      return reuse!
    })
  }
  async combine(theirs: TeamState, reviewed?: TeamState): Promise<MergeReport> {
    await readPhotos(theirs.stock)
    return this.#write(async () => {
      const mine = await this.#readList()
      const { state, report } = planCombine(mine, theirs, reviewed)
      await Promise.all([this.#db.stock.clear(), this.#db.history.clear()])
      await this.#db.stock.bulkAdd(state.stock.map(toDisk))
      await this.#db.history.bulkAdd(state.history)
      await this.#db.removed.bulkPut(state.removed)
      return report
    })
  }

  /** The half-typed form is a convenience, so failures here stay quiet. */
  async loadDraft(): Promise<RequestDraft | undefined> {
    try {
      const saved = await this.#db.settings.get('request-draft')
      if (!saved) return undefined
      // Reading that old price as per square foot would make it ten times too high, so ask for it again.
      return saved.draft.unit === 'in' && !saved.price ? { ...saved.draft, price: '' } : saved.draft
    } catch {
      return undefined
    }
  }
  async saveDraft(draft: RequestDraft): Promise<void> {
    try {
      await this.#db.settings.put({ key: 'request-draft', draft, price: 'follows-unit' })
    } catch {
      /* The inventory warning already covers broken storage. */
    }
  }
}
