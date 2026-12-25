import { areaOf } from './match'
import type { PartRequest, Reuse } from './types'

/** Square micrometers in one square meter. */
const UM2_PER_M2 = 1_000_000_000_000n

/**
 * Approximate replacement value of the parts' footprint, in whole cents.
 * BigInt keeps the multiplication exact, then we round half a cent up.
 * This is NOT money saved: nobody proved a new sheet would have been bought.
 */
export function estimateValueCents(request: PartRequest): number | undefined {
  if (request.priceCentsPerM2 === undefined) return undefined
  const exact = BigInt(areaOf(request)) * BigInt(request.quantity) * BigInt(request.priceCentsPerM2)
  return Number((exact + UM2_PER_M2 / 2n) / UM2_PER_M2)
}

export interface ReuseTotals {
  count: number
  areaUm2: number
  /** undefined when no entry has a price. */
  valueCents?: number
  /** True when the value leaves out entries that had no price. */
  pricedOnly: boolean
}

export function totalReuse(entries: readonly Reuse[]): ReuseTotals {
  const priced = entries.filter((e) => e.estimatedValueCents !== undefined)
  return {
    count: entries.length,
    areaUm2: entries.reduce((sum, e) => sum + e.partAreaUm2, 0),
    valueCents: priced.length
      ? priced.reduce((sum, e) => sum + (e.estimatedValueCents ?? 0), 0)
      : undefined,
    pricedOnly: priced.length > 0 && priced.length < entries.length,
  }
}
