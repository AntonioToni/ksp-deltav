import { forgetClock, readClock, rememberClock } from './campaignClock'
import { beforeAll, expect, it, vi } from 'vitest'
import { changeCampaign, createCampaign, type Campaign } from '../campaign/model'
import { captureSystem } from '../campaign/system'
import { command, dateIssue, differences, eventDraft, missionDraft, missionTarget, reapply, reordered, storedDraft, type Draft } from './drafts'
import { preferences, readGate, readPreferences, writePreferences } from './session'
import { inspectFile } from './backup'

let base: Campaign
beforeAll(async () => {
  const blank = createCampaign('Flight', await captureSystem('stock'))
  const withMission = changeCampaign(blank, { type: 'add-mission', title: 'Moon', span: { startUT: 0, endUT: 0.123456789 } })
  base = changeCampaign(withMission, { type: 'add-event', ...missionTarget(withMission.missions[0]!), event: {
    title: 'Visit', utS: 1.123456789123, durationS: 0, priority: 'high', intervention: false,
    provenance: { kind: 'source', text: 'journal' }, notes: '', status: 'active',
  } })
})

function draft() {
  const m = base.missions[0]!
  return eventDraft(m.id, 'kerbin', m.events[0])
}
function apply(d: Draft, campaign = base) {
  const result = command(d, campaign)
  if ('error' in result) throw Error(result.error)
  return changeCampaign(campaign, result.change).missions[0]!
}

it('keeps exact original fields through title and status replacement commands', () => {
  const d = draft()
  d.event.title = 'Revisit'
  const first = apply(d).events[0]!
  expect(first).toEqual({ ...base.missions[0]!.events[0], title: 'Revisit', revision: first.revision })
  d.event.status = 'completed'
  const second = apply(d).events[0]!
  expect(second).toEqual({ ...first, status: 'completed', revision: second.revision })
  expect(base.missions[0]!.events[0]!.title).toBe('Visit')
})

it('rejects partial starts and handles an independent explicit clear and UT zero', () => {
  const d = draft()
  d.when.time = '03:'
  expect(command(d, base)).toHaveProperty('error')
  d.scheduled = false
  expect(apply(d).events[0]).not.toHaveProperty('utS')
  expect(apply(d).events[0]!.durationS).toBe(0)
  d.when.time = '00:00'
  d.scheduled = true
  d.known = false
  const event = apply(d).events[0]!
  expect(event.utS).toBe(0)
  expect(event).not.toHaveProperty('durationS')
  d.event.intervention = true
  expect(command(d, base, 1)).toHaveProperty('error')
})

it('retains a mission span on rename, rejects reversals, accepts equality and deliberate removal', () => {
  const d = missionDraft('kerbin', base.missions[0])
  d.title = 'Modified'
  expect(apply(d).span).toEqual(base.missions[0]!.span)
  d.start.time = '01:00'
  expect(command(d, base)).toHaveProperty('error')
  d.end.time = '01:00'
  expect(apply(d).span).toEqual({ startUT: 3600, endUT: 3600 })
  d.timed = false
  expect(apply(d)).not.toHaveProperty('span')
})

it('reapplies only explicitly selected fields and never silently resurrects', () => {
  const d = draft()
  d.event.title = 'Local'
  d.scheduled = false
  const fresh = structuredClone(base)
  const e = fresh.missions[0]!.events[0]!
  e.title = 'External'
  e.notes = 'Fresh notes'
  e.utS = 2
  const target = storedDraft(d, fresh)!
  expect(differences(d, target).map(v => v.key)).toEqual(['title', 'notes', 'start'])
  const merged = reapply(d, target, ['title'])
  expect(apply(merged, fresh).events[0]).toMatchObject({ title: 'Local', utS: 2, notes: 'Fresh notes' })
  fresh.missions[0]!.events = []
  expect(storedDraft(d, fresh)).toBeUndefined()
  expect(command(d, fresh)).toHaveProperty('error')
})

