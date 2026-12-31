import { useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import type { Store, StoreState } from '../data/store'

export const useStoreState = (store: Store): StoreState =>
  useSyncExternalStore(store.subscribe, store.getState)

/** The size of an element in CSS pixels, kept up to date as the layout changes. */
export function useElementSize<T extends Element>(): [RefObject<T | null>, { width: number; height: number } | null] {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      setSize((old) => (old && old.width === width && old.height === height ? old : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size]
}

export const prefersReducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Moves focus and makes sure the person can see where it went. Safari often moves focus without scrolling to it. */
export function focusInView(element: HTMLElement | null | undefined): void {
  if (!element) return
  element.focus({ preventScroll: true })
  const { top, bottom } = element.getBoundingClientRect()
  if (top < 0 || bottom > window.innerHeight) element.scrollIntoView({ block: 'center' })
}

/** After a failed submit, put the cursor on the first field that needs fixing. */
export function focusFirstError(form: HTMLElement | null): void {
  requestAnimationFrame(() => {
    const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]')
    // The field may be in a section someone closed.
    field?.closest('details')?.setAttribute('open', '')
    focusInView(field)
  })
}

/** Moves keyboard focus once the next screen is drawn, for when the button that was pressed goes away. Takes the first ID that is there. */
export const focusSoon = (...ids: string[]) =>
  window.setTimeout(() => focusInView(ids.map((id) => document.getElementById(id)).find(Boolean)), 0)

/** True on a phone-sized screen. */
export function useIsNarrow(maxWidth = 600): boolean {
  const query = `(max-width: ${maxWidth}px)`
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
  )
}
