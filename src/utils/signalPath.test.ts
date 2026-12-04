import { describe, expect, it } from 'vitest'
import { getEffectiveDsnLevels, radioProfileOptions } from '../data/radioProfiles'
import { stockPack } from '../data/stock'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockKcalbelohPack } from '../data/kcalbeloh'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import type { OrbitalBody, OrbitalSignalInput } from '../types/orbital'
import { samplePathEnvelope, preparePathEnvelope } from './orbitalPathEnvelope'
import { calculateOrbitalSignal, prepareOrbitalPath } from './orbitalSignals'
import { vectorDistance } from './orbitalGeometry'
import { applyPathBlockage, chooseBestPath, combineSignalPath, evaluatePathHop, preparePathRadio, type PathRadio, type SignalPathNode } from './signalPath'

const star: OrbitalBody = { id: 'star', parentBodyId: null, radiusM: 1 }
const body = (id: string, radius: number, changes: Partial<NonNullable<OrbitalBody['orbit']>> = {}, parentBodyId = 'star'): OrbitalBody => ({
  id, parentBodyId, radiusM: .1, orbit: { semiMajorAxisM: radius, inclinationDeg: 0, longitudeAscendingNodeDeg: 0,
    argumentOfPeriapsisDeg: 0, eccentricity: 0, epochS: 0, meanAnomalyAtEpochRad: 0, periodS: radius * 10, ...changes },
})
const radio = (first = 100, second = 100, direct = 100): PathRadio => ({
  status: 'success', hops: [{ maximumRangeM: first, name: 'A → R', baseRate: 8 }, { maximumRangeM: second, name: 'R → B', baseRate: 800 }],
  direct: { maximumRangeM: direct, name: 'A → B', baseRate: 8 },
})
const kerbalism = { exponent: 2, speed: 1, minimumRate: 0 }
const stockRadio = radioProfileOptions.find(profile => profile.id === 'stock')!
const loadout = (bodyId: string, selection: string): SignalPathNode => ({ bodyId, name: bodyId, loadout: { selection, customPower: '', customRate: '', array: null } })
const pathOptions = { antennas: stockRadio.vesselAntennas, dsnLevels: stockRadio.dsnLevels, homeId: 'home', rangeMultiplier: 1 }
const circles = [star, body('a', 10), body('r', 20), body('b', 30)]
const ids = ['a', 'r', 'b']
const dated = (bodies: OrbitalBody[]): OrbitalSignalInput => ({
  bodies, bodyAId: 'a', bodyBId: 'b', geometry: 'actual', positionMode: 'date', phaseDeg: 0, utS: 0,
  powerA: 100, powerB: 100, rangeMultiplier: 1, occlusionFactor: 1,
})

