import type { TeamState } from '../domain/merge'
import { validateRequest, validateStock, type RequestDraft, type StockDraft } from '../domain/request'
import { areaOf, checkPiece } from '../domain/match'
import type { Look, PartRequest, Reuse, Stock, StockInput, StockSnapshot } from '../domain/types'
import { formatMm } from '../domain/units'
import { estimateValueCents } from '../domain/value'
import { makeThumbnail } from './photo'

/**
 * Sharing a list with a file. There is no server, so the file is the only
 * link between a phone at the rack and a computer at a desk.
 *
 * A file from somewhere else is never trusted: every size goes through the
 * same checks as the form, every total is worked out again, and every photo
 * is opened and redrawn.
 *
 * Version 2 holds the whole list, so two lists can be combined.
 * Version 1 is a plain list of pieces to add. It is easy to write by hand.
 */

const APP = 'scrapmatch'
export const MAX_FILE_BYTES = 60 * 1024 * 1024
export const MAX_PIECES = 10_000
const MAX_MARKERS = 20_000

export class TransferProblem extends Error {}

export interface ReadResult {
  /** Set for a whole list. */
  team?: TeamState
  /** Set for a plain list of pieces. */
  pieces: StockInput[]
  /** Pieces that failed the checks, with the reason. */
  rejected: string[]
  /** IDs whose photo could not be used. The piece is still kept. */
  photosDropped: string[]
}

const stockDraft = (s: StockSnapshot): StockDraft => ({
  displayId: s.displayId,
  materialKey: s.materialKey,
  thickness: formatMm(s.thicknessUm),
  width: formatMm(s.widthUm),
  height: formatMm(s.heightUm),
  bin: s.bin,
})

const requestDraft = (r: PartRequest): RequestDraft => ({
  partName: r.partName,
  materialKey: r.materialKey,
  thickness: formatMm(r.thicknessUm),
  quantity: String(r.quantity ?? 1),
  width: formatMm(r.widthUm),
  height: formatMm(r.heightUm),
  margin: formatMm(r.marginUm),
  gap: formatMm(r.gapUm ?? 0),
  allowRotation: r.allowRotation,
  ...(r.cutterUm ? { cutter: formatMm(r.cutterUm) } : {}),
  ...(r.clampUm ? { clamp: formatMm(r.clampUm), clampSides: r.clampSides } : {}),
  price: r.priceCentsPerM2 === undefined ? '' : (r.priceCentsPerM2 / 100).toFixed(2),
})

export async function writeList(state: TeamState): Promise<string> {
  const pieces = []
  for (const s of state.stock) {
    pieces.push({
      uid: s.id,
      createdAt: s.createdAt,
      changedAt: s.changedAt,
      ...(s.restoredAt ? { restoredAt: s.restoredAt } : {}),
      ...(s.look ? { look: s.look } : {}),
      ...stockDraft(s),
      ...(s.sizeFrom ? { sizeFrom: s.sizeFrom } : {}),
      ...(s.cutFrom ? { cutFrom: s.cutFrom } : {}),
      ...(s.photo ? { photo: await toDataUrl(s.photo) } : {}),
    })
  }
  const writeUse = (r: Reuse): object => ({
    uid: r.id,
    piece: r.stockId,
    at: r.at,
    orientation: r.orientation,
    stock: stockDraft(r.stock),
    part: requestDraft(r.request),
    // In a place of its own, because one piece can only have one use that counts.
    ...(r.also?.length ? { also: r.also.map(writeUse) } : {}),
  })
  const uses = state.history.map(writeUse)
  return JSON.stringify({ app: APP, version: 2, units: 'mm', pieces, uses, removed: state.removed }, null, 1)
}

type Raw = Record<string, unknown>
const object = (value: unknown): Raw => (typeof value === 'object' && value !== null ? (value as Raw) : {})
const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const uid = (value: unknown): string | undefined =>
  typeof value === 'string' && /^[\w-]{1,64}$/.test(value) ? value : undefined
/** A clock set in the future must not win every later change, so cap it at now. */
const time = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.floor(value), Date.now()) : undefined

