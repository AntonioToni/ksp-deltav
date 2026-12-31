import { expect, it } from 'vitest'
import { systemTracks } from '../../../src/components/signals/signalOrbitScene'
import { builtInConfigurations, planetPacks } from '../../../src/data/planetPacks'
import { radioProfileOptions } from '../../../src/data/radioProfiles'
import { getSignalOrbitalCatalog } from '../../../src/data/signalOrbitalCatalog'
import { defaultMission, defaultRadio, defaultSignalLoadout, defaultSignals } from '../../../src/planning/state'
import { capturePortablePlan, validatePlanningSnapshot } from '../../../src/planning/snapshots'
import { orbitalPositionAtUT, subtractVectors, vectorDistance } from '../../../src/utils/orbitalGeometry'
import { orbitalRelayId, relayElements, previewRelayConstellation, previewRelayOrbit, relayRegion } from '../../../src/utils/orbitalRelay'
import { calculateOrbitalSignal, prepareOrbitalPath } from '../../../src/utils/orbitalSignals'
import { MAX_SIGNAL_RELAYS, preparePathRadio } from '../../../src/utils/signalPath'

const catalog = (id: string) => getSignalOrbitalCatalog(planetPacks.find(pack => pack.id === id)!)
const routes = [
  ['stock', 'stock:kerbin', 'stock:duna', 0],
  ['stock', 'stock:kerbin', 'stock:mun', 12345.625],
  ['opm', 'stock:kerbin', 'opm:sarnus', 53450.125],
  ['rss', 'rss:earth', 'rss:mars', -.5],
] as const
const input = ([pack, bodyAId, bodyBId, utS]: typeof routes[number]) => ({
  bodies: catalog(pack).bodies, bodyAId, bodyBId, utS,
  geometry: 'actual', positionMode: 'date', phaseDeg: 0, powerA: 100e9, powerB: 250e9, rangeMultiplier: 1, occlusionFactor: 1,
} as const)