describe('directional relay radio', () => {
  it.each(radioProfileOptions.map(profile => [profile.id, profile] as const))('preserves the direct calculation of %s', (_, profile) => {
    const result = preparePathRadio([loadout('a', 'ra-100'), loadout('home', 'dsn:dsn3')], {
      ...pathOptions, antennas: profile.vesselAntennas, dsnLevels: getEffectiveDsnLevels(profile), kerbalism: profile.kerbalism ? kerbalism : undefined,
    })
    if (result.status === 'invalid') throw new Error(result.message)
    const powerA = profile.vesselAntennas.find(antenna => antenna.id === 'ra-100')!.power
    const powerB = profile.dsnLevels.find(level => level.id === 'dsn3')!.power
    const existing = calculateOrbitalSignal({ ...dated([]), geometry: 'manual-distance', distanceM: 10e9, powerA, powerB })
    if (existing.status !== 'success') throw new Error(existing.errors[0])
    expect(result.direct.maximumRangeM).toBe(existing.maximumRangeM)
    const hop = evaluatePathHop(result.hops[0]!, 10e9, result.kerbalism)
    expect(combineSignalPath([hop])).toMatchObject(hop)
    expect(hop.signal).toBe(existing.rangeStrength)
  })

  it('uses distinct transmit and receive powers for mixed arrays and never forwards a DSN', () => {
    const mixed = loadout('relay', 'array')
    mixed.loadout.array = [{ antennaId: 'ra-100', count: 1 }, { antennaId: 'hg-55', count: 2 }]
    const route = preparePathRadio([loadout('a', 'hg-55'), mixed, loadout('home', 'dsn:dsn3')], pathOptions)
    if (route.status === 'invalid') throw new Error(route.message)
    expect(route.hops[0]!.maximumRangeM).toBeCloseTo(Math.sqrt(15e9 * 100e9), 4)
    expect(route.hops[1]!.maximumRangeM).toBeGreaterThan(Math.sqrt(100e9 * 250e9))
    expect(route.direct.maximumRangeM).toBeCloseTo(Math.sqrt(15e9 * 250e9), 4)
    expect(preparePathRadio([loadout('a', 'hg-55'), loadout('home', 'dsn:dsn3'), loadout('b', 'ra-100')], pathOptions).status).toBe('invalid')
    expect(preparePathRadio([loadout('home', 'dsn:dsn3'), loadout('b', 'ra-100')], pathOptions).status).toBe('invalid')
    expect(preparePathRadio([loadout('a', 'hg-55'), loadout('relay', 'hg-55'), loadout('home', 'dsn:dsn3')], pathOptions).status).toBe('invalid')
  })

  it('multiplies raw strengths and separately identifies the slowest science configured hop', () => {
    const model = radio()
    const hops = model.hops.map((hop, index) => evaluatePathHop(hop, index === 0 ? 50 : 70, kerbalism))
    const result = combineSignalPath(hops)
    expect(result.signal).toBeCloseTo(.108, 12)
    expect(result.efficiency).toBeCloseTo(.216 ** 2, 12)
    expect(result.lowestHop).toBe(1)
    expect(result.scienceHop).toBe(0)
    expect(result.science).toBe(2)
    const floor = { ...kerbalism, minimumRate: 4 }
    expect(combineSignalPath(model.hops.map((hop, index) => evaluatePathHop(hop, index === 0 ? 50 : 70, floor))).science).toBe(4)
    expect(combineSignalPath([hops[0]!, evaluatePathHop({ ...model.hops[1]!, baseRate: null }, 70, kerbalism)]).science).toBeNull()
    expect(combineSignalPath([hops[0]!, evaluatePathHop(model.hops[1]!, 100, kerbalism)]).science).toBe(0)
    expect(combineSignalPath([hops[0]!, evaluatePathHop(model.hops[1]!, 70, kerbalism, true)])).toMatchObject({ science: 0, signal: 0, inRange: false })
    const tiny = { signal: 1e-200, inRange: true, efficiency: null, science: null }
    expect(combineSignalPath([tiny, tiny, tiny])).toMatchObject({ signal: Number.MIN_VALUE, inRange: true })
  })
})

