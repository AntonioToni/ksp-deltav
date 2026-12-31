import { expect, it } from 'vitest'
import { changeCampaign, createCampaign, type Campaign } from '../../../../src/campaign/model'
import { captureSystem } from '../../../../src/campaign/system'
import { planetPacks } from '../../../../src/data/planetPacks'
import { defaultMission } from '../../../../src/planning/state'
import { compare, derive, revisedMission } from './checklist'
import { applyChecklist, checklist, dunaMission, editedChecklist, regeneratedChecklist, regeneration } from './index'

it.each([
  ['one-way', 10, 4_610, 5_071], ['round-trip', 20, 9_220, 10_142], ['return-only', 10, 4_610, 5_071],
] as const)('uses the complete chronological %s breakdown without reserve rows', (missionMode, count, base, total) => {
  const { route, steps, budget } = derive({ ...dunaMission, missionMode })
  expect(steps).toHaveLength(count)
  expect(steps.map(row => [row.title, row.cost])).toEqual(route.legs.map(({ edge }) => [edge.label, edge.deltaV]))
  expect(budget).toMatchObject({ baseDeltaV: base, totalDeltaV: total })
  expect(steps.every(row => row.utS === undefined && row.durationS === undefined)).toBe(true)
  expect(new Set(steps.map(row => row.id)).size).toBe(count)
  expect(route.nodeIds[0]).toBe(missionMode === 'return-only' ? dunaMission.endId : dunaMission.startId)
})

it('keeps encounter legs, atmospheric assumptions and non-action links distinct', () => {
  const flyby = derive({ ...dunaMission, waypointIds: ['stock:mun:encounter'] })
  expect(flyby.steps.slice(0, 2).map(row => row.title)).toEqual(['Kerbin → Mun transfer', 'Mun → Kerbin transfer'])
  expect(flyby.budget.baseDeltaV).toBe(3390)
  const revised = derive(revisedMission)
  expect(revised.budget).toMatchObject({ baseDeltaV: 3610, totalDeltaV: 3971 })
  expect(revised.steps.slice(-2).map(row => row.cost)).toEqual([0, 0])
  expect(revised.steps.at(-1)?.source).toContain('adjusted from 360 m/s')
  expect(derive({ ...dunaMission, endId: dunaMission.startId, waypointIds: [] }).steps).toEqual([])
  expect(() => derive({ ...dunaMission, endId: null })).toThrow()
  const pack = planetPacks.find(row => row.id === 'stock-kcalbeloh')!
  const link = pack.unpricedConnections![0]!
  const budgetOnly = derive({
    ...defaultMission(pack, true), startId: link.from, endId: link.to,
    connectionPlan: [{ connectionId: link.id, forward: 123, reverse: null }],
  }, undefined, pack)
  expect(budgetOnly.allowances).toEqual([123])
  expect(budgetOnly.steps).toEqual([])
  expect(budgetOnly.budget.baseDeltaV).toBe(123)
})

it('never reuses a label or position as evidence of lineage', () => {
  const a = checklist[0]!
  const b = { ...a, id: 'different visit', lineage: 'other' }
  expect(compare([a], [b]).review.map(row => row.change)).toEqual(['Added', 'Removed'])
  const ambiguous = compare([a, { ...b, lineage: a.lineage }], [a])
  expect(ambiguous.review.every(row => row.change === 'Ambiguous')).toBe(true)
  expect(ambiguous.next).toHaveLength(2)
  expect(ambiguous.next.every(row => row.detached)).toBe(true)
  expect(regeneration.map(row => row.change)).toEqual([
    'Unchanged', 'Unchanged', 'Unchanged', 'Added', 'Added', 'Moved', 'Moved', 'Changed', 'Changed',
    'Removed', 'Removed', 'Ambiguous',
  ])
})

async function fixture() {
  const base = createCampaign('Expedition', await captureSystem('stock'))
  return changeCampaign(base, { type: 'add-mission', title: 'Duna' })
}

it('keeps event identities and player fields, appends detached events and allows an unchanged repeat', async () => {
  const base = await fixture()
  const id = base.missions[0]!.id
  const created = applyChecklist(base, id, undefined, checklist)
  const repeat = applyChecklist(created.campaign, id, created, compare(checklist, checklist).next)
  expect(repeat.campaign).toBe(created.campaign)
  const manual = applyChecklist(created.campaign, id, created, editedChecklist)
  const old = manual.campaign.missions[0]!.events
  expect(old[1]).toMatchObject({ utS: 86_400, durationS: 60, notes: 'Check the fuel margin.', status: 'active', priority: 'high' })
  const next = applyChecklist(manual.campaign, id, manual, regeneratedChecklist)
  const events = next.campaign.missions[0]!.events
  expect(events).toHaveLength(12)
  expect(events[1]).toEqual(old[1])
  expect(events[5]).toEqual(old[6])
  expect(events.at(-1)).toEqual(old[5])
  expect(events[8]!.provenance).toMatchObject({ text: expect.stringContaining('adjusted from 360 m/s') })
  expect(applyChecklist(next.campaign, id, next, regeneratedChecklist).campaign).toBe(next.campaign)
})

it('discards the full proposal on stale preview or mid-batch failure, allows a freshly reviewed retry', async () => {
  const base = await fixture()
  const id = base.missions[0]!.id
  const prior = applyChecklist(base, id)
  const edited = changeCampaign(prior.campaign, { type: 'rename', name: 'Updated elsewhere' })
  const before = structuredClone(edited)
  expect(() => applyChecklist(edited, id, prior, regeneratedChecklist)).toThrow(/latest/)
  const fresh = { ...prior, revision: edited.revision }
  expect(() => applyChecklist(edited, id, fresh, [...regeneratedChecklist, { id: 'bad', title: '', cost: 0, source: '' }])).toThrow()
  expect(edited).toEqual(before)
  const staged = applyChecklist(edited, id, fresh, regeneratedChecklist)
  expect(edited).toEqual(before) // Cancel by discarding this candidate.
  expect(staged.campaign.missions[0]!.events).toHaveLength(12)
  const other: Campaign = await fixture()
  expect(() => applyChecklist(other, other.missions[0]!.id, { ...prior, revision: other.revision })).toThrow()
})