/** A damaged note about the shelf is left out. It says nothing about the piece itself. */
function readLook(value: unknown): Look | undefined {
  const raw = object(value)
  const at = time(raw.at)
  const bin = text(raw.bin)
  return at === undefined || !bin || typeof raw.found !== 'boolean' ? undefined : { at, bin, found: raw.found }
}

const readDraft = (raw: Raw): StockDraft => ({
  displayId: text(raw.displayId),
  materialKey: text(raw.materialKey),
  thickness: text(raw.thickness),
  width: text(raw.width),
  height: text(raw.height),
  bin: text(raw.bin),
})

export async function readList(
  contents: string,
  shrink: (file: File) => Promise<Blob> = makeThumbnail,
): Promise<ReadResult> {
  let file: Raw
  try {
    file = object(JSON.parse(contents))
  } catch {
    file = {}
  }
  if (file.app !== APP || !Array.isArray(file.pieces)) {
    throw new TransferProblem('That is not a ScrapMatch file. Nothing was changed.')
  }
  if (file.version !== 1 && file.version !== 2) {
    throw new TransferProblem('That file came from a different version of ScrapMatch. Nothing was changed.')
  }
  if ((file.units !== undefined && file.units !== 'mm') ||
      (file.version === 2 && (file.units !== 'mm' || !Array.isArray(file.uses) || !Array.isArray(file.removed)))) {
    throw new TransferProblem('This list needs millimeter units and complete team records. Nothing was changed.')
  }
  if (file.pieces.length > MAX_PIECES || array(file.uses).length > MAX_PIECES || array(file.removed).length > MAX_MARKERS) {
    throw new TransferProblem(`That file has more than ${MAX_PIECES} pieces. Nothing was changed.`)
  }

  const result: ReadResult = { pieces: [], rejected: [], photosDropped: [] }
  const stock: Stock[] = []
  const byId = new Map<string, Stock>()
  for (const [index, value] of file.pieces.entries()) {
    const raw = object(value)
    const draft = readDraft(raw)
    const name = draft.displayId.trim().slice(0, 20) || `Piece ${index + 1}`
    const checked = validateStock(draft)
    if (!checked.ok) {
      result.rejected.push(`${name}: ${Object.values(checked.errors)[0]}`)
      continue
    }
    const input: StockInput = checked.value
    if (raw.sizeFrom === 'photo') input.sizeFrom = 'photo'
    if (typeof raw.photo === 'string') {
      try {
        input.photo = await shrink(fromDataUrl(raw.photo))
      } catch {
        result.photosDropped.push(name)
      }
    }
    if (file.version === 1) {
      result.pieces.push(input)
      continue
    }
    const id = uid(raw.uid)
    const changedAt = time(raw.changedAt)
    if (id && byId.has(id)) throw new TransferProblem('Two pieces have the same internal ID. Nothing was changed.')
    if (!id || changedAt === undefined) {
      result.rejected.push(`${name}: This entry is damaged.`)
      continue
    }
    const cutFrom = uid(raw.cutFrom)
    if (raw.cutFrom !== undefined && !cutFrom) {
      throw new TransferProblem(`The cut for ${name} is damaged. Nothing was changed.`)
    }
    const restoredAt = time(raw.restoredAt)
    // Compare the times as written. A clock running ahead makes both "now" here, and then the order is lost.
    const lastChange = Math.max(Number(raw.changedAt) || 0, Number(raw.restoredAt) || 0)
    const look = Number(object(raw.look).at) < lastChange ? undefined : readLook(raw.look)
    const piece: Stock = {
      ...input,
      id,
      changedAt,
      createdAt: time(raw.createdAt) ?? changedAt,
      // Whether it is used is worked out from the uses when lists are combined.
      status: 'available',
      revision: 1,
      ...(restoredAt ? { restoredAt } : {}),
      ...(look ? { look } : {}),
      ...(cutFrom ? { cutFrom } : {}),
    }
    stock.push(piece)
    byId.set(id, piece)
  }
  if (file.version === 1) return result

  // A damaged use must never silently turn its piece back into available stock.
  const history: Reuse[] = []
  const uses = new Set<string>()
  const usedStock = new Set<string>()
  for (const entry of array(file.uses)) {
    const raw = object(entry)
    const piece = byId.get(text(raw.piece))
    if (!piece) continue
    const read = [raw, ...array(raw.also).map(object)].map((r) => readUse({ ...r, piece: piece.id }, piece))
    for (const use of read) {
      if (!use || uses.has(use.id) || byId.has(use.id) || usedStock.has(piece.id)) {
        throw new TransferProblem(`Check the cut record for ${piece.displayId} and export again. Nothing was changed.`)
      }
      uses.add(use.id)
    }
    const [use, ...also] = read as Reuse[]
    history.push(also.length ? { ...use, also } : use)
    usedStock.add(piece.id)
  }
  for (const piece of stock) {
    if (piece.cutFrom && !uses.has(piece.cutFrom)) {
      throw new TransferProblem(`The original cut for ${piece.displayId} is missing. Nothing was changed.`)
    }
  }
  const removed = array(file.removed).flatMap((value) => {
    const { id, at } = object(value)
    const [safeId, safeAt] = [uid(id), time(at)]
    return safeId && safeAt !== undefined ? [{ id: safeId, at: safeAt }] : []
  })
  return { ...result, team: { stock, history, removed } }
}

