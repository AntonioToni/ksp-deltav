import { isRecord } from '../planning/snapshotInputs'
import { isSnapshotVersion, type PortablePlanningPlan } from '../planning/snapshots'
import { PLANETARY_COMPATIBILITY_VERSION } from '../utils/planetaryCompatibility'
import { gameDateToUT, utToGameDate, type CalendarKind } from '../utils/gameTime'
import { CampaignError } from './errors'
import { isSystem, type CampaignSystem } from './system'

export const campaignLimits = {
  missions: 100, eventsPerMission: 500, events: 2000, snapshots: 8,
  title: 120, notes: 4096, source: 512,
} as const

interface Entity { id: string; revision: string }

// Containment is ownership. Array order is the user's order, independent of UT.
export interface Campaign extends Entity {
  name: string
  createdAt: number
  updatedAt: number
  system: CampaignSystem
  missions: Mission[]
}

type MissionDetails = {
  title: string
  span?: { startUT: number; endUT: number }
}

export interface Mission extends Entity, MissionDetails {
  events: CampaignEvent[]
  snapshot?: MissionSnapshot
}

export interface MissionSnapshot extends Entity {
  plan: PortablePlanningPlan
}

const statuses = ['planned', 'active', 'completed', 'cancelled'] as const
const priorities = ['low', 'normal', 'high'] as const

export interface CampaignEvent extends Entity {
  title: string
  status: typeof statuses[number]
  priority: typeof priorities[number]
  notes: string
  provenance: { kind: 'manual' } | { kind: 'source'; text: string }
  intervention: boolean
  utS?: number
  durationS?: number
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const identity = () => ({ id: crypto.randomUUID(), revision: crypto.randomUUID() })

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new CampaignError('invalid', message)
}

function fields(value: unknown, required: string[], optional: string[] = []): asserts value is Record<string, unknown> {
  check(isRecord(value) && required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key)), 'Unexpected or missing fields.')
}

function validateEntity(value: Record<string, unknown>) {
  check(typeof value.id === 'string' && uuid.test(value.id)
    && typeof value.revision === 'string' && uuid.test(value.revision), 'Invalid identity or revision.')
}

function validateTitle(value: unknown) {
  check(typeof value === 'string' && value.length <= campaignLimits.title && value.trim()
    && !/\p{Cc}/u.test(value), 'Expected a non-empty name or title without control characters.')
}

function validateTime(value: unknown, calendar: CalendarKind): asserts value is number {
  check(typeof value === 'number' && utToGameDate(value, calendar), 'Time outside the campaign calendar.')
}

const eventFields = ['status', 'priority', 'notes', 'provenance', 'intervention']
const timing = ['utS', 'durationS']

function validateEvent(value: unknown, calendar: CalendarKind, firstUT: number) {
  fields(value, ['id', 'revision', 'title', ...eventFields], timing)
  validateEntity(value)
  validateTitle(value.title)
  check(statuses.some(s => s === value.status) && priorities.some(p => p === value.priority)
    && typeof value.intervention === 'boolean', 'Invalid event status, priority or intervention flag.')
  check(typeof value.notes === 'string' && value.notes.length <= campaignLimits.notes, 'Invalid event notes.')
  const source = value.provenance
  if (isRecord(source) && source.kind === 'manual') {
    fields(source, ['kind'])
  } else {
    fields(source, ['kind', 'text'])
    check(source.kind === 'source' && typeof source.text === 'string' && source.text.length <= campaignLimits.source
      && source.text.trim(), 'Invalid event source.')
  }
  if ('utS' in value) validateTime(value.utS, calendar)
  if ('durationS' in value) {
    check(typeof value.durationS === 'number' && Number.isFinite(value.durationS) && value.durationS >= 0, 'Invalid event duration.')
    // An unscheduled duration must still fit somewhere within the calendar.
    const start = typeof value.utS === 'number' ? value.utS : firstUT
    validateTime(start + value.durationS, calendar)
  }
}

function checkRequirementsVersion(requirements: unknown) {
  check(isRecord(requirements) && Number.isSafeInteger(requirements.version), 'Invalid system requirements version.')
  if (requirements.version !== PLANETARY_COMPATIBILITY_VERSION) {
    throw new CampaignError('unsupported', 'Unsupported system requirements version.')
  }
}

