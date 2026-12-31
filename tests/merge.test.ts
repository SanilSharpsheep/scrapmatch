import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryStore, type StoreData } from '../src/data/store'
import { readList, writeList } from '../src/data/transfer'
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
        const cuts = history.flatMap((r) => [r, ...(r.also ?? [])])
        for (const x of stock) if (x.cutFrom) expect(cuts.some((r) => r.id === x.cutFrom)).toBe(true)
      }
    }
    expect(uses).toBeGreaterThan(50)
    expect(conflicts).toBeGreaterThan(5)
  })
})

/** Through a real file, the way teammates do it. */
const send = async (from: MemoryStore, to: MemoryStore) => {
  const { team, rejected } = await readList(await writeList(read(from)), async (f) => f)
  expect(rejected).toEqual([])
  return to.combine(team!)
}
const status = (s: MemoryStore, id: string) => find(s, id)?.status
const cutFor = (partName: string) => request({ partName })

describe('two people cut the same piece', () => {
  it('keeps the later cut when the earlier one was a mistake and is undone', async () => {
    const { a, b } = await pair('AL-1')
    const wrong = await a.confirmReuse(find(a, 'AL-1')!, cutFor('Mistake'))
    tick()
    await b.confirmReuse(find(b, 'AL-1')!, cutFor('Real cut'))
    tick()
    expect((await send(a, b)).usedTwice).toEqual(['AL-1'])
    // The person whose cut is set aside hears about it too.
    expect((await send(b, a)).usedTwice).toEqual(['AL-1'])
    expect((await send(b, a)).usedTwice).toEqual([])
    const undone = await a.undoReuse(wrong.id)
    expect(undone.also?.[0].request.partName).toBe('Real cut')
    expect(status(a, 'AL-1')).toBe('used')
    expect(read(a).history.map((r) => r.request.partName)).toEqual(['Real cut'])
    await send(a, b)
    await send(b, a)
    for (const s of [a, b]) {
      expect(status(s, 'AL-1')).toBe('used')
      expect(read(s).history.map((r) => r.request.partName)).toEqual(['Real cut'])
    }
  })

  it('keeps it even when the mistake was undone before the lists met again', async () => {
    const { a, b } = await pair('AL-1')
    const wrong = await a.confirmReuse(find(a, 'AL-1')!, cutFor('Mistake'))
    const c = new MemoryStore('temporary')
    await send(a, c) // the file saved before the undo
    tick()
    await a.undoReuse(wrong.id)
    tick()
    await b.confirmReuse(find(b, 'AL-1')!, cutFor('Real cut'))
    await send(c, b)
    await send(b, a)
    await send(a, b)
    expect([status(a, 'AL-1'), status(b, 'AL-1')]).toEqual(['used', 'used'])
    expect(read(b).history.map((r) => r.request.partName)).toEqual(['Real cut'])
  })

  it('brings the leftover back with the real cut, whichever way the lists were combined', async () => {
    for (const bothFirst of [false, true]) {
      const { a, b } = await pair('AL-1')
      const wrong = await a.confirmReuse(find(a, 'AL-1')!, cutFor('Mistake'))
      tick()
      const real = await b.confirmReuse(find(b, 'AL-1')!, cutFor('Real cut'))
      await b.addStock({ ...input('AL-2'), widthUm: 100_000, heightUm: 60_000 }, real.id)
      await send(b, a)
      if (bothFirst) await send(a, b)
      // It can be corrected while its cut waits.
      const waiting = find(a, 'AL-2')!
      tick()
      await a.updateStock(waiting.id, waiting.revision, { ...input('AL-2', 250, 'D4'), widthUm: 100_000, heightUm: 60_000 })
      await a.undoReuse(wrong.id)
      await send(a, b)
      await send(b, a)
      expect(shape(a)).toEqual(shape(b))
      for (const s of [a, b]) expect(find(s, 'AL-2')).toMatchObject({ cutFrom: real.id, status: 'available', bin: 'D4' })
      // The usual guard still knows where it came from.
      await a.confirmReuse(find(a, 'AL-2')!, request({ width: '50', height: '40' }))
      await expect(a.undoReuse(real.id)).rejects.toMatchObject({ code: 'leftover' })
    }
  })

  it('does not report a cut of a piece that was left out because of its ID', async () => {
    const { a, b } = await pair('AL-1')
    await a.confirmReuse(find(a, 'AL-1')!, cutFor('One'))
    tick()
    await b.confirmReuse(find(b, 'AL-1')!, cutFor('Two'))
    await send(b, a)
    const c = new MemoryStore('temporary')
    await c.addStock(input('AL-1', 200))
    expect(await send(a, c)).toMatchObject({ sameId: ['AL-1'], usedTwice: [] })
  })

  it('refuses a file whose set-aside cut is damaged', async () => {
    const { a, b } = await pair('AL-1')
    await a.confirmReuse(find(a, 'AL-1')!, cutFor('One'))
    tick()
    await b.confirmReuse(find(b, 'AL-1')!, cutFor('Two'))
    await send(a, b)
    const file = JSON.parse(await writeList(read(b)))
    file.uses[0].also[0].part.width = 'x'
    await expect(readList(JSON.stringify(file), async (f) => f)).rejects.toThrow('Nothing was changed')
  })
})