/** Rebuild a use from its parts. Area and value are never taken from the file. */
function readUse(raw: Raw, piece: Stock): Reuse | undefined {
  const [id, stockId, at] = [uid(raw.uid), uid(raw.piece), time(raw.at)]
  const snapshot = validateStock(readDraft(object(raw.stock)))
  const part = object(raw.part)
  const request = validateRequest({
    partName: text(part.partName),
    materialKey: text(part.materialKey),
    thickness: text(part.thickness),
    quantity: text(part.quantity),
    width: text(part.width),
    height: text(part.height),
    margin: text(part.margin),
    gap: text(part.gap),
    allowRotation: part.allowRotation === true,
    price: text(part.price),
    cutter: text(part.cutter),
    clamp: text(part.clamp),
    clampSides: text(part.clampSides),
  })
  if (!id || !stockId || at === undefined || !snapshot.ok || !request.ok) return undefined
  // Compare against the snapshot at the time of the cut, since another
  // teammate may have changed the dimensions of the inventory entry later.
  // It was there to be cut, whatever anyone said about the shelf since.
  const match = checkPiece({ ...piece, ...snapshot.value, status: 'available', look: undefined }, request.value)
  if (match.kind !== 'match' || raw.orientation !== match.orientation) return undefined
  const estimatedValueCents = estimateValueCents(request.value)
  return {
    id,
    stockId,
    at,
    stock: snapshot.value,
    request: request.value,
    orientation: match.orientation,
    partAreaUm2: areaOf(request.value) * request.value.quantity,
    ...(estimatedValueCents === undefined ? {} : { estimatedValueCents }),
  }
}

async function toDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  // In chunks, because very long argument lists can overflow.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${blob.type};base64,${btoa(binary)}`
}

function fromDataUrl(url: string): File {
  const found = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url)
  if (!found) throw new TransferProblem('Unreadable photo.')
  const binary = atob(found[2])
  return new File([Uint8Array.from(binary, (c) => c.charCodeAt(0))], 'photo', { type: found[1] })
}

const list = (items: string[]): string =>
  items.slice(0, 5).join(', ') + (items.length > 5 ? ` and ${items.length - 5} more` : '')

/** "2 added. 1 skipped because you already have it: AL-001." */
export function describeTransfer(added: number, skipped: string[], read: ReadResult): string {
  const parts = [added === 1 ? '1 piece added.' : `${added} pieces added.`]
  if (skipped.length) parts.push(`${skipped.length} skipped because the ID is already here: ${list(skipped)}.`)
  return [...parts, describeProblems(read)].filter(Boolean).join(' ')
}

export function describeProblems(read: ReadResult): string {
  const parts: string[] = []
  if (read.rejected.length) parts.push(`${read.rejected.length} left out because of a problem. ${read.rejected[0]}`)
  if (read.photosDropped.length) parts.push(`Photo not usable for ${list(read.photosDropped)}.`)
  return parts.join(' ')
}
