import { describe, expect, it } from 'vitest'
import { compareWithHere } from '../src/components/scanned'
import { SAMPLE_REQUEST, sampleInventory } from '../src/data/sample'
import { writeList } from '../src/data/transfer'
import { explainBorrowedThickness, explainRejection, explainTight } from '../src/domain/explain'
import {
  convertPrice, convertText, formatDifferent, formatEstimate, formatLargeArea, formatLength, formatShortfall, formatSize, formatSmallArea, formatThickness,
  lengthText, parseLength, parsePriceIn, priceText, type Rounding, type Unit,
} from '../src/domain/inches'
import { labelHash, readLabelHash } from '../src/domain/label'
import { gridSizeInches, layoutDrawing } from '../src/domain/layout'
import { checkPiece, findMatches, isNearThickness, SAME_SHEET_UM } from '../src/domain/match'
import { convertDraft, EMPTY_REQUEST, isBlank, STOCK_ROUNDING, validateRequest, validateStock, type RequestDraft } from '../src/domain/request'
import type { Match, PartRequest, Rejection, Stock } from '../src/domain/types'
import { estimateValueCents } from '../src/domain/value'
import { piece } from './helpers'

const read = (text: string, rounding: Rounding = 'down', allowZero = false) => {
  const r = parseLength(text, 'in', rounding, { allowZero })
  return r.ok ? r.value : r.error
}

/** Typed in inches, like a person at the rack. */
const part = (changes: Partial<RequestDraft>): PartRequest => {
  const r = validateRequest({ ...EMPTY_REQUEST, partName: 'Plate', materialKey: 'aluminum-6061-t6', thickness: '1/8', unit: 'in', ...changes })
  if (!r.ok) throw new Error(JSON.stringify(r.errors))
  return r.value
}
const offcut = (width: string, height: string, thickness = '1/8'): Stock => {
  const r = validateStock({ displayId: 'AL-1', materialKey: 'aluminum-6061-t6', thickness, width, height, bin: 'B2', unit: 'in' })
  if (!r.ok) throw new Error(JSON.stringify(r.errors))
  return { ...piece(1, 1), ...r.value }
}

describe('reading inches', () => {
  it.each([
    ['3.5', 88_900], ['3 1/2', 88_900], ['3-1/2', 88_900], ['3 - 1/2', 88_900], ['3 1/2"', 88_900], ['3½', 88_900], ['3 ½', 88_900],
    ['3 1/2 in', 88_900], ['3.5in.', 88_900], ['3 1⁄2”', 88_900], ['1/2', 12_700], ['½', 12_700], ['⅛', 3175], ['.125', 3175],
    ['11/16', 17_462], [' 12 ', 304_800], ['1/3', 8466], ['393.7', 9_999_980],
  ])('reads %j as %i µm', (text, um) => expect(read(text)).toBe(um))

  it.each([
    ['', /Enter a number in inches/], ['"', /Enter a number in inches/], ['0', /above 0/], ['0/4', /above 0/], ['-1/2', /not negative/],
    ['31/2', /space before the fraction/], ['3 3/2', /space before the fraction/], ['2/2', /space before the fraction/],
    ['1/0', /2 to 64/], ['1/100', /2 to 64/], ['3,5', /point for decimals/], ['3.5 1/2', /like 3.5 or 3 1\/2/], ['3.5/8', /like 3.5/],
    ['1 2 3/4', /like 3.5/], ['5 feet', /like 3.5/], ['.', /like 3.5/], ['1e3', /like 3.5/], ['1.123456', /5 decimal/],
    ['393.8', /393.7 in or less/], ['9'.repeat(400), /393.7 in or less/],
  ])('refuses %j', (text, message) => expect(read(text)).toMatch(message))

  it('rounds a size between two micrometers the way it was told to', () => {
    // 1/16 inch is 1587.5 µm.
    expect(read('1/16', 'up')).toBe(1588)
    expect(read('1/16', 'down')).toBe(1587)
    expect(read('1/16', 'nearest')).toBe(1588)
    expect(read('0', 'down', true)).toBe(0)
    for (const rounding of ['up', 'down', 'nearest'] as const) expect(read('1/8', rounding)).toBe(3175)
  })
})

