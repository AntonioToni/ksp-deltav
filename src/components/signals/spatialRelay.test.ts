import { expect, test } from 'vitest'
import { builtInConfigurations, planetPacks } from '../../data/planetPacks'
import { getSignalOrbitalCatalog } from '../../data/signalOrbitalCatalog'
import { orbitalPositionAtUT, subtractVectors, vectorDistance } from '../../utils/orbitalGeometry'
import { orbitalRelayId, previewRelayConstellation, previewRelayOrbit, relayElements, relayRegion } from '../../utils/orbitalRelay'
import { calculateOrbitalSignal, prepareOrbitalPath } from '../../utils/orbitalSignals'
import { systemTracks } from './signalOrbitScene'
import { canPickRelay, placementAtPoint, projectWorld, spatialPoint, worldAt } from './spatialRelay'

const draft = { session: 'draft', count: 1, antenna: 'ra-100', changed: false, radius: '', angle: '' }
const left = 57.125 + 14.5, top = 202.75 - 41 // side letterbox and page scroll

// Simulate only the browser's SVG boundary. Browser journeys exercise real screen CTMs.
function screen(width: number, height: number, css: number | null) {
  return {
    viewBox: { baseVal: { x: 0, y: 0, width, height } },
    getScreenCTM: () => css === null ? null : {
      a: css, b: 0, c: 0, d: css, e: left, f: top,
      inverse: () => ({ a: 1 / css, b: 0, c: 0, d: 1 / css, e: -left / css, f: -top / css }),
    },
  } as unknown as SVGSVGElement
}

test('rejects a missing or singular transform, the letterbox and invalid camera inputs', () => {
  const projection = { width: 100, height: 50, bounds: { x: 0, y: 0, width: 100, height: 50 }, camera: { x: 5, y: -3 }, scale: 1 }
  const corner = { x: left, y: top }
  const svg = screen(100, 50, 2)
  expect(spatialPoint(svg, corner, projection)).toEqual({ x: -55, y: 22, z: 0 })
  expect(spatialPoint(svg, { x: left - .001, y: top }, projection)).toBeUndefined()
  expect(spatialPoint(svg, { x: left, y: top + 100.001 }, projection)).toBeUndefined()
  for (const css of [null, 0, NaN, Infinity]) expect(spatialPoint(screen(100, 50, css), corner, projection)).toBeUndefined()
  for (const scale of [0, -1, NaN, Infinity]) expect(spatialPoint(svg, corner, { ...projection, scale })).toBeUndefined()
  for (const bounds of [{ width: 0 }, { y: Infinity }, { height: NaN }]) {
    expect(spatialPoint(svg, corner, { ...projection, bounds: { ...projection.bounds, ...bounds } })).toBeUndefined()
  }
})

test('matches an ordinary editor pick without rounding either field', () => {
  const projection = { width: 100, height: 50, bounds: { x: 1e10, y: 1e8, width: 1e9, height: 1e9 },
    camera: { x: 7.5, y: 6.25 }, scale: 1.75e-9 }
  const point = spatialPoint(screen(100, 50, 2), { x: left + 123.5, y: top + 51.25 }, projection)!
  const editor = worldAt({ x: 61.75, y: 25.625 }, projection)
  const origin = { x: 10, y: -3 }
  const proposed = placementAtPoint(draft, point, origin)
  expect(proposed).toEqual(placementAtPoint(draft, editor, origin))
  expect(proposed.radiusM).not.toBe(Number(proposed.radius) * 1e9)
  expect(proposed.angleRad).not.toBe(Number(proposed.angle) * Math.PI / 180)
  expect(draft.changed).toBe(false)
})

const catalog = (id: string) => getSignalOrbitalCatalog(planetPacks.find(pack => pack.id === id)!)
const routes = [
  ['stock', 'stock:kerbin', 'stock:duna', 0, 97, 167],
  ['stock', 'stock:kerbin', 'stock:mun', 12345.625, 97, 14],
  ['opm', 'stock:kerbin', 'opm:sarnus', 53450.125, 98, 165],
  ['rss', 'rss:earth', 'rss:mars', -.5, 99, 189],
] as const
const cameras = [
  [720, 400, 1, 0, 0, 1], [302.75, 211.25, 2.5, 25.75, -9, 1.125], [628, 196, .45, -27, 11.5, .8],
] as const

