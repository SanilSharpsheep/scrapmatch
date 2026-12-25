import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { MemoryStore } from '../src/data/store'
import type { Stock } from '../src/domain/types'
import { describeTransfer, MAX_PIECES, readList, writeList } from '../src/data/transfer'
import { request } from './helpers'

const keep = async (file: File): Promise<Blob> => file
const good = { displayId: 'AL-050', materialKey: 'acrylic', thickness: '3', width: '10', height: '20', bin: 'A1' }
const file = (pieces: unknown, extra = {}) => JSON.stringify({ app: 'scrapmatch', version: 1, pieces, ...extra })

describe('sharing a list with a file', () => {
  it('brings back a whole list exactly, uses and photos included', async () => {
    const photo = new Blob([new Uint8Array([1, 2, 250, 255])], { type: 'image/jpeg' })
    const stock = sampleInventory().map((s, i) => (i === 0 ? { ...s, widthUm: 100_125, photo, sizeFrom: 'photo' as const } : s))
    const from = new MemoryStore('temporary', stock)
    await from.confirmReuse(stock[1], request({ quantity: '1', price: '12.34' }))
    const state = from.getState()
    if (state.status !== 'ready') throw new Error('not ready')
    const { team, rejected, photosDropped } = await readList(await writeList(state.data), keep)
    expect([rejected, photosDropped]).toEqual([[], []])
    expect(team!.history).toEqual(state.data.history)

    const to = new MemoryStore('temporary')
    const report = await to.combine(team!)
    expect(report.added).toHaveLength(5)
    const copy = to.getState()
    const plain = (list: Stock[]) => list.map((s) => ({ ...s, photo: undefined, revision: 0 }))
    expect(copy.status === 'ready' && plain(copy.data.stock)).toEqual(plain(state.data.stock))
    const sent = team!.stock[0].photo!
    expect([...new Uint8Array(await sent.arrayBuffer())]).toEqual([1, 2, 250, 255])
  })

  it('does not believe a file about totals, times or odd IDs', async () => {
    const from = new MemoryStore('temporary', sampleInventory())
    await from.confirmReuse(sampleInventory()[1], request())
    const state = from.getState()
    if (state.status !== 'ready') throw new Error('not ready')
    const raw = JSON.parse(await writeList(state.data))
    raw.uses[0].partAreaUm2 = 9e15
    raw.uses.push({ ...raw.uses[0], uid: 'other', piece: 'nobody' }, { uid: '<b>' }, null)
    raw.pieces[0].changedAt = 9e15
    raw.pieces[2].uid = '../../x'
    raw.removed = [{ id: 'ok-1', at: 5 }, { id: 'a b', at: 5 }, { id: 'ok-2', at: 'soon' }, 4]
    const { team, rejected } = await readList(JSON.stringify(raw), keep)
    expect(team!.history).toHaveLength(1)
    expect(team!.history[0].partAreaUm2).toBe(14_400_000_000)
    expect(team!.stock[0].changedAt).toBeLessThanOrEqual(Date.now())
    expect(rejected).toEqual(['AL-033: This entry is damaged.'])
    expect(team!.removed).toEqual([{ id: 'ok-1', at: 5 }])
  })

  it.each(['bad width', 'wrong direction', 'duplicate use', 'missing uses', 'wrong units', 'missing parent'])(
    'does not offer used or untraceable stock after import (%s)', async (damage) => {
      const from = new MemoryStore('temporary', sampleInventory())
      await from.confirmReuse(sampleInventory()[1], request())
      const state = from.getState()
      if (state.status !== 'ready') throw new Error('not ready')
      const raw = JSON.parse(await writeList(state.data))
      switch (damage) {
        case 'bad width': raw.uses[0].part.width = '9000'; break
        case 'wrong direction': raw.uses[0].orientation = 45; break
        case 'duplicate use': raw.uses.push(raw.uses[0]); break
        case 'missing uses': delete raw.uses; break
        case 'wrong units': raw.units = 'in'; break
        case 'missing parent': raw.pieces[0].cutFrom = 'missing'; break
      }
      await expect(readList(JSON.stringify(raw))).rejects.toThrow('Nothing was changed')
    },
  )

  it('refuses files that are not its own', async () => {
    for (const bad of ['', 'hello', 'null', '[]', '{}', '{"app":"other","version":1,"pieces":[]}', file('x')]) {
      await expect(readList(bad, keep)).rejects.toThrow('not a ScrapMatch file')
    }
    await expect(readList(file([], { version: 3 }), keep)).rejects.toThrow('different version')
    await expect(readList(file(Array(MAX_PIECES + 1).fill(good)), keep)).rejects.toThrow('more than')
  })

  it('checks every piece like the form does and keeps the good ones', async () => {
    const bad = [{ ...good, width: '-1' }, { ...good, materialKey: 'gold' }, { ...good, thickness: 3 }, { ...good, bin: ' ' }, null, 7]
    const read = await readList(file([good, ...bad]), keep)
    expect(read.pieces).toHaveLength(1)
    expect(read.rejected).toHaveLength(6)
    expect(read.rejected[0]).toBe('AL-050: Use a number that is not negative.')
  })

  it('keeps a piece when only its photo is bad', async () => {
    const photo = 'data:text/html;base64,PGI+'
    const read = await readList(file([{ ...good, photo }]), keep)
    expect(read.pieces).toHaveLength(1)
    expect(read.pieces[0].photo).toBeUndefined()
    expect(read.photosDropped).toEqual(['AL-050'])
  })

  it('never replaces a piece that is already here', async () => {
    const store = new MemoryStore('temporary', sampleInventory())
    const read = await readList(file([{ ...good, displayId: 'al-014' }, good, good]), keep)
    const { added, skipped } = await store.addMany(read.pieces)
    expect(added.map((s) => s.displayId)).toEqual(['AL-050'])
    expect(skipped).toEqual(['al-014', 'AL-050'])
    const state = store.getState()
    const original = state.status === 'ready' && state.data.stock.find((s) => s.displayId === 'AL-014')
    expect(original).toMatchObject({ widthUm: 100_000, materialKey: 'aluminum-6061-t6' })
    expect(describeTransfer(1, skipped, read)).toBe(
      '1 piece added. 2 skipped because the ID is already here: al-014, AL-050.',
    )
  })
})
