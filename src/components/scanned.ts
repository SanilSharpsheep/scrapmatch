import { sameDisplayId } from '../data/rules'
import { formatSize, type Unit } from '../domain/inches'
import { sameSize, type LabelDetails } from '../domain/label'
import type { Stock } from '../domain/types'

export interface StockState {
  stock?: Stock
  message: string
  warn: boolean
}

/** Compare a scanned label with what this device has saved. */
export function compareWithHere(details: LabelDetails, inventory: Stock[], unit: Unit = 'mm'): StockState {
  const stock = inventory.find((s) => sameDisplayId(s.displayId, details.displayId))
  if (!stock) {
    return {
      message: "These details come from the label. This piece is not in this device's inventory, so check that it is still on the rack.",
      warn: false,
    }
  }
  if (stock.status === 'used') return { stock, message: 'Marked as used on this device.', warn: true }
  if (!sameSize(details, stock)) {
    return { stock, message: `The label is out of date. It says ${formatSize(details.widthUm, details.heightUm, unit)} ${unit}. Print a new one.`, warn: true }
  }
  if (details.bin !== stock.bin) {
    return { stock, message: `This piece moved. The label says ${details.bin}. Print a new one.`, warn: true }
  }
  return { stock, message: 'Available on this device, and the label matches.', warn: false }
}
