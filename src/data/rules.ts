import { afterLook, isMissing, lastSeen } from '../domain/look'
import { mergeTeam, type TeamState } from '../domain/merge'
import { areaOf, checkPiece } from '../domain/match'
import type { PartRequest, Reuse, Stock, StockInput } from '../domain/types'
import { estimateValueCents } from '../domain/value'
import { newId } from '../lib/id'

/**
 * Rules for changing stock, shared by the sample (memory) store and the
 * personal (IndexedDB) store so both modes behave the same way.
 */

export type ProblemCode = 'missing' | 'changed' | 'used' | 'no-fit' | 'leftover' | 'duplicate-id' | 'undone' | 'storage'

/** An expected problem with a message that is safe to show. */
export class StoreProblem extends Error {
  readonly code: ProblemCode
  constructor(code: ProblemCode, message: string) {
    super(message)
    this.name = 'StoreProblem'
    this.code = code
  }
}

/** Re-check the piece at the last moment, then describe both halves of the change. */
export function planReuse(
  current: Stock | undefined,
  expected: { displayId: string; revision: number },
  request: PartRequest,
): { stock: Stock; reuse: Reuse } {
  const name = expected.displayId
  if (!current) throw new StoreProblem('missing', `${name} was removed. Nothing was recorded.`)
  if (current.status !== 'available') {
    throw new StoreProblem('used', `${name} was already marked as used. Nothing new was recorded.`)
  }
  if (isMissing(current)) {
    throw new StoreProblem('changed', `${name} was just marked as not there. Nothing was recorded. If you have it, press Found it first.`)
  }
  if (current.revision !== expected.revision) {
    throw new StoreProblem('changed', `${name} was edited after this result was worked out. Nothing was recorded. Check the updated matches.`)
  }
  const match = checkPiece(current, request)
  if (match.kind !== 'match') throw new StoreProblem('no-fit', `${name} no longer fits this part. Nothing was recorded.`)

  const { displayId, materialKey, thicknessUm, widthUm, heightUm, bin } = current
  const estimatedValueCents = estimateValueCents(request)
  return {
    stock: { ...current, status: 'used', revision: current.revision + 1 },
    reuse: {
      id: newId(),
      stockId: current.id,
      at: Date.now(),
      stock: { displayId, materialKey, thicknessUm, widthUm, heightUm, bin },
      request: { ...request },
      orientation: match.orientation,
      partAreaUm2: areaOf(request) * request.quantity,
      ...(estimatedValueCents === undefined ? {} : { estimatedValueCents }),
    },
  }
}

/**
 * Put a used piece back. Anything saved as its leftover has to go, because
 * the whole piece and its offcut cannot both be on the rack.
 */
export function planUndo(
  reuse: Reuse | undefined,
  stock: Stock | undefined,
  leftovers: Stock[],
): { restored: Stock; removeIds: string[]; next?: Reuse } {
  if (!reuse) throw new StoreProblem('undone', 'That reuse was already undone.')
  const name = reuse.stock.displayId
  if (!stock) throw new StoreProblem('missing', `${name} no longer exists, so it cannot be restored.`)
  const used = leftovers.find((s) => s.status === 'used')
  if (used) {
    throw new StoreProblem('leftover', `${used.displayId} was cut from ${name} and is already used. Undo ${used.displayId} first.`)
  }
  const removeIds = leftovers.map((s) => s.id)
  // Someone else cut it too, so it stays used and their cut counts now.
  const [later, ...also] = reuse.also ?? []
  if (later) return { restored: { ...stock, revision: stock.revision + 1 }, removeIds, next: also.length ? { ...later, also } : later }
  // The details stay as old as they were, so a teammate's newer size or shelf still wins.
  return { restored: { ...stock, status: 'available', restoredAt: afterLook(stock), revision: stock.revision + 1 }, removeIds }
}

/** Note what someone saw at the shelf. The details keep their age, so a teammate's newer ones still win. */
export function planLook(current: Stock | undefined, expected: { displayId: string; revision: number }, found: boolean): Stock {
  const name = expected.displayId
  if (!current) throw new StoreProblem('missing', `${name} was removed. Nothing was changed.`)
  if (current.status === 'used') throw new StoreProblem('used', `${name} is already marked as used. Nothing was changed.`)
  if (current.revision !== expected.revision) {
    throw new StoreProblem('changed', `${name} was just changed in another tab. Check the new details, then try again.`)
  }
  // Never older than the details, even when those came from a clock running ahead.
  const at = Math.max(afterLook(current), lastSeen(current))
  // Finding it also counts as putting it back, so a later look cannot make an old delete win again.
  return { ...current, look: { at, bin: current.bin, found }, ...(found ? { restoredAt: at } : {}), revision: current.revision + 1 }
}

