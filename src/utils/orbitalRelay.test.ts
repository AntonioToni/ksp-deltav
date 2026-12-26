import { describe, expect, it } from 'vitest'
import { planetPacks } from '../data/planetPacks'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import type { Vector3 } from '../types/orbital'
import { orbitalPositionAtUT, vectorDistance } from './orbitalGeometry'
import { compatibleRelayGroup, formatOrbitalCoordinate, orbitalRelayId, previewRelayConstellation, previewRelayOrbit, previewRelaySpacing, relayElements, relayPlane, relayRegion, type AuthoredRelayOrbit } from './orbitalRelay'
import { prepareOrbitalPath } from './orbitalSignals'

const origin = { x: 0, y: 0, z: 0 }
const star = { id: 'sun', kind: 'star', parentBodyId: null, radiusM: 1, gravitationalParameter: 4 }
const ellipse = { semiMajorAxisM: 100, eccentricity: 0, inclinationDeg: 90, longitudeAscendingNodeDeg: 90,
  argumentOfPeriapsisDeg: 0, meanAnomalyAtEpochRad: 0, periodS: 1000, epochS: 0 }
const planet = { id: 'p', kind: 'planet', parentBodyId: 'sun', radiusM: 4, sphereOfInfluenceM: 8, orbit: ellipse }
const second = { ...planet, id: 'q', orbit: { ...ellipse, longitudeAscendingNodeDeg: 180, inclinationDeg: 0 } }
const orbit = (radiusM: number, phaseRad = 0, epochS = 2.125): AuthoredRelayOrbit =>
  ({ systemId: 'test', parentId: 'sun', plane: relayPlane, radiusM, phaseRad, epochS })