describe('showing inches', () => {
  it('uses a fraction when it is one, and a decimal when it is not', () => {
    expect(formatLength(88_900, 'in')).toBe('3 1/2')
    expect(formatLength(3175, 'in')).toBe('1/8')
    expect(formatLength(1587, 'in')).toBe('1/16')
    expect(formatLength(152_401, 'in')).toBe('6')
    expect(formatLength(3200, 'in')).toBe('0.126')
    expect(formatSize(100_000, 200_000, 'in')).toBe('3.937 × 7.874')
    expect(formatSize(100_000, 200_000)).toBe('100 × 200')
    expect(formatLength(3, 'in')).toBe('0')
    expect(formatLength(12, 'in')).toBe('0.0005')
  })

  it('never calls a real miss 0', () => {
    expect(formatShortfall(1, 'in')).toBe('less than 0.001')
    expect(formatShortfall(1, 'mm')).toBe('0.001')
    expect(formatShortfall(1000, 'in')).toBe('0.039')
  })

  it('adds millimeters when two different sizes would look the same', () => {
    expect(formatDifferent(4760, 4763, 'in')).toEqual(['3/16 in (4.76 mm)', '3/16 in (4.763 mm)'])
    expect(formatDifferent(3175, 3200, 'in')).toEqual(['1/8 in', '0.126 in (3.2 mm)'])
    expect(formatDifferent(3175, 3200, 'mm')).toEqual(['3.175 mm', '3.2 mm'])
  })
  it('never shows two thicknesses the same way, and marks rounded inches with the millimeters', () => {
    const show = (um: number) => formatThickness(um, 'in')
    expect([3175, 4763, 6350, 31750].map(show)).toEqual(['1/8 in', '3/16 in', '1/4 in', '1 1/4 in'])
    expect([4750, 4760, 4775, 4800].map(show)).toEqual(['0.187 in (4.75 mm)', '3/16 in (4.76 mm)', '0.188 in (4.775 mm)', '0.189 in (4.8 mm)'])
    expect(formatThickness(4760, 'mm')).toBe('4.76 mm')
    const seen = Array.from({ length: 13_000 }, (_, i) => show(i + 1))
    expect(new Set(seen).size).toBe(seen.length)
  })
  it('spots a fraction typed as a decimal, like 0.188 for 3/16, for every 64th', () => {
    for (let n = 1; n <= 64; n++) {
      const [exact, typed] = [`${n}/64`, (n / 64).toFixed(3)].map((text) => parseLength(n === 64 ? '1' : text, 'in', 'nearest'))
      if (!exact.ok || !typed.ok) throw new Error(`${n}/64`)
      expect(Math.abs(exact.value - typed.value)).toBeLessThanOrEqual(SAME_SHEET_UM)
    }
  })

  it('shows areas in square inches and square feet', () => {
    expect(formatSmallArea(645_160_000 * 12, 'in')).toBe('12 in²')
    expect(formatLargeArea(304_800 ** 2 * 1.5, 'in')).toBe('1.5 ft²')
    expect(formatSmallArea(14_400_000_000, 'mm')).toBe('14,400 mm²')
    expect(formatLargeArea(14_400_000_000, 'mm')).toBe('0.0144 m²')
  })

  it('rounds a photo estimate to a ruler mark, and the safe size down', () => {
    expect(formatEstimate(97, 'in', 'down')).toBe('3 13/16')
    expect(formatEstimate(1, 'in', 'down')).toBe('1/32')
    expect(formatEstimate(1, 'in', 'up')).toBe('1/16')
    expect(formatEstimate(97.6, 'mm', 'nearest')).toBe('98')
    for (let mm = 1; mm < 600; mm++) {
      const um = read(formatEstimate(mm, 'in', 'down'), 'up') as number
      expect(um).toBeGreaterThan(0)
      expect(um).toBeLessThanOrEqual(mm * 1000)
    }
  })
})

