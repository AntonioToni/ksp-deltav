import { beforeAll, expect, it, vi } from 'vitest'
import { changeCampaign, createCampaign, type Campaign } from '../campaign/model'
import { captureSystem } from '../campaign/system'
import { command, differences, eventDraft, missionDraft, missionTarget, reapply, reordered, storedDraft, type Draft } from './drafts'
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
