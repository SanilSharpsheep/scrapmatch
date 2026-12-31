import type { Look, Stock } from './types'

/**
 * What someone saw when they went to a shelf. It is kept apart from the details
 * of a piece, so marking one never overwrites a teammate's newer size or shelf.
 */

/** The last time a person did something that says this piece exists. */
export const lastSeen = (s: Stock): number => Math.max(s.changedAt, s.restoredAt ?? 0, s.look?.found ? s.look.at : 0)

/**
 * True when someone looked for the piece where it is kept now and it was not there.
 * Moving it or undoing its cut after that clears the mark by itself, because then someone
 * had it. Fixing its size or name does not: nobody has to see the piece for that.
 */
export const isMissing = (s: Stock): boolean =>
  s.status === 'available' && s.look !== undefined && !s.look.found && s.look.bin === s.bin && s.look.at >= (s.restoredAt ?? 0)

/** A piece someone can go and pick up. */
export const isOnRack = (s: Stock): boolean => s.status === 'available' && !isMissing(s)

/** The latest look wins. An exact tie comes out the same way on both devices. */
export function newerLook(a?: Look, b?: Look): Look | undefined {
  if (!a || !b) return a ?? b
  if (a.at !== b.at) return a.at > b.at ? a : b
  return `${a.found} ${a.bin}` >= `${b.found} ${b.bin}` ? a : b
}

/**
 * The look to keep when two lists differ. One at the shelf where the piece is kept now
 * says more than a newer one at a shelf it had already left. One that is older than the
 * last time someone had the piece can never count again, so it is left out and both lists end up the same.
 */
export function lookFor(kept: Stock, a?: Look, b?: Look): Look | undefined {
  const current = [a, b].map((look) => (look && look.at >= (kept.restoredAt ?? 0) ? look : undefined))
  const [mine, theirs] = current.map((look) => (look?.bin === kept.bin ? look : undefined))
  return newerLook(mine, theirs) ?? newerLook(current[0], current[1])
}

/** Now, or just after the last look when that came from a clock running ahead of this one. */
export const afterLook = (s: Stock): number => Math.max(Date.now(), (s.look?.at ?? -1) + 1)

/** Like "Dec 30". */
export const lookDate = (look: Look): string => new Date(look.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