describe('text in the form boxes', () => {
  const sizes = [1, 2, 397, 1587, 1588, 3175, 3200, 99_999, 100_000, 180_000, 155_575, 9_999_999, 10_000_000]
  let seed = 7
  for (let i = 0; i < 3000; i++) sizes.push((seed = (seed * 48_271) % 2_147_483_647) % 10_000_000 + 1)

  it('always reads back as exactly the same size', () => {
    const wrong: unknown[] = []
    for (const um of sizes) {
      for (const rounding of ['up', 'down', 'nearest'] as const) {
        const text = lengthText(um, 'in', rounding)
        // The very largest sizes are past 393.7 in, but the same check allows them up to 10,000 mm.
        if (read(text, rounding) !== um) wrong.push([um, rounding, text, read(text, rounding)])
      }
    }
    expect(wrong).toEqual([])
  })

  it('prefers a fraction, then the shortest decimal', () => {
    expect(lengthText(88_900, 'in', 'up')).toBe('3 1/2')
    expect(lengthText(1588, 'in', 'up')).toBe('1/16')
    expect(lengthText(1587, 'in', 'down')).toBe('1/16')
    expect(lengthText(100_000, 'in', 'up')).toBe('3.937')
    expect(lengthText(0, 'in', 'down')).toBe('0')
  })

  it('switching to inches and back leaves the part exactly the same', () => {
    const drafts: RequestDraft[] = [
      SAMPLE_REQUEST,
      { ...SAMPLE_REQUEST, thickness: '1.6', width: '123.456', height: '0.001', margin: '0', gap: '1.587', quantity: '7' },
    ]
    for (const draft of drafts) {
      const inches = convertDraft(draft, 'in')
      expect(inches.unit).toBe('in')
      expect(validateRequest(inches)).toEqual(validateRequest(draft))
      expect(validateRequest(convertDraft(inches, 'mm'))).toEqual(validateRequest(draft))
    }
    const typed = { ...SAMPLE_REQUEST, unit: 'in' as const, thickness: '1/16', width: '3 1/2', height: '1 1/16', margin: '1/16' }
    expect(convertDraft(convertDraft(typed, 'mm'), 'in')).toEqual(typed)
  })

  it('leaves blank and unreadable text alone', () => {
    expect(convertText('', 'mm', 'in', 'down')).toBe('')
    expect(convertText('3 1/2', 'mm', 'in', 'down')).toBe('3 1/2')
    expect(convertText('31/2', 'in', 'mm', 'down')).toBe('31/2')
    expect(isBlank(convertDraft(EMPTY_REQUEST, 'in'))).toBe(true)
    expect(isBlank(SAMPLE_REQUEST)).toBe(false)
  })

  it('treats a draft with no unit, or a damaged one, as millimeters', () => {
    expect(validateRequest({ ...SAMPLE_REQUEST, unit: 'yards' as Unit })).toEqual(validateRequest(SAMPLE_REQUEST))
  })

  it('opening a millimeter piece in inches and saving it changes nothing', () => {
    for (const stock of [...sampleInventory(), piece(123.457, 0.333, { thicknessUm: 1601 })]) {
      const text = (field: 'thickness' | 'width' | 'height', um: number) => lengthText(um, 'in', STOCK_ROUNDING[field])
      const saved = validateStock({
        displayId: stock.displayId, materialKey: stock.materialKey, bin: stock.bin, unit: 'in',
        thickness: text('thickness', stock.thicknessUm), width: text('width', stock.widthUm), height: text('height', stock.heightUm),
      })
      expect(saved).toMatchObject({ ok: true, value: { thicknessUm: stock.thicknessUm, widthUm: stock.widthUm, heightUm: stock.heightUm } })
    }
  })
})

