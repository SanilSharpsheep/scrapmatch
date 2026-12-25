import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStore, type StoreData } from '../src/data/store'
import { describeMerge } from '../src/domain/merge'
import { piece, request } from './helpers'

const read = (s: MemoryStore): StoreData => {
  const state = s.getState()
  if (state.status !== 'ready') throw new Error('not ready')
  return state.data
}
const find = (s: MemoryStore, id: string) => read(s).stock.find((x) => x.displayId === id)
const input = (displayId: string, widthMm = 250, bin = 'A1') => ({
  displayId, bin, materialKey: 'aluminum-6061-t6' as const, thicknessUm: 3175, widthUm: widthMm * 1000, heightUm: 150_000,
})
/** Each person opens the other's list. */
const swap = async (a: MemoryStore, b: MemoryStore) => {
  const sent = structuredClone(read(b))
  const one = await a.combine(sent)
  const two = await b.combine(structuredClone(read(a)))
  return [one, two]
}
/** Everything that should match. Revisions are private to each device. */
const shape = (s: MemoryStore) => ({
  stock: read(s).stock.map((x) => JSON.stringify({ ...x, revision: 0 }, Object.keys(x).sort())).sort(),
  history: read(s).history.map((r) => r.id).sort(),
})

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())
const tick = () => vi.advanceTimersByTime(1000)

/** Two people who start from the same list. */
async function pair(...ids: string[]) {
  const a = new MemoryStore('temporary')
  const b = new MemoryStore('temporary')
  for (const id of ids) await a.addStock(input(id))
  await b.combine(structuredClone(read(a)))
  tick()
  return { a, b }
}

