import { describe, expect, it } from 'vitest'
import { compareWithHere } from '../src/components/scanned'
import { sampleInventory } from '../src/data/sample'
import { labelHash, onlyThisComputer, readLabelHash } from '../src/domain/label'

const [piece] = sampleInventory()

describe('QR labels', () => {
  it('carries every detail exactly, even awkward ones', () => {
    const odd = { ...piece, displayId: 'AL #1 & ½', bin: 'Rack B / Bin 2 + top = "left"', widthUm: 100_125 }
    expect(readLabelHash(labelHash(odd))).toEqual({
      displayId: odd.displayId, materialKey: odd.materialKey, thicknessUm: 3175, widthUm: 100_125, heightUm: 200_000, bin: odd.bin,
    })
  })

  it('says when the size was only estimated', () => {
    expect(readLabelHash(labelHash({ ...piece, sizeFrom: 'photo' }))!.sizeFrom).toBe('photo')
    expect(readLabelHash(labelHash(piece))!.sizeFrom).toBeUndefined()
  })

  it('refuses codes that are damaged or made up', () => {
    for (const bad of ['', 'find', 'piece?', 'piece?id=A', labelHash(piece).replace('w=100', 'w=-1'), labelHash(piece).replace('aluminum', 'gold')]) {
      expect(readLabelHash(bad)).toBeUndefined()
    }
  })

  it('compares the label with this device', () => {
    const details = readLabelHash(labelHash(piece))!
    const message = (changes: Partial<typeof piece>) => compareWithHere(details, [{ ...piece, ...changes }]).message
    expect(compareWithHere(details, []).stock).toBeUndefined()
    expect(message({})).toMatch(/label matches/)
    expect(message({ status: 'used' })).toMatch(/Marked as used/)
    expect(message({ widthUm: 90_000 })).toMatch(/out of date. It says 100 × 200 mm/)
    expect(message({ bin: 'Z1' })).toMatch(/moved. The label says B2/)
  })

  it('knows which addresses a phone cannot open', () => {
    for (const host of ['localhost', '127.0.0.1', '']) expect(onlyThisComputer(host)).toBe(true)
    for (const host of ['scrapmatch.vercel.app', '192.168.1.20']) expect(onlyThisComputer(host)).toBe(false)
  })
})