describe('orbital relay geometry', () => {
  it.each([17e9, 45e9])('propagates a Stock radius of %s analytically in the reference plane', radius => {
    const catalog = getSignalOrbitalCatalog(planetPacks.find(pack => pack.id === 'stock')!)
    const parent = catalog.bodies.find(body => body.id === 'stock:kerbol')!
    const authored = { ...orbit(radius, 0, -315.125), parentId: parent.id, systemId: 'stock' }
    const model = relayElements(authored, parent)!
    const period = 2 * Math.PI * Math.sqrt(radius ** 3 / parent.gravitationalParameter!)
    expect(model.periodS / period).toBeCloseTo(1, 13)
    for (const [phase, expected] of [[0, { x: radius, y: 0, z: 0 }],
      [.25, { x: 0, y: radius, z: 0 }], [-.25, { x: 0, y: -radius, z: 0 }],
      [1, { x: radius, y: 0, z: 0 }], [4096.25, { x: 0, y: radius, z: 0 }]] satisfies [number, Vector3][]) {
      // Bound input UT rounding at large offsets relative to the orbital scale.
      expect(vectorDistance(orbitalPositionAtUT(model, authored.epochS + phase * period), expected)).toBeLessThan(radius * 1e-11)
    }
  })

  it.each([
    ['stock', 'stock:kerbin', 'stock:duna', 'stock:kerbol', 113.67],
    ['opm', 'stock:kerbin', 'opm:sarnus', 'stock:kerbol', 675.76],
    ['rss', 'rss:earth', 'rss:mars', 'rss:sun', 7288.44],
  ])('supports the reviewed %s frame', (id, first, second, parent, bound) => {
    const pack = planetPacks.find(pack => pack.id === id)!
    const region = relayRegion(getSignalOrbitalCatalog(pack).bodies, [first, second])
    if ('error' in region) throw Error(region.error)
    expect(region.parent.id).toBe(parent)
    expect(region.outerRadiusM / 1e9).toBeCloseTo(bound, 2)
  })

  it('keeps unverified multi-star and user-imported reference frames unavailable', () => {
    const pack = planetPacks.find(pack => pack.id === 'stock-kcalbeloh')!
    const { bodies } = getSignalOrbitalCatalog(pack)
    expect(relayRegion(bodies, ['stock:kerbin', 'stock:duna'])).toHaveProperty('error')
    expect(relayRegion(bodies, ['kcalbeloh:mehtna', 'kcalbeloh:meiuqer'])).toHaveProperty('error')
    const custom = getSignalOrbitalCatalog({ ...pack, id: 'my-copy' })
    expect(relayRegion(custom.bodies, ['stock:kerbin', 'stock:duna'])).toHaveProperty('error')
  })

  it('derives placement bounds and rejects unknown clearance or ambiguous frames', () => {
    const region = relayRegion([star, planet, second], ['p', 'q'])
    if ('error' in region) throw Error(region.error)
    expect(region.outerRadiusM).toBe(108)
    const positions = { sun: origin, p: { x: 100, y: 0, z: 0 }, q: { x: -100, y: 0, z: 0 } }
    expect(previewRelayOrbit(region, 'test', 60, 0, -2.125, positions)).toMatchObject({ orbit: orbit(60, 0, -2.125) })
    expect(previewRelayOrbit(region, 'test', 1, 0, 0, positions)).toHaveProperty('error')
    expect(previewRelayOrbit(region, 'test', 109, 0, 0, positions)).toHaveProperty('error')
    expect(previewRelayOrbit(region, 'test', 100, 0, 0, positions)).toHaveProperty('error')
    expect(previewRelayOrbit(region, 'test', 60, 0, Infinity, positions)).toHaveProperty('error')
    expect(previewRelayOrbit(region, 'test', 60, 0, 0, { sun: origin })).toHaveProperty('error')
    expect(relayRegion([star, { ...planet, sphereOfInfluenceM: undefined }], ['p'])).toHaveProperty('error')
    expect(relayRegion([star, planet, { ...second, parentBodyId: null }], ['p', 'q'])).toHaveProperty('error')
  })

  it.each([2, 3])('spaces %s equal-radius relays at one inspected UT', count => {
    const region = relayRegion([star, planet, second], ['p', 'q'])
    if ('error' in region) throw Error(region.error)
    const positions = { sun: origin, p: { x: 100, y: 0, z: 0 }, q: { x: -100, y: 0, z: 0 } }
    const relay = (id: number, radius: number) => ({ kind: 'orbit' as const, id, orbit: orbit(radius, id * .27) })
    const authored = [relay(3, count === 3 ? 60 : 59), relay(2, 60), relay(1, 60)]
    const group = compatibleRelayGroup(authored, 2)
    expect(group.map(row => row.id)).toEqual(count === 3 ? [2, 1, 3] : [2, 1])
    const time = -315.125
    const preview = previewRelaySpacing(group, region, time, positions)
    if (!preview.changes) throw Error(preview.error)
    expect(preview.changes.map(change => change.id)).toEqual(group.slice(1).map(row => row.id))
    const models = [group[0]!.orbit, ...preview.changes.map(change => {
      expect(change.orbit).toMatchObject({ epochS: time, radiusM: 60, parentId: 'sun', plane: relayPlane })
      return change.orbit
    })].map(definition => relayElements(definition, star)!)
    for (const inspected of [time, time + 7.25 * models[0]!.periodS]) {
      const current = models.map(model => orbitalPositionAtUT(model, inspected))
      for (let index = 0; index < count; index++) {
        expect(vectorDistance(current[index]!, current[(index + 1) % count]!))
          .toBeCloseTo(120 * Math.sin(Math.PI / count), 10)
      }
    }
    const incompatible = compatibleRelayGroup([relay(1, 60), relay(2, 59)], 1)
    expect(incompatible).toHaveLength(1)
    expect(previewRelaySpacing(incompatible, region, time, positions)).toHaveProperty('error')
  })

  it.each([1, 2, 3])('previews %s new relays at one exact anchor and epoch', count => {
    const region = relayRegion([star, planet, second], ['p', 'q'])
    if ('error' in region) throw Error(region.error)
    const positions = { sun: origin, p: { x: 100, y: 0, z: 0 }, q: { x: -100, y: 0, z: 0 } }
    const radius = 60.12345678901234
    const angle = 2.123456789012345
    const epoch = -315.125
    const result = previewRelayConstellation(region, 'test', radius, angle, epoch, count, positions)
    if (!result.relays) throw Error(result.error)
    expect(result.relays).toHaveLength(count)
    expect(result.relays[0]!.orbit).toEqual(orbit(radius, angle, epoch))
    const periods = new Set(result.relays.map(relay => relay.periodS))
    expect(periods.size).toBe(1)
    const models = result.relays.map(relay => {
      expect(relay.orbit).toMatchObject({ radiusM: radius, epochS: epoch, parentId: 'sun', plane: relayPlane })
      return relayElements(relay.orbit, star)!
    })
    for (const step of [-12.25, 0, 7.5]) {
      const current = models.map(model => orbitalPositionAtUT(model, epoch + step * model.periodS))
      for (let index = 1; index < count; index++) {
        expect(vectorDistance(current[index - 1]!, current[index]!))
          .toBeCloseTo(2 * radius * Math.sin(Math.PI / count), 10)
      }
    }
  })

  it('rejects the whole new group when a later relay would fail clearance', () => {
    const region = relayRegion([star, planet, second], ['p', 'q'])
    if ('error' in region) throw Error(region.error)
    const positions = { sun: origin, p: { x: 100, y: 0, z: 0 }, q: { x: -100, y: 0, z: 0 } }
    expect(previewRelayConstellation(region, 'test', 100, -2 * Math.PI / 3, 0, 1, positions)).toHaveProperty('relays')
    expect(previewRelayConstellation(region, 'test', 100, -2 * Math.PI / 3, 0, 3, positions))
      .toEqual({ error: 'Relay 2 · Choose a point outside the sphere of influence of p.' })
    expect(previewRelayConstellation(region, 'test', 60, 0, 0, 4, positions)).toHaveProperty('error')
  })

  it('keeps orbital display precision useful close to zero', () => {
    expect(formatOrbitalCoordinate(30.465920389335384, 3)).toBe('30.466')
    expect(formatOrbitalCoordinate(119.93083700607495, 2)).toBe('119.93')
    expect(formatOrbitalCoordinate(.00000012342, 3)).toBe('1.23e-7')
    expect(formatOrbitalCoordinate(-.004567, 2)).toBe('-0.00457')
    expect(formatOrbitalCoordinate(NaN, 2)).toBe('')
  })

  it('uses the same 3D table for mixed links and retains the parent star as a blocker', () => {
    const left = orbitalRelayId(1), right = orbitalRelayId(2)
    const placed = new Map([
      [left, { kind: 'orbit', id: left, orbit: orbit(60, 0, 250) }],
      [right, { kind: 'orbit', id: right, orbit: orbit(50, Math.PI, 250) }],
    ] as const)
    const path = prepareOrbitalPath({ bodies: [star, planet, second], bodyAId: 'p', bodyBId: 'q',
      geometry: 'actual', positionMode: 'date', phaseDeg: 0, utS: 250, powerA: 1, powerB: 1,
      occlusionFactor: 1, rangeMultiplier: 1 }, ['p', left, right, 'q'], undefined, placed)
    if (path.status !== 'success') throw Error(path.errors.join(', '))
    const sample = path.sample(250)
    if (sample.status !== 'success') throw Error(sample.errors.join(', '))
    expect(sample.positions.p!.z).toBeCloseTo(100, 8)
    expect(sample.links[0]!.distanceM).toBeCloseTo(Math.hypot(100, 60), 8)
    expect(sample.links[1]).toMatchObject({ distanceM: 110, blockers: ['sun'] })
    expect(sample.links[2]!.distanceM).toBeCloseTo(Math.hypot(50, 100), 8)
    expect(path.tracksAt(sample.positions).find(track => track.bodyId === left)?.points[0]).toEqual(sample.positions[left])
    expect(relayElements(orbit(60), star)!.periodS / relayElements(orbit(50), star)!.periodS).toBeCloseTo((60 / 50) ** 1.5, 12)
  })
})
