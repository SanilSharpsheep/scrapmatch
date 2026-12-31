import { isMissing, lastSeen, lookFor } from './look'
import type { Reuse, Stock } from './types'

/**
 * Combining two people's lists without a server.
 *
 * Each rule gives the same answer whichever list is opened first, so after
 * both people combine, both have the same list:
 *  1. Details (size, location, photo) come from whoever changed them last.
 *  2. A piece is used if anyone used it. A later edit by someone who did not
 *     know cannot bring it back. Only undoing that use can.
 *  3. If two people used the same piece, the earlier use counts and the later one
 *     is kept inside it. Undoing the earlier one brings the later one forward.
 *  4. Deleted pieces and undone uses leave a small marker behind, so an old
 *     copy of the list cannot bring them back.
 *  5. The newest look at the shelf it is kept on wins, apart from the details. Rule 2 comes first.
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
  /** Someone looked and it was not there. */
  nowMissing: string[]
  /** Was not found before, and is on the rack again. */
  nowFound: string[]
  removed: string[]
  /** Different pieces with the same written ID. Someone has to rename one. */
  sameId: string[]
  /** Used on both lists. The earlier use was kept. */
  usedTwice: string[]
  /** Leftovers dropped because the cut they came from is gone. */
  lostCut: string[]
  /** Pieces that are whole again although a leftover of them was already used. */
  leftoverUsed: string[]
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

const byTime = (a: Reuse, b: Reuse): number => a.at - b.at || (a.id < b.id ? -1 : 1)

