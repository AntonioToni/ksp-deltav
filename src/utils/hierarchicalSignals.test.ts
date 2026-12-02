import { expect, it } from 'vitest'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { rssPack } from '../data/rss'
import { stockKcalbelohPack } from '../data/kcalbeloh'
import type { OrbitalBody, OrbitalSignalInput } from '../types/orbital'
import { boundHopPerformance, boundOrbitalSeparation, hierarchySweepOrbits } from './hierarchicalSignals'
import { calculateOrbitalSignal, prepareOrbitalPath, sampleOrbitalSignals } from './orbitalSignals'
import { chooseBestPath, combineSignalPath, evaluatePathHop, preparePathRadio } from './signalPath'
import { getRadioProfile } from '../data/radioProfiles'
import { sampleOrbitalEnvelope } from './orbitalEnvelope'

function orbit(id: string, parentBodyId: string, semiMajorAxisM: number, periodS: number, eccentricity = 0): OrbitalBody {
  return { id, parentBodyId, radiusM: .1, orbit: { semiMajorAxisM, periodS, eccentricity, inclinationDeg: 0,
    longitudeAscendingNodeDeg: 0, argumentOfPeriapsisDeg: 0, epochS: 0, meanAnomalyAtEpochRad: 0 } }
}

const bodies = [
  { id: 'sun', parentBodyId: 'missing', radiusM: 1 },
  orbit('a', 'sun', 10, 50),
  orbit('planet', 'sun', 30, 1000),
  orbit('moon', 'planet', 2, 1),
]
const input: OrbitalSignalInput = { bodies, bodyAId: 'a', bodyBId: 'moon', geometry: 'actual',
  positionMode: 'phase', phaseDeg: 0, utS: 0, powerA: 100, powerB: 100, rangeMultiplier: 1, occlusionFactor: 1 }
const route = ['a', 'planet', 'moon']

it('uses independent triangle inequalities and cancels the parent displacement in both directions', () => {
  const eccentric = [...bodies.slice(0, -1), orbit('moon', 'planet', 2, 1, .25)]
  const bounds = boundOrbitalSeparation(eccentric, 'a', 'moon', false)
  expect(bounds).toMatchObject({ status: 'success', min: expect.closeTo(17.5, 10), max: expect.closeTo(42.5, 10) })
  expect(boundOrbitalSeparation(eccentric, 'moon', 'a', false)).toEqual(bounds)
  const parentOnly = [bodies[0]!, { ...bodies[2]!, orbit: undefined }, eccentric[3]!]
  expect(boundOrbitalSeparation(parentOnly, 'planet', 'moon', false)).toMatchObject({
    status: 'success', min: expect.closeTo(1.5, 10), max: expect.closeTo(2.5, 10),
  })
  expect(boundOrbitalSeparation(eccentric, 'planet', 'moon', true)).toMatchObject({
    status: 'success', min: expect.closeTo(2, 10), max: expect.closeTo(2, 10),
  })
})

it('keeps partial custom geometry specific and rejects invalid hierarchies or coincident endpoints', () => {
  const partial = [...bodies.slice(0, -1), { ...bodies[3]!, orbit: { semiMajorAxisM: 2 } }]
  expect(boundOrbitalSeparation(partial, 'a', 'moon', false)).toMatchObject({ reason: expect.stringContaining('moon needs an elliptic eccentricity') })
  expect(boundOrbitalSeparation(partial, 'a', 'moon', true).status).toBe('success')
  expect(boundOrbitalSeparation(partial, 'a', 'a', true)).toEqual({
    status: 'unavailable',
    reason: 'A shared body centre cannot determine spacecraft separation. Same-body relay hops are not supported; Manual link distance in Advanced supports single links only.',
  })
  expect(boundOrbitalSeparation(partial, 'a', 'absent', true)).toMatchObject({ reason: expect.stringContaining('no known common') })
  const cyclic = partial.map(body => body.id === 'sun' ? { ...body, parentBodyId: 'moon' } : body)
  expect(boundOrbitalSeparation(cyclic, 'a', 'moon', true)).toMatchObject({ reason: expect.stringContaining('cycle') })
  const incomplete = [...bodies.slice(0, -1), { ...bodies[3]!, orbit: { ...bodies[3]!.orbit, epochS: undefined } }]
  expect(prepareOrbitalPath({ ...input, bodies: incomplete, positionMode: 'date' }, route)).toMatchObject({ errors: [expect.stringContaining('moon is missing reference epoch')] })
  expect(prepareOrbitalPath({ ...input, bodies: incomplete, sweepBodyId: 'planet', fixedTrueAnomaliesDeg: { moon: 30 } }, route).status).toBe('success')
})

