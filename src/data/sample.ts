import type { RequestDraft } from '../domain/request'
import type { MaterialKey, Stock } from '../domain/types'

/**
 * Fictional inventory for the demo. Only the inputs live here. Every result
 * on screen (fits, ranks, percentages, dollars) is worked out by the engine.
 */
const row = (
  displayId: string,
  bin: string,
  materialKey: MaterialKey,
  thicknessUm: number,
  widthMm: number,
  heightMm: number,
): Stock => ({
  id: `sample-${displayId}`,
  displayId,
  bin,
  materialKey,
  thicknessUm,
  widthUm: widthMm * 1000,
  heightUm: heightMm * 1000,
  status: 'available',
  createdAt: Date.UTC(2026, 11, 14),
  changedAt: Date.UTC(2026, 11, 14),
  revision: 1,
})

export const sampleInventory = (): Stock[] => [
  row('AL-014', 'B2', 'aluminum-6061-t6', 3175, 100, 200),
  row('AL-021', 'A1', 'aluminum-6061-t6', 3175, 250, 150),
  row('AL-033', 'C4', 'aluminum-6061-t6', 3175, 89, 210),
  row('AL-042', 'D3', 'aluminum-6061-t6', 3200, 200, 100),
  row('AC-005', 'E1', 'acrylic', 3175, 200, 100),
]

export const SAMPLE_REQUEST: Readonly<RequestDraft> = {
  partName: 'Camera mount plate',
  materialKey: 'aluminum-6061-t6',
  thickness: '3.175',
  quantity: '1',
  width: '180',
  height: '80',
  margin: '5',
  gap: '3',
  allowRotation: false,
  price: '300.00',
}
