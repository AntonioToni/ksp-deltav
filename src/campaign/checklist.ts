import { deriveRoute, type RoutePreview } from '../checklist/route'
import { isRecord } from '../planning/snapshotInputs'
import { backupLimits, encodeBackup, projectedBytes } from './backup'
import { CampaignError } from './errors'
import { campaignIds, campaignLimits, type Campaign, type CampaignEvent, type Mission } from './model'
import type { LoadedCampaign } from './repository'
import { installedPacks, type InstalledPacks } from './system'

export type ChecklistChoice =
  | { kind: 'skip' }
  | { kind: 'add' }
  | { kind: 'use'; eventId: string; title: boolean; source: boolean }
export type ChecklistOrder = 'keep' | 'route'

export interface ChecklistReview {
  readonly base: LoadedCampaign
  readonly mission: Mission
  readonly route: RoutePreview
}

export interface ChecklistStage {
  events: CampaignEvent[]
  /** Task order within this review only. A skipped task has no event. */
  eventIds: (string | null)[]
  addedIds: string[]
  updatedIds: string[]
  movedIds: string[]
  added: number
  updated: number
  moved: number
  changed: number
  inverted: boolean
  tieChanged: boolean
  total: number
  bytes: number
  issue?: string
}

interface Revisions {
  campaign: string
  mission: string
  updatedAt: number
  tasks: { id: string; revision: string }[]
}

// Only this module allocates event IDs. Neither the command nor the UI supplies
// them for additions. Closing a review releases its identities for collection.
const prepared = new WeakMap<ChecklistReview, Revisions>()

function freeze(value: unknown) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) freeze(child)
  }
}

function requireValid(ok: unknown, message = 'Check the route choices before applying.'): asserts ok {
  if (!ok) throw new CampaignError('invalid', message)
}

export async function prepareChecklist(loaded: LoadedCampaign, missionId: string,
  installed: InstalledPacks = installedPacks): Promise<ChecklistReview> {
  const base = structuredClone(loaded)
  encodeBackup(base.campaign)
  const mission = base.campaign.missions.find(m => m.id === missionId)
  requireValid(mission, 'Choose a mission in this campaign.')
  const route = await deriveRoute(base.campaign, mission.id, installed)
  const review = { base, mission, route }
  freeze(review)
  const owned = new Set(campaignIds(base.campaign))
  prepared.set(review, {
    campaign: crypto.randomUUID(), mission: crypto.randomUUID(), updatedAt: Date.now(),
    tasks: route.tasks.map(() => {
      const id = crypto.randomUUID()
      requireValid(!owned.has(id), 'Could not create distinct events. Open the review again.')
      owned.add(id)
      return { id, revision: crypto.randomUUID() }
    }),
  })
  return review
}

// Fill paired slots only. Insert additions immediately before the next anchor
// or directly after the last. With no anchors or inverted anchors in keep mode,
// append additions in route order and leave existing positions untouched.
function arrange(original: CampaignEvent[], selected: CampaignEvent[], paired: Map<string, CampaignEvent>,
  followRoute: boolean) {
  const events: CampaignEvent[] = []
  const movedIds: string[] = []
  if (!followRoute || !paired.size) {
    for (const row of original) events.push(paired.get(row.id) ?? row)
    for (const row of selected) if (!paired.has(row.id)) events.push(row)
    return { events, movedIds }
  }
  let cursor = 0
  let anchors = paired.size
  for (const prior of original) {
    if (!paired.has(prior.id)) {
      events.push(prior)
      continue
    }
    while (!paired.has(selected[cursor]!.id)) events.push(selected[cursor++]!)
    const next = selected[cursor++]!
    if (prior.id !== next.id) movedIds.push(next.id)
    events.push(next)
    if (--anchors === 0) events.push(...selected.slice(cursor))
  }
  return { events, movedIds }
}

function changesTies(original: CampaignEvent[], next: CampaignEvent[]) {
  const dated = (events: CampaignEvent[]) => events.filter(e => e.utS !== undefined).sort((a, b) => a.utS! - b.utS!)
  const before = dated(original)
  return dated(next).some((row, i) => before[i]!.id !== row.id)
}