// Algebraic camera fixtures, separate from the real SVG browser walkthrough.
// Build a screen-space grid, invert via a simulated xMidYMid meet transform,
// then compare the *route evaluator* with a top-left world-space ruler.
it('returns to the original client pixel in both scopes and propagates relative to the moving parent', () => {
  const errors: number[] = []
  let invalid = 0, maxRelative = 0
  for (const route of routes) {
    const source = input(route)
    const { bodyAId, bodyBId, bodies, utS } = source
    const direct = calculateOrbitalSignal(source)
    const region = relayRegion(bodies, [bodyAId, bodyBId])
    if (direct.status !== 'success' || 'error' in region) throw Error('Expected supported fixture')
    expect(direct.geometryUsed).toBe('actual')
    const { bodyPositions: positions, centerId, orbitPaths: tracks } = direct
    const origin = positions[region.parent.id]!
    const local = centerId !== region.parent.id
    expect(local).toBe(bodyBId === 'stock:mun')
    if (local) {
      expect(origin.x).toBeGreaterThan(1e10)
      const later = calculateOrbitalSignal({ ...source, utS: utS + 60 })
      if (later.status !== 'success') throw Error('Expected local frame')
      expect(vectorDistance(later.bodyPositions[region.parent.id]!, origin)).toBeGreaterThan(1e4)
    }
    for (const scope of ['system', 'path']) {
      const extra = scope === 'system' ? systemTracks({ bodies, tracks, positions, centerId, packId: route[0],
        frame: 'probe', circular: false, nodePositions: {}, chain: [], links: [] }) : []
      const points = [positions[centerId!]!, positions[bodyAId]!, positions[bodyBId]!,
        ...[...tracks, ...extra].flatMap(track => track.points)]
      const extent = (values: number[]) => [(Math.max(...values) + Math.min(...values)) / 2, Math.max(...values) - Math.min(...values)] as const
      const [cx, dx] = extent(points.map(p => p.x))
      const [cy, dy] = extent(points.map(p => p.y))
      const start = errors.length
      const accepted: number[] = []
      for (const [w, h, zoom, panX, panY, css] of [
        [720, 400, 1, 0, 0, 1], [302.75, 211.25, 2.5, 25.75, -9, 1.125], [628, 196, .45, -27, 11.5, .8],
      ] as const) {
        const scale = zoom * Math.min((w - (w < 400 ? 56 : 76)) / dx, (h - (h < 200 ? 36 : 58)) / dy)
        const mPerPx = 1 / (scale * css)
        const initial = errors.length
        if (zoom === 1) console.log(route[0], bodyBId, scope, 'm/CSS px', mPerPx)
        const left = 57.125 + 14.5, top = 202.75 - 41 // side letterbox and page scroll
        const worldLeft = cx - (w / 2 + panX) / scale, worldTop = cy + (h / 2 + panY) / scale
        for (let i = 0; i < 63; i++) {
          const x = left + (i % 9 + .5) * w * css / 9
          const y = top + (Math.floor(i / 9) + .5) * h * css / 7
          const a = cx + ((x - left) / css - w / 2 - panX) / scale - origin.x
          const b = cy - ((y - top) / css - h / 2 - panY) / scale - origin.y
          const draft = previewRelayConstellation(region, route[0], Math.hypot(a, b), Math.atan2(b, a), utS, 1, positions)
          if (!draft.relays) {
            expect(draft.error).toMatch(/outside the (central star|sphere of influence)|inside the supported stellar region/)
            if (local && scope === 'path' && zoom === 1) expect(draft.error).toContain('influence of Kerbin')
            invalid++
            continue
          }
          const { orbit, periodS } = draft.relays[0]!
          const id = orbitalRelayId(2)
          const path = prepareOrbitalPath(source, [bodyAId, id, bodyBId], undefined, new Map([[id, { kind: 'orbit', id, orbit }]]))
          if (path.status !== 'success') throw Error(path.errors.join())
          const sample = path.sample(utS)
          if (sample.status !== 'success') throw Error(sample.errors.join())
          const point = sample.positions[id]!
          errors.push(Math.hypot(left + (point.x - worldLeft) / mPerPx - x, top + (worldTop - point.y) / mPerPx - y))
          const period = 2 * Math.PI * Math.sqrt(orbit.radiusM ** 3 / region.parent.gravitationalParameter!)
          expect(orbit.epochS).toBe(utS)
          expect(periodS / period).toBeCloseTo(1, 13)
          for (const [turn, ex, ey] of [[0, a, b], [.25, -b, a], [1, a, b]] as const) {
            const table = path.positionsAt(utS + period * turn)
            const actual = subtractVectors(table[id]!, table[region.parent.id]!)
            maxRelative = Math.max(maxRelative, vectorDistance(actual, { x: ex, y: ey, z: 0 }) / orbit.radiusM)
          }
        }
        accepted.push(errors.length - initial)
      }
      console.log(bodyBId, scope, 'valid', errors.length - start, '/189', accepted)
      expect(errors.length).toBeGreaterThan(start)
      if (local && scope === 'path') expect(accepted[0]).toBe(0)
    }
  }
  errors.sort((a, b) => a - b)
  const rank = (p: number) => errors[Math.ceil(p * errors.length) - 1]!
  console.log({ valid: errors.length, invalid, median: rank(.5), p95: rank(.95), worst: rank(1), maxRelative })
  expect(errors.length + invalid).toBe(1512)
  expect(rank(1)).toBeLessThan(1)
  expect(maxRelative).toBeLessThan(1e-12)
})

const star = { id: 'sun', kind: 'star', parentBodyId: null, radiusM: 1, gravitationalParameter: 4 }
const planet = { id: 'p', kind: 'planet', parentBodyId: star.id, radiusM: 2, sphereOfInfluenceM: 8,
  orbit: { semiMajorAxisM: 100, eccentricity: 0 } }
const positions = { sun: { x: 7, y: -3, z: 25 }, p: { x: 107, y: -3, z: 25 } }

