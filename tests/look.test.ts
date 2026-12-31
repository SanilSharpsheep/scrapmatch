import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { compareWithHere } from '../src/components/scanned'
import { MemoryStore, type StoreData } from '../src/data/store'
import { readList, writeList } from '../src/data/transfer'
import { explainRejection } from '../src/domain/explain'
import { isMissing, isOnRack } from '../src/domain/look'
import { availableThicknesses, findMatches, isNearMiss, missingFits, smallerIfTurned } from '../src/domain/match'
import { describeMerge } from '../src/domain/merge'
import { stageLayout } from '../src/domain/stage'
import { rackLayout } from '../src/lib/rackLayout'
import { piece, request } from './helpers'

const NOW = Date.UTC(2026, 11, 30, 12)
beforeEach(() => vi.useFakeTimers({ now: NOW }))
afterEach(() => vi.useRealTimers())
const tick = (ms = 1000) => vi.advanceTimersByTime(ms)

const read = (s: MemoryStore): StoreData => {
  const state = s.getState()
  if (state.status !== 'ready') throw new Error('not ready')
  return state.data
}
const get = (s: MemoryStore, id = 'AL-1') => read(s).stock.find((x) => x.displayId === id)!
const input = (displayId = 'AL-1', widthMm = 250, bin = 'B2') => ({
  displayId, bin, materialKey: 'aluminum-6061-t6' as const, thicknessUm: 3175, widthUm: widthMm * 1000, heightUm: 150_000,
})
const send = async (from: MemoryStore, to: MemoryStore) => to.combine((await readList(await writeList(read(from)))).team!)
async function pair(...ids: string[]) {
  const [a, b] = [new MemoryStore('temporary'), new MemoryStore('temporary')]
  for (const id of ids.length ? ids : ['AL-1']) await a.addStock(input(id))
  await send(a, b)
  tick()
  return { a, b }
}
const agree = async (a: MemoryStore, b: MemoryStore) => {
  await send(a, b)
  await send(b, a)
  await send(a, b)
  const seen = (s: MemoryStore) => read(s).stock.map((x) => [x.displayId, x.bin, x.status, x.look, isMissing(x)]).sort()
  expect(seen(a)).toEqual(seen(b))
}

