import { beforeAll, expect, it } from 'vitest'
import { stockPack } from '../data/stock'
import { capturePortablePlan, type PortablePlanningPlan } from '../planning/snapshots'
import { defaultMission } from '../planning/state'
import { gameDateToUT, type CalendarKind } from '../utils/gameTime'
import {
  campaignIds, campaignLimits, changeCampaign, createCampaign, validateCampaign,
  type Campaign, type CampaignChange, type EventDetails,
} from './model'
import { captureSystem, type CampaignSystem } from './system'

let stock: CampaignSystem
let plan: PortablePlanningPlan

beforeAll(async () => {
  stock = await captureSystem('stock')
  const mission = defaultMission(stockPack, true)
  mission.startId = stockPack.nodes[0]!.id
  mission.endId = stockPack.nodes[1]!.id
  const result = await capturePortablePlan({ mission })
  if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
  plan = result.value
})

const invalid = expect.objectContaining({ code: 'invalid' })
const conflict = expect.objectContaining({ code: 'conflict' })
const unsupported = expect.objectContaining({ code: 'unsupported' })

function withMission(system = stock) {
  return changeCampaign(createCampaign('Expedition', system), { type: 'add-mission', title: 'Rotation' })
}

function target(campaign: Campaign, index = 0) {
  const mission = campaign.missions[index]!
  return { missionId: mission.id, missionRevision: mission.revision }
}

function add(campaign: Campaign, event: EventDetails = { title: 'Visit Mun' }) {
  return changeCampaign(campaign, { type: 'add-event', ...target(campaign), event })
}

it('keeps same-name campaigns independent and allows overlapping missions without timing their checklists', () => {
  const first = withMission()
  const second = withMission()
  expect(second.name).toBe(first.name)
  expect(second.id).not.toBe(first.id)
  const span = { startUT: 0, endUT: 12.5 }
  const dated = changeCampaign(first, { type: 'edit-mission', ...target(first), title: 'Rotation', span })
  const pair = changeCampaign(dated, { type: 'add-mission', title: 'Rotation', span })
  span.endUT = 23
  const swapped = changeCampaign(pair, { type: 'reorder-missions', ids: pair.missions.map(m => m.id).reverse() })
  expect(swapped.missions).toEqual([...pair.missions].reverse())
  expect(swapped.missions.map(m => m.span?.endUT)).toEqual([12.5, 12.5])
  expect(swapped.missions[0]!.events).toEqual([])
  expect(first.missions[0]).not.toHaveProperty('span')
  expect(swapped.system).not.toBe(first.system)
  expect(first.system).not.toBe(stock)
  const cleared = changeCampaign(swapped, { type: 'edit-mission', ...target(swapped), title: 'Visit Duna' })
  expect(cleared.missions[0]).not.toHaveProperty('span')
  expect(cleared.missions[1]).toEqual(dated.missions[0])
})

it('preserves repeated visits, zero and unknown timing and rotates only edited entities and ancestors', () => {
  const first = add(withMission())
  const provenance = { kind: 'source' as const, text: 'Checklist 1' }
  const both = add(first, { title: 'Visit Mun', utS: 0, durationS: 0, provenance })
  provenance.text = 'changed'
  const [a, b] = both.missions[0]!.events
  expect(a).toEqual(first.missions[0]!.events[0])
  expect(a).toMatchObject({
    status: 'planned', priority: 'normal', notes: '', provenance: { kind: 'manual' }, intervention: false,
  })
  expect(a).not.toHaveProperty('utS')
  expect(a).not.toHaveProperty('durationS')
  expect(b).toMatchObject({ utS: 0, durationS: 0, provenance: { kind: 'source', text: 'Checklist 1' } })
  expect(a!.id).not.toBe(b!.id)
  const next = changeCampaign(both, { type: 'reorder-events', ...target(both), ids: [b!.id, a!.id] })
  expect(next.missions[0]!.events).toEqual([b, a])
  const eventTarget = { eventId: b!.id, eventRevision: b!.revision }
  const edited = changeCampaign(next, {
    type: 'edit-event', ...target(next), ...eventTarget,
    event: { title: 'Depart', status: 'active', priority: 'high', intervention: true, durationS: 0.125 },
  })
  expect(edited.revision).not.toBe(next.revision)
  expect(edited.missions[0]!.revision).not.toBe(next.missions[0]!.revision)
  const updated = edited.missions[0]!.events[0]!
  expect(updated).toMatchObject({ id: b!.id, status: 'active', priority: 'high', intervention: true, durationS: 0.125 })
  expect(updated).not.toHaveProperty('utS')
  expect(updated.revision).not.toBe(b!.revision)
  expect(edited.missions[0]!.events[1]).toEqual(a)
  expect(() => changeCampaign(edited, { type: 'delete-event', ...target(edited), ...eventTarget })).toThrow(conflict)
  expect(() => changeCampaign(edited, { type: 'delete-mission', ...target(next) })).toThrow(conflict)
  const removed = changeCampaign(edited, { type: 'delete-event', ...target(edited), ...eventTarget, eventRevision: updated.revision })
  expect(removed.missions[0]!.events).toEqual([a])
  const empty = changeCampaign(removed, { type: 'delete-mission', ...target(removed) })
  expect(campaignIds(empty)).toEqual([first.id])
})

