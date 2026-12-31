import { describe, expect, it } from 'vitest'
import { createPlanetarySystem } from '../data/planetarySystem'
import { stockPack } from '../data/stock'
import { selectSignalTime } from '../planning/signalTime'
import { capturePortablePlan, captureWorkingDraft, validatePlanningSnapshot } from '../planning/snapshots'
import { defaultMission, defaultRadio, defaultRelay, defaultSignals } from '../planning/state'
import { sectionDraftIssue } from './drafts'

const system = createPlanetarySystem(stockPack)

function plans() {
  const mission = defaultMission(stockPack, true)
  const radio = defaultRadio(stockPack.id)
  const body = system.relayBodies.find(body => body.id === 'stock:kerbin')!
  const relay = defaultRelay(body, system.references.relayPreset(body.id), radio)
  const signals = defaultSignals(system.signalBodies, body.id, 'stock:duna', 'date')
  return { mission, radio, relay, signals }
}

describe('attachment draft checks', () => {
  it('requires an initialized section and both Mission endpoints, independently of other sections', () => {
    const state = plans()
    const { mission } = state
    expect(sectionDraftIssue({ mission }, 'signals')).toMatch(/Open Signals/)
    expect(sectionDraftIssue({ mission }, 'relay')).toMatch(/Network/)
    mission.startId = stockPack.nodes[0]!.id
    expect(sectionDraftIssue(state, 'mission')).toMatch(/destination/)
    expect(sectionDraftIssue(state, 'signals')).toBeUndefined()
    expect(sectionDraftIssue(state, 'relay')).toBeUndefined()
    mission.endId = stockPack.nodes[1]!.id
    state.radio.rangeMultiplier = '1.'
    expect(sectionDraftIssue(state, 'mission')).toBeUndefined()
    for (const section of ['signals', 'relay'] as const) expect(sectionDraftIssue(state, section)).toMatch(/radio/)
  })

  it('preserves the applied date and its independent sweep anchor without rounding or reanchoring', async () => {
    const state = plans()
    const anchor = '9201000.000039'
    const date = '9201000.50000900'
    state.signals = selectSignalTime(selectSignalTime(state.signals, anchor, 'edit'), date, 'navigate')
    const original = structuredClone(state)
    expect(sectionDraftIssue(state, 'signals')).toBeUndefined()
    const plan = await capturePortablePlan(state, undefined, ['signals'])
    if (plan.status !== 'valid') throw new Error(JSON.stringify(plan.issues))
    expect(plan.value.inputs.signals).toMatchObject({ ut: date, windowUT: anchor })
    expect(await validatePlanningSnapshot(plan.value)).toMatchObject({ status: 'valid', value: { signals: original.signals } })
    expect(state).toEqual(original)
  })

  it('allows exact phase inputs and signed reference epochs independently of a calendar date', () => {
    const state = plans()
    Object.assign(state.signals, { positionMode: 'phase', phase: 123.456, ut: '', windowUT: '', referenceUT: '-.123e+2' })
    expect(sectionDraftIssue(state, 'signals')).toBeUndefined()
    state.signals.referenceUT = ''
    expect(sectionDraftIssue(state, 'signals')).toMatch(/reference time/)
  })

  it.each(['', ' ', '.', '-', '1e-', '1.', '1.e3', '0x10', '1e900'])('blocks incomplete or nondecimal active text %j', raw => {
    const state = plans()
    state.signals.ut = raw
    expect(sectionDraftIssue(state, 'signals')).toMatch(/date/)
    expect(sectionDraftIssue(state, 'relay')).toBeUndefined()
    const { bodyId, profiles } = state.relay
    state.relay.profiles = new Map([[bodyId, { ...profiles.get(bodyId)!, altitude: raw, altitudeAutomatic: false }]])
    expect(sectionDraftIssue(state, 'relay')).toMatch(/altitude/)
  })

  it('rejects partial numeric fields in a restored draft even when conversion to Number succeeds', async () => {
    const state = plans()
    state.signals.orbitalDrafts = new Map([['stock:duna', { epochS: '13.' }]])
    const draft = await captureWorkingDraft(state)
    if (draft.status !== 'valid') throw new Error(JSON.stringify(draft.issues))
    const restored = await validatePlanningSnapshot(draft.value)
    if (restored.status !== 'valid') throw new Error(JSON.stringify(restored.issues))
    expect(sectionDraftIssue(restored.value, 'signals')).toMatch(/orbital elements/)
    expect(restored.value.signals?.orbitalDrafts.get('stock:duna')?.epochS).toBe('13.')
  })

  it('distinguishes optional blanks from unfinished settings in the copied section', () => {
    const state = plans()
    state.signals.calendarDraft = { year: '1', day: '', time: '02:' }
    expect(sectionDraftIssue(state, 'signals')).toMatch(/date/)
    delete state.signals.calendarDraft
    state.signals.geometry = 'manual-distance'
    expect(sectionDraftIssue(state, 'signals')).toMatch(/manual geometry/)
    state.signals.manualDistance = '0'
    expect(sectionDraftIssue(state, 'signals')).toBeUndefined()
    state.signals.savedADraft.customPower = '1e'
    expect(sectionDraftIssue(state, 'signals')).toMatch(/antenna/)
    state.relay.clientCustomRate = '5.'
    expect(sectionDraftIssue(state, 'relay')).toMatch(/antenna/)
  })
})
