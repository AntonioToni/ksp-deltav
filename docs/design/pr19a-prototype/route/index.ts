import { encodeBackup } from '../../../../src/campaign/backup'
import { changeCampaign, type Campaign, type EventDetails } from '../../../../src/campaign/model'
import { checklist, editedChecklist, type Step } from './checklist'

export { dunaMission, dunaRelay, anchorUT } from './fixture'
export { check, dunaInput, releases } from './releases'
export { checklist, editedChecklist, regeneratedChecklist, regeneration, revisedMission } from './checklist'

const evidence = (row: Step) => row.source + ' · ' + row.cost + ' m/s'

interface Review { revision: string; ids: Record<string, string> }

/** Assemble in memory. Publish only the returned object and only once per review. */
export function applyChecklist(base: Campaign, missionId: string, prior?: Review, rows: Step[] = editedChecklist) {
  if (prior && prior.revision !== base.revision) throw new Error('Review the latest campaign before applying.')
  const ids = { ...prior?.ids }
  let campaign = base
  const mission = () => campaign.missions.find(row => row.id === missionId)!
  const initial = mission()
  if (!initial || Object.values(ids).some(id => !initial.events.some(row => row.id === id))) {
    throw new Error('The destination or checklist changed.')
  }
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Review repeated visits.')
  for (const row of rows) {
    const current = mission()
    const target = { missionId, missionRevision: current.revision }
    const old = current.events.find(event => event.id === ids[row.id])
    const event: EventDetails = {
      title: row.title, intervention: true, provenance: { kind: 'source', text: evidence(row) },
      ...(row.utS === undefined ? {} : { utS: row.utS, durationS: row.durationS, notes: row.notes, priority: row.priority, status: row.status }),
    }
    if (!old) {
      if (row.detached) throw new Error('Missing earlier checklist.')
      campaign = changeCampaign(campaign, { ...target, type: 'add-event', event })
      ids[row.id] = mission().events.at(-1)!.id
    } else if (!row.detached) {
      const original = checklist.find(step => step.id === row.id)
      if (!original || old.provenance.kind !== 'source' || old.provenance.text !== evidence(original)
          || old.title !== original.title) continue
      const revise = evidence(original) !== evidence(row)
      const edit = rows === editedChecklist && row.utS !== undefined && old.utS === undefined
      if (!revise && !edit) continue
      if (revise) event.provenance = { kind: 'source', text: evidence(row) + ' · Previously ' + old.provenance.text }
      // Only the explicit demonstration edit assigns timing. Never reset a manual field on regeneration.
      const { id, revision, ...priorDetails } = old
      campaign = changeCampaign(campaign, {
        ...target, type: 'edit-event', eventId: id, eventRevision: revision,
        event: edit ? event : { ...priorDetails, title: row.title, provenance: event.provenance },
      })
    }
  }
  // Fill only the selected slots. Preserve unrelated manual events and omitted rows.
  const ordered = rows.map(row => ids[row.id]!)
  const current = mission()
  let cursor = 0
  const order = current.events.map(event => ordered.includes(event.id) ? ordered[cursor++]! : event.id)
  if (order.some((id, i) => id !== current.events[i]!.id)) {
    campaign = changeCampaign(campaign, { type: 'reorder-events', missionId, missionRevision: current.revision, ids: order })
  }
  encodeBackup(campaign)
  return { campaign, revision: campaign.revision, ids }
}