// Replay the PR 18E screen grid through the actual editor, validator and route evaluator.
test('reprojects dated System and Path picks through the original camera and propagates relative to the star', async ({ annotate }) => {
  const errors: number[] = []
  let maxRelative = 0
  for (const [packId, bodyAId, bodyBId, utS, systemCount, pathCount] of routes) {
    const { bodies } = catalog(packId)
    const source = { bodies, bodyAId, bodyBId, utS, geometry: 'actual', positionMode: 'date', phaseDeg: 0,
      powerA: 100e9, powerB: 250e9, rangeMultiplier: 1, occlusionFactor: 1 } as const
    const direct = calculateOrbitalSignal(source)
    const region = relayRegion(bodies, [bodyAId, bodyBId])
    if (direct.status !== 'success' || 'error' in region) throw Error('Expected supported fixture')
    expect(direct.geometryUsed).toBe('actual')
    const { bodyPositions: positions, centerId, orbitPaths: tracks } = direct
    const origin = positions[region.parent.id]!
    if (bodyBId === 'stock:mun') {
      expect(centerId).toBe(bodyAId)
      const later = calculateOrbitalSignal({ ...source, utS: utS + 60 })
      if (later.status !== 'success') throw Error('Expected local frame')
      expect(vectorDistance(later.bodyPositions[region.parent.id]!, origin)).toBeGreaterThan(1e4)
    }
    const extra = systemTracks({ bodies, tracks, positions, centerId, packId, frame: 'probe',
      circular: false, nodePositions: {}, chain: [], links: [] })
    for (const [paths, expectedCount] of [[[...tracks, ...extra], systemCount], [tracks, pathCount]] as const) {
      const points = [positions[centerId!]!, positions[bodyAId]!, positions[bodyBId]!, ...paths.flatMap(track => track.points)]
      const extent = (values: number[]) => [(Math.max(...values) + Math.min(...values)) / 2, Math.max(...values) - Math.min(...values)] as const
      const [x, dx] = extent(points.map(p => p.x))
      const [y, dy] = extent(points.map(p => p.y))
      const start = errors.length
      for (const [width, height, zoom, panX, panY, css] of cameras) {
        const scale = zoom * Math.min((width - (width < 400 ? 56 : 76)) / dx, (height - (height < 200 ? 36 : 58)) / dy)
        const projection = { bounds: { x, y, width: dx, height: dy }, width, height, camera: { x: panX, y: panY }, scale }
        const svg = screen(width, height, css)
        const worldLeft = x - (width / 2 + panX) / scale, worldTop = y + (height / 2 + panY) / scale
        for (let i = 0; i < 63; i++) {
          const client = { x: left + (i % 9 + .5) * width * css / 9, y: top + (Math.floor(i / 9) + .5) * height * css / 7 }
          const point = spatialPoint(svg, client, projection)!
          const { radiusM, angleRad } = placementAtPoint(draft, point, origin)
          const preview = previewRelayConstellation(region, packId, radiusM, angleRad, utS, 1, positions)
          if (!preview.relays) {
            expect(preview.error).toMatch(/outside the (central star|sphere of influence)|inside the supported stellar region/)
            continue
          }
          if (zoom === 1 && paths === tracks && bodyBId === 'stock:mun') throw Error('Expected Kerbin SOI')
          const { orbit, periodS } = preview.relays[0]!
          expect(orbit).toMatchObject({ systemId: packId, parentId: region.parent.id, epochS: utS, radiusM, phaseRad: angleRad })
          const id = orbitalRelayId(2)
          const path = prepareOrbitalPath(source, [bodyAId, id, bodyBId], undefined, new Map([[id, { kind: 'orbit', id, orbit }]]))
          if (path.status !== 'success') throw Error(path.errors.join())
          const sample = path.sample(utS)
          if (sample.status !== 'success') throw Error(sample.errors.join())
          const display = projectWorld(sample.positions[id]!, projection)
          errors.push(Math.hypot(left + display.x * css - client.x, top + display.y * css - client.y))

          // Independent ruler and period expose compensating sign, origin or timing errors.
          const a = worldLeft + (client.x - left) / css / scale - origin.x
          const b = worldTop - (client.y - top) / css / scale - origin.y
          const period = 2 * Math.PI * Math.sqrt(radiusM ** 3 / region.parent.gravitationalParameter!)
          expect(periodS / period).toBeCloseTo(1, 13)
          for (const [turn, ex, ey] of [[0, a, b], [.25, -b, a], [1, a, b]] as const) {
            const table = path.positionsAt(utS + period * turn)
            const actual = subtractVectors(table[id]!, table[region.parent.id]!)
            maxRelative = Math.max(maxRelative, vectorDistance(actual, { x: ex, y: ey, z: 0 }) / radiusM)
          }
        }
      }
      expect(errors.length - start, bodyBId).toBe(expectedCount)
    }
  }
  errors.sort((a, b) => a - b)
  const rank = (p: number) => errors[Math.ceil(p * errors.length) - 1]!
  await annotate(JSON.stringify({ valid: errors.length, median: rank(.5), p95: rank(.95), worst: rank(1), maxRelative }))
  expect(rank(1)).toBeLessThan(1)
  expect(maxRelative).toBeLessThan(1e-12)
})

const star = { id: 'sun', kind: 'star', parentBodyId: null, radiusM: 1, gravitationalParameter: 4 }
const planet = { id: 'p', kind: 'planet', parentBodyId: star.id, radiusM: 2, sphereOfInfluenceM: 8,
  orbit: { semiMajorAxisM: 100, eccentricity: 0 } }