export function mergeTeam(mine: TeamState, theirs: TeamState): { state: TeamState; report: MergeReport } {
  const report: MergeReport = {
    added: [], updated: [], nowUsed: [], nowAvailable: [], nowMissing: [], nowFound: [], removed: [], sameId: [], usedTwice: [], lostCut: [], leftoverUsed: [],
  }
  const removed = new Map<string, number>()
  const markRemoved = (id: string, at: number) => removed.set(id, Math.max(at, removed.get(id) ?? 0))
  for (const r of [...mine.removed, ...theirs.removed]) markRemoved(r.id, r.at)

  // Uses: everything from both sides that nobody has undone. The earliest one on each piece counts.
  const usesOf = new Map<string, Map<string, Reuse>>()
  const parentOf = new Map<string, string>()
  for (const reuse of [...mine.history, ...theirs.history].flatMap((r) => [r, ...(r.also ?? [])])) {
    const { also: _, ...use } = reuse
    parentOf.set(use.id, use.stockId)
    if (removed.has(use.id)) continue
    const uses = usesOf.get(use.stockId) ?? new Map<string, Reuse>()
    usesOf.set(use.stockId, uses.set(use.id, use))
  }
  const alreadyKnown = new Set(mine.history.flatMap((r) => (r.also ?? []).map((u) => u.id)))
  const useOf = new Map<string, Reuse>()
  const twice: Reuse[] = []
  for (const [stockId, uses] of usesOf) {
    const [first, ...also] = [...uses.values()].sort(byTime)
    useOf.set(stockId, also.length ? { ...first, also } : first)
    if (also.some((use) => !alreadyKnown.has(use.id))) twice.push(first)
  }

  const myStock = new Map(mine.stock.map((s) => [s.id, s]))
  const all = new Map(myStock)
  for (const s of theirs.stock) {
    const own = all.get(s.id)
    if (!own) all.set(s.id, s)
    else {
      const restoredAt = Math.max(own.restoredAt ?? 0, s.restoredAt ?? 0)
      const kept = { ...newer(own, s), ...(restoredAt ? { restoredAt } : {}) }
      all.set(s.id, { ...kept, look: lookFor(kept, own.look, s.look) })
    }
  }

  const survives = (s: Stock): boolean => useOf.has(s.id) || lastSeen(s) > (removed.get(s.id) ?? -1)
  const keepers: Stock[] = []
  for (const s of all.values()) {
    // What was left of a later cut stays, because that cut comes forward if the earlier one is undone.
    const cutGone = s.cutFrom !== undefined && removed.has(s.cutFrom)
    if (cutGone && !useOf.has(s.id)) {
      if (myStock.has(s.id) || survives(s)) report.lostCut.push(s.displayId)
      markRemoved(s.id, lastSeen(s))
      continue
    }
    if (!survives(s)) {
      if (myStock.has(s.id)) report.removed.push(s.displayId)
      continue
    }
    // Someone used this leftover, so it cannot go. But the piece it came from says it is whole again.
    const parent = cutGone ? parentOf.get(s.cutFrom!) : undefined
    if (parent && !useOf.has(parent)) report.leftoverUsed.push(s.displayId)
    keepers.push(cutGone ? { ...s, cutFrom: undefined } : s)
  }

  // Written IDs must stay unique on this device. Never rename for someone:
  // the old ID is already written on the metal.
  // Look at the final IDs, so a rename or a swap that leaves every ID unique goes through.
  const final = new Map(keepers.map((s) => [s.id, s]))
  for (let clash = true; clash; ) {
    clash = false
    const holders = new Map<string, Stock[]>()
    for (const s of final.values()) holders.set(key(s.displayId), [...(holders.get(key(s.displayId)) ?? []), s])
    for (const group of holders.values()) {
      if (group.length < 2) continue
      clash = true
      // A piece here that was given this ID on the other list keeps its own details. That can clash in turn, so look again.
      const renamed = group.filter((s) => myStock.has(s.id) && key(myStock.get(s.id)!.displayId) !== key(s.displayId))
      const stays = group.find((s) => myStock.has(s.id)) ?? group[0]
      for (const s of renamed.length ? renamed : group.filter((s) => s !== stays)) {
        report.sameId.push(s.displayId)
        if (renamed.length) final.set(s.id, { ...myStock.get(s.id)!, cutFrom: s.cutFrom })
        else {
          final.delete(s.id)
          useOf.delete(s.id)
        }
      }
    }
  }
  // Not for a piece that was left out above. Someone here may have a different piece with that ID.
  report.usedTwice = twice.filter((r) => final.has(r.stockId)).map((r) => r.stock.displayId)
  const stock: Stock[] = []
  for (const chosen of final.values()) {
    const own = myStock.get(chosen.id)
    const status = useOf.has(chosen.id) ? 'used' : 'available'
    if (!own) {
      report.added.push(chosen.displayId)
      if (isMissing({ ...chosen, status })) report.nowMissing.push(chosen.displayId)
      stock.push({ ...chosen, status, revision: 1 })
      continue
    }
    const edited =
      details(own) !== details(chosen) || own.cutFrom !== chosen.cutFrom || own.changedAt !== chosen.changedAt || own.restoredAt !== chosen.restoredAt ||
      JSON.stringify(own.look) !== JSON.stringify(chosen.look)
    // A photo cannot be compared, so a newer record with one counts as an update.
    const photoMayDiffer = own.changedAt !== chosen.changedAt && (own.photo ?? chosen.photo) !== undefined
    if (details(own) !== details(chosen) || photoMayDiffer) report.updated.push(chosen.displayId)
    const missing = isMissing({ ...chosen, status })
    if (missing && !isMissing(own)) report.nowMissing.push(chosen.displayId)
    else if (own.status !== status) (status === 'used' ? report.nowUsed : report.nowAvailable).push(chosen.displayId)
    else if (isMissing(own) && !missing) report.nowFound.push(chosen.displayId)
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
    r.nowMissing.length && `${r.nowMissing.length} not found`,
    r.nowFound.length && `${r.nowFound.length} back on the rack`,
    r.removed.length && `${r.removed.length} removed`,
  ].filter(Boolean)
  const attention = [
    r.usedTwice.length && `Used on both lists, so the earlier use was kept. Check who has it: ${list(r.usedTwice)}.`,
    r.sameId.length && `Two different pieces share an ID, so the other one was left out. Rename one, then combine again: ${list(r.sameId)}.`,
    r.lostCut.length && `The cut was undone, so its leftover was removed. Check the rack: ${list(r.lostCut)}.`,
    r.leftoverUsed.length && `A cut was undone, but its leftover was already used, so the piece it came from may not be whole. Check the rack: ${list(r.leftoverUsed)}.`,
  ].filter(Boolean)
  return {
    text: [done.length ? `Lists combined: ${done.join(', ')}.` : 'Lists combined. Nothing new for this device.', ...attention].join(' '),
    needsAttention: attention.length > 0,
  }
}
