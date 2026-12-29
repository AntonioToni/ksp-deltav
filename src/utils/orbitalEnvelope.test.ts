import { describe, expect, it, vi } from 'vitest'
import type { OrbitalBody } from '../types/orbital'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockKcalbelohPack } from '../data/kcalbeloh'
import { envelopeBlockage, envelopeRange, sampleOrbitalEnvelope, scheduleOrbitalEnvelope, scheduleOrbitalSampling } from './orbitalEnvelope'
import { envelopePerformance } from './signalEnvelopePerformance'
import { formatScienceRateBitsPerSecond } from './formatScienceRate'

const parent: OrbitalBody = { id: 'star', parentBodyId: null, radiusM: 2 }
const makeOrbit = (id: string, a: number, e = 0, i = 0, node = 0, periapsis = 0): OrbitalBody => ({
  id, parentBodyId: 'star', radiusM: 1, orbit: {
    semiMajorAxisM: a, eccentricity: e, inclinationDeg: i, longitudeAscendingNodeDeg: node, argumentOfPeriapsisDeg: periapsis,
  },
})
function sample(bodies: OrbitalBody[], a: string, b: string, circular = false) {
  const result = sampleOrbitalEnvelope(bodies, a, b, circular)
  if (result.status !== 'success') throw new Error(result.reason)
  return result
}