describe('matching parts typed in inches', () => {
  it('does not refuse a part that fits exactly because of the rounding', () => {
    // 6 1/8 minus 1/16 on each side leaves exactly 6. Rounding everything to the nearest would leave 1 µm too little.
    const match = checkPiece(offcut('6 1/8', '4'), part({ width: '6', height: '3', margin: '1/16' }))
    expect(match.kind).toBe('match')
    expect(explainTight(match as Match, 'in')).toContain('0 in to spare in width')
  })

  it('counts four 1 1/16 parts across 4 1/4', () => {
    const match = checkPiece(offcut('4 1/4', '1'), part({ width: '1 1/16', height: '1', margin: '0', gap: '0', quantity: '4' }))
    expect(match).toMatchObject({ kind: 'match', placement: { columns: 4 } })
  })

  it('never refuses an exact fit at any sixteenth, with any margin', () => {
    for (let n = 1; n <= 160; n++) {
      for (const margin of [0, 1, 3]) {
        const sixteenths = (k: number) => lengthText(Math.ceil(k * 1587.5), 'in', 'up')
        const stock = offcut(sixteenths(n + 2 * margin), sixteenths(n + 2 * margin))
        const request = part({ width: sixteenths(n), height: sixteenths(n), margin: margin ? `${margin}/16` : '0' })
        expect(checkPiece(stock, request).kind, `${n}/16 with ${margin}/16`).toBe('match')
      }
    }
  })

  it('still refuses a part that is 1/64 too big, and says by how much', () => {
    const request = part({ width: '6 1/64', height: '3', margin: '0' })
    const miss = checkPiece(offcut('6', '4'), request) as Rejection
    expect(miss.reason).toBe('size')
    expect(explainRejection(miss, request, 'in')).toBe('1/64 in too narrow. The part needs 6 1/64 × 3 in and this has 6 × 4 in.')
  })

  it('says when a search used the thickness of a piece in place of the typed one', () => {
    expect(explainBorrowedThickness('AL-001', 4760, 4763)).toBe('Searched at 4.76 mm, the thickness of AL-001. You typed 4.763 mm, so pieces saved with that thickness are left out.')
    expect(explainBorrowedThickness('AL-001', 4760, 4763, 'in')).toContain('Searched at 3/16 in (4.76 mm), the thickness of AL-001. You typed 3/16 in (4.763 mm)')
  })

  it('explains two thicknesses that look the same in inches', () => {
    const request = part({ width: '1', height: '1', thickness: '3/16' })
    const miss = checkPiece(piece(100, 100, { thicknessUm: 4760 }), request) as Rejection
    expect(explainRejection(miss, request, 'in')).toBe('Wrong thickness. This is 3/16 in (4.76 mm). The part needs exactly 3/16 in (4.763 mm).')
  })

  it('works out a value for sixteenths', () => {
    // 1 1/16 x 1 1/16 inch is about 0.00784 ft². At $30 per square foot that is 24 cents.
    expect(estimateValueCents(part({ width: '1 1/16', height: '1 1/16', price: '30' }))).toBe(24)
  })

  it('gives the sample the same answers in either unit', () => {
    for (const allowRotation of [false, true]) {
      const answer = (unit: Unit) => {
        const r = validateRequest(convertDraft({ ...SAMPLE_REQUEST, allowRotation }, unit))
        return r.ok && findMatches(sampleInventory(), r.value)
      }
      expect(answer('in')).toEqual(answer('mm'))
    }
  })
})

describe('prices per square foot', () => {
  const price = (text: string, unit: Unit = 'in') => {
    const p = parsePriceIn(text, unit)
    return p.ok ? p.value : p.error
  }

  it('values one square foot at exactly the typed price', () => {
    for (const [typed, cents] of [['5', 500], ['5.00', 500], ['$12.49', 1249], ['0.01', 1], ['0', 0]] as const) {
      expect(estimateValueCents(part({ width: '12', height: '12', price: typed }))).toBe(cents)
    }
    expect(price('1')).toBe(1076)
    expect(price('1', 'mm')).toBe(100)
    expect(price('')).toBeUndefined()
  })

  it('checks the format and the same upper limit', () => {
    expect(price('9290.304')).toBe(10_000_000)
    expect(price('9290.31')).toMatch(/9,290.30 per ft²/)
    expect(price('9'.repeat(40))).toMatch(/9,290.30 per ft²/)
    expect(price('1.00001')).toMatch(/4 decimal/)
    expect(price('-1')).toMatch(/not negative/)
  })

  it('never changes a price when the unit is switched', () => {
    const wrong: unknown[] = []
    for (let cents = 0; cents <= 10_000_000; cents += cents < 20_000 ? 1 : 997) {
      if (price(priceText(cents, 'in')) !== cents) wrong.push([cents, priceText(cents, 'in')])
    }
    expect(wrong).toEqual([])
    expect(convertPrice('300.00', 'mm', 'in')).toBe('27.871')
    expect(convertPrice('27.871', 'in', 'mm')).toBe('300.00')
    expect(convertPrice(convertPrice('4.99', 'in', 'mm'), 'mm', 'in')).toBe('4.99')
    expect(convertPrice('', 'mm', 'in')).toBe('')
    expect(convertPrice('cheap', 'mm', 'in')).toBe('cheap')
  })
})

