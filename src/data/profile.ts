/**
 * The profile on this device: a name, a team and an optional PIN.
 *
 * It is a name tag, not an account. Nothing is sent anywhere, the saved pieces
 * are not tied to it or encrypted, and anyone using this browser can replace it.
 */

export interface ProfileInput {
  name: string
  team: string
  /** Empty for no PIN. */
  pin: string
}

export type ProfileState =
  | { status: 'none' }
  | { status: 'in' | 'out'; name: string; team: string; hasPin: boolean }

interface Saved {
  name: string
  team: string
  salt?: string
  pinHash?: string
}

export const PROFILE = 'scrapmatch.profile'
export const SIGNED_OUT = 'scrapmatch.signedOut'
const UNLOCKED = 'scrapmatch.unlocked'

export const NAME_MAX = 40

export function checkProfile({ name, team, pin }: ProfileInput): Partial<Record<keyof ProfileInput, string>> {
  return {
    ...(name.trim() ? {} : { name: 'Enter your name.' }),
    ...(team.trim() ? {} : { team: 'Enter your team.' }),
    ...(pin && !/^\d{4,8}$/.test(pin) ? { pin: 'Use 4 to 8 digits, or leave it empty.' } : {}),
  }
}

/**
 * Only so the PIN is not sitting there as typed. A short PIN can be guessed
 * whatever is done to it. (crypto.subtle is missing over plain http on a phone.)
 */
function scramble(salt: string, pin: string): string {
  let hash = 0x811c9dc5
  for (const char of `${salt}:${pin}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193)
  return (hash >>> 0).toString(16)
}

const withPin = (pin: string): Pick<Saved, 'salt' | 'pinHash'> => {
  if (!pin) return {}
  const salt = Math.random().toString(36).slice(2, 10)
  return { salt, pinHash: scramble(salt, pin) }
}

/** Reads and writes through to the browser, and remembers in memory if the browser refuses. */
function safe(storage: () => Storage) {
  const memory = new Map<string, string | null>()
  return {
    get(key: string): string | null {
      if (memory.has(key)) return memory.get(key)!
      try {
        return storage().getItem(key)
      } catch {
        return null
      }
    },
    set(key: string, value: string | null): void {
      try {
        if (value === null) storage().removeItem(key)
        else storage().setItem(key, value)
        memory.delete(key)
      } catch {
        memory.set(key, value)
      }
    },
  }
}

export class ProfileStore {
  #local
  #session

  constructor(local?: Storage, session?: Storage) {
    this.#local = safe(() => local ?? window.localStorage)
    this.#session = safe(() => session ?? window.sessionStorage)
  }

  #saved(): Saved | undefined {
    try {
      const value = JSON.parse(this.#local.get(PROFILE) ?? 'null') as Saved | null
      return typeof value?.name === 'string' && typeof value.team === 'string' ? value : undefined
    } catch {
      return undefined
    }
  }

  read(): ProfileState {
    const saved = this.#saved()
    if (!saved) return { status: 'none' }
    const hasPin = saved.pinHash !== undefined
    const signedIn = this.#local.get(SIGNED_OUT) === null && (!hasPin || this.#session.get(UNLOCKED) !== null)
    return { status: signedIn ? 'in' : 'out', name: saved.name, team: saved.team, hasPin }
  }

  #enter(): void {
    this.#local.set(SIGNED_OUT, null)
    this.#session.set(UNLOCKED, '1')
  }

  create(input: ProfileInput): void {
    const saved: Saved = { name: input.name.trim(), team: input.team.trim(), ...withPin(input.pin) }
    this.#local.set(PROFILE, JSON.stringify(saved))
    this.#enter()
  }

  update(input: ProfileInput, pin: 'keep' | 'set' | 'remove'): void {
    const old = this.#saved()
    const lock = pin === 'keep' ? { salt: old?.salt, pinHash: old?.pinHash } : pin === 'set' ? withPin(input.pin) : {}
    this.#local.set(PROFILE, JSON.stringify({ name: input.name.trim(), team: input.team.trim(), ...lock }))
    this.#enter()
  }

  /** False when the PIN is wrong. */
  signIn(pin: string): boolean {
    const saved = this.#saved()
    if (!saved || (saved.pinHash !== undefined && scramble(saved.salt ?? '', pin) !== saved.pinHash)) return false
    this.#enter()
    return true
  }

  signOut(): void {
    this.#local.set(SIGNED_OUT, '1')
    this.#session.set(UNLOCKED, null)
  }

  /** Removes the profile only. The saved pieces are kept somewhere else entirely. */
  forget(): void {
    this.#local.set(PROFILE, null)
    this.#local.set(SIGNED_OUT, null)
    this.#session.set(UNLOCKED, null)
  }
}