it('checks axes, quadrants, negative zero and both π representations against known coordinates', () => {
  const region = relayRegion([star, planet], ['p'])
  if ('error' in region) throw Error(region.error)
  for (const [x, y, angle] of [[3, 0, 0], [3, -0, -0], [-3, 0, 180], [-3, -0, -180],
    [0, 3, 90], [0, -3, -90], [3, 3, 45], [-3, 3, 135], [-3, -3, -135], [3, -3, -45]] as const) {
    const phase = Math.atan2(y, x)
    expect(phase).toBe(angle * Math.PI / 180)
    const preview = previewRelayOrbit(region, 'probe', Math.hypot(x, y), phase, -1.25, positions)
    if (!preview.point) throw Error(preview.error)
    expect(vectorDistance(preview.point, { x: 7 + x, y: -3 + y, z: 25 })).toBeLessThan(1e-12)
  }
  // An erroneous sign or implicit zero origin must fail the one-pixel goal at 1 m/px.
  const goal = { x: 10, y: 1, z: 25 }
  for (const [x, y] of [[3, -4], [goal.x, goal.y]] as const) {
    const wrong = previewRelayOrbit(region, 'probe', Math.hypot(x, y), Math.atan2(y, x), 0, positions)
    expect(vectorDistance(wrong.point!, goal)).toBeGreaterThan(1)
  }
  const correct = previewRelayOrbit(region, 'probe', 5, Math.atan2(4, 3), 0, positions)
  const late = relayElements({ ...correct.orbit!, epochS: correct.periodS! / 4 }, star)!
  expect(vectorDistance(orbitalPositionAtUT(late, 0), subtractVectors(goal, positions.sun))).toBeGreaterThan(1)
  // Precision limit of a double at the extreme system scale. Synthetic frame only.
  const distant = { sun: { x: 1e16, y: 0, z: 0 }, p: { x: 1e16 + 100, y: 0, z: 0 } }
  expect(previewRelayOrbit(region, 'probe', 5, 0, 0, distant).point!.x - distant.sun.x).toBe(4)
})

it('tests strict star and SOI boundaries, inclusive outer bound, missing clearance and nested stellar limits', () => {
  const region = relayRegion([star, planet], ['p'])
  if ('error' in region) throw Error(region.error)
  const at = (r: number, angle = 0) => previewRelayOrbit(region, 'probe', r, angle, 0, positions)
  for (const radius of [0, .5, 1]) expect(at(radius).error).toMatch(/central star/)
  expect(at(1.001).point).toBeDefined()
  expect(at(108, Math.PI).point).toBeDefined()
  expect(at(108.001, Math.PI).error).toMatch(/supported stellar region/)
  for (const radius of [92, 100, 108]) expect(at(radius).error).toMatch(/sphere of influence/)
  expect(at(91.999).point).toBeDefined()
  expect(previewRelayOrbit(region, 'probe', 100, 0, 0, { ...positions, p: { ...positions.p, z: 34 } }).point).toBeDefined()
  expect(previewRelayOrbit(region, 'probe', 10, 0, 0, { sun: positions.sun }).error).toMatch(/clearance/)
  expect(previewRelayOrbit(region, 'probe', 10, 0, NaN, positions).error).toMatch(/finite/)
  expect(relayRegion([{ ...star, parentBodyId: 'binary', sphereOfInfluenceM: 70 }, planet,
    { ...star, id: 'binary', kind: 'barycenter' }], ['p'])).toHaveProperty('outerRadiusM', 70)
  for (const bad of [{ radiusM: 0 }, { gravitationalParameter: NaN }, { kind: 'black-hole' }, { kind: 'barycenter' }]) {
    expect(relayRegion([{ ...star, ...bad }, planet], ['p']).error).toMatch(/shared stellar frame/)
  }
  expect(relayRegion([star, planet, { ...planet, id: 'orphan', parentBodyId: null }], ['p', 'orphan']).error).toMatch(/shared stellar frame/)
  expect(relayRegion([star, { ...planet, sphereOfInfluenceM: undefined }], ['p']).error).toMatch(/influence data/)
  const custom = getSignalOrbitalCatalog({ ...planetPacks[0]!, id: 'unverified' })
  expect(relayRegion(custom.bodies, ['stock:kerbin', 'stock:duna']).error).toMatch(/shared stellar frame/)
})

