import { isClampSides } from './cutter'
import { convertPrice, convertText, parseLength, parsePriceIn, UM_PER_INCH, type Rounding, type Unit } from './inches'
import { isMaterialKey } from './materials'
import type { MaterialKey, PartRequest, StockInput } from './types'
import { parseQuantity, type Parsed } from './units'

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
  /** These three are optional and came in version 1.8, so older drafts and files have none. */
  cutter?: string
  clamp?: string
  /** '' for no clamps. */
  clampSides?: string
  /** Which corner the setup sheet measures from. '' for bottom left. It never changes a fit. */
  zero?: string
  /** What the lengths and the price above were typed in. Inches go with a price per square foot. Drafts saved before inches existed have none, which means mm. */
  unit?: Unit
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
  cutter: '',
  clamp: '',
  clampSides: '',
  zero: '',
}

export interface StockDraft {
  displayId: string
  materialKey: string
  thickness: string
  width: string
  height: string
  bin: string
  /** Left out means mm, which is what files and labels always use. */
  unit?: Unit
}

/** Which way a typed inch size goes when it falls between two micrometers. See inches.ts. */
export const PART_ROUNDING = { thickness: 'nearest', width: 'down', height: 'down', margin: 'down', gap: 'down', cutter: 'down', clamp: 'down' } as const satisfies Partial<Record<keyof RequestDraft, Rounding>>
export const STOCK_ROUNDING = { thickness: 'nearest', width: 'up', height: 'up' } as const satisfies Partial<Record<keyof StockDraft, Rounding>>

/** Anything that is not clearly inches, such as a damaged saved draft, counts as mm. */
const unitOf = (draft: { unit?: Unit }): Unit => (draft.unit === 'in' ? 'in' : 'mm')

/** The same part, typed in the other unit. */
export function convertDraft(draft: RequestDraft, to: Unit): RequestDraft {
  const from = unitOf(draft)
  const next: RequestDraft = { ...draft, unit: to }
  if (from === to) return next
  next.price = convertPrice(draft.price, from, to)
  for (const field of Object.keys(PART_ROUNDING) as (keyof typeof PART_ROUNDING)[]) {
    const typed = draft[field]
    if (typed !== undefined) next[field] = convertText(typed, from, to, PART_ROUNDING[field])
  }
  return next
}

/** True while nobody has typed anything, whichever unit is showing. */
export const isBlank = (draft: RequestDraft): boolean =>
  (Object.keys(EMPTY_REQUEST) as (keyof RequestDraft)[]).every((key) => (draft[key] ?? '') === EMPTY_REQUEST[key])

export type Errors<T> = Partial<Record<keyof T, string>>
export type Validated<V, D> = { ok: true; value: V } | { ok: false; errors: Errors<D> }

export const MAX_NAME_LENGTH = 80
/** What a part is called when nobody typed a name. */
export const UNNAMED_PART = 'Unnamed part'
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
  const length = (field: keyof typeof PART_ROUNDING, allowZero = false) =>
    c.read(field, parseLength(draft[field] ?? '', unitOf(draft), PART_ROUNDING[field], { allowZero }))
  const typedName = draft.partName.trim()
  if (typedName.length > MAX_NAME_LENGTH) c.errors.partName = `Use ${MAX_NAME_LENGTH} characters or fewer.`
  const partName = typedName || UNNAMED_PART
  const materialKey = c.material('materialKey', draft.materialKey)
  const thicknessUm = length('thickness')
  const quantity = c.read('quantity', parseQuantity(draft.quantity))
  const widthUm = length('width')
  const heightUm = length('height')
  const gapUm = needsGap(draft) ? length('gap', true) : 0
  const marginUm = length('margin', true)
  // Empty or 0 means nobody asked for it.
  const cutterUm = draft.cutter?.trim() ? length('cutter', true) : 0
  const clampSides = isClampSides(draft.clampSides) ? draft.clampSides : undefined
  const clampUm = clampSides ? length('clamp', true) : 0
  const priceCentsPerM2 = c.read('price', parsePriceIn(draft.price, unitOf(draft)))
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
      // Neighbors share one pass of the cutter, so they can never be closer than that.
      gapUm: needsGap(draft) ? Math.max(gapUm!, cutterUm!) : 0,
      marginUm: marginUm!,
      allowRotation: draft.allowRotation,
      ...(cutterUm ? { cutterUm } : {}),
      ...(clampSides && clampUm ? { clampUm, clampSides } : {}),
      ...(priceCentsPerM2 === undefined ? {} : { priceCentsPerM2 }),
    },
  }
}