it('preserves all sibling IDs in a reorder and rejects bad positions', () => {
  const items = ['b', 'c', 'a'].map(id => ({ id }))
  expect(reordered(items, 'a', 1)).toEqual(['a', 'b', 'c'])
  expect(reordered(items, 'a', 3.1)).toBeUndefined()
  expect(reordered(items, 'missing', 1)).toBeUndefined()
})
it('whitelists layout preferences without storing campaign data and ignores unavailable storage', () => {
  expect(preferences({ compact: 'Timeline', wide: 'Other', folded: 1, collapsed: true, rail: 'wide', notes: 'secret' }))
    .toEqual({ compact: 'Timeline', rail: 'wide', folded: false, collapsed: true })
  vi.stubGlobal('localStorage', { getItem() { throw Error() }, setItem() { throw Error() } })
  try {
    expect(readPreferences()).toEqual(preferences(null))
    expect(() => writePreferences(preferences(null))).not.toThrow()
  } finally { vi.unstubAllGlobals() }
})
it('rejects a superseded pending read', () => {
  const begin = readGate()
  const old = begin()
  const current = begin()
  expect(current()).toBe(true)
  expect(old()).toBe(false)
})
it('rejects invalid bytes and checks the byte cap before reading', async () => {
  const file = new Blob([new Uint8Array(2 ** 21 + 1)])
  const read = vi.spyOn(file, 'arrayBuffer')
  await expect(inspectFile(file)).rejects.toThrow('2 MiB')
  expect(read).not.toHaveBeenCalled()
  await expect(inspectFile(new Blob([new Uint8Array([0xff])]))).rejects.toThrow('UTF-8')
})

it('starts untimed and accepts the laptop span without time entry', () => {
  const d = missionDraft('kerbin')
  d.title = 'Second'
  expect(d.start.time).toBe('00:00')
  expect(d.end.time).toBe('00:00')
  const result = command(d, base)
  expect(result).toEqual({ change: { type: 'add-mission', title: 'Second' } })
  d.timed = true
  Object.assign(d.start, { year: '1', day: '250' })
  Object.assign(d.end, { year: '2', day: '10' })
  expect(command(d, base)).toMatchObject({ change: { span: { startUT: 5378400, endUT: 9396000 } } })
  d.end.time = '03:15'
  expect(command(d, base)).toMatchObject({ change: { span: { startUT: 5378400, endUT: 9407700 } } })
  d.end.time = '06:00'
  expect(command(d, base)).toMatchObject({ error: 'Use HH:mm between 00:00 and 05:59.' })
})

it('preserves midnight, fractional starts and deliberately absent timing independently', () => {
  const d = eventDraft(base.missions[0]!.id, 'kerbin')
  d.event.title = 'Burn'
  expect(command(d, base)).toHaveProperty('preview')
  expect(command(d, base)).not.toHaveProperty('preview.utS')
  d.scheduled = true
  Object.assign(d.when, { year: '1', day: '250' })
  expect(command(d, base)).toHaveProperty('preview.utS', 5378400)
  d.when.time = '03:15:00.3'
  expect(command(d, base)).toHaveProperty('preview.utS', 5390100.3)
  d.scheduled = false
  expect(command(d, base)).not.toHaveProperty('preview.utS')
  d.scheduled = true
  expect(command(d, base)).toHaveProperty('preview.utS', 5390100.3)
})

it('distinguishes campaign sessions by ID and token even across identical restores', () => {
  const a = { token: 'saved', campaign: structuredClone(base) }
  a.campaign.missions[0]!.events[0]!.intervention = true
  const b = { token: 'saved', campaign: { ...base, id: 'B' } }
  rememberClock(a, { reference: 0, prep: 1 })
  expect(readClock(b)).toEqual({ prep: 0 })
  expect(readClock(a)).toEqual({ reference: 0, prep: 1 })
  expect(readClock({ ...a, token: 'restored' })).toEqual({ prep: 0 })
  rememberClock(a, { reference: 0, prep: 300 })
  expect(readClock(a)).toMatchObject({ reference: 0, prep: 0, notice: expect.stringContaining('outside') })
  forgetClock(base.id)
  expect(readClock(a)).toEqual({ prep: 0 })
})

it('uses the campaign calendar for field-specific feedback', () => {
  expect(dateIssue({ year: '2000', day: '366', time: '23:59' }, 'earth')).toBeUndefined()
  expect(dateIssue({ year: '2100', day: '366', time: '23:59' }, 'earth')).toMatchObject({ field: 'day' })
  expect(dateIssue({ year: '1', day: '427', time: '00:00' }, 'kerbin')).toMatchObject({ field: 'day' })
  expect(dateIssue({ year: '1', day: '1', time: '06:00' }, 'kerbin')).toMatchObject({ field: 'time' })
})
