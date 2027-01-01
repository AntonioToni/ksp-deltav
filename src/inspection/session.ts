import { stamp } from '../timeline/clock'
import type { CalendarKind } from '../utils/gameTime'
import type { Campaign, LoadedCampaign } from '../campaign'
import { read } from '../campaign/database'
import { CampaignError } from '../campaign/errors'
import { evaluateEvent } from './evaluate'

export type Target = { missionId: string; eventId: string }

// The short label may round within a day only. Keep the saved instant for
// both the point and the exact date in the disclosure.
export function compactTime(ut: number, calendar: CalendarKind) {
  const { date, time } = stamp(ut, calendar)
  if (time.length <= 12) return date + ' ' + time
  const rounded = stamp(Math.round(ut * 1000) / 1000, calendar)
  return '≈ ' + date + ' ' + (date === rounded.date ? rounded.time : time.slice(0, 12))
}

export function findEvent(campaign: Campaign, target: Target) {
  const mission = campaign.missions.find(m => m.id === target.missionId)
  const event = mission?.events.find(e => e.id === target.eventId)
  return mission && event ? { mission, event } : undefined
}

// Portable identities survive an export and restore. A repeat of the same
// revision with a new local token must still be reviewed as a new record.
export function changed(base: LoadedCampaign, next: LoadedCampaign, target: Target) {
  const prior = findEvent(base.campaign, target)
  const fresh = findEvent(next.campaign, target)
  if (base.campaign.id !== next.campaign.id || !prior || !fresh) return 'This event or its mission was removed. Return to Timeline.'
  const left = base.campaign.system, right = next.campaign.system
  const a = left.requirements.identity, b = right.requirements.identity
  if (left.calendar !== right.calendar || a.kind !== b.kind || a.packId !== b.packId ||
    a.planningFingerprint !== b.planningFingerprint || a.referenceFingerprint !== b.referenceFingerprint) {
    return 'The campaign system changed. Retry to check the latest configuration and calendar.'
  }
  if (next.token !== base.token && base.campaign.revision === next.campaign.revision) {
    return 'This campaign changed or was restored. Retry to inspect the restored copy.'
  }
  if (prior.event.revision !== fresh.event.revision || prior.event.utS !== fresh.event.utS) {
    return 'The saved event changed. Retry to inspect its latest start time.'
  }
  if (prior.mission.snapshot?.id !== fresh.mission.snapshot?.id ||
    prior.mission.snapshot?.revision !== fresh.mission.snapshot?.revision) {
    return 'The attached plan changed. Retry to check the latest Signals settings.'
  }
  if (base.token !== next.token || base.campaign.revision !== next.campaign.revision ||
    prior.mission.revision !== fresh.mission.revision) {
    return 'The campaign changed elsewhere. Retry to verify this event in the latest version.'
  }
}

export async function inspect(record: LoadedCampaign, target: Target) {
  const { campaign } = record
  const source = findEvent(campaign, target)
  if (!source) throw Error('This event or its mission was removed. Return to Timeline.')
  const result = await evaluateEvent(campaign, target.missionId, target.eventId)
  // Recheck the slot after asynchronous fingerprint verification, including
  // on browsers without broadcasts. No new read transaction during a pan.
  const current = await read(campaign.id).catch(error => {
    if (error instanceof CampaignError) throw error
    throw Error('Cannot read campaign storage. Check site permissions and retry.')
  })
  if (!current.json || current.token !== record.token || current.campaign.revision !== campaign.revision) {
    throw Error('The saved campaign changed during inspection. Retry to verify the latest event.')
  }
  if (!result.current()) throw Error('The installed system changed. Restore the original pack and retry.')
  return { ...source, record, result }
}

export type Point = Awaited<ReturnType<typeof inspect>>
