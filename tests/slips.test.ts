import { describe, expect, it } from 'vitest'
import { CUTTER_ROOM_UM, findMatches, roomBeside, smallerIfTurned } from '../src/domain/match'
import { maybeMillimeters, sameLocation, type StockDraft } from '../src/domain/request'
import { piece, request } from './helpers'

const typed = (changes: Partial<StockDraft>): StockDraft => ({
  displayId: 'AL-1', materialKey: 'aluminum-6061-t6', thickness: '1/8', width: '12', height: '6', bin: 'Shelf 1', unit: 'in', ...changes,
})

describe('millimeters typed as inches', () => {
  it('spots them and gives the exact millimeters', () => {
    expect(maybeMillimeters(typed({ thickness: '3', width: '300', height: '150' }))).toEqual({ thicknessUm: 3000, widthUm: 300_000, heightUm: 150_000 })
  })
  it('keeps a thickness that only makes sense in inches', () => {
    for (const thickness of ['1/8', '0.125'])
      expect(maybeMillimeters(typed({ thickness, width: '300', height: '150' }))).toEqual({ thicknessUm: 3175, widthUm: 300_000, heightUm: 150_000 })
  })
  it('keeps sides that only make sense in inches', () => {
    expect(maybeMillimeters(typed({ thickness: '3' }))).toEqual({ thicknessUm: 3000, widthUm: 304_800, heightUm: 152_400 })
  })
  it('leaves believable inches, millimeters and unfinished forms alone', () => {
    expect(maybeMillimeters(typed({}))).toBeUndefined()
    expect(maybeMillimeters(typed({ width: '96', height: '48', thickness: '2' }))).toBeUndefined()
    expect(maybeMillimeters(typed({ unit: 'mm', thickness: '3', width: '3000', height: '1500' }))).toBeUndefined()
    expect(maybeMillimeters(typed({ width: '300', height: '' }))).toBeUndefined()
  })
})

describe('one name per place', () => {
  it('uses the spelling already there', () => {
    expect(sameLocation('shelf1', ['Bin 2', 'Shelf 1'])).toBe('Shelf 1')
    expect(sameLocation('rack b/bin 2', ['Rack B / Bin 2'])).toBe('Rack B / Bin 2')
    expect(sameLocation('shelf1', ['Shelf 1', 'shelf1'])).toBe('shelf1')
  })
  it('never joins places that are really different', () => {
    expect(sameLocation('Bin 11', ['Bin 1 1', 'Bin 1'])).toBe('Bin 11')
    expect(sameLocation('Shelf 1-1', ['Shelf 11'])).toBe('Shelf 1-1')
    expect(sameLocation('Shelf 3', [])).toBe('Shelf 3')
  })
})

describe('a smaller piece when turned', () => {
  const big = piece(300, 150, { id: 'big' })
  const small = piece(100, 200, { id: 'small' })
  const part = request({ width: '180', height: '80', margin: '5', allowRotation: false })
  it('is found only when turning saves a bigger piece', () => {
    const best = findMatches([big, small], part).matches[0]
    expect(best.stock.id).toBe('big')
    expect(smallerIfTurned([big, small], part, best)?.stock.id).toBe('small')
    expect(smallerIfTurned([big], part, best)).toBeUndefined()
    expect(smallerIfTurned([big, piece(160, 400)], part, best)).toBeUndefined()
    expect(smallerIfTurned([big, small], { ...part, allowRotation: true }, best)).toBeUndefined()
  })
})

describe('room for a cutter beside the part', () => {
  const room = (w: number, h: number, changes = {}) => {
    const part = request({ width: '100', height: '100', margin: '0', ...changes })
    return roomBeside(findMatches([piece(w, h)], part).matches[0], part)
  }
  it('is the smaller side, counting the margin and leaving out the clamps', () => {
    expect(room(112, 200)).toBe(6000)
    expect(room(112, 200, { margin: '5' })).toBe(6000)
    expect(room(140, 200, { clampSides: 'left-right', clamp: '15' })).toBe(5000)
    expect(room(140, 200)).toBeGreaterThan(CUTTER_ROOM_UM)
  })
})