// The repository separately checks the actual plan inputs, dependencies and pack.
function validateSnapshot(value: unknown) {
  fields(value, ['id', 'revision', 'plan'])
  validateEntity(value)
  const plan = value.plan
  check(isRecord(plan) && plan.kind === 'ksp-deltav-plan' && Number.isSafeInteger(plan.version), 'Invalid portable plan.')
  if (!isSnapshotVersion(plan.version)) throw new CampaignError('unsupported', 'Unsupported plan snapshot version.')
  fields(plan, ['kind', 'version', 'sections', 'inputs', 'requirements'], ['customPack'])
  checkRequirementsVersion(plan.requirements)
  check(Array.isArray(plan.sections) && isRecord(plan.inputs)
    && (!('customPack' in plan) || isRecord(plan.customPack)), 'Invalid portable plan fields.')
}

function validateStructure(value: unknown): asserts value is Campaign {
  fields(value, ['id', 'revision', 'name', 'system', 'createdAt', 'updatedAt', 'missions'])
  validateEntity(value)
  validateTitle(value.name)
  const { createdAt, updatedAt, missions, system } = value
  check(typeof createdAt === 'number' && Number.isSafeInteger(createdAt) && createdAt >= 0
    && typeof updatedAt === 'number' && Number.isSafeInteger(updatedAt)
    && updatedAt >= createdAt && updatedAt <= 8.64e15, 'Invalid modification dates.')
  if (isRecord(system)) checkRequirementsVersion(system.requirements)
  check(isSystem(system), 'Invalid campaign system.')
  const calendar = system.calendar
  const earliest = gameDateToUT({ year: 1, day: 1, hour: 0, minute: 0, second: 0 }, calendar)
  check(earliest.status === 'success', 'Invalid campaign calendar.')
  check(Array.isArray(missions) && missions.length <= campaignLimits.missions, 'Invalid mission list.')
  let events = 0
  let snapshots = 0
  for (const mission of missions) {
    fields(mission, ['id', 'revision', 'title', 'events'], ['span', 'snapshot'])
    validateEntity(mission)
    validateTitle(mission.title)
    if ('span' in mission) {
      const span = mission.span
      fields(span, ['startUT', 'endUT'])
      validateTime(span.startUT, calendar)
      validateTime(span.endUT, calendar)
      check(span.startUT <= span.endUT, 'Mission ends before it starts.')
    }
    if ('snapshot' in mission) {
      snapshots++
      check(snapshots <= campaignLimits.snapshots, 'Too many mission snapshots.')
      validateSnapshot(mission.snapshot)
    }
    check(Array.isArray(mission.events) && mission.events.length <= campaignLimits.eventsPerMission, 'Invalid event list.')
    events += mission.events.length
    check(events <= campaignLimits.events, 'Too many campaign events.')
    for (const event of mission.events) validateEvent(event, calendar, earliest.utS)
  }
}

export function campaignIds(campaign: Campaign): string[] {
  return [campaign.id, ...campaign.missions.flatMap(mission => [
    mission.id, ...mission.events.map(event => event.id), ...(mission.snapshot ? [mission.snapshot.id] : []),
  ])]
}

export function validateCampaign(value: unknown): asserts value is Campaign {
  validateStructure(value)
  const ids = campaignIds(value)
  check(new Set(ids).size === ids.length, 'Duplicate campaign, mission, event or snapshot identity.')
}

export function createCampaign(name: string, system: CampaignSystem): Campaign {
  const now = Date.now()
  const campaign = { ...identity(), name, system, createdAt: now, updatedAt: now, missions: [] }
  validateCampaign(campaign)
  return structuredClone(campaign)
}

export type EventDetails = { title: string } & Partial<Omit<CampaignEvent, keyof Entity | 'title'>>
type EventTarget = { eventId: string; eventRevision: string }
type SnapshotTarget = { snapshotId: string; snapshotRevision: string }
type MissionChange = { missionId: string; missionRevision: string } & (
  | ({ type: 'edit-mission' } & MissionDetails)
  | { type: 'delete-mission' }
  | { type: 'add-event'; event: EventDetails }
  | ({ type: 'edit-event'; event: EventDetails } & EventTarget)
  | ({ type: 'delete-event' } & EventTarget)
  | { type: 'reorder-events'; ids: string[] }
  | { type: 'attach-snapshot'; plan: PortablePlanningPlan }
  | ({ type: 'replace-snapshot'; plan: PortablePlanningPlan } & SnapshotTarget)
  | ({ type: 'remove-snapshot' } & SnapshotTarget)
)

export type CampaignChange =
  | { type: 'rename'; name: string }
  | ({ type: 'add-mission' } & MissionDetails)
  | { type: 'reorder-missions'; ids: string[] }
  | MissionChange