it('samples one shared table, carries the moon with the planet, and preserves a known geometric blockage', () => {
  const sweep = prepareOrbitalPath({ ...input, sweepBodyId: 'planet', fixedTrueAnomaliesDeg: { a: 0, moon: 90 } }, route)
  if (sweep.status !== 'success') throw new Error(sweep.errors.join(', '))
  const offAxis = sweep.sample(90)
  expect(offAxis).toMatchObject({ status: 'success', positions: { a: { x: 10, y: 0 }, planet: { x: 0, y: 30 }, moon: { x: 0, y: 32 } },
    links: [{ distanceM: expect.closeTo(Math.sqrt(1000), 10), blockers: [] }, { distanceM: 2, localVisibilityUnknown: true, blockers: [] }],
    direct: { distanceM: expect.closeTo(Math.sqrt(1124), 10) },
  })
  expect(sweep.sample(180)).toMatchObject({ links: [{ blockers: ['sun'] }, { distanceM: 2, localVisibilityUnknown: true }] })
  const local = prepareOrbitalPath({ ...input, sweepBodyId: 'moon', fixedTrueAnomaliesDeg: { a: 0, planet: 90 } }, [...route].reverse())
  if (local.status !== 'success') throw new Error(local.errors.join(', '))
  expect(local.sample(180)).toMatchObject({ positions: { planet: { x: 0, y: 30 }, moon: { x: -2, y: 30 } },
    links: [{ distanceM: 2 }, { distanceM: expect.closeTo(Math.sqrt(1000), 10) }], direct: { distanceM: expect.closeTo(Math.sqrt(1044), 10) } })
  expect(calculateOrbitalSignal({ ...input, bodyAId: 'moon', bodyBId: 'planet', sweepBodyId: 'moon' })).toMatchObject({
    distanceM: 2, localVisibilityUnknown: true,
  })
})

it('keeps the longest orbit visible in the date overview and computes the selected UT independently', () => {
  const result = sampleOrbitalSignals({ ...input, positionMode: 'date', utS: 12.5 })
  if (result.status !== 'success') throw new Error(result.errors.join(', '))
  expect(result.samples).toHaveLength(241)
  expect(result.interval.end - result.interval.start).toBe(1000)
  expect(result.current.pointA).toMatchObject({ x: expect.closeTo(0, 10), y: 10 })
  expect(result.current.utS).toBe(12.5)
  const dated = prepareOrbitalPath({ ...input, positionMode: 'date' }, route)
  if (dated.status !== 'success') throw new Error(dated.errors.join(', '))
  expect(dated.interval.end - dated.interval.start).toBe(1000)
  expect(dated.sample(12.5)).toMatchObject({ direct: { distanceM: result.current.distanceM } })
})

it('bounds the existing radio curve and preserves differing bottlenecks, visibility checks, and missing rates', () => {
  const separation = { status: 'success' as const, min: 50, max: 70 }
  const first = { name: 'first', maximumRangeM: 100, baseRate: 8 }
  const second = { name: 'second', maximumRangeM: 60, baseRate: 1000 }
  const kerbalism = { exponent: 2, speed: 1, minimumRate: 0 }
  const bounded = boundHopPerformance(separation, first, kerbalism)
  // Stock smoothstep at fractions 0.3 and 0.5, and the independently squared efficiency.
  expect(bounded.lower.signal).toBeCloseTo(.216, 12)
  expect(bounded.lower.science).toBeCloseTo(8 * .216 ** 2, 12)
  expect(bounded.upper).toMatchObject({ signal: .5, efficiency: .25, science: 2 })
  expect(boundHopPerformance(separation, second, kerbalism).lower).toMatchObject({ signal: 0, science: 0, inRange: false })
  expect(boundHopPerformance(separation, { ...first, baseRate: null }, kerbalism).upper.science).toBeNull()
  const configured = combineSignalPath([bounded.upper, evaluatePathHop(second, 36, kerbalism)])
  expect(configured).toMatchObject({ signal: expect.closeTo(.176, 12), lowestHop: 1, scienceHop: 0, science: 2 })
  expect(chooseBestPath(bounded.upper, configured)).toBe('direct')
  expect(chooseBestPath(evaluatePathHop(first, 50, kerbalism, true), configured)).toBe('relay')
})

