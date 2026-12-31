import { isOnRack } from '../domain/look'
import type { Stock } from '../domain/types'

export interface RackItem {
  stock: Stock
  x: number
  y: number
  w: number
  h: number
}

export interface Shelf {
  bin: string
  items: RackItem[]
  /** Width and height of the shelf's piece area in px. */
  width: number
  height: number
}

export interface RackOptions {
  maxWidthPx: number
  maxPiecePx: number
}

export const RACK_GAP_PX = 12
export const RACK_MIN_PX = 6

/** Lays available pieces on shelves by bin, all drawn at one px-per-micrometer scale. */
export function rackLayout(stock: Stock[], opts: RackOptions): Shelf[] {
  const shown = stock.filter(isOnRack)
  if (shown.length === 0) return []
  const longest = Math.max(...shown.map((s) => Math.max(s.widthUm, s.heightUm)), 1)
  const scale = opts.maxPiecePx / longest
  const maxWidth = Math.max(opts.maxWidthPx, RACK_MIN_PX)

  const bins = [...new Set(shown.map((s) => s.bin))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  return bins.map((bin) => {
    const pieces = shown
      .filter((s) => s.bin === bin)
      .sort((a, b) => a.displayId.localeCompare(b.displayId, 'en', { numeric: true }))
    const items: RackItem[] = []
    let x = 0
    let y = 0
    let rowHeight = 0
    let width = 0
    let row: RackItem[] = []
    // Every piece in a row stands on the same line, like on a real shelf.
    const settle = () => row.forEach((i) => (i.y = y + rowHeight - i.h))
    for (const s of pieces) {
      const w = Math.max(RACK_MIN_PX, s.widthUm * scale)
      const h = Math.max(RACK_MIN_PX, s.heightUm * scale)
      if (x > 0 && x + w > maxWidth) {
        settle()
        y += rowHeight + RACK_GAP_PX
        x = 0
        rowHeight = 0
        row = []
      }
      const item = { stock: s, x, y, w, h }
      items.push(item)
      row.push(item)
      x += w + RACK_GAP_PX
      rowHeight = Math.max(rowHeight, h)
      width = Math.max(width, x - RACK_GAP_PX)
    }
    settle()
    return { bin, items, width, height: y + rowHeight }
  })
}
