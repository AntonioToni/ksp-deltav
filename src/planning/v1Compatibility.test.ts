import { describe, expect, it } from 'vitest'
import { resolveDeploymentContext } from '../build/deployment'
import fixtures from './fixtures/v1.3.0.json'
import { inspectPlan, sourceOf } from './namedPlans'
import { decodeFragment, encodePlan, readPlanFile } from './planTransport'
import { inspectPortable } from './portablePlans'
import { capturePortablePlan, captureWorkingDraft, createNamedSnapshot, validatePlanningSnapshot } from './snapshots'
import { readWorkingRecord } from './workingPlanDatabase'

// These are fixed v1.3.0 inputs. Never regenerate them with the reader under test.
describe('v1.3.0 compatibility', () => {
  it('restores a partially edited working record independently of its named source', async () => {
    const working = readWorkingRecord(fixtures.working)
    const named = await inspectPlan(fixtures.named, () => undefined)
    if (!working || !named.state) throw new Error('Missing local plan')
    expect(working.source).toEqual(sourceOf(named.record))
    expect(Object.keys(named.state)).toEqual(['mission'])
    expect(await captureWorkingDraft(named.state)).toEqual({ status: 'valid', value: fixtures.named.draft })

    const restored = await validatePlanningSnapshot(working.draft)
    if (restored.status !== 'valid') throw new Error(JSON.stringify(restored.issues))
    expect(restored.value.signals?.calendarDraft?.day).toBe('')
    expect(restored.value.signals?.fixedAngles.get('stock:kerbin')).toBe('0')
    expect(await captureWorkingDraft(restored.value)).toEqual({ status: 'valid', value: fixtures.working.draft })
  })

  it.each(['mission', 'relay', 'signals', 'combined', 'custom'] as const)('round-trips the %s JSON with its original dependency evidence', async key => {
    const empty = { packs: [], warning: null }
    const input = await readPlanFile(new Blob([JSON.stringify(fixtures[key])]))
    const { state, plan, install } = await inspectPortable(input, false, empty, empty)
    expect(install).toBe(key === 'custom')
    expect(await capturePortablePlan(state, plan.customPack, plan.sections)).toEqual({ status: 'valid', value: fixtures[key] })
    if (key === 'custom') {
      expect(state.relay?.profiles.get('stock:kerbin')).toMatchObject({
        atmosphere: '0', radius: '612.345', adoptedPreset: { radiusM: 600000, atmosphereHeightM: 70000 },
      })
    }
    if (key === 'combined') {
      expect(state.mission.connectionPlan[0]).toMatchObject({ forward: 0, reverse: null })
      expect(state.signals?.orbitalDrafts.get('stock:duna')).toEqual({ eccentricity: '0', inclinationDeg: '0' })
    }
  })

  it.each(['gz', 'raw'] as const)('reads the released %s fragment', async codec => {
    expect(fixtures[codec].startsWith(`#plan=1.${codec}.`)).toBe(true)
    expect(await decodeFragment(fixtures[codec])).toEqual(fixtures.mission)
  })

  it('rejects missing evidence despite matching fingerprints', async () => {
    const altered = structuredClone(fixtures.combined)
    altered.requirements.connections = []
    expect(await validatePlanningSnapshot(altered)).toMatchObject({
      status: 'invalid', issues: expect.arrayContaining([expect.objectContaining({ code: 'missing-requirement', path: 'connections' })]),
    })
  })
})

describe('v1 draft and portable time boundaries', () => {
  it('keeps incomplete numeric inputs local through working and named saves and selective export', async () => {
    const restored = await validatePlanningSnapshot(fixtures.combined)
    if (restored.status !== 'valid') throw new Error('Missing fixture')
    const state = restored.value
    Object.assign(state.signals!, { ut: '1e-', referenceUT: '-', windowUT: '0', positionBDraft: '', pathPhaseAnchor: 'b' })
    const saved = await captureWorkingDraft(state)
    if (saved.status !== 'valid') throw new Error('Missing draft')
    const named = { ...fixtures.named, ...createNamedSnapshot('copy', 'Incomplete', saved.value) }
    const copy = await inspectPlan(JSON.parse(JSON.stringify(named)), () => undefined)
    expect(copy.state?.signals).toEqual(state.signals)
    expect((await capturePortablePlan(state, undefined, ['signals'])).status).toBe('invalid')
    const projection = await capturePortablePlan(state, undefined, ['mission'])
    if (projection.status !== 'valid') throw new Error('Missing projection')
    expect(Object.keys(projection.value.inputs)).toEqual(['mission'])
    expect(projection.value.requirements.identity).toEqual(fixtures.combined.requirements.identity)
  })

  it.each(['date', 'phase'] as const)('preserves independent %s anchors and evidence in a Signals-only link', async positionMode => {
    const restored = await validatePlanningSnapshot(fixtures.signals)
    if (restored.status !== 'valid') throw new Error('Missing fixture')
    const state = restored.value
    Object.assign(state.signals!, { positionMode, ut: '0', referenceUT: '-12.125', windowUT: '69015723.123456' })
    const saved = await capturePortablePlan(state, undefined, ['signals'])
    if (saved.status !== 'valid') throw new Error('Missing projection')
    expect(saved.value.requirements).toEqual(fixtures.signals.requirements)
    const { url, json } = await encodePlan(saved.value, resolveDeploymentContext({}), 'https://isolated.example')
    const decoded = await decodeFragment(new URL(url!).hash)
    expect(decoded).toEqual(JSON.parse(json))
    expect(await validatePlanningSnapshot(decoded)).toEqual({ status: 'valid', value: state })
  })
})
