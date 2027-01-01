import { appStorageKey } from '../build/runtime'
import { CUSTOM_PACK_STORAGE_KEY } from '../utils/customPacks'
import { decodeBackup, encodeBackup } from './backup'
import type { ChecklistChoice, ChecklistOrder, ChecklistReview } from './checklist'
import { campaignDatabase, commit, conflict, keys, read, recoverText, type Slot } from './database'
import { CampaignError, type CampaignErrorCode } from './errors'
import { changeCampaign, createCampaign, type Campaign, type CampaignChange } from './model'
import type { ReleaseReview, ReleaseStage } from './releases'
import { captureSystem, checkSystem } from './system'

export type CampaignFailure = { status: 'error'; code: CampaignErrorCode; message: string }
export type CampaignResult<T> = { status: 'ok'; value: T } | CampaignFailure
export interface LoadedCampaign { campaign: Campaign; token: string }
export interface CampaignSummary {
  id: string
  name: string
  packId: string
  updatedAt: number
  missions: number
}
export interface ImportReview {
  summary: CampaignSummary
  cancel(): void
  commit(): Promise<CampaignResult<LoadedCampaign>>
}

function failure(error: unknown): CampaignFailure {
  if (error instanceof CampaignError) return { status: 'error', code: error.code, message: error.message }
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'ConstraintError': return { status: 'error', code: 'collision', message: 'A campaign or owned ID is already in use.' }
      case 'VersionError': return { status: 'error', code: 'unsupported', message: 'Campaign storage needs a newer app.' }
      case 'QuotaExceededError': return { status: 'error', code: 'quota', message: 'Insufficient space. Back up your work before freeing storage.' }
      case 'DataCloneError':
      case 'DataError': return { status: 'error', code: 'invalid', message: 'Invalid campaign key or content.' }
      case 'NotFoundError': return { status: 'error', code: 'corrupt', message: 'Campaign store or index is missing.' }
      case 'AbortError': return { status: 'error', code: 'aborted', message: 'Transaction interrupted. Reload before retrying.' }
    }
  }
  return { status: 'error', code: 'unavailable', message: 'Check browser storage and secure context access.' }
}

async function attempt<T>(work: () => Promise<T>): Promise<CampaignResult<T>> {
  try { return { status: 'ok', value: await work() } }
  catch (error) { return failure(error) }
}

function summary({ id, name, system, updatedAt, missions }: Campaign): CampaignSummary {
  return { id, name, packId: system.requirements.identity.packId, updatedAt, missions: missions.length }
}

function verify(campaign: Campaign) {
  return checkSystem(campaign.system, campaign.missions.flatMap(m => m.snapshot ? [m.snapshot.plan] : []))
}

async function verified(slot: Slot) {
  if (slot.json === null) throw new CampaignError('not-found', 'Campaign missing or deleted.')
  try {
    const current = await verify(slot.campaign)
    if (!current()) throw new CampaignError('incompatible-system', 'Installed pack changed while reading.')
    return { slot, current }
  } catch (error) {
    if (error instanceof CampaignError && error.code === 'invalid') {
      throw new CampaignError('corrupt', 'Damaged mission snapshot. Recover a copy before investigating.')
    }
    throw error
  }
}

async function latest({ campaign: { id, revision }, token }: LoadedCampaign) {
  const prior = await read(id)
  if (prior.json === null || prior.token !== token || prior.campaign.revision !== revision) conflict()
  return verified(prior)
}

function notify() {
  try {
    const channel = new BroadcastChannel(campaignDatabase)
    try { channel.postMessage('changed') } finally { channel.close() }
  } catch { /* Focus and the mandatory transaction checks remain available. */ }
}

/** Hints only. Re-read before offering to reconcile with a dirty local draft. */
export function observeCampaigns(check: () => void) {
  let channel: BroadcastChannel | undefined
  try {
    channel = new BroadcastChannel(campaignDatabase)
    channel.onmessage = check
  } catch { /* No cross-tab channel in this browser. */ }
  function storage(event: StorageEvent) {
    if (event.key === null || event.key === appStorageKey(CUSTOM_PACK_STORAGE_KEY)) check()
  }
  window.addEventListener('focus', check)
  window.addEventListener('storage', storage)
  return () => {
    channel?.close()
    window.removeEventListener('focus', check)
    window.removeEventListener('storage', storage)
  }
}

