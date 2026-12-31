import type { Look, Stock } from './types'

/**
 * What someone saw when they went to a shelf. It is kept apart from the details
 * of a piece, so marking one never overwrites a teammate's newer size or shelf.
 */

/** The last time a person did something that says this piece exists. */
export const lastSeen = (s: Stock): number => Math.max(s.changedAt, s.restoredAt ?? 0, s.look?.found ? s.look.at : 0)

/**
 * True when someone looked for the piece where it is kept now and it was not there.
 * Moving it, editing it, or undoing its cut after that clears the mark by itself.
 */
export const isMissing = (s: Stock): boolean =>
  s.status === 'available' && s.look !== undefined && !s.look.found && s.look.bin === s.bin && s.look.at >= lastSeen(s)

/** A piece someone can go and pick up. */
export const isOnRack = (s: Stock): boolean => s.status === 'available' && !isMissing(s)

/** The latest look wins. An exact tie comes out the same way on both devices. */
export function newerLook(a?: Look, b?: Look): Look | undefined {
  if (!a || !b) return a ?? b
  if (a.at !== b.at) return a.at > b.at ? a : b
  return `${a.found} ${a.bin}` >= `${b.found} ${b.bin}` ? a : b
}

/** Now, or just after the last look when that came from a clock running ahead of this one. */
export const afterLook = (s: Stock): number => Math.max(Date.now(), (s.look?.at ?? -1) + 1)

/** Like "Dec 30". */
export const lookDate = (look: Look): string => new Date(look.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
