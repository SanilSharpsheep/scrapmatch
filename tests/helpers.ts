import { validateRequest, type RequestDraft } from '../src/domain/request'
import type { PartRequest, Stock } from '../src/domain/types'
import { SAMPLE_REQUEST } from '../src/data/sample'

let n = 0

/** Build a piece with sizes in millimeters. Defaults match the sample job. */
export function piece(widthMm: number, heightMm: number, extra: Partial<Stock> = {}): Stock {
  n += 1
  return {
    id: `t${String(n).padStart(4, '0')}`,
    displayId: `T-${n}`,
    materialKey: 'aluminum-6061-t6',
    thicknessUm: 3175,
    widthUm: Math.round(widthMm * 1000),
    heightUm: Math.round(heightMm * 1000),
    bin: 'Z9',
    status: 'available',
    createdAt: 0,
    changedAt: 0,
    revision: 1,
    ...extra,
  }
}

/** Run the real form validation so tests start from typed text, like a user does. */
export function request(changes: Partial<RequestDraft> = {}): PartRequest {
  const result = validateRequest({ ...SAMPLE_REQUEST, ...changes })
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return result.value
}
