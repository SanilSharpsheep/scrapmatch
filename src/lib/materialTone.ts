import type { MaterialKey } from '../domain/types'

/** Colors and pattern ids for each material. The patterns themselves are in MaterialSprite. */
export const materialPatternId = (key: MaterialKey): string => `mat-${key}`

/** Flat colors for chips, edges and anything that cannot use a pattern. */
export const MATERIAL_TONE: Record<MaterialKey, { base: string; edge: string }> = {
  'aluminum-6061-t6': { base: '#c9ced3', edge: '#5d666e' },
  'aluminum-5052-h32': { base: '#d3d6d2', edge: '#686f68' },
  acrylic: { base: '#bfe3ea', edge: '#3a7c8c' },
  polycarbonate: { base: '#d9d3c4', edge: '#7a7057' },
  'birch-plywood': { base: '#e3c697', edge: '#8c6a36' },
  hdpe: { base: '#eef0ec', edge: '#7b827c' },
}

export const toneOf = (key: MaterialKey) => MATERIAL_TONE[key] ?? MATERIAL_TONE['aluminum-6061-t6']