describe('shared route orbits', () => {
  it.each(['circular', 'actual'] as const)('keeps every %s body position when reversing up to three relays', geometry => {
    const { bodies } = getSignalOrbitalCatalog(stockPack)
    const a = 'stock:dres'
    const b = 'stock:kerbin'
    const relays = ['stock:duna', 'stock:eve', 'stock:moho']
    for (const count of [0, 1, 2, 3]) {
      const path = [a, ...relays.slice(0, count), b]
      for (const positionMode of ['phase', 'date'] as const) {
        const input = { ...dated(bodies), geometry, positionMode, utS: 11_000_000, referenceTrueAnomalyDeg: 23 }
        const forward = prepareOrbitalPath(input, path, a)
        const reverse = prepareOrbitalPath(input, path.toReversed(), a)
        if (forward.status !== 'success' || reverse.status !== 'success') throw new Error('Expected modeled paths')
        for (const sample of positionMode === 'phase' ? [0, 90, 359, 360] : [0, 11_000_000]) {
          const original = forward.sample(sample)
          const reversed = reverse.sample(sample)
          if (original.status !== 'success' || reversed.status !== 'success') throw new Error('Expected shared positions')
          expect(reversed.positions).toEqual(original.positions)
          expect(reversed.direct).toEqual(original.direct)
          expect(reversed.links).toEqual(original.links.toReversed())
          const strength = (links: typeof original.links) => links.map(link =>
            evaluatePathHop({ name: 'Symmetric 100 Gm link', maximumRangeM: 100e9, baseRate: null }, link.distanceM, undefined, link.blockers.length > 0))
          expect(combineSignalPath(strength(reversed.links)).signal).toBeCloseTo(combineSignalPath(strength(original.links)).signal, 14)
        }
      }
    }
  })

  it('recovers circular dense-reference extrema and exposes positive, partial and absent sampled coverage', () => {
    const geometry = preparePathEnvelope(circles, ids, false)
    const envelope = samplePathEnvelope(geometry, radio(), 1)
    if (envelope.status === 'unavailable') throw new Error(envelope.reason)
    expect(envelope.slices[0]).toEqual(envelope.slices[360])
    expect(envelope.total.route.inRange).toBe(envelope.total.route.checks)
    expect(envelope.slices[180]!.route.blocked).toBeGreaterThan(0)
    const attenuation = (d: number) => { const k = 1 - d / 100; return k * k * (3 - 2 * k) }
    for (const degrees of [0, 46, 168, 205, 351]) {
      const theta = degrees * Math.PI / 180
      const target = envelope.slices[degrees]!
      const independent = Array.from({ length: 1440 }, (_, index) => {
        const alpha = index * Math.PI / 720
        const a = Math.hypot(10 - 20 * Math.cos(alpha), 20 * Math.sin(alpha))
        const b = Math.hypot(30 * Math.cos(theta) - 20 * Math.cos(alpha), 30 * Math.sin(theta) - 20 * Math.sin(alpha))
        return attenuation(a) * attenuation(b)
      })
      expect(target.route.signal.min.value).toBeCloseTo(Math.min(...independent), 4)
      expect(target.route.signal.max.value).toBeCloseTo(Math.max(...independent), 4)
      expect(target.direct.signal.max.value).toBeCloseTo(attenuation(Math.sqrt(1000 - 600 * Math.cos(theta))), 12)
    }
    const partial = samplePathEnvelope(geometry, radio(20, 20, 15), 1)
    const none = samplePathEnvelope(geometry, radio(9, 20, 100), 1)
    if (partial.status !== 'success' || none.status !== 'success') throw new Error('Expected circular envelope')
    expect(partial.total.route.inRange).toBeGreaterThan(0)
    expect(partial.total.route.inRange).toBeLessThan(partial.total.route.checks)
    expect(partial.total.direct.inRange).toBe(0)
    expect(none.total.route.inRange).toBe(0)
    expect(none.total.direct.inRange).toBe(none.total.direct.checks)
  })

  it('conditions inclined and eccentric hops on the same coordinates and preserves repeated phases', () => {
    const system = [star, body('a', 10, { inclinationDeg: 27, eccentricity: .2, longitudeAscendingNodeDeg: 64 }),
      body('r', 20, { inclinationDeg: 15, eccentricity: .3, argumentOfPeriapsisDeg: 160 }), body('b', 30, { eccentricity: .15 })]
    const plan = preparePathEnvelope(system, ['a', 'r', 'a', 'b'], false)
    if (plan.status !== 'success') throw new Error(plan.reason)
    const sample = plan.sample(67, [30, 42], 1)
    expect(sample.distances[0]).toBe(sample.distances[1])
    expect(sample.distances[2]).toBe(sample.directDistance)
    expect(sample.blocked[2]).toBe(sample.directBlocked)
    expect(preparePathEnvelope(system, ['a', 'a', 'b'], false).status).toBe('unavailable')
    expect(preparePathEnvelope([star, body('a', 10), { ...system[2]!, orbit: undefined }, body('b', 30)], ids, false).status).toBe('unavailable')
  })

  it('approaches a dense, independent joint reference for inclined eccentric orbits', () => {
    const system = [star, body('a', 10, { inclinationDeg: 29, eccentricity: .22, longitudeAscendingNodeDeg: 60, argumentOfPeriapsisDeg: 24 }),
      body('r', 20, { inclinationDeg: 41, eccentricity: .32, longitudeAscendingNodeDeg: 80, argumentOfPeriapsisDeg: 250 }),
      body('b', 30, { inclinationDeg: 12, eccentricity: .15, longitudeAscendingNodeDeg: 184, argumentOfPeriapsisDeg: 50 })]
    const radians = Math.PI / 180
    // Reconstruct vectors from the orbital plane equation and focal radius,
    // independently of the production projected-longitude inversion.
    function referencePoints(body: OrbitalBody) {
      const orbit = body.orbit!
      const ascendingNode = orbit.longitudeAscendingNodeDeg! * radians
      const periapsis = orbit.argumentOfPeriapsisDeg! * radians
      const tilt = orbit.inclinationDeg! * radians
      return Array.from({ length: 720 }, (_, index) => {
        const longitude = index * radians / 2
        const z = Math.tan(tilt) * Math.sin(longitude - ascendingNode)
        const norm = Math.hypot(1, z)
        const cosine = (Math.cos(ascendingNode - longitude) * Math.cos(periapsis) +
          Math.sin(longitude - ascendingNode) / Math.cos(tilt) * Math.sin(periapsis)) / norm
        const radius = orbit.semiMajorAxisM! * (1 - orbit.eccentricity! ** 2) / (1 + orbit.eccentricity! * cosine)
        return [Math.cos(longitude) * radius / norm, Math.sin(longitude) * radius / norm, z * radius / norm]
      })
    }
    const [a, r, b] = system.slice(1).map(referencePoints)
    const independentStrength = (left: number[], right: number[]) => {
      const d = Math.hypot(left[0]! - right[0]!, left[1]! - right[1]!, left[2]! - right[2]!)
      return 1 - 3 * (d / 100) ** 2 + 2 * (d / 100) ** 3
    }
    const result = samplePathEnvelope(preparePathEnvelope(system, ids, false), radio(), 1)
    if (result.status !== 'success') throw new Error(result.reason)
    for (const degrees of [0, 70, 220]) {
      let min = Infinity, max = -Infinity
      for (let orientation = 0; orientation < 720; orientation++) {
        for (const relay of r!) {
          const strength = independentStrength(a![orientation]!, relay) * independentStrength(relay, b![(orientation + degrees * 2) % 720]!)
          min = Math.min(min, strength)
          max = Math.max(max, strength)
        }
      }
      const bounds = result.slices[degrees]!.route.signal
      expect(Math.abs(bounds.min.value - min)).toBeLessThan(.002)
      expect(Math.abs(bounds.max.value - max)).toBeLessThan(.002)
    }
  })

  it('uses one dated frame for a hierarchical route and agrees with independent endpoint evaluations', () => {
    const catalog = [star, body('a', 10), body('r', 20), body('b', 3, { meanAnomalyAtEpochRad: 1 }, 'r')]
    expect(preparePathEnvelope(catalog, ids, false).status).toBe('unavailable')
    const input = dated(catalog)
    const plan = prepareOrbitalPath(input, ids)
    if (plan.status !== 'success') throw new Error(plan.errors[0])
    expect(plan.interval.kind).toBe('fixed-time')
    const result = plan.sample(24)
    if (result.status !== 'success') throw new Error(result.errors[0])
    expect(result.links[1]?.distanceM).toBeCloseTo(3, 11)
    expect(result.direct.distanceM).toBe(vectorDistance(result.positions.a!, result.positions.b!))
    for (const [index, link] of result.links.entries()) {
      const single = calculateOrbitalSignal({ ...input, bodyAId: ids[index]!, bodyBId: ids[index + 1]!, utS: 24 })
      if (single.status !== 'success') throw new Error(single.errors[0])
      expect(link.distanceM).toBeCloseTo(single.distanceM, 11)
      expect(link.blockers).toEqual(single.blockingBodyIds)
    }
  })

  it('separates modeled blockage from the unobstructed signal', () => {
    const system = [star, body('a', 10), body('r', 20, { meanAnomalyAtEpochRad: Math.PI }), body('b', 30)]
    const plan = prepareOrbitalPath(dated(system), ids)
    if (plan.status !== 'success') throw new Error(plan.errors[0])
    const sample = plan.sample(0)
    if (sample.status !== 'success') throw new Error(sample.errors[0])
    expect(sample.links.map(hop => hop.blockers)).toEqual([['star'], ['star', 'a']])
    expect(sample.direct.blockers).toEqual([])
  })

  it.each([
    [stockPack, ['stock:kerbin', 'stock:duna', 'stock:dres']],
    [opmPack, ['stock:kerbin', 'stock:jool', 'opm:sarnus']],
    [rssPack, ['rss:earth', 'rss:mars', 'rss:jupiter']],
    [stockKcalbelohPack, ['stock:kerbin', 'stock:duna', 'stock:dres']],
  ] as const)('uses the existing %s catalog', (pack, orbitIds) => {
    const catalog = getSignalOrbitalCatalog(pack)
    expect(preparePathEnvelope(catalog.bodies, orbitIds, false).status).toBe('success')
    expect(prepareOrbitalPath({ ...dated(catalog.bodies), utS: 42 }, orbitIds).status).toBe('success')
  })

  it('bounds the work for the longest supported path', () => {
    const catalog = [...circles, body('s', 24, { eccentricity: .3 }), body('t', 27)]
    const model = radio()
    model.hops.push(...model.hops)
    model.kerbalism = kerbalism
    const result = samplePathEnvelope(preparePathEnvelope(catalog, ['a', 'r', 's', 't', 'b'], false), model, 1)
    if (result.status !== 'success') throw new Error(result.reason)
    expect(result.total.route.checks).toBeLessThan(120_000)
    expect(result.slices).toHaveLength(361)
    expect(result.slices[360]).toEqual(result.slices[0])
  })
})