it.each(builtInConfigurations.map(({ pack }) => pack.id))('rejects unsupported routes in %s', pack => {
  const { bodies } = catalog(pack)
  expect(bodies.some(body => body.kind === 'wormhole')).toBe(false)
  for (const pair of [
    ['stock:kerbin', 'stock:duna'], ['stock:kerbin', 'kcalbeloh:rouqea'],
    ['kcalbeloh:rouqea', 'kcalbeloh:onrefni'], ['kcalbeloh:simetra', 'kcalbeloh:simeht'],
    ['kcalbeloh:anneheg', 'kcalbeloh:anehta'],
  ]) {
    expect(pair.every(id => bodies.some(body => body.id === id))).toBe(true)
    expect(relayRegion(bodies, pair).error).toMatch(/companions/)
  }
  expect(relayRegion(bodies, ['kcalbeloh:mehtna', 'kcalbeloh:meiuqer']).error).toMatch(/outer placement boundary/)
})

it('checks mixed order, capacity, loadouts, snapshot precision and mode compatibility', async () => {
  const source = input(routes[0])
  const { bodyAId, bodyBId, bodies } = source
  const region = relayRegion(bodies, [bodyAId, bodyBId])
  const result = calculateOrbitalSignal(source)
  if ('error' in region || result.status !== 'success') throw Error('Expected Stock')
  const { orbit } = previewRelayOrbit(region, 'stock', 17.12345678901234e9, -1.234567890123, 0, result.bodyPositions)
  if (!orbit) throw Error('Expected a valid point')
  const id = orbitalRelayId(1)
  for (const mode of [{ geometry: 'circular' }, { geometry: 'manual-distance' }, { positionMode: 'phase' }, { utS: NaN }] as const) {
    expect(prepareOrbitalPath({ ...source, ...mode }, [bodyAId, id, bodyBId], undefined,
      new Map([[id, { kind: 'orbit', id, orbit }]])).status).toBe('invalid')
  }
  const partial = { ...source, bodies: bodies.map(body => body.id === bodyBId
    ? { ...body, orbit: { ...body.orbit, inclinationDeg: undefined } } : body) }
  expect(calculateOrbitalSignal(partial)).toMatchObject({ status: 'success', geometryUsed: 'circular' })
  expect(prepareOrbitalPath(partial, [bodyAId, id, bodyBId], undefined,
    new Map([[id, { kind: 'orbit', id, orbit }]])).status).toBe('invalid')
  const profile = radioProfileOptions.find(row => row.id === 'stock')!
  const options = { antennas: profile.vesselAntennas, dsnLevels: profile.dsnLevels, homeId: bodyAId, rangeMultiplier: 1 }
  const route = [bodyAId, 'stock:jool', id, 'stock:eve', 'stock:dres', bodyBId]
  for (let count = 0; count <= 4; count++) {
    const ids = [...route.slice(0, count + 1), bodyBId]
    const nodes = ids.map(bodyId => ({ bodyId, name: bodyId, loadout: defaultSignalLoadout }))
    const path = preparePathRadio(nodes, options)
    expect(path.status).toBe(count <= MAX_SIGNAL_RELAYS ? 'success' : 'invalid')
    if (path.status === 'success') expect(path.hops.map(hop => hop.name)).toEqual(ids.slice(1).map((end, i) => ids[i] + ' → ' + end))
    expect(preparePathRadio(nodes, { ...options, antennas: [] }).status).toBe('invalid')
  }
  const signals = defaultSignals(bodies, bodyAId, bodyBId, 'date')
  signals.relays = [{ id: 2, bodyId: 'stock:jool' }, { id: 1, kind: 'orbit', orbit }]
  for (const selection of ['ra-100', 'ra-2']) {
    signals.relayLoadouts = new Map([[1, { ...defaultSignalLoadout, selection }]])
    const plan = await capturePortablePlan({ mission: defaultMission(planetPacks[0]!, true), radio: defaultRadio('stock'), signals }, undefined, ['signals'])
    if (plan.status !== 'valid') throw Error(JSON.stringify(plan.issues))
    expect(plan.value.version).toBe(2)
    expect(await validatePlanningSnapshot(JSON.parse(JSON.stringify(plan.value)))).toMatchObject({
      status: 'valid', value: { signals: { relays: signals.relays, relayLoadouts: signals.relayLoadouts } },
    })
    const wrongSystem = structuredClone(plan.value)
    const placed = wrongSystem.inputs.signals!.relays[1]!
    if (placed.kind !== 'orbit') throw Error('Expected orbital relay')
    placed.orbit.systemId = 'opm'
    expect((await validatePlanningSnapshot(wrongSystem)).status).toBe('invalid')
  }
})
