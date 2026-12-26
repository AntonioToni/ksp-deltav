import { describe, expect, it } from 'vitest'
import { stockPack } from '../data/stock'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { getRadioProfile } from '../data/radioProfiles'
import { defaultSignalLoadout } from '../planning/state'
import { orbitalPositionAtUT } from './orbitalGeometry'
import { orbitalRelayId, relayElements, relayPlane, type PositionedEndpoint } from './orbitalRelay'
import { calculateOrbitalSignal, prepareOrbitalPath } from './orbitalSignals'
import { evaluateInspectedPath, prepareNetworkRadio, selectNetworkPath, type HopPerformance } from './signalPath'
import { pathSampleIntervals, sampleDatedPath } from './signalPathSampling'

const radioOptions = { antennas: getRadioProfile('stock').vesselAntennas, dsnLevels: [], homeId: 'stock:kerbin', rangeMultiplier: 1 }
const nodes = ['TX', 'R1', 'R2', 'R3', 'RX'].map(name => ({ name, bodyId: name, loadout: defaultSignalLoadout }))
const fixture = prepareNetworkRadio(nodes, [11, 12, 13], radioOptions)
if (fixture.status !== 'success') throw new Error(fixture.message)
const { edges, candidates } = fixture.network
const hop = (signal: number, science: number | null = null): HopPerformance => ({ signal, efficiency: null, science, inRange: signal > 0 })
const indexOf = (from: number, to: number) => edges.findIndex(edge => edge.from === from && edge.to === to)
const pathNames = (path?: readonly number[]) => path?.map(index => edges[index]!.hop.name)
const choose = (weights: [number, number, number][]) => {
  const values = edges.map(() => hop(0))
  for (const [from, to, str] of weights) values[indexOf(from, to)] = hop(str)
  return selectNetworkPath(candidates, values, false)
}

describe('bounded network routing', () => {
  it('enumerates 16 loop-free candidates with 13 directional edges', () => {
    expect(edges).toHaveLength(13)
    expect(candidates).toHaveLength(16)
    for (const path of candidates) {
      expect(new Set(path.map(index => edges[index]!.from)).size).toBe(path.length)
      expect(edges[path[0]!]!.from).toBe(0)
      expect(edges[path.at(-1)!]!.to).toBe(4)
    }
  })

  it('prefers direct when strongest or equivalent and a single relay when it wins', () => {
    expect(pathNames(choose([[0, 4, .81], [0, 1, .9], [1, 4, .9]])?.path)).toEqual(['TX → RX'])
    expect(pathNames(choose([[0, 4, .5], [0, 2, .9], [2, 4, .8]])?.path)).toEqual(['TX → R2', 'R2 → RX'])
  })

  it('skips unused relays and follows a non-adjacent, reversed Setup hop', () => {
    const selection = choose([[0, 3, .9], [3, 1, .8], [1, 4, .9], [0, 4, .6]])
    expect(pathNames(selection?.path)).toEqual(['TX → R3', 'R3 → R1', 'R1 → RX'])
    expect(selection?.performance.signal).toBeCloseTo(.648)
  })

  it('uses all three only when better and refuses an unavailable network', () => {
    expect(pathNames(choose([[0, 3, .9], [3, 1, .9], [1, 2, .9], [2, 4, .9], [0, 4, .6]])?.path)).toHaveLength(4)
    expect(choose([[0, 3, .8], [3, 1, 0], [1, 4, .8]])).toBeUndefined()
  })

  it('ranks comparable science rates, then falls back to signal on unknown rates', () => {
    const values = edges.map(() => hop(0, 0))
    values[0] = hop(.85, 100)
    values[indexOf(0, 1)] = hop(.9, 400)
    values[indexOf(1, 4)] = hop(.9, 200)
    expect(selectNetworkPath(candidates, values, true)?.performance.science).toBe(200)
    expect(selectNetworkPath(candidates, values, true)?.performance.scienceHop).toBe(1)
    values[0] = hop(.85)
    const result = selectNetworkPath(candidates, values, true)
    expect(result?.path).toEqual([0])
    expect(result?.performance.science).toBeNull()
  })

  it('breaks otherwise-equal ties by stable relay identity and skips ineligible antennas', () => {
    const reordered = prepareNetworkRadio(nodes, [31, 12, 20], radioOptions)
    if (reordered.status !== 'success') throw Error(reordered.message)
    const { edges, candidates } = reordered.network
    const winner = selectNetworkPath(candidates, edges.map(edge => hop(edge.from === 0 && edge.to === 4 ? .2 : .8)), false)!
    expect(edges[winner.path[0]!]!.to).toBe(2)
    const invalid = prepareNetworkRadio(nodes.map((node, index) => index === 1
      ? { ...node, loadout: { ...node.loadout, selection: 'communotron-16' } } : node), [11, 12, 13], radioOptions)
    expect(invalid.status).toBe('success')
    if (invalid.status === 'success') expect(invalid.network.edges.some(edge => edge.to === 1)).toBe(false)
  })
})

