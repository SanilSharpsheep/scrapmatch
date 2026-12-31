import { sameDisplayId } from '../data/rules'
import { formatDifferent, formatSize, type Unit } from '../domain/inches'
import { isMissing, lookDate } from '../domain/look'
import { materialLabel } from '../domain/materials'
import { sameSize, type LabelDetails } from '../domain/label'
import type { Stock } from '../domain/types'

export interface StockState {
  stock?: Stock
  message: string
  warn: boolean
  /** Someone looked for it and it was not there, yet here is its label. */
  missing?: boolean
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
  if (isMissing(stock)) {
    return { stock, message: `Not in ${stock.bin} when someone looked on ${lookDate(stock.look!)}. If you have it, put it back there and press Found it.`, warn: true, missing: true }
  }
  if (!sameSize(details, stock)) {
    // Name what is different. Quoting a size that still matches would only confuse.
    const sameRectangle = details.widthUm === stock.widthUm && details.heightUm === stock.heightUm
    const says = !sameRectangle
      ? `${formatSize(details.widthUm, details.heightUm, unit)} ${unit}`
      : details.thicknessUm !== stock.thicknessUm
        ? `${formatDifferent(details.thicknessUm, stock.thicknessUm, unit)[0]} thick`
        : materialLabel(details.materialKey)
    return { stock, message: `The label is out of date. It says ${says}. Print a new one.`, warn: true }
  }
  if (details.bin !== stock.bin) {
    return { stock, message: `This piece moved. The label says ${details.bin}. Print a new one.`, warn: true }
  }
  return { stock, message: 'Available on this device, and the label matches.', warn: false }
}