describe('undoing on one device, changing on another', () => {
  it('does not put an old size and shelf back over newer ones', async () => {
    const { a, b } = await pair('AL-1')
    const use = await a.confirmReuse(find(a, 'AL-1')!, request())
    tick()
    const mine = find(b, 'AL-1')!
    await b.updateStock(mine.id, mine.revision, input('AL-1', 190, 'C3'))
    tick()
    await a.undoReuse(use.id)
    await send(b, a)
    await send(a, b)
    for (const s of [a, b]) expect(find(s, 'AL-1')).toMatchObject({ bin: 'C3', widthUm: 190_000, status: 'available' })
  })

  it('brings a piece back that a teammate deleted while it was in use', async () => {
    const { a, b } = await pair('AL-1')
    const use = await a.confirmReuse(find(a, 'AL-1')!, request())
    tick()
    await b.removeStock(find(b, 'AL-1')!.id, find(b, 'AL-1')!.revision)
    tick()
    await a.undoReuse(use.id)
    await send(b, a)
    await send(a, b)
    expect([status(a, 'AL-1'), status(b, 'AL-1')]).toEqual(['available', 'available'])
  })

  it('says so when a piece is whole again but its leftover was already used', async () => {
    const { a, b } = await pair('AL-1')
    const use = await a.confirmReuse(find(a, 'AL-1')!, request())
    await a.addStock({ ...input('AL-2'), widthUm: 100_000, heightUm: 60_000 }, use.id)
    await send(a, b)
    tick()
    await b.confirmReuse(find(b, 'AL-2')!, request({ width: '50', height: '40' }))
    tick()
    await a.undoReuse(use.id)
    const report = await send(b, a)
    expect(report.leftoverUsed).toEqual(['AL-2'])
    expect(describeMerge(report)).toMatchObject({ needsAttention: true })
    expect(describeMerge(report).text).toContain('Check the rack: AL-2.')
  })
})