const catalog = getSignalOrbitalCatalog(stockPack)
const star = catalog.bodies.find(body => body.id === 'stock:kerbol')!
const identifiers = ['stock:jool', ...[1, 2, 3].map(orbitalRelayId), 'stock:kerbin']
const placed = new Map(identifiers.slice(1, 4).map((id, index) => [id, {
  kind: 'orbit', id, orbit: { systemId: 'stock', parentId: star.id, plane: relayPlane, radiusM: 45e9,
    phaseRad: index * 2 * Math.PI / 3 - 2 * Math.PI / 3, epochS: 0 },
}] as const satisfies readonly [string, PositionedEndpoint]))
const stellar = new Set([star.id])
const pairs = edges.map(edge => [edge.from, edge.to] as const)
const actual = {
  bodies: catalog.bodies, geometry: 'actual' as const, positionMode: 'date' as const, bodyAId: identifiers[0]!, bodyBId: identifiers.at(-1)!,
  phaseDeg: 0, powerA: 100e9, powerB: 250e9, rangeMultiplier: 1, occlusionFactor: 1, utS: 0,
}
const interval = (start: number, end: number) => ({ start, end, kind: 'fixed-time' as const, label: 'Fixture' })
function prepare(start: number, end: number) {
  const result = prepareOrbitalPath({ ...actual, dateInterval: interval(start, end) }, identifiers, undefined, placed, pairs)
  if (result.status !== 'success') throw Error(result.errors.join(', '))
  return result
}
function finish<T>(generator: Generator<void, T>) {
  for (;;) {
    const next = generator.next()
    if (next.done) return next.value
  }
}

it('preserves a 120-degree constellation at signed and multi-period dates', () => {
  const models = [...placed.values()].map(({ orbit }) => relayElements(orbit, star)!)
  for (const periods of [-5.25, 0, .25, 7.5]) {
    const points = models.map(orbit => orbitalPositionAtUT(orbit, periods * orbit.periodS))
    for (const [index, a] of points.entries()) {
      const b = points[(index + 1) % points.length]!
      expect(Math.hypot(a.x - b.x, a.y - b.y) / (45e9 * Math.sqrt(3))).toBeCloseTo(1, 12)
    }
  }
})

it('recovers short moving-endpoint obstruction in an outer orbit without changing exact results', () => {
  const end = catalog.bodies.find(body => body.id === 'stock:jool')!.orbit!.periodS!
  const full = prepare(0, end)
  const coarse = Array.from({ length: 241 }, (_, index) => full.sample(index * end / pathSampleIntervals))
  const blocked = (sample: ReturnType<typeof full.sample> | undefined) => sample?.status === 'success' && sample.direct.blockers.includes(star.id)
  const refined = finish(sampleDatedPath(full, identifiers, pairs, stellar, 1))
  const event = refined.samples.find(({ parameter, sample }) => {
    const index = Math.floor(parameter * pathSampleIntervals / end)
    return blocked(sample) && !blocked(coarse[index]) && !blocked(coarse[index + 1])
  })
  expect(event).toBeDefined()
  const time = event!.parameter
  const exact = calculateOrbitalSignal({ ...actual, utS: time })
  expect(exact).toMatchObject({ status: 'success', signalStrength: 0, blockingBodyIds: expect.arrayContaining([star.id]) })
  const year = 426 * 21_600
  const short = prepare(time - year / 2, time + year / 2)
  expect(short.sample(time)).toEqual(full.sample(time))
  expect(finish(sampleDatedPath(short, identifiers, pairs, stellar, 1)).samples.some(({ sample }) =>
    sample.status === 'success' && sample.direct.blockers.includes(star.id))).toBe(true)
  expect(finish(sampleDatedPath(full, identifiers, pairs, stellar, 1, 10)).unresolved).toBe(true)

  const selected = full.sample(time)
  if (selected.status !== 'success') throw Error(selected.errors.join(', '))
  const config = prepareNetworkRadio(identifiers.map(id => ({ bodyId: id, name: id, loadout: defaultSignalLoadout })), [11,12,13], radioOptions)
  if (config.status !== 'success') throw Error(config.message)
  expect(evaluateInspectedPath(selected, config, 'network')).toMatchObject({ directBlocked: true, choice: 'relay', outage: false })
  const unknown = selected.links.map((link, index) => index > 0
    ? { ...link, blockers: [], unavailable: true as const }
    : link)
  expect(evaluateInspectedPath({ ...selected, links: unknown }, config, 'network')).toMatchObject({
    directBlocked: true, choice: 'none', outage: false, unresolved: true,
  })
  expect(evaluateInspectedPath({ ...selected, links: selected.links.map(link => ({ ...link, blockers: [star.id] })) },
    config, 'network')).toMatchObject({ directBlocked: true, choice: 'none', outage: true })
})


it('retains the available direct link when a configured body relay has no position data', () => {
  const bodies = catalog.bodies.map(body => body.id === 'stock:jool' ? { ...body, orbit: undefined } : body)
  const ids = ['stock:kerbin', 'stock:jool', 'stock:duna']
  const config = prepareNetworkRadio(ids.map(id => ({ bodyId: id, name: id, loadout: defaultSignalLoadout })), [1], radioOptions)
  if (config.status !== 'success') throw Error(config.message)
  const geometry = prepareOrbitalPath({ ...actual, bodies }, ids, undefined, new Map(), config.network.edges.map(edge => [edge.from, edge.to]))
  if (geometry.status !== 'success') throw Error(geometry.errors.join(', '))
  const exact = geometry.sample(0)
  if (exact.status !== 'success') throw Error(exact.errors.join(', '))
  expect(exact.links[1]).toHaveProperty('unavailable', true)
  expect(evaluateInspectedPath(exact, config, 'network')).toMatchObject({ choice: 'direct', outage: false, unknown: true })
})