describe('a piece that was not there', () => {
  it('is passed over for the next one, and offered back', async () => {
    const s = new MemoryStore('temporary')
    await s.addStock(input('AL-1', 200))
    await s.addStock(input('AL-2', 300))
    tick()
    await s.noteLook(get(s), false)
    const result = findMatches(read(s).stock, request())
    expect(result.matches.map((m) => m.stock.displayId)).toEqual(['AL-2'])
    const [no] = result.rejections
    expect(no.reason).toBe('missing')
    expect(explainRejection(no, request())).toBe('Not in B2 when someone looked on Dec 30.')
    expect(missingFits(result, request()).map((m) => m.stock.displayId)).toEqual(['AL-1'])
    tick()
    await s.noteLook(get(s), true)
    expect(findMatches(read(s).stock, request()).matches.map((m) => m.stock.displayId)).toEqual(['AL-1', 'AL-2'])
  })

  it('is not suggested in any other way either', () => {
    const look = { at: 5, bin: 'Z9', found: false }
    const near = piece(189, 90, { look })
    const small = piece(90, 190, { look })
    const big = piece(300, 300)
    const result = findMatches([near, small, big], request())
    expect(result.rejections.some(isNearMiss)).toBe(false)
    expect(result.unlockedByRotation).toBe(0)
    expect(smallerIfTurned([near, small, big], request(), result.matches[0])).toBeUndefined()
    // It would only fit when turned, so it is not called an answer.
    expect(missingFits(result, request())).toEqual([])
    expect(missingFits(findMatches([small], request({ allowRotation: true })), request({ allowRotation: true }))).toHaveLength(1)
    expect(availableThicknesses([near, small], 'aluminum-6061-t6')).toEqual([])
    expect(rackLayout([near], { maxWidthPx: 500, maxPiecePx: 100 })).toEqual([])
    expect(stageLayout([near, big]).pieces).toHaveLength(1)
  })

  it('counts only where it was looked for, and until something newer is known', () => {
    const look = { at: 100, bin: 'B2', found: false }
    const base = piece(100, 100, { bin: 'B2', changedAt: 50, look })
    expect(isMissing(base)).toBe(true)
    expect(isMissing({ ...base, bin: 'C1' })).toBe(false)
    // Someone who fixes a typo has not seen the piece.
    expect(isMissing({ ...base, changedAt: 101 })).toBe(true)
    expect(isMissing({ ...base, restoredAt: 101 })).toBe(false)
    expect(isMissing({ ...base, look: { ...look, found: true } })).toBe(false)
    expect([isMissing({ ...base, status: 'used' }), isOnRack({ ...base, status: 'used' })]).toEqual([false, false])
  })

  it('works when the details came from a clock that runs ahead', async () => {
    const s = new MemoryStore('temporary', [piece(250, 150, { displayId: 'AL-1', changedAt: NOW + 60_000 })])
    await s.noteLook(get(s), false)
    expect(isMissing(get(s))).toBe(true)
    await s.updateStock(get(s).id, get(s).revision, input())
    expect(isMissing(get(s))).toBe(false)
  })

  it('refuses a stale, used or deleted piece, and changes nothing', async () => {
    const s = new MemoryStore('temporary')
    await s.addStock(input())
    const old = get(s)
    await s.noteLook(old, false)
    await expect(s.noteLook(old, true)).rejects.toMatchObject({ code: 'changed' })
    // The question was already open when someone else marked it.
    await expect(s.confirmReuse(old, request())).rejects.toThrow('AL-1 was just marked as not there.')
    await s.noteLook(get(s), true)
    await s.confirmReuse(get(s), request())
    await expect(s.noteLook(get(s), false)).rejects.toMatchObject({ code: 'used' })
    await expect(s.noteLook({ ...old, id: 'gone' }, false)).rejects.toMatchObject({ code: 'missing' })
  })

  it('says so when its label is scanned', async () => {
    const s = new MemoryStore('temporary')
    await s.addStock(input())
    await s.noteLook(get(s), false)
    expect(compareWithHere(input(), read(s).stock)).toMatchObject({ missing: true, warn: true })
    tick()
    await s.noteLook(get(s), true)
    expect(compareWithHere(input(), read(s).stock).missing).toBeUndefined()
  })
})

describe('changing the details of a piece that was not there', () => {
  it('fixing its size keeps the mark, moving it clears it', async () => {
    const s = new MemoryStore('temporary')
    await s.addStock(input())
    await s.noteLook(get(s), false)
    tick(86_400_000)
    await s.updateStock(get(s).id, get(s).revision, input('AL-1', 240))
    expect(isMissing(get(s))).toBe(true)
    // The date is still the day someone looked, not the day of the fix.
    expect(findMatches(read(s).stock, request()).rejections.map((r) => explainRejection(r, request()))).toEqual(['Not in B2 when someone looked on Dec 30.'])
    await s.updateStock(get(s).id, get(s).revision, input('AL-1', 240, 'C4'))
    expect(isMissing(get(s))).toBe(false)
    await s.updateStock(get(s).id, get(s).revision, input('AL-1', 240))
    expect(isMissing(get(s)), 'back on the first shelf').toBe(false)
  })

  it('is the same when a teammate fixes the size', async () => {
    const { a, b } = await pair()
    await a.noteLook(get(a), false)
    tick()
    await b.updateStock(get(b).id, get(b).revision, input('AL-1', 240))
    await agree(a, b)
    expect(get(a).widthUm).toBe(240_000)
    expect(isMissing(get(a))).toBe(true)
    // A fix made after a teammate found it does not lose that.
    tick()
    await a.noteLook(get(a), true)
    tick()
    await b.updateStock(get(b).id, get(b).revision, input('AL-1', 230))
    await agree(a, b)
    expect(get(a).widthUm).toBe(230_000)
    expect(isMissing(get(a))).toBe(false)
  })
})