describe('renamed pieces', () => {
  const rename = async (s: MemoryStore, from: string, to: string) => {
    tick()
    const x = find(s, from)!
    await s.updateStock(x.id, x.revision, { ...input(to), widthUm: x.widthUm })
  }
  it('takes a rename and a new piece with the old ID in one go', async () => {
    const { a, b } = await pair('AL-1')
    await rename(a, 'AL-1', 'AL-1B')
    const fresh = await a.addStock(input('AL-1', 200))
    const use = await a.confirmReuse(fresh, request())
    await a.addStock({ ...input('AL-9'), widthUm: 100_000, heightUm: 20_000 }, use.id)
    const report = await send(a, b)
    expect(report).toMatchObject({ sameId: [], updated: ['AL-1B'], added: ['AL-1', 'AL-9'] })
    expect(shape(b)).toEqual(shape(a))
  })
  it('takes two swapped IDs', async () => {
    const { a, b } = await pair('AL-1', 'AL-2')
    await rename(a, 'AL-1', 'TEMP')
    await rename(a, 'AL-2', 'AL-1')
    await rename(a, 'TEMP', 'AL-2')
    expect((await send(a, b)).sameId).toEqual([])
    expect(shape(b)).toEqual(shape(a))
  })
  it('still refuses two different pieces with one ID', async () => {
    const { a, b } = await pair('AL-1', 'AL-2')
    await rename(a, 'AL-1', 'AL-7')
    await b.addStock(input('AL-7', 199))
    expect((await send(a, b)).sameId).toEqual(['AL-7'])
    expect(read(b).stock.map((x) => x.displayId).sort()).toEqual(['AL-1', 'AL-2', 'AL-7'])
    expect(find(b, 'AL-7')!.widthUm).toBe(199_000)
  })
})

it('reports a newer photo as an update', async () => {
  const { a, b } = await pair('AL-1')
  const x = find(a, 'AL-1')!
  await a.updateStock(x.id, x.revision, { ...input('AL-1'), photo: new Blob(['one'], { type: 'image/jpeg' }) })
  await send(a, b)
  tick()
  const y = find(a, 'AL-1')!
  await a.updateStock(y.id, y.revision, { ...input('AL-1'), photo: new Blob(['two'], { type: 'image/jpeg' }) })
  expect((await send(a, b)).updated).toEqual(['AL-1'])
  expect(await find(b, 'AL-1')!.photo!.text()).toBe('two')
})

it('three people: a cut that nobody undid is never lost', async () => {
  let seed = 77
  const random = (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * max)
  }
  let twice = 0
  for (let round = 0; round < 300; round++) {
    const { a, b } = await pair('S-1', 'S-2', 'S-3')
    const c = new MemoryStore('temporary')
    await send(a, c)
    const people = [a, b, c]
    const real = new Set<string>()
    const leftovers: { id: string; cut: string }[] = []
    for (let step = 0; step < 30; step++) {
      tick()
      const who = people[random(3)]
      const { stock, history } = read(who)
      const any = stock[random(stock.length)]
      const action = random(7)
      try {
        if (action <= 1 && any) real.add((await who.confirmReuse(any, request())).id)
        else if (action === 2 && history.length) real.delete((await who.undoReuse(history[random(history.length)].id)).id)
        else if (action === 3 && any) await who.updateStock(any.id, any.revision, input(any.displayId, 190 + random(60)))
        else if (action === 4 && history.length) {
          const cut = history[random(history.length)].id
          const { id } = await who.addStock({ ...input(`L-${round}-${step}`), widthUm: 100_000, heightUm: 20_000 }, cut)
          leftovers.push({ id, cut })
        }
        else if (action >= 5) twice += (await send(people[random(3)], who)).usedTwice.length
      } catch {
        /* A refused action is fine. */
      }
    }
    for (const [from, to] of [[a, b], [b, c], [c, a], [a, b], [b, c]]) {
      tick()
      await send(from, to)
    }
    expect(shape(b)).toEqual(shape(a))
    expect(shape(c)).toEqual(shape(a))
    const kept = new Set(read(a).history.flatMap((r) => [r.id, ...(r.also ?? []).map((u) => u.id)]))
    expect([...real].filter((id) => !kept.has(id)), `round ${round}`).toEqual([])
    expect([...kept].filter((id) => !real.has(id)), `round ${round}`).toEqual([])
    // What was left of a cut that still stands is still there, and still knows its cut.
    for (const x of leftovers) if (real.has(x.cut)) expect(read(a).stock.find((s) => s.id === x.id)?.cutFrom, `round ${round}`).toBe(x.cut)
  }
  expect(twice).toBeGreaterThan(20)
})