function capacity(next: Campaign, count: number, total: number) {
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

/** Inputs are detached at review. Choices can never supply an event payload or a final order. */
function project(campaign: Campaign, mission: Mission, route: RoutePreview, revisions: Revisions,
  choices: readonly ChecklistChoice[], order: ChecklistOrder) {
  requireValid(order === 'keep' || order === 'route')
  requireValid(Array.isArray(choices) && choices.length === route.tasks.length && Object.keys(choices).length === choices.length)
  const positions = new Map(mission.events.map((row, i) => [row.id, i]))
  const paired = new Map<string, CampaignEvent>()
  const selected: CampaignEvent[] = []
  const addedIds: string[] = []
  const updatedIds: string[] = []
  let previous = -1
  let inverted = false
  const eventIds = route.tasks.map((task, index) => {
    const choice = choices[index]
    requireValid(isRecord(choice))
    const fields = Object.keys(choice).length
    if (choice.kind === 'skip' || choice.kind === 'add') {
      requireValid(fields === 1)
      if (choice.kind === 'skip') return null
      const identity = revisions.tasks[index]!
      selected.push({
        ...identity, title: task.title, provenance: { kind: 'source', text: task.source },
        status: 'planned', priority: 'normal', intervention: task.intervention, notes: '',
      })
      addedIds.push(identity.id)
      return identity.id
    }
    requireValid(fields === 4 && choice.kind === 'use' && typeof choice.eventId === 'string'
      && typeof choice.title === 'boolean' && typeof choice.source === 'boolean')
    const position = positions.get(choice.eventId)
    requireValid(position !== undefined && !paired.has(choice.eventId), 'Choose a different event in this mission for each step.')
    if (position < previous) inverted = true
    previous = position
    const old = mission.events[position]!
    const title = choice.title ? task.title : old.title
    const source = choice.source && (old.provenance.kind !== 'source' || old.provenance.text !== task.source)
    let event = old
    if (source || old.title !== title) {
      event = {
        ...old, title, revision: revisions.tasks[index]!.revision,
        provenance: source ? { kind: 'source', text: task.source } : old.provenance,
      }
      updatedIds.push(old.id)
    }
    paired.set(old.id, event)
    selected.push(event)
    return old.id
  })
  const { events, movedIds } = arrange(mission.events, selected, paired, !inverted || order === 'route')
  const changed = addedIds.length + new Set([...updatedIds, ...movedIds]).size
  const tieChanged = movedIds.length > 0 && changesTies(mission.events, events)
  const total = campaign.missions.reduce((n, m) => n + m.events.length, addedIds.length)
  const next = changed ? {
    ...campaign, revision: revisions.campaign, updatedAt: Math.max(campaign.updatedAt, revisions.updatedAt),
    missions: campaign.missions.map(m => m.id === mission.id ? { ...mission, events, revision: revisions.mission } : m),
  } : campaign
  const stage: ChecklistStage = {
    events, eventIds, addedIds, updatedIds, movedIds, changed, inverted, tieChanged, total,
    added: addedIds.length, updated: updatedIds.length, moved: movedIds.length,
    ...capacity(next, events.length, total),
  }
  if (!route.tasks.length) stage.issue = 'This route has no actionable steps. Existing events stay unchanged.'
  return { stage, next }
}

export function stageChecklist(review: ChecklistReview, choices: readonly ChecklistChoice[],
  order: ChecklistOrder = 'keep'): ChecklistStage {
  const revisions = prepared.get(review)
  requireValid(revisions, 'Open the route review again.')
  return project(review.base.campaign, review.mission, review.route, revisions, choices, order).stage
}

/** Repository boundary. Recompute from the actual slot, including complete association
 * and event revisions. A no-op never reaches the write transaction or notification. */
export async function stageCurrentChecklist(review: ChecklistReview, loaded: LoadedCampaign,
  choices: readonly ChecklistChoice[], order: ChecklistOrder): Promise<Campaign | undefined> {
  const revisions = prepared.get(review)
  requireValid(revisions, 'Open the route review again.')
  const { campaign } = loaded
  const mission = campaign.missions.find(m => m.id === review.mission.id)
  if (!mission || review.base.token !== loaded.token || JSON.stringify(campaign) !== JSON.stringify(review.base.campaign)) {
    throw new CampaignError('conflict', 'Campaign changed. Review the current mission and route again.')
  }
  let route
  try { route = await deriveRoute(campaign, mission.id, installedPacks) }
  catch { throw new CampaignError('incompatible-system', 'Restore the original system and review the route again.') }
  if (JSON.stringify(route) !== JSON.stringify(review.route)) {
    throw new CampaignError('conflict', 'Route changed. Review the current route again.')
  }
  const { next, stage } = project(campaign, mission, route, { ...revisions, updatedAt: Date.now() }, choices, order)
  requireValid(!stage.issue, stage.issue)
  if (stage.changed) return next
}
