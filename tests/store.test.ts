import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { MemoryStore } from '../src/data/store'
import { findMatches } from '../src/domain/match'
import { request } from './helpers'

const open = () => {
  const store = new MemoryStore('sample', sampleInventory())
  const data = () => {
    const state = store.getState()
    if (state.status !== 'ready') throw new Error('not ready')
    return state.data
  }
  const find = (id: string) => data().stock.find((s) => s.displayId === id)!
  return { store, data, find }
}
const req = request({ allowRotation: true })

describe('marking a piece as used', () => {
  it('moves the piece out of stock, records it once, and undoes both', async () => {
    const { store, data, find } = open()
    const before = findMatches(data().stock, req).matches.map((m) => m.stock.displayId)
    const reuse = await store.confirmReuse(find('AL-014'), req)
    expect(findMatches(data().stock, req).matches.map((m) => m.stock.displayId)).toEqual(['AL-021'])
    expect(data().history).toHaveLength(1)
    expect(reuse).toMatchObject({ orientation: 90, estimatedValueCents: 432, partAreaUm2: 14_400_000_000 })
    expect('photo' in reuse.stock).toBe(false)

    await store.undoReuse(reuse.id)
    expect(findMatches(data().stock, req).matches.map((m) => m.stock.displayId)).toEqual(before)
    expect(data().history).toEqual([])
    expect(data().stock).toHaveLength(5)

    await expect(store.undoReuse(reuse.id)).rejects.toMatchObject({ code: 'undone' })
    expect(data().stock).toHaveLength(5)
  })

  it('refuses a second confirm and an outdated one', async () => {
    const { store, data, find } = open()
    const seen = find('AL-014')
    const results = await Promise.allSettled([store.confirmReuse(seen, req), store.confirmReuse(seen, req)])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
    expect(data().history).toHaveLength(1)

    const other = find('AL-021')
    await store.updateStock(other.id, other.revision, { ...other, bin: 'A9' })
    await expect(store.confirmReuse(other, req)).rejects.toMatchObject({ code: 'changed' })
    expect(data().history).toHaveLength(1)
  })

  it('refuses a piece that does not fit, even if asked directly', async () => {
    const { store, find } = open()
    await expect(store.confirmReuse(find('AL-033'), req)).rejects.toMatchObject({ code: 'no-fit' })
  })

  it('locks used pieces against edits and removal', async () => {
    const { store, find } = open()
    await store.confirmReuse(find('AL-014'), req)
    const used = find('AL-014')
    await expect(store.updateStock(used.id, used.revision, used)).rejects.toMatchObject({ code: 'used' })
    await expect(store.removeStock(used.id, used.revision)).rejects.toMatchObject({ code: 'used' })
  })
})

describe('leftovers', () => {
  const left = (find: ReturnType<typeof open>['find'], widthUm: number, heightUm: number, displayId = 'AL-043') => ({
    ...find('AL-021'), displayId, widthUm, heightUm,
  })
  const cut = async () => {
    const all = open()
    const reuse = await all.store.confirmReuse(all.find('AL-021'), req) // 250 x 150 minus 180 x 80
    return { ...all, reuse }
  }

  it('links a leftover to the cut, and undo removes it with no extra piece', async () => {
    const { store, data, find, reuse } = await cut()
    await store.addStock(left(find, 240_000, 60_000), reuse.id)
    expect(find('AL-043')).toMatchObject({ cutFrom: reuse.id, status: 'available' })
    await store.undoReuse(reuse.id)
    expect(data().stock).toHaveLength(5)
    expect(find('AL-021').status).toBe('available')
  })

  it('refuses a leftover that could not exist', async () => {
    const { store, find, reuse } = await cut()
    const refuse = (w: number, h: number) =>
      expect(store.addStock(left(find, w, h), reuse.id)).rejects.toMatchObject({ code: 'leftover' })
    await refuse(251_000, 10_000) // longer than the piece was
    await refuse(250_000, 100_000) // 25,000 mm², but only 23,100 mm² is left
    await store.addStock(left(find, 250_000, 60_000), reuse.id) // 15,000 mm²
    await expect(store.addStock(left(find, 100_000, 90_000, 'AL-045'), reuse.id)).rejects.toMatchObject({ code: 'leftover' }) // 9,000 more would pass 23,100
    const other = { ...left(find, 10_000, 10_000, 'AL-044'), materialKey: 'hdpe' as const }
    await expect(store.addStock(other, reuse.id)).rejects.toMatchObject({ code: 'leftover' })
  })

  it('applies the same limit when a leftover is edited later', async () => {
    const { store, find, reuse } = await cut()
    await store.addStock(left(find, 240_000, 60_000), reuse.id)
    const saved = find('AL-043')
    await expect(store.updateStock(saved.id, saved.revision, left(find, 250_000, 140_000))).rejects.toMatchObject({ code: 'leftover' })
    await store.updateStock(saved.id, saved.revision, left(find, 230_000, 60_000))
    expect(find('AL-043').widthUm).toBe(230_000)
  })

  it('blocks undo while the leftover itself is in use', async () => {
    const { store, data, find, reuse } = await cut()
    await store.addStock(left(find, 240_000, 60_000), reuse.id)
    const small = await store.confirmReuse(find('AL-043'), request({ width: '50', height: '20' }))
    await expect(store.undoReuse(reuse.id)).rejects.toMatchObject({ code: 'leftover' })
    expect(data().history).toHaveLength(2)
    await store.undoReuse(small.id)
    await store.undoReuse(reuse.id)
    expect(data().stock).toHaveLength(5)
  })
})

describe('inventory changes', () => {
  it('keeps IDs unique regardless of case', async () => {
    const { store, find } = open()
    await expect(store.addStock({ ...find('AL-021'), displayId: ' al-014 ' })).rejects.toMatchObject({ code: 'duplicate-id' })
    const own = find('AL-021')
    await store.updateStock(own.id, own.revision, { ...own, widthUm: 1000 })
    expect(find('AL-021').widthUm).toBe(1000)
  })

  it('starts every sample from the same data', async () => {
    const first = open()
    await first.store.removeStock(first.find('AL-014').id, 1)
    expect(open().data().stock).toHaveLength(5)
  })
})
