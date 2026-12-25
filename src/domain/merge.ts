import type { Reuse, Stock } from './types'

/**
 * Combining two people's lists without a server.
 *
 * Each rule gives the same answer whichever list is opened first, so after
 * both people combine, both have the same list:
 *  1. Details (size, location, photo) come from whoever changed them last.
 *  2. A piece is used if anyone used it. A later edit by someone who did not
 *     know cannot bring it back. Only undoing that use can.
 *  3. If two people used the same piece, the earlier use is kept.
 *  4. Deleted pieces and undone uses leave a small marker behind, so an old
 *     copy of the list cannot bring them back.
 */

/** A marker for something deleted or undone. The ID is never reused. */
export interface Removed {
  id: string
  at: number
}

export interface TeamState {
  stock: Stock[]
  history: Reuse[]
  removed: Removed[]
}

export interface MergeReport {
  added: string[]
  updated: string[]
  nowUsed: string[]
  nowAvailable: string[]
  removed: string[]
  /** Different pieces with the same written ID. Someone has to rename one. */
  sameId: string[]
  /** Used on both lists. The earlier use was kept. */
  usedTwice: string[]
  /** Leftovers dropped because the cut they came from is gone. */
  lostCut: string[]
}

const key = (displayId: string): string => displayId.trim().toLowerCase()

/**
 * Everything a person can change, as text. Also breaks an exact tie the same
 * way on both sides. Only whether there is a photo counts, because a photo is
 * compressed again on its way through a file and never matches byte for byte.
 */
const details = (s: Stock): string =>
  JSON.stringify([s.displayId, s.materialKey, s.thicknessUm, s.widthUm, s.heightUm, s.bin, s.sizeFrom ?? '', s.photo !== undefined])

const newer = (a: Stock, b: Stock): Stock => {
  if (a.changedAt !== b.changedAt) return a.changedAt > b.changedAt ? a : b
  return details(a) >= details(b) ? a : b
}

const earlier = (a: Reuse, b: Reuse): Reuse => (a.at < b.at || (a.at === b.at && a.id < b.id) ? a : b)

export function mergeTeam(mine: TeamState, theirs: TeamState): { state: TeamState; report: MergeReport } {
  const report: MergeReport = {
    added: [], updated: [], nowUsed: [], nowAvailable: [], removed: [], sameId: [], usedTwice: [], lostCut: [],
  }
  const removed = new Map<string, number>()
  const markRemoved = (id: string, at: number) => removed.set(id, Math.max(at, removed.get(id) ?? 0))
  for (const r of [...mine.removed, ...theirs.removed]) markRemoved(r.id, r.at)

  // Uses: everything from both sides that nobody has undone, one per piece.
  const useOf = new Map<string, Reuse>()
  for (const reuse of [...mine.history, ...theirs.history]) {
    if (removed.has(reuse.id)) continue
    const other = useOf.get(reuse.stockId)
    if (!other || other.id === reuse.id) {
      useOf.set(reuse.stockId, reuse)
      continue
    }
    const kept = earlier(reuse, other)
    const dropped = kept === reuse ? other : reuse
    useOf.set(reuse.stockId, kept)
    markRemoved(dropped.id, dropped.at)
    report.usedTwice.push(kept.stock.displayId)
  }

  const myStock = new Map(mine.stock.map((s) => [s.id, s]))
  const all = new Map(myStock)
  for (const s of theirs.stock) {
    const own = all.get(s.id)
    all.set(s.id, own ? newer(own, s) : s)
  }

  const survives = (s: Stock): boolean => useOf.has(s.id) || s.changedAt > (removed.get(s.id) ?? -1)
  const keepers: Stock[] = []
  for (const s of all.values()) {
    const cutGone = s.cutFrom !== undefined && removed.has(s.cutFrom)
    if (cutGone && !useOf.has(s.id)) {
      if (myStock.has(s.id) || survives(s)) report.lostCut.push(s.displayId)
      markRemoved(s.id, s.changedAt)
      continue
    }
    if (!survives(s)) {
      if (myStock.has(s.id)) report.removed.push(s.displayId)
      continue
    }
    keepers.push(cutGone ? { ...s, cutFrom: undefined } : s)
  }

  // Written IDs must stay unique on this device. Never rename for someone:
  // the old ID is already written on the metal.
  const taken = new Map<string, string>()
  for (const s of keepers) if (myStock.has(s.id)) taken.set(key(myStock.get(s.id)!.displayId), s.id)
  const stock: Stock[] = []
  for (const s of keepers) {
    const own = myStock.get(s.id)
    const holder = taken.get(key(s.displayId))
    if (holder !== undefined && holder !== s.id) {
      report.sameId.push(s.displayId)
      if (!own) {
        useOf.delete(s.id)
        continue
      }
    }
    const chosen = holder !== undefined && holder !== s.id && own ? own : s
    taken.set(key(chosen.displayId), chosen.id)
    const status = useOf.has(s.id) ? 'used' : 'available'
    if (!own) {
      report.added.push(chosen.displayId)
      stock.push({ ...chosen, status, revision: 1 })
      continue
    }
    const edited = details(own) !== details(chosen) || own.cutFrom !== chosen.cutFrom || own.changedAt !== chosen.changedAt
    if (details(own) !== details(chosen)) report.updated.push(chosen.displayId)
    if (own.status !== status) (status === 'used' ? report.nowUsed : report.nowAvailable).push(chosen.displayId)
    // Revisions only protect open screens on this device, so they are not shared.
    const changed = edited || own.status !== status
    stock.push({ ...chosen, status, revision: changed ? own.revision + 1 : own.revision })
  }

  const present = new Set(stock.map((s) => s.id))
  return {
    state: {
      stock,
      history: [...useOf.values()].filter((r) => present.has(r.stockId)),
      removed: [...removed].map(([id, at]) => ({ id, at })),
    },
    report,
  }
}

const list = (ids: string[]): string =>
  ids.slice(0, 5).join(', ') + (ids.length > 5 ? ` and ${ids.length - 5} more` : '')

/** What changed here, then anything a person has to sort out. */
export function describeMerge(r: MergeReport): { text: string; needsAttention: boolean } {
  const done = [
    r.added.length && `${r.added.length} added`,
    r.updated.length && `${r.updated.length} updated`,
    r.nowUsed.length && `${r.nowUsed.length} now used`,
    r.nowAvailable.length && `${r.nowAvailable.length} available again`,
    r.removed.length && `${r.removed.length} removed`,
  ].filter(Boolean)
  const attention = [
    r.usedTwice.length && `Used on both lists, so the earlier use was kept. Check who has it: ${list(r.usedTwice)}.`,
    r.sameId.length && `Two different pieces share an ID, so the other one was left out. Rename one, then combine again: ${list(r.sameId)}.`,
    r.lostCut.length && `The cut was undone, so its leftover was removed. Check the rack: ${list(r.lostCut)}.`,
  ].filter(Boolean)
  return {
    text: [done.length ? `Lists combined: ${done.join(', ')}.` : 'Lists combined. Nothing new for this device.', ...attention].join(' '),
    needsAttention: attention.length > 0,
  }
}
