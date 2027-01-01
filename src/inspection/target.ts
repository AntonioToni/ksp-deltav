import type { Campaign, LoadedCampaign } from '../campaign'
import { read } from '../campaign/database'

export type Target = { missionId: string; eventId: string }

export function findEvent(campaign: Campaign, target: Target) {
  const mission = campaign.missions.find(m => m.id === target.missionId)
  const event = mission?.events.find(e => e.id === target.eventId)
  return mission && event ? { mission, event } : undefined
}

// A deletion can race Back, even with no notification. Check the durable
// event before uncovering its detail. This never accepts new plan data and
// does not wait for an outstanding orbital or fingerprint calculation.
export async function canReturnToEvent(record: LoadedCampaign, target: Target) {
  const prior = findEvent(record.campaign, target)
  const slot = await read(record.campaign.id)
  if (!prior || !slot.json) return false
  if (slot.token === record.token) return true
  if (slot.campaign.revision === record.campaign.revision) return false
  const fresh = findEvent(slot.campaign, target)
  return fresh?.event.revision === prior.event.revision && fresh.event.utS === prior.event.utS
}
