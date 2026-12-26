import { describe, expect, it } from 'vitest'
import { planetPacks } from '../data/planetPacks'
import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { defaultRadio, defaultRelay, defaultSignals } from './state'
import {
  captureNamedDraft, hasPlanChanges, inspectPlan, MAX_PLANS, newPlan, planChange, planNameError, stalePlan,
  type ChangeResult,
} from './namedPlans'

const none = () => undefined
function saved(result: ChangeResult) {
  if (!('saved' in result)) throw new Error(JSON.stringify(result))
  return result.saved
}
async function create(pack = stockPack) {
  const draft = await captureNamedDraft(newPlan(pack), pack, none)
  return saved(planChange([], { kind: 'create', draft, name: '  Test  ' }))
}

describe('local named plans', () => {
  it.each(planetPacks)('keeps $id independent and ignores first visits to default sections', async pack => {
    const record = await create(pack)
    const row = await inspectPlan(record, none)
    expect(row.state).toEqual(newPlan(pack))
    const refs = createPlanetaryReferenceResolver(pack)
    const home = refs.bodies.get(pack.transferHubBodyId!)!
    const radio = defaultRadio(pack.id)
    const relay = defaultRelay(home, refs.relayPreset(home.id), radio)
    const catalog = getSignalOrbitalCatalog(pack)
    const signals = defaultSignals(catalog.bodies.filter(body => catalog.selectableBodyIds.includes(body.id)), home.id, null)
    const visited = { ...newPlan(pack), radio, relay, signals }
    expect(hasPlanChanges(visited, pack, row.state)).toBe(false)
    signals.positionMode = 'date'
    expect(hasPlanChanges(visited, pack, row.state)).toBe(false)
    const profile = relay.profiles.get(home.id)!
    profile.altitude = '123.456789012345'
    expect(hasPlanChanges(visited, pack, row.state)).toBe(false)
    profile.altitudeAutomatic = false
    expect(hasPlanChanges(visited, pack, row.state)).toBe(true)
    profile.altitudeAutomatic = true
    signals.manualDistance = '-'
    expect(hasPlanChanges(visited, pack, row.state)).toBe(true)
    signals.manualDistance = ''
    signals.calendarDraft = { year: '1', day: '', time: '0' }
    expect(hasPlanChanges(visited, pack, row.state)).toBe(true)
    expect(record.draft.inputs).toEqual(newPlan(pack))
  })

  it('detaches drafts and changes revisions without recapturing evidence', async () => {
    const original = await create()
    const renamed = saved(planChange([original], { kind: 'rename', expected: original, name: 'Revised' }))
    const duplicate = saved(planChange([renamed], { kind: 'duplicate', expected: renamed, name: 'Other' }))
    expect(renamed.id).toBe(original.id)
    expect(renamed.createdAt).toBe(original.createdAt)
    expect(duplicate.id).not.toBe(original.id)
    expect(new Set([original, renamed, duplicate].map(row => row.revision)).size).toBe(3)
    expect(duplicate.draft).toEqual(original.draft)
    duplicate.draft.inputs.mission.redundancy = 5
    expect(renamed.draft.inputs.mission.redundancy).toBe(0)
    const update = { kind: 'update', expected: original, draft: duplicate.draft } as const
    expect(planChange([renamed], update)).toEqual({ error: stalePlan })
    expect(planChange([], update)).toEqual({ error: stalePlan })
    expect(planChange([renamed], { kind: 'delete', expected: original })).toEqual({ error: stalePlan })
    const updated = saved(planChange([renamed], { ...update, expected: renamed }))
    expect(updated.draft).toEqual(duplicate.draft)
    expect(updated.revision).not.toBe(renamed.revision)
    expect(original.name).toBe('Test')
  })

  it('rejects invalid names, name collisions and overflow without evicting records', async () => {
    const row = await create()
    for (const name of ['', ' ', 'a'.repeat(81), 'a\nb']) expect(planNameError(name)).toBeTruthy()
    expect(planChange([row], { kind: 'create', draft: row.draft, name: ' TEST ' })).toHaveProperty('error')
    const full = Array.from({ length: MAX_PLANS }, (_, id) => ({ ...row, id: String(id) }))
    expect(planChange(full, { kind: 'duplicate', expected: full[0]!, name: 'A' })).toHaveProperty('error')
    expect(full).toHaveLength(MAX_PLANS)
  })

  it('guards unsupported records, missing evidence and a session-only pack', async () => {
    const row = await create()
    for (const bad of [null, { ...row, version: 42 }, { ...row, updatedAt: NaN },
      { ...row, draft: { ...row.draft, version: 42 } }, { ...row, draft: { ...row.draft, requirements: {} } }]) {
      expect((await inspectPlan(bad, none)).problem).toBeTruthy()
    }
    const custom = { ...structuredClone(stockPack), id: 'my-stock' }
    await expect(captureNamedDraft(newPlan(custom), custom, none)).rejects.toThrow(/matching copy/)
  })
})
