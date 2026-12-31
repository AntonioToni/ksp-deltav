import { expect, it } from 'vitest'
import { prepareChecklist, stageChecklist, stageCurrentChecklist, type ChecklistChoice } from '../campaign/checklist'
import { createCampaign } from '../campaign/model'
import type { LoadedCampaign } from '../campaign/repository'
import { captureSystem } from '../campaign/system'
import { stockPack } from '../data/stock'
import { capturePortablePlan } from '../planning/snapshots'
import { defaultMission } from '../planning/state'
import { advanceChecklists, comparison, recordChecklist } from './memory'

const id = () => crypto.randomUUID()
const review = (base: LoadedCampaign) => prepareChecklist(base, base.campaign.missions[0]!.id)
async function generated(skip = -1) {
  const mission = defaultMission(stockPack, true)
  mission.startId = 'stock:kerbin:orbit'
  mission.waypointIds = ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit', 'stock:minmus:orbit']
  mission.endId = 'stock:duna:orbit'
  const result = await capturePortablePlan({ mission })
  if (result.status !== 'valid') throw Error('Fixture incomplete')
  const campaign = createCampaign('Odyssey', await captureSystem('stock'))
  campaign.missions.push({ id: id(), revision: id(), title: 'Duna', events: [],
    snapshot: { id: id(), revision: id(), plan: result.value } })
  const first = await review({ campaign, token: id() })
  const choices = comparison(first).choices
  expect(choices.every(c => c.kind === 'add')).toBe(true)
  if (skip >= 0) choices[skip] = { kind: 'skip' }
  const stage = stageChecklist(first, choices)
  const saved = { token: id(), campaign: (await stageCurrentChecklist(first, first.base, choices, 'keep'))! }
  recordChecklist(first, choices, stage, saved)
  return saved
}

it('keeps distinct occurrences, intentional skips, edited fields and local deletions through reserve changes', async () => {
  const first = await generated(0)
  const second = structuredClone(first)
  second.token = id()
  const owner = second.campaign.missions[0]!
  owner.snapshot!.revision = id()
  owner.snapshot!.plan.inputs.mission!.redundancy = 42
  const [a, b] = [owner.events[1]!, owner.events[3]!]
  for (const row of [a, b]) Object.assign(row, { title: 'Same', revision: id(), provenance: { kind: 'manual' } })
  owner.events.reverse()
  owner.events.shift()
  advanceChecklists(first, second)
  const current = await review(second)
  const { exact, choices, removed, generated: prior } = comparison(current)
  expect(exact).toBe(true)
  expect(current.route.tasks[2]!.edgeId).toBe(current.route.tasks[4]!.edgeId)
  expect(choices[0]).toEqual({ kind: 'skip' })
  expect(choices[2]).toMatchObject({ kind: 'use', eventId: a.id, title: false, source: false })
  expect(choices[4]).toMatchObject({ kind: 'use', eventId: b.id })
  expect(prior!.get(a.id)!.title).not.toEqual(a.title)
  expect(removed).toEqual(new Set([choices.length - 1]))
  expect(stageChecklist(current, choices)).toMatchObject({ changed: 0, events: owner.events, inverted: true })
  expect(await stageCurrentChecklist(current, second, choices, 'keep')).toBeUndefined()
})

it('requires explicit pairing after changed visits, even on an identical directed edge and with one plausible event', async () => {
  const first = await generated()
  const second = structuredClone(first)
  second.token = id()
  const owner = second.campaign.missions[0]!
  owner.snapshot!.plan.inputs.mission!.waypointIds.splice(2, 2)
  advanceChecklists(first, second)
  const next = await review(second)
  const model = comparison(next)
  expect(model.changed).toBe(true)
  expect(model.choices.every(c => c.kind === 'skip')).toBe(true)
  expect(model.suggestions(next.route.tasks[2]!)).toEqual(new Set([owner.events[2]!.id, owner.events[4]!.id]))
  expect(model.suggestions(next.route.tasks[0]!)).toEqual(new Set([owner.events[0]!.id]))
  expect(stageChecklist(next, model.choices).changed).toBe(0)
})

it('loses all automatic evidence after a foreign token, restore, new association or deliberate full replacement', async () => {
  const saved = await generated()
  const restored = { ...saved, token: id() }
  const different = structuredClone(saved)
  different.campaign.missions[0]!.snapshot!.id = id()
  for (const record of [restored, different]) {
    const model = comparison(await review(record))
    expect(model.generated).toBeUndefined()
    expect(model.choices.every(c => c.kind === 'skip')).toBe(true)
  }
  advanceChecklists(saved, restored, saved.campaign.missions[0]!.id)
  expect(comparison(await review(restored)).generated).toBeUndefined()
})

it('records only the fields explicitly generated for a manually paired event', async () => {
  const previous = await generated()
  const base = { ...previous, token: id() }
  const owner = base.campaign.missions[0]!
  const row = owner.events[0]!
  row.title = 'My custom title'
  row.provenance = { kind: 'source', text: 'My custom source' }
  const current = await review(base)
  const decisions: ChecklistChoice[] = comparison(current).choices
  decisions[0] = { kind: 'use', eventId: row.id, title: false, source: true }
  const stage = stageChecklist(current, decisions)
  const saved = { campaign: (await stageCurrentChecklist(current, base, decisions, 'keep'))!, token: id() }
  recordChecklist(current, decisions, stage, saved)
  const subsequent = await review(saved)
  const model = comparison(subsequent)
  expect(model.generated?.get(row.id)).toMatchObject({ title: undefined, source: current.route.tasks[0]!.source })
  expect(stageChecklist(subsequent, model.choices)).toMatchObject({ changed: 0, events: saved.campaign.missions[0]!.events })
})
