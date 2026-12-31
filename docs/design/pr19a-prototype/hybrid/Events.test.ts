import { expect, it } from 'vitest'
import { changeCampaign, createCampaign } from '../../../../src/campaign/model'
import { captureSystem } from '../../../../src/campaign/system'
import { applyChecklist, checklist, editedChecklist, regeneratedChecklist } from '../route'

async function duna() {
  const campaign = createCampaign('Red Horizon', await captureSystem('stock'))
  const base = changeCampaign(campaign, { type: 'add-mission', title: 'Duna expedition' })
  const missionId = base.missions[0]!.id
  const created = applyChecklist(base, missionId, undefined, checklist)
  return applyChecklist(created.campaign, missionId, created, editedChecklist)
}

it('keeps completed work, manual fields and original evidence when revising the route', async () => {
  const prior = await duna()
  const owner = prior.campaign.missions[0]!
  const done = owner.events[1]!
  const { id, revision, ...details } = done
  const completed = changeCampaign(prior.campaign, {
    type: 'edit-event', missionId: owner.id, missionRevision: owner.revision,
    eventId: id, eventRevision: revision, event: { ...details, status: 'completed', notes: 'Margins checked.' },
  })
  const before = structuredClone(completed)
  expect(() => applyChecklist(completed, owner.id, prior, regeneratedChecklist)).toThrow(/latest/)
  const reviewed = { ids: prior.ids, revision: completed.revision }
  const next = applyChecklist(completed, owner.id, reviewed, regeneratedChecklist)
  const events = next.campaign.missions[0]!.events
  expect(events.find(row => row.id === id)).toEqual(before.missions[0]!.events[1])
  expect(events.find(row => row.id === id)).toMatchObject({
    status: 'completed', priority: 'high', utS: 86400, durationS: 60, notes: 'Margins checked.',
  })
  expect(events.find(row => row.id === owner.events[3]!.id)).toEqual(owner.events[3])
  expect(completed).toEqual(before)
})

it('replaying the same reviewed changes adds nothing and rotates no revisions', async () => {
  const prior = await duna()
  const owner = prior.campaign.missions[0]!
  const saved = applyChecklist(prior.campaign, owner.id, prior, regeneratedChecklist)
  const before = structuredClone(saved)
  const repeat = applyChecklist(saved.campaign, owner.id, saved, regeneratedChecklist)
  expect(repeat).toEqual(before)
  expect(repeat.campaign).toBe(saved.campaign)
  expect(new Set(repeat.campaign.missions[0]!.events.map(event => event.id)).size).toBe(12)
})
