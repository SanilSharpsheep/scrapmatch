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

/** After a failed submit, put the cursor on the first field that needs fixing. */
export function focusFirstError(form: HTMLElement | null): void {
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}