describe('combining lists', () => {
  it('tells the other person, then tells them when it turns up', async () => {
    const { a, b } = await pair()
    await a.noteLook(get(a), false)
    const gone = await send(a, b)
    expect(gone).toMatchObject({ nowMissing: ['AL-1'], updated: [], nowFound: [] })
    expect(describeMerge(gone).text).toBe('Lists combined: 1 not found.')
    tick()
    await b.noteLook(get(b), true)
    expect(describeMerge(await send(b, a)).text).toBe('Lists combined: 1 back on the rack.')
    await agree(a, b)
    expect(isMissing(get(a))).toBe(false)
  })

  it('a teammate had moved it, which is why it was not there', async () => {
    const { a, b } = await pair()
    await b.updateStock(get(b).id, get(b).revision, input('AL-1', 250, 'C4'))
    tick()
    await a.noteLook(get(a), false)
    await agree(a, b)
    expect(get(a)).toMatchObject({ bin: 'C4', status: 'available' })
    expect(isMissing(get(a))).toBe(false)
  })

  it('a teammate had cut it, which is why it was not there', async () => {
    const { a, b } = await pair()
    const cut = await b.confirmReuse(get(b), request())
    tick()
    await a.noteLook(get(a), false)
    expect(await send(b, a)).toMatchObject({ nowUsed: ['AL-1'], nowMissing: [], nowFound: [] })
    await agree(a, b)
    expect(get(a).status).toBe('used')
    tick()
    // Undoing the cut puts it back, so the old look no longer counts.
    await a.undoReuse(cut.id)
    await agree(a, b)
    expect(isMissing(get(b))).toBe(false)
    expect(isOnRack(get(b))).toBe(true)
  })

  it('a deleted piece stays deleted, unless someone found it after that', async () => {
    const { a, b } = await pair('AL-1', 'AL-2')
    for (const id of ['AL-1', 'AL-2']) await a.removeStock(get(a, id).id, get(a, id).revision)
    tick()
    await b.noteLook(get(b, 'AL-1'), false)
    await b.noteLook(get(b, 'AL-2'), true)
    await agree(a, b)
    expect(read(a).stock.map((s) => s.displayId)).toEqual(['AL-2'])
  })

  it('a delete that someone overruled by finding the piece stays overruled when it goes missing later', async () => {
    const { a, b } = await pair()
    const c = new MemoryStore('temporary')
    await send(a, c)
    await a.removeStock(get(a).id, get(a).revision)
    tick()
    await b.noteLook(get(b), true)
    tick()
    await send(b, c)
    tick()
    await c.noteLook(get(c), false)
    const files = await Promise.all([a, b, c].map(async (s) => (await readList(await writeList(read(s)))).team!))
    for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      const all = new MemoryStore('temporary')
      for (const i of order) await all.combine(files[i])
      expect(read(all).stock.map(isMissing), order.join()).toEqual([true])
    }
  })

  it('a look at the old shelf does not undo a look at the new one', async () => {
    const { a, b } = await pair()
    await b.updateStock(get(b).id, get(b).revision, input('AL-1', 250, 'C4'))
    tick()
    await b.noteLook(get(b), false)
    tick()
    await a.noteLook(get(a), false)
    expect(await send(a, b)).toMatchObject({ nowFound: [] })
    expect(isMissing(get(b))).toBe(true)
    await agree(a, b)
    expect(get(a).bin).toBe('C4')
    expect(isMissing(get(a))).toBe(true)
  })

  it('a mark that was cleared stays cleared when the clock there runs ahead', async () => {
    const { a, b } = await pair()
    vi.setSystemTime(Date.now() + 3_600_000)
    await a.noteLook(get(a), false)
    // Moved away and back, so the mark is about the right shelf but too old.
    await a.updateStock(get(a).id, get(a).revision, input('AL-1', 250, 'C4'))
    await a.updateStock(get(a).id, get(a).revision, input('AL-1'))
    const file = await writeList(read(a))
    vi.setSystemTime(Date.now() - 3_600_000)
    await b.combine((await readList(file)).team!)
    expect(isMissing(get(b))).toBe(false)
  })

  it('says when a new piece is already marked', async () => {
    const { a } = await pair()
    await a.noteLook(get(a), false)
    expect(describeMerge(await send(a, new MemoryStore('temporary'))).text).toBe('Lists combined: 1 added, 1 not found.')
  })

  it('keeps the note when an older version, which drops it, sends the list back', async () => {
    const { a } = await pair()
    await a.noteLook(get(a), false)
    const file = JSON.parse(await writeList(read(a)))
    for (const p of file.pieces) delete p.look
    await a.combine((await readList(JSON.stringify(file))).team!)
    expect(isMissing(get(a))).toBe(true)
  })

  it('leaves out a damaged note and keeps the piece', async () => {
    const { a } = await pair()
    await a.noteLook(get(a), false)
    for (const look of [null, 'x', {}, { at: 1, bin: 'B2' }, { at: 'x', bin: 'B2', found: false }, { at: 1, bin: 7, found: true }]) {
      const file = JSON.parse(await writeList(read(a)))
      file.pieces[0].look = look
      const { team, rejected } = await readList(JSON.stringify(file))
      expect([team!.stock.length, team!.stock[0].look, rejected]).toEqual([1, undefined, []])
    }
  })

  it('three people always end up agreeing, and no cut is lost', async () => {
    let seed = 5
    const random = (max: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return Math.floor((seed / 2 ** 32) * max)
    }
    let marked = 0
    for (let round = 0; round < 500; round++) {
      const { a, b } = await pair('S-1', 'S-2', 'S-3')
      const c = new MemoryStore('temporary')
      await send(a, c)
      const people = [a, b, c]
      const real = new Set<string>()
      for (let step = 0; step < 30; step++) {
        tick()
        const who = people[random(3)]
        const { stock, history } = read(who)
        const any = stock[random(stock.length)]
        const action = random(9)
        try {
          if (action <= 2 && any) await who.noteLook(any, random(3) === 0)
          else if (action === 3 && any) real.add((await who.confirmReuse(any, request())).id)
          else if (action === 4 && history.length) real.delete((await who.undoReuse(history[random(history.length)].id)).id)
          else if (action === 5 && any) await who.updateStock(any.id, any.revision, input(any.displayId, 190 + random(60), `B${random(3)}`))
          else if (action === 6 && any && random(4) === 0) await who.removeStock(any.id, any.revision)
          else if (action >= 7) await send(people[random(3)], who)
        } catch {
          /* A refused action is fine. */
        }
      }
      for (const [from, to] of [[a, b], [b, c], [c, a], [a, b], [b, c]]) {
        tick()
        await send(from, to)
      }
      const seen = (s: MemoryStore) => read(s).stock.map((x) => [x.id, x.bin, x.status, x.look, isMissing(x)]).sort()
      expect(seen(b), `round ${round}`).toEqual(seen(a))
      expect(seen(c), `round ${round}`).toEqual(seen(a))
      const kept = new Set(read(a).history.flatMap((r) => [r.id, ...(r.also ?? []).map((u) => u.id)]))
      expect([...real].filter((id) => !kept.has(id)), `round ${round}`).toEqual([])
      marked += read(a).stock.filter(isMissing).length
    }
    expect(marked).toBeGreaterThan(30)
  })
})
