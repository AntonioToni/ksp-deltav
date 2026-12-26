import { describe, expect, it } from 'vitest'
import { resolveDeploymentContext } from '../build/deployment'
import fixtures from './fixtures/v1.3.0.json'
import { decodeFragment, encodePlan } from './planTransport'
import { capturePortablePlan, captureWorkingDraft, createNamedSnapshot, validatePlanningSnapshot } from './snapshots'
import { inspectPlan } from './namedPlans'
import { relayPlane, type SignalRelay } from '../utils/orbitalRelay'

const orbitalRelay: SignalRelay = { kind: 'orbit', id: 8, orbit: {
  systemId: 'stock', parentId: 'stock:kerbol', plane: relayPlane, radiusM: 17e9,
  phaseRad: Math.PI / 7, epochS: -207.123456,
} }

describe('orbital plan versioning', () => {
  it('round-trips an ordered mixed chain, precise orbit and independent relay loadout', async () => {
    const legacy = await validatePlanningSnapshot(fixtures.signals)
    if (legacy.status !== 'valid') throw Error(JSON.stringify(legacy.issues))
    expect(await capturePortablePlan(legacy.value, undefined, ['signals'])).toEqual({ status: 'valid', value: fixtures.signals })
    const bodyRelay = { id: 6, bodyId: 'stock:jool' }
    const draft = legacy.value.signals!
    draft.relays = [bodyRelay, orbitalRelay]
    draft.relayLoadouts = new Map([[8, { selection: 'array', customPower: '', customRate: '', array: [{ antennaId: 'ra-100', count: 2 }] }]])
    const working = await captureWorkingDraft(legacy.value)
    if (working.status !== 'valid') throw Error(JSON.stringify(working.issues))
    expect(working.value).toMatchObject({ version: 2, inputs: { signals: { relays: [{ ...bodyRelay, kind: 'body' }, orbitalRelay] } } })
    const named = { ...createNamedSnapshot('orbital-plan', 'Orbital plan', working.value),
      revision: 'original', createdAt: 1, updatedAt: 1 }
    expect(await inspectPlan(named, () => undefined)).toMatchObject({ state: { signals: { relays: [bodyRelay, orbitalRelay], relayLoadouts: draft.relayLoadouts } } })
    const portable = await capturePortablePlan(legacy.value, undefined, ['signals'])
    if (portable.status !== 'valid') throw Error(JSON.stringify(portable.issues))
    const { url } = await encodePlan(portable.value, resolveDeploymentContext({}), 'https://example.test')
    expect(url).toContain('#plan=2.')
    expect(await validatePlanningSnapshot(await decodeFragment(new URL(url!).hash))).toMatchObject({
      status: 'valid', value: { signals: { relays: [bodyRelay, orbitalRelay], relayLoadouts: draft.relayLoadouts } },
    })
    expect(await validatePlanningSnapshot({ ...working.value, version: 1 })).toMatchObject({ status: 'invalid' })
    const incompatible = structuredClone(working.value)
    Object.assign(incompatible.inputs.signals!.relays[1]!, { orbit: { ...orbitalRelay.orbit, parentId: 'stock:jool' } })
    expect(await validatePlanningSnapshot(incompatible)).toMatchObject({ status: 'invalid' })
    expect(working.value.inputs.signals?.relays).toHaveLength(2)
  })

  it('keeps v1/v2 routing and writes v3 only for explicit automatic networks', async () => {
    const saved = await validatePlanningSnapshot(fixtures.signals)
    if (saved.status !== 'valid') throw Error(JSON.stringify(saved.issues))
    const { value: state } = saved
    state.signals!.relays = [orbitalRelay]
    state.signals!.pathMode = 'forced'
    const historical = await captureWorkingDraft(state)
    if (historical.status !== 'valid') throw Error(JSON.stringify(historical.issues))
    expect(historical.value.version).toBe(2)
    expect(await validatePlanningSnapshot(historical.value)).toMatchObject({ status: 'valid', value: { signals: { pathMode: 'forced' } } })
    state.signals!.pathMode = 'network'
    const automatic = await capturePortablePlan(state, undefined, ['signals'])
    if (automatic.status !== 'valid') throw Error(JSON.stringify(automatic.issues))
    expect(automatic.value.version).toBe(3)
    const { url } = await encodePlan(automatic.value, resolveDeploymentContext({}), 'https://example.test')
    expect(url).toContain('#plan=3.')
    expect(await validatePlanningSnapshot(await decodeFragment(new URL(url!).hash))).toMatchObject({
      status: 'valid', value: { signals: { pathMode: 'network', relays: [orbitalRelay] } },
    })
    expect(await validatePlanningSnapshot({ ...automatic.value, version: 2 })).toMatchObject({ status: 'invalid' })
    state.signals!.relays = []
    expect(await captureWorkingDraft(state)).toMatchObject({ status: 'valid', value: { version: 1 } })
  })

})