function current<T extends Entity>(entity: T | undefined, id: string, revision: string): T {
  validateEntity({ id, revision })
  if (!entity || entity.id !== id || entity.revision !== revision) {
    throw new CampaignError('conflict', 'This item changed or is no longer here. Review the latest campaign.')
  }
  return entity
}

function reorder<T extends Entity>(entities: T[], ids: string[]): T[] {
  const byId = new Map(entities.map(item => [item.id, item]))
  check(Array.isArray(ids) && ids.length === entities.length && new Set(ids).size === ids.length, 'Incomplete or duplicate order.')
  return Array.from(ids, id => {
    const item = byId.get(id)
    check(item, 'Unknown item in order.')
    return item
  })
}

// Editing replaces editable fields. Omit timing to clear it. Never copy identity from a draft.
function makeEvent(details: EventDetails, id: string = crypto.randomUUID()): CampaignEvent {
  fields(details, ['title'], [...eventFields, ...timing])
  return {
    status: 'planned', priority: 'normal', intervention: false, provenance: { kind: 'manual' }, notes: '',
    ...details, id, revision: crypto.randomUUID(),
  }
}

const target = ['type', 'missionId', 'missionRevision']
const eventTarget = [...target, 'eventId', 'eventRevision']
const snapshotTarget = [...target, 'snapshotId', 'snapshotRevision']

function changeMission(missions: Mission[], change: MissionChange) {
  const index = missions.findIndex(item => item.id === change.missionId)
  const prior = current(missions[index], change.missionId, change.missionRevision)
  const mission = { ...prior, revision: crypto.randomUUID(), events: [...prior.events] }
  missions[index] = mission
  switch (change.type) {
    case 'edit-mission':
      fields(change, [...target, 'title'], ['span'])
      mission.title = change.title
      if ('span' in change) mission.span = change.span
      else delete mission.span
      break
    case 'delete-mission':
      fields(change, target)
      missions.splice(index, 1)
      break
    case 'add-event':
      fields(change, [...target, 'event'])
      mission.events.push(makeEvent(change.event))
      break
    case 'edit-event':
    case 'delete-event': {
      fields(change, change.type === 'edit-event' ? [...eventTarget, 'event'] : eventTarget)
      const position = mission.events.findIndex(item => item.id === change.eventId)
      const event = current(mission.events[position], change.eventId, change.eventRevision)
      if (change.type === 'edit-event') mission.events[position] = makeEvent(change.event, event.id)
      else mission.events.splice(position, 1)
      break
    }
    case 'reorder-events':
      fields(change, [...target, 'ids'])
      mission.events = reorder(mission.events, change.ids)
      break
    case 'attach-snapshot':
      fields(change, [...target, 'plan'])
      if (mission.snapshot) throw new CampaignError('conflict', 'Explicit replacement required for an existing snapshot.')
      mission.snapshot = { ...identity(), plan: change.plan }
      break
    case 'replace-snapshot':
    case 'remove-snapshot': {
      fields(change, change.type === 'replace-snapshot' ? [...snapshotTarget, 'plan'] : snapshotTarget)
      const snapshot = current(mission.snapshot, change.snapshotId, change.snapshotRevision)
      if (change.type === 'replace-snapshot') {
        mission.snapshot = { id: snapshot.id, revision: crypto.randomUUID(), plan: change.plan }
      } else delete mission.snapshot
      break
    }
    default:
      throw new CampaignError('invalid', 'Unknown campaign change.')
  }
}

/** Apply to the caller's expected revision. The repository checks that revision again on commit. */
export function changeCampaign(campaign: Campaign, change: CampaignChange): Campaign {
  validateCampaign(campaign)
  check(isRecord(change), 'Invalid campaign change.')
  const next = {
    ...campaign, revision: crypto.randomUUID(), updatedAt: Math.max(campaign.updatedAt, Date.now()),
    missions: [...campaign.missions],
  }
  switch (change.type) {
    case 'rename':
      fields(change, ['type', 'name'])
      next.name = change.name
      break
    case 'add-mission':
      fields(change, ['type', 'title'], ['span'])
      next.missions.push({ ...identity(), title: change.title, events: [], ...('span' in change && { span: change.span }) })
      break
    case 'reorder-missions':
      fields(change, ['type', 'ids'])
      next.missions = reorder(next.missions, change.ids)
      break
    default:
      changeMission(next.missions, change)
  }
  validateCampaign(next)
  return structuredClone(next)
}