it.each([
  [stockPack, ['stock:kerbin', 'stock:ike']],
  [stockPack, ['stock:duna', 'stock:ike']],
  [stockPack, ['stock:kerbin', 'stock:duna', 'stock:ike']],
  [stockPack, ['stock:ike', 'stock:duna', 'stock:kerbin']],
  [stockPack, ['stock:kerbin', 'stock:jool', 'stock:laythe']],
  [stockPack, ['stock:mun', 'stock:kerbin', 'stock:duna', 'stock:ike']],
  [stockPack, ['stock:mun', 'stock:vall']],
  [rssPack, ['rss:earth', 'rss:mars', 'rss:phobos']],
  [stockKcalbelohPack, ['kcalbeloh:suluco', 'kcalbeloh:tot']],
  [stockKcalbelohPack, ['kcalbeloh:tot', 'kcalbeloh:suluco', 'kcalbeloh:sera', 'kcalbeloh:dipuc']],
] as const)('contains exact shared positions for $id / %j', (pack, ids) => {
  const { bodies } = getSignalOrbitalCatalog(pack)
  const date = prepareOrbitalPath({ ...input, bodies, positionMode: 'date' }, ids)
  if (date.status !== 'success') throw new Error(date.errors.join(', '))
  const options = hierarchySweepOrbits(bodies, ids)
  expect(options.length).toBeGreaterThan(0)
  const phase = prepareOrbitalPath({ ...input, bodies, sweepBodyId: options[0]!.id }, ids)
  if (phase.status !== 'success') throw new Error(phase.errors.join(', '))
  for (const sample of [date.sample(0), date.sample(654321), phase.sample(55), phase.sample(270)]) {
    if (sample.status !== 'success') throw new Error(sample.errors.join(', '))
    for (const [index, link] of sample.links.entries()) {
      const bounds = boundOrbitalSeparation(bodies, ids[index]!, ids[index + 1]!, false)
      if (bounds.status !== 'success') throw new Error(bounds.reason)
      expect(link.distanceM).toBeGreaterThanOrEqual(bounds.min - 1e-4)
      expect(link.distanceM).toBeLessThanOrEqual(bounds.max + 1e-4)
    }
  }
})

it('keeps the DSN as the final homeworld receiver on Ike → Duna → Kerbin', () => {
  const radio = getRadioProfile('stock')
  const restored = preparePathRadio(['stock:ike', 'stock:duna', 'stock:kerbin'].map((bodyId, index) => ({
    bodyId, name: bodyId, loadout: { selection: index === 2 ? 'dsn:dsn3' : 'ra-100', array: null, customPower: '', customRate: '' },
  })), { antennas: radio.vesselAntennas, dsnLevels: radio.dsnLevels, rangeMultiplier: 1, homeId: 'stock:kerbin' })
  expect(restored).toMatchObject({ status: 'success', hops: [{ maximumRangeM: 100e9 }, { maximumRangeM: expect.closeTo(Math.sqrt(100e9 * 250e9), 3) }] })
})


it('preserves the sampled same-parent envelope for Laythe and Vall', () => {
  const { bodies } = getSignalOrbitalCatalog(stockPack)
  const envelope = sampleOrbitalEnvelope(bodies, 'stock:laythe', 'stock:vall', false)
  // Coplanar circular radii from the stock config are 27,184 and 43,152 km.
  expect(envelope).toMatchObject({ status: 'success', closest: { distanceM: expect.closeTo(15_968_000, 6) },
    farthest: { distanceM: expect.closeTo(70_336_000, 6) } })
})

it('bounds linked binary radii without simulating independent Simetra/Simeht phases', () => {
  const { bodies } = getSignalOrbitalCatalog(stockKcalbelohPack)
  const ids = ['kcalbeloh:simetra', 'kcalbeloh:simeht']
  expect(boundOrbitalSeparation(bodies, ids[0]!, ids[1]!, false).status).toBe('success')
  expect(prepareOrbitalPath({ ...input, bodies, sweepBodyId: ids[1] }, ids)).toMatchObject({
    status: 'invalid', errors: [expect.stringContaining('shared timing')],
  })
  expect(prepareOrbitalPath({ ...input, bodies, positionMode: 'date' }, ids).status).toBe('success')
})
