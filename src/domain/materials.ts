import type { MaterialKey } from './types'

/**
 * A fixed list instead of free text. "6061" typed three different ways would
 * break exact matching, and different grades must never be swapped silently.
 */
export const MATERIALS: ReadonlyArray<{ key: MaterialKey; label: string; idPrefix: string }> = [
  { key: 'aluminum-6061-t6', label: 'Aluminum 6061-T6', idPrefix: 'AL' },
  { key: 'aluminum-5052-h32', label: 'Aluminum 5052-H32', idPrefix: 'AL' },
  { key: 'acrylic', label: 'Acrylic', idPrefix: 'AC' },
  { key: 'polycarbonate', label: 'Polycarbonate', idPrefix: 'PC' },
  { key: 'birch-plywood', label: 'Birch plywood', idPrefix: 'PL' },
  { key: 'hdpe', label: 'HDPE', idPrefix: 'HD' },
]

const byKey = new Map(MATERIALS.map((m) => [m.key, m]))

export const materialLabel = (key: MaterialKey): string => byKey.get(key)?.label ?? key

export const isMaterialKey = (value: string): value is MaterialKey => byKey.has(value as MaterialKey)

/** Next free ID for a material, like AL-015 after AL-014. */
export function nextDisplayId(key: MaterialKey, takenIds: Iterable<string>): string {
  const prefix = byKey.get(key)?.idPrefix ?? 'ST'
  let highest = 0
  for (const id of takenIds) {
    const found = new RegExp(`^${prefix}-(\\d{1,9})$`, 'i').exec(id.trim())
    if (found) highest = Math.max(highest, Number(found[1]))
  }
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`
}