/** The space that will really be kept, for the form to show. Nothing until a cutter or clamps are filled in properly. */
export function plannedSpace(draft: RequestDraft): Pick<PartRequest, 'gapUm' | 'marginUm' | 'cutterUm' | 'clampUm' | 'clampSides'> | undefined {
  // Only the spacing matters here, so the rest is filled in to get past the checks.
  const result = validateRequest({ ...draft, partName: 'x', materialKey: 'acrylic', thickness: '1', width: '1', height: '1', price: '' })
  return result.ok && (result.value.cutterUm || result.value.clampUm) ? result.value : undefined
}

export function validateStock(draft: StockDraft): Validated<Omit<StockInput, 'photo'>, StockDraft> {
  const c = collector<StockDraft>()
  const length = (field: keyof typeof STOCK_ROUNDING) =>
    c.read(field, parseLength(draft[field], unitOf(draft), STOCK_ROUNDING[field]))
  const displayId = c.text('displayId', draft.displayId, 'Enter an ID for this piece.', MAX_ID_LENGTH)
  const materialKey = c.material('materialKey', draft.materialKey)
  const thicknessUm = length('thickness')
  const widthUm = length('width')
  const heightUm = length('height')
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

/** Longer than any sheet a team is likely to own (8 feet), or thicker than any sheet stock (2 inches). */
const HUGE_SIDE_UM = 96 * UM_PER_INCH
const HUGE_THICKNESS_UM = 2 * UM_PER_INCH
/** Below these, a number makes no sense as millimeters either. */
const MIN_SIDE_MM_UM = 25_000
const MIN_THICKNESS_MM_UM = 500

type Sizes = Pick<StockInput, 'thicknessUm' | 'widthUm' | 'heightUm'>

/**
 * Someone with a metric ruler can leave the form on inches and type 300 x 150.
 * When the inches are not believable, this gives the sizes the same numbers
 * would mean in millimeters. A size that only makes sense in inches stays in inches.
 */
export function maybeMillimeters(draft: StockDraft): Sizes | undefined {
  if (unitOf(draft) !== 'in') return undefined
  const typed = validateStock(draft)
  if (!typed.ok) return undefined
  const { thicknessUm, widthUm, heightUm } = typed.value
  if (Math.max(widthUm, heightUm) <= HUGE_SIDE_UM && thicknessUm <= HUGE_THICKNESS_UM) return undefined
  const mm = (text: string, least: number) => {
    const parsed = parseLength(text, 'mm', 'nearest')
    return parsed.ok && parsed.value >= least ? parsed.value : undefined
  }
  const [w, h] = [mm(draft.width, MIN_SIDE_MM_UM), mm(draft.height, MIN_SIDE_MM_UM)]
  const sides = w !== undefined && h !== undefined ? { widthUm: w, heightUm: h } : { widthUm, heightUm }
  const found = { ...sides, thicknessUm: mm(draft.thickness, MIN_THICKNESS_MM_UM) ?? thicknessUm }
  return found.widthUm === widthUm && found.heightUm === heightUm && found.thicknessUm === thicknessUm ? undefined : found
}

const isDigit = (char: string | undefined): boolean => char !== undefined && char >= '0' && char <= '9'
/** Ignores capitals and spaces, but keeps "1 1" and "11" apart. Written without a lookbehind, which iPhones before iOS 16.4 cannot read. */
const placeKey = (bin: string): string =>
  bin
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/ /g, (space, at: number, all: string) => (isDigit(all[at - 1]) && isDigit(all[at + 1]) ? space : ''))

/** The name already in use when the typed one only differs in capitals or spaces, so "shelf1" lands on "Shelf 1". */
export function sameLocation(typed: string, known: readonly string[]): string {
  if (known.includes(typed)) return typed
  return known.find((bin) => placeKey(bin) === placeKey(typed)) ?? typed
}