it('protects the mission-owned plan copy and requires its identity and revision to replace or remove it', () => {
  const initial = withMission()
  const source = structuredClone(plan)
  const attached = changeCampaign(initial, { type: 'attach-snapshot', ...target(initial), plan: source })
  source.sections.length = 0
  const saved = attached.missions[0]!.snapshot!
  expect(saved.plan).toEqual(plan)
  expect(() => changeCampaign(attached, { type: 'attach-snapshot', ...target(attached), plan })).toThrow(conflict)
  const reference = { snapshotId: saved.id, snapshotRevision: saved.revision }
  const replace = { type: 'replace-snapshot' as const, ...target(attached), ...reference, plan }
  expect(() => changeCampaign(attached, { ...replace, snapshotId: initial.id })).toThrow(conflict)
  expect(() => changeCampaign(attached, { ...replace, snapshotRevision: initial.revision })).toThrow(conflict)
  const replaced = changeCampaign(attached, replace)
  const copy = replaced.missions[0]!.snapshot!
  expect(copy.id).toBe(saved.id)
  expect(copy.revision).not.toBe(saved.revision)
  expect(copy.plan).not.toBe(plan)
  expect(campaignIds(replaced)).toContain(saved.id)
  const remove = { type: 'remove-snapshot' as const, ...target(replaced), ...reference }
  expect(() => changeCampaign(replaced, remove)).toThrow(conflict)
  expect(changeCampaign(replaced, { ...remove, snapshotRevision: copy.revision }).missions[0]).not.toHaveProperty('snapshot')
  const attach = (plan: unknown) => changeCampaign(initial, { type: 'attach-snapshot', ...target(initial), plan } as CampaignChange)
  expect(() => attach({ name: 'link' })).toThrow(invalid)
  expect(() => attach({ ...plan, kind: 'ksp-deltav-working' })).toThrow(invalid)
  expect(() => attach({ ...plan, version: '1' })).toThrow(invalid)
  expect(() => attach({ ...plan, version: 42 })).toThrow(unsupported)
  const requirements = { ...plan.requirements, version: 2 }
  expect(() => attach({ ...plan, requirements })).toThrow(unsupported)
  expect(() => validateCampaign({ ...initial, system: { ...stock, requirements } })).toThrow(unsupported)
})

it('rejects invented owners, duplicate IDs, foreign and incomplete orderings, and identity fields in commands', () => {
  const base = add(add(withMission()))
  const pair = changeCampaign(base, { type: 'add-mission', title: 'Independent' })
  const mission = pair.missions[0]!
  const [a, b] = mission.events
  const attempt = (change: unknown) => () => changeCampaign(pair, change as CampaignChange)
  const edit = { type: 'edit-event', ...target(pair), eventId: a!.id, eventRevision: a!.revision }
  expect(attempt({ type: 'delete-mission', missionId: mission.id })).toThrow(invalid)
  expect(attempt({ type: 'move-event' })).toThrow(invalid)
  expect(attempt({ ...edit, eventRevision: null, event: { title: 'Bad revision' } })).toThrow(invalid)
  expect(attempt({ ...edit, ...target(pair, 1), event: { title: 'Moved' } })).toThrow(conflict)
  expect(attempt({ ...edit, event: { title: 'Hijack', id: b!.id } })).toThrow(invalid)
  expect(attempt({ type: 'add-mission', title: 'Injected', events: [a] })).toThrow(invalid)
  expect(attempt({ type: 'rename', name: 'New', revision: a!.revision })).toThrow(invalid)
  for (const ids of [null, [a!.id], [a!.id, a!.id], [mission.id, a!.id], [a!.id, null], Array(2)]) {
    expect(attempt({ type: 'reorder-events', ...target(pair), ids })).toThrow(invalid)
    expect(attempt({ type: 'reorder-missions', ids })).toThrow(invalid)
  }
  for (const bad of [
    { ...a, id: mission.id }, { ...a, id: pair.id }, { ...a, id: b!.id }, { ...a, id: 'name' },
    { ...a, missionId: mission.id }, { ...a, revision: 1 },
  ]) {
    expect(() => validateCampaign({ ...pair, missions: [{ ...mission, events: [bad, b] }] })).toThrow(invalid)
  }
  expect(pair.missions[0]).toEqual(base.missions[0])
})

function boundary(calendar: CalendarKind, year: number, day: number, hour: number) {
  const result = gameDateToUT({ year, day, hour, minute: 0, second: 0 }, calendar)
  if (result.status !== 'success') throw new Error('Invalid boundary')
  return result.utS
}

