import type { LoadedCampaign } from '../campaign'
import { utToGameDate, type CalendarKind } from '../utils/gameTime'
import { addSeconds } from './clock'
import { scheduled } from './schedule'
import type { Item } from './types'

export type Clock = { reference?: number; prep: number; notice?: string }
type Entry = Clock & { token: string; calendar: CalendarKind }

// Only the current JS page owns these settings. A restored backup may have
// identical portable IDs and revisions but never the same local write token.
const clocks = new Map<string, Entry>()

export function validPreparation(items: Item[], calendar: CalendarKind, prep: number) {
  return Number.isFinite(prep) && prep >= 0 &&
    !items.some(e => scheduled(e) && !utToGameDate(addSeconds(e.utS, -prep), calendar))
}

export function readClock({ token, campaign }: LoadedCampaign): Clock {
  const prior = clocks.get(campaign.id)
  const { calendar } = campaign.system
  if (!prior || prior.token !== token || prior.calendar !== calendar) return { prep: 0 }
  const { reference, prep } = prior
  if (reference !== undefined && !utToGameDate(reference, calendar)) return { prep: 0, notice: 'Reference outside this calendar. Set the clock again.' }
  if (prep && campaign.missions.some(m => !validPreparation(m.events.map(e => ({ ...e, missionId: m.id })), calendar, prep))) {
    return { reference, prep: 0, notice: 'Preparation fell outside this calendar. Review the reset to zero minutes.' }
  }
  return { reference, prep }
}

export function rememberClock({ token, campaign }: LoadedCampaign, { reference, prep }: Clock) {
  if (!prep && reference === undefined) forgetClock(campaign.id)
  else clocks.set(campaign.id, { token, calendar: campaign.system.calendar, reference, prep })
}

export function forgetClock(id: string) { clocks.delete(id) }