describe('almost the same thickness', () => {
  const request = part({ width: '3', height: '3', thickness: '3/16' })
  const at = (thicknessUm: number, size = 100) => piece(size, size, { thicknessUm })

  it('is still refused, but flagged when nothing else stands in the way', () => {
    const near = checkPiece(at(4760), request) as Rejection
    expect(near.reason).toBe('thickness')
    expect(isNearThickness(near, request)).toBe(true)
    // Too small as well, so pointing it out would not help.
    expect(isNearThickness(checkPiece(at(4760, 50), request) as Rejection, request)).toBe(false)
    // 4.8 mm and 3.2 mm against 3.175 mm are different sheets.
    expect(isNearThickness(checkPiece(at(4800), request) as Rejection, request)).toBe(false)
    const sample = part({ width: '3', height: '3', thickness: '1/8' })
    expect(isNearThickness(checkPiece(at(3200), sample) as Rejection, sample)).toBe(false)
  })

  it('comes first in the list of reasons', () => {
    const { matches, rejections } = findMatches([at(4763, 20), at(4900), at(4760)], request)
    expect(matches).toEqual([])
    expect(rejections.map((r) => r.stock.thicknessUm)).toEqual([4760, 4763, 4900])
  })
})

describe('what leaves the device stays in millimeters', () => {
  it('writes the same file and label for a piece typed either way', async () => {
    const typed = offcut('3 1/2', '7', '1/8')
    const metric = { ...typed, ...piece(88.9, 177.8), id: typed.id, displayId: typed.displayId, bin: typed.bin }
    const file = (s: Stock) => writeList({ stock: [s], history: [], removed: [] })
    expect(JSON.parse(await file(typed))).toEqual(JSON.parse(await file(metric)))
    expect(JSON.parse(await file(typed))).toMatchObject({ units: 'mm', pieces: [{ width: '88.9', height: '177.8', thickness: '3.175' }] })
    expect(labelHash(typed)).toBe(labelHash(metric))
    expect(readLabelHash(labelHash(offcut('1 1/16', '1/16', '1/16')))).toMatchObject({ widthUm: 26_988, heightUm: 1588, thicknessUm: 1588 })
  })

  it('describes an old label in the unit on screen', () => {
    const typed = offcut('3 1/2', '7')
    expect(compareWithHere(typed, [{ ...typed, widthUm: 1000 }], 'in').message).toContain('It says 3 1/2 × 7 in.')
    expect(compareWithHere(typed, [{ ...typed, widthUm: 1000 }]).message).toContain('It says 88.9 × 177.8 mm.')
  })
})

describe('the drawing in inches', () => {
  it('leaves room for longer labels', () => {
    const stock = offcut('12 63/64', '10 15/16')
    const request = part({ width: '9 31/64', height: '7 61/64' })
    for (const width of [720, 278]) {
      const d = layoutDrawing(stock, request, { width, height: 300 }, { shown: 0, comparing: false, unit: 'in' })
      const right = Math.max(d.stock.x + d.stock.w, d.parts[0]!.box.x + d.parts[0]!.box.w)
      expect(d.stock.x).toBeGreaterThanOrEqual(29 + '10 15/16'.length * 9)
      expect(width - right).toBeGreaterThanOrEqual(29 + '7 61/64'.length * 9)
    }
  })

  it('picks grid squares found on a ruler', () => {
    expect(gridSizeInches(2)).toBe(1 / 2)
    expect(gridSizeInches(0.3)).toBe(3)
    for (const scale of [0.002, 0.02, 0.3, 1.7, 20]) expect(gridSizeInches(scale) * 25.4 * scale).toBeGreaterThanOrEqual(16)
  })
})