it.each(['stock', 'rss'])('checks %s calendar start, final instant and scheduled or unknown end overflow', async id => {
  const system = await captureSystem(id)
  const campaign = withMission(system)
  const minimum = boundary(system.calendar, 1, 1, 0)
  const end = boundary(system.calendar, 9999, id === 'rss' ? 365 : 426, id === 'rss' ? 23 : 5) + 3600
  const schedule = (utS: number, durationS: number) => add(campaign, { title: 'Burn', utS, durationS })
  expect(schedule(minimum, 0).missions[0]!.events[0]!.utS).toBe(minimum)
  expect(schedule(end - 0.5, 0.25).missions[0]!.events[0]!.durationS).toBe(0.25)
  expect(() => schedule(minimum - 1, 0)).toThrow(invalid)
  expect(() => schedule(end - 0.125, 0.125)).toThrow(invalid)
  expect(() => add(campaign, { title: 'Burn', durationS: end - minimum })).toThrow(invalid)
  if (id === 'rss') expect(schedule(-0.5, 1).missions[0]!.events[0]!.utS).toBe(-0.5)
  for (const span of [{ startUT: 1, endUT: 0 }, { startUT: minimum - 1, endUT: 0 }, { startUT: 0, endUT: end }]) {
    expect(() => changeCampaign(campaign, { type: 'add-mission', title: 'Burn', span })).toThrow(invalid)
  }
})

it('rejects invalid metadata, enums, explicit non-values and non-finite times', () => {
  const campaign = withMission()
  for (const extra of [
    { name: '' }, { name: '   ' }, { name: 'A\nB' }, { createdAt: 1.5 }, { createdAt: -1 }, { updatedAt: 0 },
    { updatedAt: 8.64e15 + 1 }, { revision: '1' }, { missionIds: [] },
  ]) expect(() => validateCampaign({ ...campaign, ...extra })).toThrow(invalid)
  for (const patch of [
    { priority: 'urgent' }, { status: 'auto' }, { notes: null }, { intervention: 0 }, { provenance: 'manual' },
    { provenance: { kind: 'manual', text: 'x' } }, { provenance: { kind: 'source', text: '' } },
    ...[null, undefined, -1, NaN, Infinity, Number.MAX_VALUE, '1'].flatMap(n => [{ utS: n }, { durationS: n }]),
  ]) expect(() => add(campaign, { title: 'Rotate', ...patch } as EventDetails)).toThrow(invalid)
})

it('enforces text limits without trimming inert contents', () => {
  const title = 't'.repeat(campaignLimits.title)
  const notes = '<img>'.padEnd(campaignLimits.notes)
  const text = 's'.repeat(campaignLimits.source)
  const event = { title, notes, provenance: { kind: 'source' as const, text } }
  const campaign = withMission()
  expect(add(campaign, event).missions[0]!.events[0]).toMatchObject(event)
  expect(() => createCampaign(title + '!', stock)).toThrow(invalid)
  expect(() => add(campaign, { ...event, title: title + '!' })).toThrow(invalid)
  expect(() => add(campaign, { ...event, notes: notes + '!' })).toThrow(invalid)
  expect(() => add(campaign, { ...event, provenance: { kind: 'source', text: text + '!' } })).toThrow(invalid)
})

it('accepts each collection limit exactly and rejects one additional item', () => {
  const campaign = add(withMission())
  const mission = campaign.missions[0]!
  const event = mission.events[0]!
  const identity = () => ({ id: crypto.randomUUID(), revision: crypto.randomUUID() })
  const events = (length: number) => Array.from({ length }, () => ({ ...event, ...identity() }))
  const missions = Array.from({ length: campaignLimits.missions }, () => ({ ...mission, ...identity(), events: [] }))
  validateCampaign({ ...campaign, missions })
  expect(() => validateCampaign({ ...campaign, missions: [...missions, mission] })).toThrow(invalid)
  const full = { ...mission, events: events(campaignLimits.eventsPerMission) }
  validateCampaign({ ...campaign, missions: [full] })
  expect(() => validateCampaign({ ...campaign, missions: [{ ...full, events: [...full.events, event] }] })).toThrow(invalid)
  const many = Array.from({ length: campaignLimits.events / campaignLimits.eventsPerMission }, () =>
    ({ ...mission, ...identity(), events: events(campaignLimits.eventsPerMission) }))
  validateCampaign({ ...campaign, missions: many })
  expect(() => validateCampaign({ ...campaign, missions: [...many, mission] })).toThrow(invalid)
  const snapshots = missions.slice(0, campaignLimits.snapshots + 1).map(m => ({ ...m, snapshot: { ...identity(), plan } }))
  validateCampaign({ ...campaign, missions: snapshots.slice(1) })
  expect(() => validateCampaign({ ...campaign, missions: snapshots })).toThrow(invalid)
})
