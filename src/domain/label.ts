import { validateStock } from './request'
import type { Stock, StockInput } from './types'
import { formatMm } from './units'

/**
 * A QR label holds the piece's details in its web address. No server has to
 * look anything up, so any phone that scans it can show what the piece is.
 * The catch: a printed label cannot change when the piece does.
 */

export type LabelDetails = Omit<StockInput, 'photo'>

const PREFIX = 'piece?'

export const isLabelHash = (hash: string): boolean => hash.startsWith(PREFIX)

export function labelHash(s: LabelDetails): string {
  return (
    PREFIX +
    new URLSearchParams({
      id: s.displayId,
      m: s.materialKey,
      t: formatMm(s.thicknessUm),
      w: formatMm(s.widthUm),
      h: formatMm(s.heightUm),
      b: s.bin,
      ...(s.sizeFrom ? { e: '1' } : {}),
    }).toString()
  )
}

/** Anyone can print a QR code, so a scanned one gets the same checks as the form. */
export function readLabelHash(hash: string): LabelDetails | undefined {
  if (!isLabelHash(hash)) return undefined
  const q = new URLSearchParams(hash.slice(PREFIX.length))
  const read = (key: string) => q.get(key) ?? ''
  const checked = validateStock({
    displayId: read('id'),
    materialKey: read('m'),
    thickness: read('t'),
    width: read('w'),
    height: read('h'),
    bin: read('b'),
  })
  if (!checked.ok) return undefined
  return { ...checked.value, ...(q.get('e') === '1' ? { sizeFrom: 'photo' as const } : {}) }
}

export const sameSize = (a: LabelDetails, b: Pick<Stock, 'materialKey' | 'thicknessUm' | 'widthUm' | 'heightUm'>): boolean =>
  a.materialKey === b.materialKey &&
  a.thicknessUm === b.thicknessUm &&
  a.widthUm === b.widthUm &&
  a.heightUm === b.heightUm

/** Addresses that only work on the same Wi-Fi, while ScrapMatch is running here. */
export const onlyThisWifi = (hostname: string): boolean =>
  !onlyThisComputer(hostname) &&
  (/^(10|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\./.test(hostname) || hostname.endsWith('.local') || !hostname.includes('.'))

/** Addresses that only work on this computer, so a phone could not open them. */
export const onlyThisComputer = (hostname: string): boolean =>
  hostname === '' || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '[::1]' || hostname.startsWith('127.')