describe('best of the direct link and the complete relay chain', () => {
  it('selects by usable CommNet signal even when a different path is faster for science', () => {
    const direct = evaluatePathHop({ ...radio().direct, baseRate: 8000 }, 50, kerbalism)
    const chain = combineSignalPath([
      evaluatePathHop({ ...radio().hops[0]!, baseRate: 8000 }, 20, kerbalism),
      evaluatePathHop({ ...radio().hops[1]!, baseRate: 80 }, 20, kerbalism),
    ])
    expect(direct.signal).toBe(.5)
    expect(direct.science).toBe(2000)
    expect(chain.signal).toBeCloseTo(.802816, 12)
    expect(chain.science).toBeCloseTo(64.22528, 12)
    expect(chooseBestPath(direct, chain)).toBe('relay')
    expect(chooseBestPath({ ...direct, signal: .9 }, chain)).toBe('direct')
    expect(chooseBestPath({ ...direct, signal: chain.signal }, chain)).toBe('direct')

    const blockedDirect = applyPathBlockage(direct, true, true)
    const blockedRelay = applyPathBlockage(chain, true, true)
    expect(chooseBestPath(blockedDirect, chain)).toBe('relay')
    expect(chooseBestPath(direct, blockedRelay)).toBe('direct')
    expect(chooseBestPath(blockedDirect, blockedRelay)).toBe('none')
    const unknown = { ...direct, science: null }
    expect(chooseBestPath(unknown, blockedRelay)).toBe('direct')
    expect(applyPathBlockage(unknown, false, true).science).toBeNull()
    expect(applyPathBlockage(unknown, true, true).science).toBe(0)
  })

  it('retains the selected path’s rate in a per-configuration potential envelope', () => {
    const model = { ...radio(), kerbalism }
    const geometry = preparePathEnvelope(circles, ids, false)
    const result = samplePathEnvelope(geometry, model, 1)
    if (result.status !== 'success') throw new Error(result.reason)
    const same = result.slices[0]!
    const opposite = result.slices[180]!
    // Circular, collinear 10/20/30 m radii give 20 m direct and two 10 m relay hops.
    expect(same.direct.signal.min.value).toBeCloseTo(.896, 12)
    expect(same.best.signal.min).toMatchObject({ value: same.direct.signal.min.value, path: 'direct' })
    expect(same.best.signal.max.value).toBeCloseTo(.972 ** 2, 12)
    expect(same.best.signal.max.path).toBe('relay')
    expect(same.choices.potentialDirect).toBeGreaterThan(0)
    expect(same.choices.potentialRelay).toBeGreaterThan(0)
    expect(same.best.science!.min.value).toBeCloseTo(8 * .896 ** 2, 10)
    expect(same.best.science!.max.value).toBeCloseTo(8 * .972 ** 2, 10)
    expect(same.route.blocked).toBeGreaterThan(0)
    expect(same.best.usable).toBe(same.best.checks)
    expect(opposite.direct.blocked).toBe(opposite.direct.checks)
    expect(opposite.choices.blockageBackup).toBeGreaterThan(0)
    expect(opposite.best.usable).toBeGreaterThan(0)
    expect(opposite.best.usable).toBeLessThan(opposite.best.checks)
    expect(opposite.best.actualSignal.max.value).toBeCloseTo(opposite.route.actualSignal.max.value, 12)
    expect(result.slices[360]).toEqual(same)
    for (const { best, direct, route } of result.slices) {
      expect(best.signal.min.value).toBeGreaterThanOrEqual(direct.signal.min.value)
      expect(best.signal.max.value).toBe(Math.max(direct.signal.max.value, route.signal.max.value))
      expect(best.usable).toBeGreaterThanOrEqual(Math.max(direct.usable, route.usable))
    }
  })

  it('keeps unavailable geometry distinct from a computed lack of connectivity', () => {
    const invalid = preparePathEnvelope([...circles, body('moon', 2, {}, 'r')], ['a', 'moon', 'b'], false)
    expect(samplePathEnvelope(invalid, radio(), 1)).toMatchObject({ status: 'unavailable' })
    const unavailable = samplePathEnvelope(preparePathEnvelope(circles, ids, false), { ...radio(5, 5, 5), kerbalism }, 1)
    if (unavailable.status !== 'success') throw new Error(unavailable.reason)
    expect(unavailable.total.best).toMatchObject({ inRange: 0, usable: 0, science: { min: { value: 0 }, max: { value: 0 } } })
    expect(unavailable.total.best.signal.max.path).toBe('none')
  })

  it('reproduces the PBC Jool → Duna → Kerbin comparison with the pinned orbital data', () => {
    const profile = radioProfileOptions.find(item => item.id === 'pbc-kerbalism')!
    const stock = getSignalOrbitalCatalog(stockPack)
    const nodes = [loadout('stock:jool', 'ra-100'), loadout('stock:duna', 'ra-100'), loadout('stock:kerbin', 'dsn:dsn3')]
    const model = preparePathRadio(nodes, { ...pathOptions, antennas: profile.vesselAntennas, dsnLevels: getEffectiveDsnLevels(profile),
      homeId: 'stock:kerbin', kerbalism: { exponent: 6.00918, speed: 1.5, minimumRate: 1 } })
    if (model.status !== 'success') throw new Error(model.message)
    const result = samplePathEnvelope(preparePathEnvelope(stock.bodies, nodes.map(node => node.bodyId), false), model, 1)
    if (result.status !== 'success') throw new Error(result.reason)
    const { direct, route, best, choices } = result.total
    expect(direct.signal.min.value).toBeCloseTo(.4361, 4)
    expect(direct.signal.max.value).toBeCloseTo(.7489, 4)
    expect(route.signal.min.value).toBeCloseTo(.0125, 4)
    expect(route.signal.max.value).toBeCloseTo(.5773, 4)
    expect(best.signal.min.value).toBe(direct.signal.min.value)
    expect(best.signal.max.value).toBe(direct.signal.max.value)
    expect(choices.potentialDirect).toBeGreaterThan(0)
    expect(choices.potentialRelay).toBeGreaterThan(0)
    expect(choices.strongerRelay).toBeGreaterThan(0)
    expect(choices.blockageBackup).toBeGreaterThan(0)
    expect(best.usable).toBeGreaterThan(direct.usable)

    const ephemeris = prepareOrbitalPath(dated(stock.bodies), nodes.map(node => node.bodyId))
    if (ephemeris.status !== 'success') throw new Error(ephemeris.errors[0])
    const sample = ephemeris.sample(7200)
    if (sample.status !== 'success') throw new Error(sample.errors[0])
    expect(sample.direct.blockers).toContain('stock:laythe')
    expect(sample.links.map(link => link.blockers)).toEqual([[], []])
    const directAtDate = evaluatePathHop(model.direct, sample.direct.distanceM, model.kerbalism, true)
    const relayAtDate = combineSignalPath(sample.links.map((link, i) =>
      evaluatePathHop(model.hops[i]!, link.distanceM, model.kerbalism)))
    expect(chooseBestPath(directAtDate, relayAtDate)).toBe('relay')
    expect(relayAtDate.inRange).toBe(true)
  })
})

it('aggregates correlated signal and rate extrema after selection', () => {
  const geometry = preparePathEnvelope(circles, ids, false)
  if (geometry.status !== 'success') throw new Error(geometry.reason)
  const model = { ...radio(), direct: { ...radio().direct, baseRate: 8000 }, kerbalism }
  model.hops[0]!.baseRate = 8000
  model.hops[1]!.baseRate = 80
  const result = samplePathEnvelope({
    ...geometry, dimensions: 0, samples: [[0], [1]],
    sample: (_, angles) => angles[0] === 1
      ? { distances: [70, 70], directDistance: 10, blocked: [false, false], directBlocked: false }
      : { distances: [25, 25], directDistance: 50, blocked: [false, false], directBlocked: false },
  }, model, 1)
  if (result.status !== 'success') throw new Error(result.reason)
  const { best, direct, route } = result.total
  expect(best.signal.min.value).toBeCloseTo(.7119140625, 12)
  expect(best.signal.min.value).toBeGreaterThan(Math.max(direct.signal.min.value, route.signal.min.value))
  expect(best.science!.min.path).toBe('relay')
  expect(best.science!.min.value).toBeCloseTo(56.953125, 12)
  expect(best.science!.min.value).toBeLessThan(direct.science!.min.value)
})
