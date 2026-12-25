import { isMaterialKey } from './materials'
import type { MaterialKey, PartRequest, StockInput } from './types'
import { parseMm, parsePrice, parseQuantity, type Parsed } from './units'

/** Exactly what is in the form boxes, as text. Kept even while it is invalid. */
export interface RequestDraft {
  partName: string
  materialKey: string
  thickness: string
  quantity: string
  width: string
  height: string
  margin: string
  /** Between neighboring parts. Hidden, and treated as 0, for a single part. */
  gap: string
  allowRotation: boolean
  price: string
}

export const EMPTY_REQUEST: RequestDraft = {
  partName: '',
  materialKey: '',
  thickness: '',
  quantity: '1',
  width: '',
  height: '',
  margin: '0',
  gap: '0',
  allowRotation: false,
  price: '',
}

export interface StockDraft {
  displayId: string
  materialKey: string
  thickness: string
  width: string
  height: string
  bin: string
}

export type Errors<T> = Partial<Record<keyof T, string>>
export type Validated<V, D> = { ok: true; value: V } | { ok: false; errors: Errors<D> }

export const MAX_NAME_LENGTH = 80
export const MAX_ID_LENGTH = 20

/** Collects each field's error so the whole form can be checked in one pass. */
function collector<D>() {
  const errors: Errors<D> = {}
  return {
    errors,
    read<T>(field: keyof D, parsed: Parsed<T>): T | undefined {
      if (parsed.ok) return parsed.value
      errors[field] = parsed.error
      return undefined
    },
    text(field: keyof D, value: string, missing: string, max: number): string {
      const t = value.trim()
      if (!t) errors[field] = missing
      else if (t.length > max) errors[field] = `Use ${max} characters or fewer.`
      return t
    },
    material(field: keyof D, value: string): MaterialKey | undefined {
      if (isMaterialKey(value)) return value
      errors[field] = 'Choose a material.'
      return undefined
    },
  }
}

/** One part has no neighbors, so the gap only counts from two parts up. */
export const needsGap = (draft: RequestDraft): boolean => {
  const parsed = parseQuantity(draft.quantity)
  return parsed.ok && parsed.value > 1
}

export function validateRequest(draft: RequestDraft): Validated<PartRequest, RequestDraft> {
  const c = collector<RequestDraft>()
  const partName = c.text('partName', draft.partName, 'Enter a part name.', MAX_NAME_LENGTH)
  const materialKey = c.material('materialKey', draft.materialKey)
  const thicknessUm = c.read('thickness', parseMm(draft.thickness))
  const quantity = c.read('quantity', parseQuantity(draft.quantity))
  const widthUm = c.read('width', parseMm(draft.width))
  const heightUm = c.read('height', parseMm(draft.height))
  const gapUm = needsGap(draft) ? c.read('gap', parseMm(draft.gap, { allowZero: true })) : 0
  const marginUm = c.read('margin', parseMm(draft.margin, { allowZero: true }))
  const priceCentsPerM2 = c.read('price', parsePrice(draft.price))
  if (Object.keys(c.errors).length > 0) return { ok: false, errors: c.errors }
  return {
    ok: true,
    value: {
      partName,
      materialKey: materialKey!,
      thicknessUm: thicknessUm!,
      widthUm: widthUm!,
      heightUm: heightUm!,
      quantity: quantity!,
      gapUm: gapUm!,
      marginUm: marginUm!,
      allowRotation: draft.allowRotation,
      ...(priceCentsPerM2 === undefined ? {} : { priceCentsPerM2 }),
    },
  }
}

export function validateStock(draft: StockDraft): Validated<Omit<StockInput, 'photo'>, StockDraft> {
  const c = collector<StockDraft>()
  const displayId = c.text('displayId', draft.displayId, 'Enter an ID for this piece.', MAX_ID_LENGTH)
  const materialKey = c.material('materialKey', draft.materialKey)
  const thicknessUm = c.read('thickness', parseMm(draft.thickness))
  const widthUm = c.read('width', parseMm(draft.width))
  const heightUm = c.read('height', parseMm(draft.height))
  const bin = c.text('bin', draft.bin, 'Enter where this piece is stored.', MAX_NAME_LENGTH)
  if (Object.keys(c.errors).length > 0) return { ok: false, errors: c.errors }
  return {
    ok: true,
    value: {
      displayId,
      materialKey: materialKey!,
      thicknessUm: thicknessUm!,
      widthUm: widthUm!,
      heightUm: heightUm!,
      bin,
    },
  }
}
