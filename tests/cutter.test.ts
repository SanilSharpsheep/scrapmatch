import { describe, expect, it } from 'vitest'
import { sampleInventory } from '../src/data/sample'
import { MemoryStore } from '../src/data/store'
import { readList, writeList } from '../src/data/transfer'
import { describeEdges, edgeSpace } from '../src/domain/cutter'
import { explainMatch, explainRejection } from '../src/domain/explain'
import { layoutDrawing } from '../src/domain/layout'
import { checkPiece, findMatches } from '../src/domain/match'
import { convertDraft, EMPTY_REQUEST, isBlank, plannedSpace, validateRequest } from '../src/domain/request'
import { SAMPLE_REQUEST } from '../src/data/sample'
import { piece, request } from './helpers'

const quarterInch = { cutter: '6.35' }
const sideClamps = { clampSides: 'left-right', clamp: '20' }

describe('space for a cutter and clamps', () => {
  it('changes nothing when they are left out, 0, or half filled in by mistake', () => {
    const plain = request()
    for (const none of [{ cutter: '' }, { cutter: '0' }, { clampSides: '', clamp: '99' }, { clampSides: 'sideways', clamp: '99' }, { clampSides: 'all', clamp: '0' }]) {
      expect(request(none)).toEqual(plain)
    }
  })

  it('adds the cutter to the clamps, and takes the bigger of that and the margin', () => {
    // Typed margin 5. The cutter alone needs 6.35. Beside a 20 mm clamp it needs 26.35.
    expect(edgeSpace(request(quarterInch))).toEqual({ xUm: 6350, yUm: 6350 })
    expect(edgeSpace(request({ ...quarterInch, ...sideClamps }))).toEqual({ xUm: 26_350, yUm: 6350 })
    expect(edgeSpace(request({ ...quarterInch, clampSides: 'top-bottom', clamp: '20' }))).toEqual({ xUm: 6350, yUm: 26_350 })
    expect(edgeSpace(request({ ...quarterInch, clampSides: 'all', clamp: '20' }))).toEqual({ xUm: 26_350, yUm: 26_350 })
    expect(edgeSpace(request({ ...quarterInch, ...sideClamps, margin: '30' }))).toEqual({ xUm: 30_000, yUm: 30_000 })
    expect(edgeSpace(request(sideClamps))).toEqual({ xUm: 20_000, yUm: 5000 })
  })

  it('moves the sample from B2 to A1, worked out by hand', () => {
    // AL-014 is 100 wide: 100 - 2 x 26.35 = 47.3, and the turned part needs 80.
    // AL-021 is 250 x 150: 197.3 x 137.3 is left, and the part needs 180 x 80.
    const req = request({ allowRotation: true, ...quarterInch, ...sideClamps })
    const { matches, rejections } = findMatches(sampleInventory(), req)
    expect(matches.map((m) => [m.stock.displayId, m.residualXUm, m.residualYUm])).toEqual([['AL-021', 17_300, 57_300]])
    expect(explainMatch(matches[0], req)).toBe('Keep the part as entered. It needs 180 × 80 mm. AL-021 has 197.3 × 137.3 mm inside the edge space.')
    const lost = rejections.find((r) => r.stock.displayId === 'AL-014')!
    expect(explainRejection(lost, req)).toContain('32.7 mm too narrow after edge space')
  })

  it('never puts neighbors closer than one pass of the cutter', () => {
    const two = { width: '60', height: '40', margin: '0', quantity: '2' }
    expect(request({ ...two, gap: '2', ...quarterInch }).gapUm).toBe(6350)
    expect(request({ ...two, gap: '10', ...quarterInch }).gapUm).toBe(10_000)
    expect(request({ ...two, quantity: '1', gap: '2', ...quarterInch }).gapUm).toBe(0)
    // 6.35 + 60 + 6.35 + 60 + 6.35 = 139.05 is exactly enough. One micrometer less is not.
    const req = request({ ...two, gap: '0', ...quarterInch })
    expect(checkPiece(piece(139.05, 60), req).kind).toBe('match')
    expect(checkPiece(piece(139.049, 60), req)).toMatchObject({ reason: 'quantity', closest: { capacity: 1 } })
  })

  it('fits an exact inch job exactly', () => {
    // 4 in part + two 3/16 in passes + two 1 in clamps = 6 3/8 in.
    const inch = { unit: 'in' as const, thickness: '1/8', width: '4', height: '2', margin: '0', cutter: '3/16', clampSides: 'left-right', clamp: '1' }
    expect(checkPiece(piece(6.375 * 25.4, 2.375 * 25.4), request(inch)).kind).toBe('match')
    expect(checkPiece(piece(6.375 * 25.4 - 0.01, 2.375 * 25.4), request(inch)).kind).toBe('rejection')
  })

  it('says when the clamps leave nothing', () => {
    const req = request({ ...quarterInch, clampSides: 'left-right', clamp: '45' })
    const result = checkPiece(piece(100, 200), req)
    if (result.kind !== 'rejection') throw new Error('expected a rejection')
    expect(result.reason).toBe('margin')
    expect(explainRejection(result, req)).toBe('Keeping 51.35 mm at left and right, 6.35 mm at top and bottom for the cutter and clamps leaves no usable area on this piece.')
  })

  it('blames the box that is really the cause', () => {
    const says = (draft: Parameters<typeof request>[0], w: number, h: number) => {
      const req = request(draft)
      const result = checkPiece(piece(w, h), req)
      if (result.kind !== 'rejection') throw new Error('expected a rejection')
      return explainRejection(result, req)
    }
    expect(says({ margin: '50', cutter: '3' }, 90, 90)).toContain('A 50 mm margin on every side')
    expect(says({ margin: '0', cutter: '50' }, 90, 90)).toContain('for the cutter leaves')
    expect(says({ margin: '0', clampSides: 'left-right', clamp: '50' }, 90, 200)).toContain('for the clamps leaves')
    // The clamps leave plenty of width. It is the height that ran out, and only the margin keeps space there.
    expect(says({ margin: '60', clampSides: 'left-right', clamp: '70' }, 500, 100)).toContain('A 60 mm margin on every side')
  })

  it('asks for the clamp size, and refuses nonsense', () => {
    expect(validateRequest({ ...SAMPLE_REQUEST, clampSides: 'all', clamp: '' })).toMatchObject({ ok: false, errors: { clamp: expect.any(String) } })
    expect(validateRequest({ ...SAMPLE_REQUEST, cutter: 'big' })).toMatchObject({ ok: false, errors: { cutter: expect.any(String) } })
    expect(validateRequest({ ...SAMPLE_REQUEST, cutter: '-1' }).ok).toBe(false)
  })

  it('tells the form what will be kept, before the rest is filled in', () => {
    expect(plannedSpace(EMPTY_REQUEST)).toBeUndefined()
    expect(plannedSpace({ ...EMPTY_REQUEST, clampSides: 'all', clamp: '' })).toBeUndefined()
    const planned = plannedSpace({ ...EMPTY_REQUEST, quantity: '2', cutter: '6.35', ...sideClamps })!
    expect(describeEdges(planned, 'mm')).toBe('26.35 mm at left and right, 6.35 mm at top and bottom')
    expect(planned.gapUm).toBe(6350)
  })

  it('switches units and back without changing', () => {
    const draft = { ...SAMPLE_REQUEST, ...quarterInch, ...sideClamps }
    const inches = convertDraft(draft, 'in')
    expect(inches.cutter).toBe('1/4')
    expect(validateRequest(convertDraft(inches, 'mm'))).toEqual(validateRequest(draft))
    expect(isBlank(EMPTY_REQUEST)).toBe(true)
    expect(isBlank({ ...EMPTY_REQUEST, cutter: '3' })).toBe(false)
  })

  it('draws the clamps on the edges they sit on, without overlapping', () => {
    const draw = (clampSides: string, clamp = '20') =>
      layoutDrawing(piece(250, 150), request({ clampSides, clamp }), { width: 800, height: 600 }, { shown: 0, comparing: false })
    const { clamps, stock, scale } = draw('left-right')
    expect(clamps).toHaveLength(2)
    expect(clamps[0]).toMatchObject({ x: stock.x, y: stock.y, h: stock.h })
    expect(clamps[1].x + clamps[1].w).toBeCloseTo(stock.x + stock.w)
    const area = (d: ReturnType<typeof draw>) => d.clamps.reduce((sum, c) => sum + c.w * c.h, 0) / d.scale ** 2
    expect(clamps[0].w / scale).toBeCloseTo(20)
    expect(area(draw('all'))).toBeCloseTo(250 * 150 - 210 * 110)
    // Clamps longer than the piece cover it once and never spill over.
    expect(area(draw('all', '500'))).toBeCloseTo(250 * 150)
  })

  it('keeps them with the cut in a shared list', async () => {
    const store = new MemoryStore('sample', sampleInventory())
    const req = request({ ...quarterInch, ...sideClamps })
    await store.confirmReuse(sampleInventory().find((s) => s.displayId === 'AL-021')!, req)
    const state = store.getState()
    if (state.status !== 'ready') throw new Error('not ready')
    const back = await readList(await writeList(state.data))
    expect(back.team!.history[0].request).toEqual(req)
  })
})