describe('signed orbital envelope', () => {
  it('matches the analytic circular law of cosines and closes at 360 degrees', () => {
    const result = sample([parent, makeOrbit('a', 10), makeOrbit('b', 20)], 'a', 'b')
    for (const [angle, slice] of result.slices.entries()) {
      const expected = Math.sqrt(500 - 400 * Math.cos(angle * Math.PI / 180))
      expect(slice.closest.distanceM).toBeCloseTo(expected, 10)
      expect(slice.farthest.distanceM).toBeCloseTo(expected, 10)
    }
    expect(result.closest.distanceM).toBeCloseTo(10, 10)
    expect(result.farthest.distanceM).toBeCloseTo(30, 10)
    expect(result.slices[0]?.closest.distanceM).toBe(result.slices[360]?.closest.distanceM)
    expect(envelopeBlockage(result, result.slices[180]!, 1)).toBe('all-sampled')
    expect(envelopeBlockage(result, result.slices[0]!, 1)).toBe('undetected')
    expect(envelopePerformance(30, 100).signal).toBeCloseTo(.784, 12)
  })

  it('agrees with an independent two-body grid parameterized by eccentric anomaly', () => {
    const a = makeOrbit('a', 10, .31, 18, 29, 77)
    const b = makeOrbit('b', 22, .44, 43, 108, 207)
    const result = sample([parent, a, b], 'a', 'b')
    // Independent focus-centered ellipse: use eccentric anomaly and prewritten
    // transform columns instead of the production true-anomaly/longitude solver.
    function points(body: OrbitalBody) {
      const { semiMajorAxisM: r, eccentricity: e, inclinationDeg: i, longitudeAscendingNodeDeg: node, argumentOfPeriapsisDeg: w } = body.orbit!
      const [ci, co, cw] = [i!, node!, w!].map(x => Math.cos(x * Math.PI / 180))
      const [si, so, sw] = [i!, node!, w!].map(x => Math.sin(x * Math.PI / 180))
      return Array.from({ length: 1440 }, (_, index) => {
        const angle = index * Math.PI / 720
        const x = r! * (Math.cos(angle) - e!)
        const y = r! * Math.sqrt(1 - e! * e!) * Math.sin(angle)
        const p = x * cw! - y * sw!, q = x * sw! + y * cw!
        const position = { x: co! * p - so! * ci! * q, y: so! * p + co! * ci! * q, z: si! * q }
        return { ...position, longitude: Math.atan2(position.y, position.x) * 180 / Math.PI }
      })
    }
    let nearest = Infinity, farthest = 0, near70 = Infinity, far70 = 0
    const first = points(a), second = points(b)
    for (const left of first) for (const right of second) {
      const distance = Math.sqrt((left.x - right.x) ** 2 + (left.y - right.y) ** 2 + (left.z - right.z) ** 2)
      nearest = Math.min(nearest, distance)
      farthest = Math.max(farthest, distance)
      const phase = (right.longitude - left.longitude + 360) % 360
      if (Math.abs(phase - 70) < .05) {
        near70 = Math.min(near70, distance)
        far70 = Math.max(far70, distance)
      }
    }
    expect(Math.abs(result.closest.distanceM - nearest)).toBeLessThan(.001)
    expect(Math.abs(result.farthest.distanceM - farthest)).toBeLessThan(.001)
    expect(Math.abs(result.slices[70]!.closest.distanceM - near70)).toBeLessThan(.025)
    expect(Math.abs(result.slices[70]!.farthest.distanceM - far70)).toBeLessThan(.025)
    expect(Math.abs(result.slices[70]!.closest.distanceM - result.slices[290]!.closest.distanceM)).toBeGreaterThan(.1)
    expect(envelopeBlockage(result, result.slices[180]!, 1)).toBe('possible')
    const reverse = sample([parent, a, b], 'b', 'a')
    expect(reverse.closest.distanceM).toBeCloseTo(result.closest.distanceM, 3)
    expect(reverse.farthest.distanceM).toBeCloseTo(result.farthest.distanceM, 3)
    expect(reverse.slices[290]!.closest.distanceM).toBeCloseTo(result.slices[70]!.closest.distanceM, 7)
    expect(reverse.slices[290]!.farthest.distanceM).toBeCloseTo(result.slices[70]!.farthest.distanceM, 7)
  })

  it('supports local sibling moons, but declines cross-parent, polar, binary and incomplete cases', () => {
    const center = { ...makeOrbit('moon-parent', 100), radiusM: 3 }
    const a = { ...makeOrbit('a', 10), parentBodyId: center.id }
    const b = { ...makeOrbit('b', 20), parentBodyId: center.id }
    expect(sample([parent, center, a, b], 'a', 'b').closest.distanceM).toBeCloseTo(10)
    expect(sampleOrbitalEnvelope([parent, center, a, b], 'moon-parent', 'b', false).status).toBe('unavailable')
    expect(sampleOrbitalEnvelope([parent, makeOrbit('a', 10, 0, 90), makeOrbit('b', 20)], 'a', 'b', false).status).toBe('unavailable')
    const missing = { ...b, orbit: { semiMajorAxisM: 20 } }
    expect(sampleOrbitalEnvelope([parent, center, a, missing], 'a', 'b', false).status).toBe('unavailable')
    expect(sample([parent, center, a, missing], 'a', 'b', true).geometry).toBe('circular')
    const binary = getSignalOrbitalCatalog(stockKcalbelohPack).bodies
    expect(sampleOrbitalEnvelope(binary, 'kcalbeloh:simetra', 'kcalbeloh:simeht', false).status).toBe('unavailable')
  })

  it.each([
    [stockPack, 'stock:kerbin', 'stock:dres'],
    [opmPack, 'stock:kerbin', 'opm:sarnus'],
    [rssPack, 'rss:earth', 'rss:mars'],
    [stockKcalbelohPack, 'stock:kerbin', 'stock:duna'],
  ] as const)('uses the source geometry in %s', (pack, a, b) => {
    const result = sample(getSignalOrbitalCatalog(pack).bodies, a, b)
    expect(result.closest.distanceM).toBeGreaterThan(0)
    expect(result.farthest.distanceM).toBeGreaterThan(result.closest.distanceM)
  })

  it('runs the same bounded calculation in batches and cancels replaced requests', async () => {
    const bodies = [parent, makeOrbit('a', 10, .1), makeOrbit('b', 20, .2, 8, 45)]
    let stale = false
    const cancel = scheduleOrbitalEnvelope([bodies, 'a', 'b', true], () => { stale = true })
    cancel()
    const actual = await new Promise(resolve => scheduleOrbitalEnvelope([bodies, 'a', 'b', false], resolve))
    expect(stale).toBe(false)
    expect(actual).toEqual(sampleOrbitalEnvelope(bodies, 'a', 'b', false))
  })

  it('does not resume a posted graph batch after its inputs are replaced', () => {
    vi.useFakeTimers()
    const tasks: Array<() => void> = []
    vi.stubGlobal('scheduler', { postTask: (fn: () => void) => tasks.push(fn) })
    const publish = vi.fn()
    const resume = vi.fn()
    function* work() {
      vi.advanceTimersByTime(9)
      yield
      resume()
      return 1
    }
    try {
      const cancel = scheduleOrbitalSampling(work(), publish, 'task')
      vi.advanceTimersByTime(0)
      expect(tasks).toHaveLength(1)
      cancel()
      tasks[0]!()
      expect(resume).not.toHaveBeenCalled()
      expect(publish).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('separates exact range boundaries and potential throughput from blockage', () => {
    expect(envelopeRange(10, 30, 31)).toBe('full')
    expect(envelopeRange(10, 30, 30)).toBe('partial')
    expect(envelopeRange(10, 30, 10)).toBe('insufficient')
    const settings = { baseRateBitsPerSecond: 8, antennaSpeed: 1, minimumBitsPerSecond: 0, dampingExponent: 6 }
    const tiny = envelopePerformance(99.99, 100, 6, settings)
    expect(tiny.science).toBeGreaterThan(0)
    expect(formatScienceRateBitsPerSecond(tiny.science!)).toMatch(/e-\d+ B\/s$/)
    const minimum = { ...settings, minimumBitsPerSecond: 1 }
    expect(envelopePerformance(99.99, 100, 6, minimum).science).toBe(1)
    expect(envelopePerformance(100, 100, 6, minimum).science).toBe(0)
    expect(envelopePerformance(30, 100)).toMatchObject({ efficiency: null, science: null })
  })
})