/** The cut a leftover came from, even while an earlier cut of the same piece counts instead. */
export const findCut = (history: Reuse[], id: string): Reuse | undefined => history.flatMap((r) => [r, ...(r.also ?? [])]).find((r) => r.id === id)

/** A leftover must be smaller than what was there, or something was measured wrong. */
export function checkLeftover(reuse: Reuse | undefined, input: StockInput, siblings: Stock[]): void {
  if (!reuse) throw new StoreProblem('undone', 'That reuse was undone, so there is no leftover to add.')
  const { stock } = reuse
  if (input.materialKey !== stock.materialKey || input.thicknessUm !== stock.thicknessUm) {
    throw new StoreProblem('leftover', `A leftover of ${stock.displayId} has to be the same material and thickness.`)
  }
  const fitsInside =
    (input.widthUm <= stock.widthUm && input.heightUm <= stock.heightUm) ||
    (input.widthUm <= stock.heightUm && input.heightUm <= stock.widthUm)
  const alreadySaved = siblings.reduce((sum, s) => sum + areaOf(s), 0)
  // Inch sizes are rounded up by less than 1 µm a side, so sizes that add up exactly on paper are not refused.
  const rounding = [input, ...siblings].reduce((sum, s) => sum + s.widthUm + s.heightUm, 0)
  if (!fitsInside || areaOf(input) + alreadySaved > areaOf(stock) - reuse.partAreaUm2 + rounding) {
    throw new StoreProblem('leftover', `That is more than ${stock.displayId} can have left after this cut. Check both sizes.`)
  }
}

// Recheck inside the write transaction. A review in another tab can go stale
// even while the user is reading the confirmation dialog.
function reviewKey(list: TeamState): string {
  return JSON.stringify([
    list.stock.map((s) => [s.id, s.revision, s.changedAt]).sort(),
    list.history.map((r) => [r.id, ...(r.also ?? []).map((u) => u.id)].join()).sort(),
    list.removed.map((r) => [r.id, r.at]).sort(),
  ])
}

export function planCombine(mine: TeamState, theirs: TeamState, reviewed?: TeamState) {
  if (reviewed && reviewKey(mine) !== reviewKey(reviewed)) {
    throw new StoreProblem('changed', 'Your inventory changed during review. Choose the file again to see the new changes.')
  }
  const plan = mergeTeam(mine, theirs)
  const cuts = new Map(plan.state.history.flatMap((r) => [r, ...(r.also ?? [])]).map((r) => [r.id, r]))
  const children = new Map<string, Stock[]>()
  for (const piece of plan.state.stock) {
    if (!piece.cutFrom) continue
    const cut = cuts.get(piece.cutFrom)
    if (!cut) {
      const parent = theirs.history.find((r) => r.id === piece.cutFrom)?.stock.displayId
      throw new StoreProblem('leftover', `Cannot link ${piece.displayId} to ${parent ?? 'its cut'}. Check duplicate IDs and combine again. Nothing was changed.`)
    }
    const siblings = children.get(cut.id) ?? []
    checkLeftover(cut, piece, siblings)
    siblings.push(piece)
    children.set(cut.id, siblings)
  }
  return plan
}

/** Used pieces are locked, because editing one would change what history means. */
export function requireEditable(current: Stock | undefined, revision: number): Stock {
  if (!current) throw new StoreProblem('missing', 'That piece was removed in another tab.')
  if (current.status === 'used') {
    throw new StoreProblem('used', `${current.displayId} is marked as used. Undo the reuse in History first.`)
  }
  if (current.revision !== revision) {
    throw new StoreProblem('changed', `${current.displayId} was changed in another tab. Close this and open it again.`)
  }
  return current
}

export const sameDisplayId = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

export const duplicateId = (displayId: string): StoreProblem =>
  new StoreProblem('duplicate-id', `Another piece already uses ${displayId}. Choose a different ID.`)