const positions = { sun: { x: 7, y: -3, z: 25 }, p: { x: 107, y: -3, z: 25 } }

test('handles all quadrants, signed zero and ±π and detects a reversed axis, missing origin or shifted epoch', () => {
  const region = relayRegion([star, planet], ['p'])
  if ('error' in region) throw Error(region.error)
  const zero = { x: 0, y: 0 }
  for (const [x, y, angle] of [[3, 0, 0], [3, -0, -0], [-3, 0, 180], [-3, -0, -180],
    [0, 3, 90], [0, -3, -90], [3, 3, 45], [-3, 3, 135], [-3, -3, -135], [3, -3, -45]] as const) {
    const { radiusM, angleRad } = placementAtPoint(draft, { x, y }, zero)
    expect(angleRad).toBe(angle * Math.PI / 180)
    const preview = previewRelayOrbit(region, 'probe', radiusM, angleRad, -1.25, positions)
    expect(vectorDistance(preview.point!, { x: 7 + x, y: -3 + y, z: 25 })).toBeLessThan(1e-12)
  }
  const goal = { x: 10, y: 1, z: 25 }
  const at = ({ radiusM, angleRad }: ReturnType<typeof placementAtPoint>) =>
    previewRelayOrbit(region, 'probe', radiusM, angleRad, 0, positions)
  const correct = at(placementAtPoint(draft, goal, positions.sun))
  expect(vectorDistance(correct.point!, goal)).toBeLessThan(1e-12)
  for (const wrong of [placementAtPoint(draft, { x: 10, y: -7 }, positions.sun), placementAtPoint(draft, goal, zero)]) {
    expect(vectorDistance(at(wrong).point!, goal)).toBeGreaterThan(1)
  }
  const late = relayElements({ ...correct.orbit!, epochS: correct.periodS! / 4 }, star)!
  expect(vectorDistance(orbitalPositionAtUT(late, 0), subtractVectors(goal, positions.sun))).toBeGreaterThan(1)
})

test('applies inclusive outer limits, strict inner limits and 3D planetary clearance to proposed points', () => {
  const region = relayRegion([star, planet], ['p'])
  if ('error' in region) throw Error(region.error)
  const at = (dx: number, z = 25) => {
    const { radiusM, angleRad } = placementAtPoint(draft, { x: 7 + dx, y: -3 }, positions.sun)
    return previewRelayOrbit(region, 'probe', radiusM, angleRad, 0, { ...positions, p: { ...positions.p, z } })
  }
  expect(at(1).error).toMatch(/central star/)
  expect(at(1.001).point).toBeDefined()
  expect(at(-108).point).toBeDefined()
  expect(at(-108.001).error).toMatch(/supported stellar region/)
  expect(at(92).error).toMatch(/sphere of influence/)
  expect(at(100, 33).error).toMatch(/sphere of influence/)
  expect(at(100, 34).point).toBeDefined()
  expect(relayRegion([{ ...star, parentBodyId: 'binary', sphereOfInfluenceM: 70 }, planet,
    { ...star, id: 'binary', kind: 'barycenter' }], ['p'])).toHaveProperty('outerRadiusM', 70)
  for (const bad of [{ radiusM: 0 }, { gravitationalParameter: NaN }, { kind: 'black-hole' }, { kind: 'barycenter' }]) {
    expect(relayRegion([{ ...star, ...bad }, planet], ['p']).error).toMatch(/shared stellar frame/)
  }
})

test.each(builtInConfigurations.map(({ pack }) => pack.id))('uses physical frame eligibility on %s', pack => {
  const { bodies } = catalog(pack)
  for (const pair of [
    ['stock:kerbin', 'stock:duna'], ['stock:kerbin', 'kcalbeloh:rouqea'],
    ['kcalbeloh:rouqea', 'kcalbeloh:onrefni'], ['kcalbeloh:simetra', 'kcalbeloh:simeht'],
    ['kcalbeloh:anneheg', 'kcalbeloh:anehta'],
  ]) expect(relayRegion(bodies, pair).error).toMatch(/companions/)
  expect(relayRegion(bodies, ['kcalbeloh:mehtna', 'kcalbeloh:meiuqer']).error).toMatch(/outer placement boundary/)
})

test('requires a complete paused Actual frame before the location provider participates', () => {
  const region = relayRegion([star, planet], ['p'])
  if ('error' in region) throw Error(region.error)
  const ready = { actual: true, dated: true, playing: false, blocked: false }
  expect(canPickRelay(region, positions, ready)).toBe(true)
  for (const change of [{ actual: false }, { dated: false }, { playing: true }, { blocked: true }]) {
    expect(canPickRelay(region, positions, { ...ready, ...change })).toBe(false)
  }
  expect(canPickRelay(region, { sun: positions.sun }, ready)).toBe(false)
  expect(canPickRelay(region, { p: positions.p }, ready)).toBe(false)
  expect(canPickRelay(region, { ...positions, p: { ...positions.p, z: NaN } }, ready)).toBe(false)
})
