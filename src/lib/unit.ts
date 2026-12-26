import { createContext, useContext } from 'react'
import type { Unit } from '../domain/inches'

/** The unit every screen shows. It changes how sizes are typed and read, never how they are saved. */
export const UnitContext = createContext<Unit>('mm')
export const useUnit = (): Unit => useContext(UnitContext)

const KEY = 'scrapmatch-unit'

/** Some browsers refuse storage, so both of these fall back to forgetting the choice. */
export function rememberedUnit(): Unit {
  try {
    return window.localStorage.getItem(KEY) === 'in' ? 'in' : 'mm'
  } catch {
    return 'mm'
  }
}
export function rememberUnit(unit: Unit): void {
  try {
    window.localStorage.setItem(KEY, unit)
  } catch {
    /* It still works until the page is closed. */
  }
}