async function save(campaign: Campaign, prior: Slot, unchangedSystem?: () => boolean) {
  const json = encodeBackup(campaign)
  const current = unchangedSystem ?? await verify(campaign)
  const token = await commit(campaign.id, prior, { campaign, json }, current)
  notify()
  return { campaign, token }
}

// Stateless operations. Every call owns and closes its database connection.
export const campaigns = {
  list() {
    return attempt(async () => {
      const entries: (CampaignSummary | (CampaignFailure & { id: string | null }))[] = []
      for (const key of await keys()) {
        if (typeof key !== 'string') {
          entries.push({ id: null, status: 'error', code: 'corrupt', message: 'Unexpected campaign key.' })
          continue
        }
        try {
          const slot = await read(key)
          if (slot.json !== null) entries.push(summary(slot.campaign))
        } catch (error) { entries.push({ id: key, ...failure(error) }) }
      }
      return entries
    })
  },

  load(id: string) {
    return attempt(async () => {
      const { slot } = await verified(await read(id))
      return { campaign: slot.campaign, token: slot.token }
    })
  },

  create(name: string, packId: string) {
    return attempt(async () => save(createCampaign(name, await captureSystem(packId)), { token: null, json: null }))
  },

  update(expected: LoadedCampaign, change: CampaignChange) {
    return attempt(async () => {
      const command = structuredClone(change)
      const { slot } = await latest(expected)
      return save(changeCampaign(slot.campaign, command), slot)
    })
  },

  applyChecklist(review: ChecklistReview, choices: readonly ChecklistChoice[], order: ChecklistOrder = 'keep') {
    return attempt(async () => {
      const command = structuredClone(choices)
      const { stageCurrentChecklist } = await import('./checklist')
      const { slot, current } = await latest(review.base)
      const loaded = { campaign: slot.campaign, token: slot.token }
      const next = await stageCurrentChecklist(review, loaded, command, order)
      // Only events can change. Keep the installation guard for the exact verified
      // system and copies from latest() through the final read/write transaction.
      return next ? save(next, slot, current) : loaded
    })
  },

  addReleases(review: ReleaseReview, stage: ReleaseStage, acknowledged = false) {
    return attempt(async () => {
      const { stageCurrentReleases } = await import('./releases')
      const { slot, current } = await latest(review.base)
      const loaded = { campaign: slot.campaign, token: slot.token }
      const next = await stageCurrentReleases(review, loaded, stage, acknowledged)
      return save(next, slot, current)
    })
  },

  delete(expected: LoadedCampaign) {
    return attempt(async () => {
      const { slot, current } = await latest(expected)
      await commit(slot.campaign.id, slot, null, current)
      notify()
    })
  },

  export(id: string) {
    return attempt(async () => (await verified(await read(id))).slot.json)
  },

  /** Opaque original text only. Never interpret this as a successful validation. */
  recover(id: string) {
    return attempt(() => recoverText(id))
  },

  inspect(text: string): Promise<CampaignResult<ImportReview>> {
    return attempt(async () => {
      const campaign = decodeBackup(text)
      const current = await verify(campaign)
      const prior = await read(campaign.id, campaign)
      if (prior.json !== null) throw new CampaignError('collision', 'Campaign already exists.')
      if (!current()) throw new CampaignError('incompatible-system', 'Installed pack changed during inspection.')
      // Only a detached summary escapes. Confirmation is single-use, even on failure.
      let pending = true
      return {
        summary: summary(campaign),
        cancel() { pending = false },
        commit: () => attempt(async () => {
          if (!pending) throw new CampaignError('closed', 'Inspect the backup again to confirm.')
          pending = false
          return save(campaign, prior)
        }),
      }
    })
  },
}
