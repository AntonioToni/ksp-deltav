import { backupLimits, encodeBackup, projectedBytes } from './backup'
import { CampaignError } from './errors'
import { campaignIds, campaignLimits, type Campaign } from './model'

export interface Revisions {
  campaign: string
  mission: string
  updatedAt: number
  tasks: { id: string; revision: string }[]
}

// Stable within a detached review. Event identities never come from the UI.
export function allocateBatch(campaign: Campaign, count: number): Revisions {
  const owned = new Set(campaignIds(campaign))
  return {
    campaign: crypto.randomUUID(), mission: crypto.randomUUID(), updatedAt: Date.now(),
    tasks: Array.from({ length: count }, () => {
      const id = crypto.randomUUID()
      if (owned.has(id)) throw new CampaignError('invalid', 'Could not create distinct events. Open the review again.')
      owned.add(id)
      return { id, revision: crypto.randomUUID() }
    }),
  }
}

export function freeze(value: unknown) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) freeze(child)
  }
}

// Only shorten generated display text. Never trim player edits to meet a limit.
export function fit(text: string, limit: number) {
  const clean = text.replace(/[\p{Cc}\p{Cs}]/gu, ' ').trim()
  if (clean.length <= limit) return clean
  let result = ''
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(clean)) {
    if (result.length + segment.length >= limit) break
    result += segment
  }
  return result.trimEnd() + '…'
}

export function capacity(next: Campaign, count: number, total: number) {
  let issue
  if (count > campaignLimits.eventsPerMission) issue = 'This mission would exceed 500 events. Choose fewer additions.'
  else if (total > campaignLimits.events) issue = 'This campaign would exceed 2,000 events. Choose fewer additions.'
  else {
    try { return { bytes: new TextEncoder().encode(encodeBackup(next)).byteLength } }
    catch (error) {
      if (!(error instanceof CampaignError) || error.code !== 'invalid') throw error
      issue = 'The backup would exceed its content limits. Choose fewer changes.'
    }
  }
  const bytes = projectedBytes(next)
  if (bytes > backupLimits.bytes) issue = 'The campaign backup would exceed 2 MiB. Choose fewer changes.'
  return { bytes, issue }
}