describe('combining two lists', () => {
  it('shares new pieces and takes the latest details', async () => {
    const { a, b } = await pair('AL-1')
    await b.addStock(input('AL-2'))
    const mine = find(a, 'AL-1')!
    await a.updateStock(mine.id, mine.revision, input('AL-1', 250, 'OLD'))
    tick()
    const theirs = find(b, 'AL-1')!
    await b.updateStock(theirs.id, theirs.revision, input('AL-1', 250, 'NEW'))
    const [report] = await swap(a, b)
    expect(report).toMatchObject({ added: ['AL-2'], updated: ['AL-1'] })
    expect(find(a, 'AL-1')!.bin).toBe('NEW')
    expect(shape(a)).toEqual(shape(b))
  })

  it('never loses a use to a later edit by someone who did not know', async () => {
    const { a, b } = await pair('AL-1')
    await a.confirmReuse(find(a, 'AL-1')!, request())
    tick()
    const theirs = find(b, 'AL-1')!
    await b.updateStock(theirs.id, theirs.revision, input('AL-1', 250, 'MOVED'))
    const [, forB] = await swap(a, b)
    for (const s of [a, b]) expect(find(s, 'AL-1')).toMatchObject({ status: 'used', bin: 'MOVED' })
    expect(forB.nowUsed).toEqual(['AL-1'])
    expect(shape(a)).toEqual(shape(b))
  })

  it('keeps the earlier use when two people used the same piece, and says so', async () => {
    const { a, b } = await pair('AL-1')
    const first = await b.confirmReuse(find(b, 'AL-1')!, request({ partName: 'First' }))
    tick()
    await a.confirmReuse(find(a, 'AL-1')!, request({ partName: 'Second' }))
    const [report] = await swap(a, b)
    expect(report.usedTwice).toEqual(['AL-1'])
    expect(describeMerge(report)).toMatchObject({ needsAttention: true })
    for (const s of [a, b]) expect(read(s).history.map((r) => r.id)).toEqual([first.id])
  })

  it('an old copy cannot bring back a deleted piece or an undone use', async () => {
    const { a, b } = await pair('AL-1', 'AL-2')
    const reuse = await a.confirmReuse(find(a, 'AL-1')!, request())
    await swap(a, b)
    const old = structuredClone(read(b))
    tick()
    await a.undoReuse(reuse.id)
    const two = find(a, 'AL-2')!
    await a.removeStock(two.id, two.revision)
    await a.combine(old)
    expect(find(a, 'AL-1')!.status).toBe('available')
    expect(find(a, 'AL-2')).toBeUndefined()
    expect(read(a).history).toEqual([])
  })

  it('a piece someone used stays in history even if someone else deleted it', async () => {
    const { a, b } = await pair('AL-1')
    await a.confirmReuse(find(a, 'AL-1')!, request())
    tick()
    const theirs = find(b, 'AL-1')!
    await b.removeStock(theirs.id, theirs.revision)
    await swap(a, b)
    for (const s of [a, b]) expect(find(s, 'AL-1')!.status).toBe('used')
  })

  it('leaves out a different piece that carries the same written ID', async () => {
    const a = new MemoryStore('temporary', [piece(250, 150, { displayId: 'AL-001' })])
    const b = new MemoryStore('temporary', [piece(90, 90, { displayId: 'al-001' })])
    const [report, other] = await swap(a, b)
    expect(report.sameId).toEqual(['al-001'])
    expect(other.sameId).toEqual(['AL-001'])
    expect(read(a).stock).toHaveLength(1)
    expect(find(a, 'AL-001')!.widthUm).toBe(250_000)
    expect(describeMerge(report).text).toContain('Rename one')
  })

  it('rejects concurrent leftovers that together exceed the remaining area', async () => {
    const { a, b } = await pair('AL-1')
    const cut = await a.confirmReuse(find(a, 'AL-1')!, request())
    await swap(a, b)
    await a.addStock(input('A', 100), cut.id)
    await b.addStock(input('B', 100), cut.id)
    const before = shape(a)
    await expect(a.combine(read(b))).rejects.toThrow(/left after this cut/)
    expect(shape(a)).toEqual(before)
  })

  it('does not import a leftover if a duplicate written ID blocks its parent', async () => {
    const { a, b } = await pair()
    await a.addStock(input('B1'))
    const parent = await b.addStock(input('B1'))
    const cut = await b.confirmReuse(parent, request())
    await b.addStock(input('B2', 50), cut.id)
    await expect(a.combine(read(b))).rejects.toThrow(/B1/)
    expect(read(a).stock.map((s) => s.displayId)).toEqual(['B1'])
  })

  it('rejects a stale review without losing a more recent edit', async () => {
    const { a, b } = await pair('AL-1')
    const reviewed = structuredClone(read(a))
    await a.addStock(input('AL-2'))
    await b.addStock(input('AL-3'))
    await expect(a.combine(read(b), reviewed)).rejects.toThrow('changed during review')
    expect(read(a).stock.map((s) => s.displayId)).toEqual(['AL-1', 'AL-2'])
  })

  it('always agrees afterwards, whatever two people did', async () => {
    let seed = 4242
    // The low bits of this generator repeat in short cycles, so use the high ones.
    const random = (max: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return Math.floor((seed / 2 ** 32) * max)
    }
    let uses = 0
    let conflicts = 0
    for (let round = 0; round < 60; round++) {
      const { a, b } = await pair('S-1', 'S-2', 'S-3', 'S-4')
      for (let exchange = 0; exchange < 3; exchange++) {
        for (let step = 0; step < 10; step++) {
          tick()
          const isA = random(2) === 0
          const s = isA ? a : b
          const { stock, history } = read(s)
          const any = stock[random(Math.max(1, stock.length))]
          try {
            const action = random(6)
            if (action === 0) await s.addStock(input(`${isA ? 'A' : 'B'}-${round}-${exchange}-${step}`))
            else if (action === 1 && any) await s.updateStock(any.id, any.revision, input(any.displayId, 190 + random(60), `B${random(9)}`))
            else if (action === 2 && any) { await s.confirmReuse(any, request()); uses += 1 }
            else if (action === 3 && history.length) await s.undoReuse(history[random(history.length)].id)
            else if (action === 4 && any && random(3) === 0) await s.removeStock(any.id, any.revision)
            else if (action === 5 && history.length) {
              const cut = history[random(history.length)]
              await s.addStock({ ...input(`L-${isA ? 'A' : 'B'}-${round}-${exchange}-${step}`), widthUm: 100_000, heightUm: 20_000 }, cut.id)
            }
          } catch {
            /* A refused action is fine. The lists only have to agree. */
          }
        }
        tick()
        const [one] = await swap(a, b)
        conflicts += one.usedTwice.length
        expect(shape(a)).toEqual(shape(b))
        const before = shape(a)
        const again = await a.combine(structuredClone(read(b)))
        expect(shape(a)).toEqual(before)
        expect(Object.values(again).flat()).toEqual([])
        // Every used piece has exactly one use, and every leftover has its cut.
        const { stock, history } = read(a)
        expect(stock.filter((x) => x.status === 'used').map((x) => x.id).sort()).toEqual(history.map((r) => r.stockId).sort())
        for (const x of stock) if (x.cutFrom) expect(history.some((r) => r.id === x.cutFrom)).toBe(true)
      }
    }
    expect(uses).toBeGreaterThan(50)
    expect(conflicts).toBeGreaterThan(5)
  })
})
