import { expect, it } from 'vitest'
import { captureSystem } from '../../../../src/campaign/system'
import { systemTracks } from '../../../../src/components/signals/signalOrbitScene'
import { getSignalOrbitalCatalog } from '../../../../src/data/signalOrbitalCatalog'
import { stockPack } from '../../../../src/data/stock'
import { getRadioProfile } from '../../../../src/data/radioProfiles'
import { defaultSignalLoadout } from '../../../../src/planning/state'
import { calculateOrbitalSignal, prepareOrbitalPath } from '../../../../src/utils/orbitalSignals'
import { preparePathRadio, evaluateInspectedPath } from '../../../../src/utils/signalPath'
import { cases, downlink, example, inspect, simulate } from './inspect'

const ut = 9_201_000.5
const direct = {
  bodies: getSignalOrbitalCatalog(stockPack).bodies, bodyAId: 'stock:kerbin', bodyBId: 'stock:duna',
  powerA: 250e9, powerB: 100e9, rangeMultiplier: 1, occlusionFactor: 1, dampingExponent: 1,
  positionMode: 'date', geometry: 'actual', phaseDeg: 90, utS: ut,
} as const

// Run this file alone with --reporter=verbose for comparable observations.
// First observation after fixture setup, then nearest-rank p50 and p95. No timing threshold.
it('separates a single engine call from complete read-only inspection', async () => {
  const system = await captureSystem('stock', () => [])
  const plan = await example()
  const engine: number[] = []
  const complete: number[] = []
  for (let i = 0; i <= 30; i++) {
    const start = performance.now()
    const result = calculateOrbitalSignal(direct)
    const middle = performance.now()
    const view = await inspect(ut, plan, system)
    engine.push(middle - start)
    complete.push(performance.now() - middle)
    expect(result.status).toBe('success')
    expect(view.status).toBe('ready')
  }
  for (const [label, series] of Object.entries({ engine, complete })) {
    const first = series.shift()
    series.sort((a, b) => a - b)
    console.info(label, 'first, warm median, warm p95 (ms)', first, series[14], series[28])
  }
})

it('matches direct engine inputs at the exact fractional release, leaving the saved date and system intact', async () => {
  const system = await captureSystem('stock', () => [])
  const plan = await example()
  const original = structuredClone({ system, plan })
  const data = await inspect(ut, plan, system)
  if (data.status !== 'ready') throw new Error(data.message)
  expect(data.result).toEqual(calculateOrbitalSignal(direct))
  expect(data.result.utS).toBe(ut)
  expect(data.when.time).toBe('05:50:00.5')
  expect(data.direction).toBe('Duna · RA-100 → Kerbin · DSN level 3')
  expect(data.scene.nodePositions.tx).toEqual(data.result.pointB)
  expect(data.scene.nodePositions.rx).toEqual(data.result.pointA)
  expect(data.scene.links[0]?.strength).toBe(data.result.signalStrength)
  expect(systemTracks(data.scene).length).toBeGreaterThan(0)
  expect(plan.inputs.signals?.ut).toBe('0')
  expect({ system, plan }).toEqual(original)
  console.info('Release downlink', data.result.distanceM, data.result.signalStrength, data.result.linkStatus)
})

it('preserves endpoint direction, applies overrides, and separates circular reference estimates', async () => {
  const signals = downlink()
  signals.receivingEndpoint = 'b'
  signals.savedADraft.selection = 'array'
  signals.savedADraft.array = [{ antennaId: 'ra-100', count: 2 }]
  signals.orbitalDrafts = new Map([[signals.bId, { meanAnomalyAtEpochRad: '90' }]])
  const data = await simulate('Selected event', ut, await example(signals))
  if (data.status !== 'ready') throw new Error(data.message)
  expect(data.direction).toBe('Kerbin · Array → Duna · RA-100')
  expect(data.scene.bodies.find(row => row.id === signals.bId)?.orbit?.meanAnomalyAtEpochRad).toBe(Math.PI / 2)
  expect(data.scene.nodePositions.tx).toEqual(data.result.pointA)
  signals.geometry = 'reference'
  expect(await simulate('Selected event', ut, await example(signals))).toMatchObject({
    status: 'ready', scene: { circular: true }, result: { geometryUsed: 'circular', utS: ut },
  })
})

it.each(cases.slice(1))('withholds the result for %s', async scenario => {
  const data = await simulate(scenario, ut)
  expect(data.status).toBe('blocked')
  expect(data).not.toHaveProperty('scene')
  if (scenario === 'Unavailable orbits') expect(data).toMatchObject({ message: expect.stringMatching(/Dated positions/) })
})

it.each([null, Number.NaN, Number.POSITIVE_INFINITY, 1e15])('never substitutes the saved date for %s', async instant => {
  expect((await simulate('Selected event', instant, await example())).status).toBe('blocked')
})

it('probes a forced body relay through the existing path engine separately from the direct-only view', () => {
  const profile = getRadioProfile('stock')
  const ids = ['stock:duna', 'stock:eve', 'stock:kerbin']
  const radio = preparePathRadio(ids.map((bodyId, index) => ({
    bodyId, name: bodyId, loadout: index === 2 ? downlink().savedADraft : defaultSignalLoadout,
  })), {
    homeId: 'stock:kerbin', antennas: profile.vesselAntennas, dsnLevels: profile.dsnLevels, rangeMultiplier: 1,
  })
  const geometry = prepareOrbitalPath(direct, ids, 'stock:kerbin')
  if (geometry.status !== 'success' || radio.status !== 'success') throw new Error('Invalid relay fixture')
  const sample = geometry.sample(ut)
  if (sample.status !== 'success') throw new Error(sample.errors.join())
  const path = evaluateInspectedPath(sample, radio, 'forced')
  const reference = calculateOrbitalSignal(direct)
  if (reference.status !== 'success') throw new Error(reference.errors.join())
  expect(path.links).toHaveLength(2)
  expect(path.direct.signal).toBeCloseTo(reference.signalStrength, 12)
  console.info('Via Eve', path.performance.signal, 'direct', path.direct.signal)
})
