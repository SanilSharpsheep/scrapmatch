/**
 * Shared data shapes. Every length in here is a whole number of micrometers
 * (1 mm = 1000 µm), which is why the field names end in "Um". Whole numbers
 * compare exactly, so 3.175 mm stock never "almost" equals 3.2 mm stock.
 */

export type MaterialKey =
  | 'aluminum-6061-t6'
  | 'aluminum-5052-h32'
  | 'acrylic'
  | 'polycarbonate'
  | 'birch-plywood'
  | 'hdpe'

/** What someone saw at a shelf: the piece, or an empty spot. */
export interface Look {
  at: number
  /** Where they looked. */
  bin: string
  found: boolean
}

export interface Stock {
  /** Internal UUID. Never shown. */
  id: string
  /** The ID a person writes on the piece, like AL-014. */
  displayId: string
  materialKey: MaterialKey
  thicknessUm: number
  /** The largest clear rectangle on the piece, measured by hand. */
  widthUm: number
  heightUm: number
  bin: string
  photo?: Blob
  /** Set when the size was estimated from a photo and nobody has checked it with a ruler. */
  sizeFrom?: 'photo'
  status: 'available' | 'used'
  createdAt: number
  /** When a person last changed the details. Decides who wins when lists are combined. */
  changedAt: number
  /** The last time someone clearly had the piece: they moved it, found it, or undid its cut. */
  restoredAt?: number
  /** The last time someone said the piece was, or was not, in its place. See look.ts for when it counts. */
  look?: Look
  /** Goes up by one on every change, so stale screens can be detected. */
  revision: number
  /** Set on a leftover: the reuse it was cut from. Undoing that reuse removes it. */
  cutFrom?: string
}

/** The fields a person can type. The store fills in everything else. */
export type StockInput = Pick<
  Stock,
  'displayId' | 'materialKey' | 'thicknessUm' | 'widthUm' | 'heightUm' | 'bin' | 'photo' | 'sizeFrom'
>

/** Which edges of the piece the clamps sit on, as the piece is drawn. */
export type ClampSides = 'left-right' | 'top-bottom' | 'all'

export interface PartRequest {
  partName: string
  materialKey: MaterialKey
  thicknessUm: number
  widthUm: number
  heightUm: number
  /** How many identical parts are needed from one piece. */
  quantity: number
  /** Space to leave between neighboring parts, never less than the cutter. Only matters above one part. */
  gapUm: number
  /** Empty space to keep at every edge of the stock. The cutter and clamps can ask for more: see edgeSpace. */
  marginUm: number
  /** Width of the path the cutter removes. Left out when nobody said. */
  cutterUm?: number
  /** How far the clamps reach in from the edges they sit on. Always set together with clampSides. */
  clampUm?: number
  clampSides?: ClampSides
  allowRotation: boolean
  /** Whole US cents per square meter. undefined means "unknown", 0 is a real price. */
  priceCentsPerM2?: number
}

/** 0 = as entered, 90 = quarter turn. */
export type Orientation = 0 | 90

/** One way of laying the part on one piece, whether or not it fits. */
export interface Placement {
  orientation: Orientation
  partWidthUm: number
  partHeightUm: number
  usableWidthUm: number
  usableHeightUm: number
  /** How far the part overshoots the usable span. 0 when that direction fits. */
  shortWidthUm: number
  shortHeightUm: number
  /** True when at least one part fits. */
  fits: boolean
  /** A simple grid: how many parts fit across and down. Both 0 when none fit. */
  columns: number
  rows: number
  /** Columns times rows. */
  capacity: number
  /** True when the grid has room for every part that was asked for. */
  holdsAll: boolean
}

export interface Match {
  kind: 'match'
  stock: Stock
  orientation: Orientation
  placement: Placement
  /** Total space left inside the margin around the parts, both sides added together. */
  residualXUm: number
  residualYUm: number
  /** Area of all the parts divided by the whole clear area of the piece, 0 to 1. */
  utilization: number
  code: 'fits-as-entered' | 'fits-turned'
}

export type Rejection = { kind: 'rejection'; stock: Stock } & (
  | { reason: 'used' }
  /** Someone looked for it and it was not there. */
  | { reason: 'missing'; look: Look }
  | { reason: 'material'; needs: MaterialKey; has: MaterialKey }
  | { reason: 'thickness'; needsUm: number; hasUm: number }
  | { reason: 'margin'; usableWidthUm: number; usableHeightUm: number }
  /** One part fits, but not as many as were asked for. */
  | { reason: 'quantity'; closest: Placement; rotationWouldFit: boolean }
  | {
      reason: 'size'
      /** The allowed orientation that came closest. */
      closest: Placement
      /** True when rotation is off and turning the part would make it fit. */
      rotationWouldFit: boolean
    }
)

/** The rejections worth drawing: too small, or not enough room for all the parts. */
export type SizeRejection = Extract<Rejection, { reason: 'size' | 'quantity' }>

export interface MatchResult {
  /** Best first. */
  matches: Match[]
  rejections: Rejection[]
  /** How many pieces would fit if rotation were allowed. */
  unlockedByRotation: number
}

/** A frozen copy of the stock details, without the photo. */
export type StockSnapshot = Pick<
  Stock,
  'displayId' | 'materialKey' | 'thicknessUm' | 'widthUm' | 'heightUm' | 'bin'
>

export interface Reuse {
  id: string
  stockId: string
  at: number
  stock: StockSnapshot
  request: PartRequest
  orientation: Orientation
  /** All the parts together, in square micrometers. Stays an exact whole number at every allowed size. */
  partAreaUm2: number
  estimatedValueCents?: number
  /** Later uses of the same piece, recorded on other devices. If this one is undone, the next takes its place. */
  also?: Reuse[]
}
