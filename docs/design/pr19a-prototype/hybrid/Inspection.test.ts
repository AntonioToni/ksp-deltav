import { expect, it } from 'vitest'
import { captureSystem } from '../../../../src/campaign/system'
import { getSignalOrbitalCatalog } from '../../../../src/data/signalOrbitalCatalog'
import { stockPack } from '../../../../src/data/stock'
import { createPlanningStore } from '../../../../src/planning/store'
import { defaultRadio } from '../../../../src/planning/state'
import { capturePortablePlan } from '../../../../src/planning/snapshots'
import { calculateOrbitalSignal } from '../../../../src/utils/orbitalSignals'
import { applyOrbitalOverrides } from '../../../../src/utils/orbitalOverrides'
import { downlink, example } from '../signals/inspect'
import { eveDraft, inspectEvent } from './eve'

const ut = 9_201_000.5
const stock = () => captureSystem('stock', () => [])

it('preserves a separate Eve store and editor fixture when inspecting a Duna release', async () => {
  const draft = eveDraft()
  const working = createPlanningStore(draft.plan)
  const before = structuredClone({ draft, plan: working.getState() })
  const writes: string[] = []
  const stop = working.subscribe(reason => writes.push(reason))
  const copy = await example()
  const view = await inspectEvent(ut, copy, await stock())
  stop()
  expect(view).toMatchObject({
    status: 'ready', direction: 'Duna · RA-100 → Kerbin · DSN level 3',
    signal: expect.closeTo(0.9864920586706849, 12), when: { time: '05:50:00.5' },
  })
  expect(copy.inputs.signals?.ut).toBe('0')
  expect({ draft, plan: working.getState() }).toEqual(before)
  expect(writes).toEqual([])
})

it('maps the directed chain by authored order and stable loadout keys at the event UT', async () => {
  const { plan } = eveDraft()
  const copy = await capturePortablePlan(plan, undefined, ['signals'])
  if (copy.status !== 'valid') throw new Error(JSON.stringify(copy.issues))
  const before = structuredClone(copy.value)
  const view = await inspectEvent(ut, copy.value, await stock())
  if (view.status === 'blocked') throw new Error(view.message)
  expect(view.scene.chain.map(row => row.label)).toEqual(['Eve', 'Moho', 'Duna', 'Kerbin'])
  expect(view.scene.links.map(row => row.scope)).toEqual([0, 1, 2, -1])
  expect(view.overrides).toBe(1)
  expect(view.loadouts).toBe('RA-100 → RA-100 → RA-15 → DSN level 3')
  const { bodies } = applyOrbitalOverrides(getSignalOrbitalCatalog(stockPack).bodies, plan.signals.orbitalDrafts)
  expect(view.scene.bodies.find(body => body.id === 'stock:eve')?.orbit?.meanAnomalyAtEpochRad).toBe(Math.PI / 2)
  // Independent reference for every displayed hop and the direct baseline.
  const powers = [100e9, 100e9, 15e9, 250e9]
  const ids = ['stock:eve', 'stock:moho', 'stock:duna', 'stock:kerbin']
  for (const [i, [from, to]] of ([[0, 1], [1, 2], [2, 3], [0, 3]] as const).entries()) {
    const direct = calculateOrbitalSignal({
      bodies, bodyAId: ids[from]!, bodyBId: ids[to]!, powerA: powers[from]!, powerB: powers[to]!,
      rangeMultiplier: 1, occlusionFactor: 1, positionMode: 'date', geometry: 'actual', phaseDeg: 0, utS: ut,
    })
    if (direct.status !== 'success') throw new Error(direct.errors.join())
    expect(view.scene.links[i]?.strength).toBeCloseTo(direct.signalStrength, 12)
    expect(view.scene.links[i]?.distanceM).toBeCloseTo(direct.distanceM, 4)
  }
  expect(copy.value).toEqual(before)
  console.info('Eve ordered relays, direct comparison', view.signal, view.direct)
  const reordered = await example({ ...plan.signals, relays: plan.signals.relays.toReversed() })
  const changed = await inspectEvent(ut, reordered, await stock())
  if (changed.status === 'blocked') throw new Error(changed.message)
  expect(changed.scene.chain.map(row => row.label)).toEqual(['Eve', 'Duna', 'Moho', 'Kerbin'])
  expect(changed.direct).toBe(view.direct)
  expect(changed.signal).not.toBe(view.signal)
})

it('requires an explicit system and never converts unsupported routing to a direct link', async () => {
  const { signals } = eveDraft().plan
  const pack = await stock()
  const copy = await example(signals)
  expect((await inspectEvent(ut, copy)).status).toBe('blocked')
  expect((await inspectEvent(null, copy, pack)).status).toBe('blocked')
  expect((await inspectEvent(ut, copy, await captureSystem('rss', () => []))).status).toBe('blocked')
  for (const change of [{ positionMode: 'phase' }, { pathMode: 'network' }] as const) {
    expect((await inspectEvent(ut, await example({ ...signals, ...change }), pack)).status).toBe('blocked')
  }
})

it('checks reversed endpoints, array transmission and chosen comparison mode', async () => {
  const { plan } = eveDraft()
  const signals = { ...plan.signals, receivingEndpoint: 'b' as const, pathMode: 'best' as const,
    savedADraft: { ...downlink().savedADraft, selection: 'array', array: [{ antennaId: 'ra-100', count: 2 }] } }
  const copy = await capturePortablePlan({ ...plan, radio: defaultRadio('stock'), signals }, undefined, ['signals'])
  if (copy.status !== 'valid') throw new Error(JSON.stringify(copy.issues))
  const view = await inspectEvent(ut, copy.value, await stock())
  if (view.status === 'blocked') throw new Error(view.message)
  expect(view.direction).toBe('Kerbin → Moho → Duna → Eve')
  expect(view.label).toBe('Direct selected')
  expect(view.signal).toBe(view.direct)
})
