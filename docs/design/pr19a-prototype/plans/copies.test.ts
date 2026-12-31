import { expect, it } from 'vitest'
import { backupLimits, decodeBackup, encodeBackup } from '../../../../src/campaign/backup'
import { changeCampaign, type Campaign, type CampaignEvent } from '../../../../src/campaign/model'
import { captureSystem, checkSystem } from '../../../../src/campaign/system'
import { inspectPlan, planChange, sourceOf } from '../../../../src/planning/namedPlans'
import { capturePortablePlan, planSections, validatePlanningSnapshot } from '../../../../src/planning/snapshots'
import { append, byteLength, custom, destination, fixture, prepareCopy, review, savedSource } from './index'

const invalid = expect.objectContaining({ code: 'invalid' })
const conflict = expect.objectContaining({ code: 'conflict' })
const bytes = (campaign: Campaign) => byteLength(encodeBackup(campaign))

it('projects before validation and includes the shared radio only when needed', async () => {
  const working = fixture()
  working.signals!.ut = 'unfinished'
  const route = await prepareCopy('working', ['mission'], working)
  expect(Object.keys(route.inputs)).toEqual(['mission'])
  await expect(prepareCopy('working', ['signals'], working)).rejects.toThrow(invalid)
  await expect(prepareCopy('working', [])).rejects.toThrow(invalid)
  await expect(prepareCopy('named', ['relay'], fixture(true))).rejects.toThrow(invalid)
  const network = await prepareCopy('named', ['relay'])
  expect(Object.keys(network.inputs).sort()).toEqual(['radio', 'relay'])
  expect(network.customPack).toBeUndefined()
})

it('retains the independent campaign copy through working edits, named rename, update and deletion', async () => {
  const state = fixture()
  const record = await savedSource(state)
  const row = await inspectPlan(record, () => undefined)
  const plan = await prepareCopy('working', planSections, row.state!)
  expect(plan).toEqual(await prepareCopy('named', planSections))
  const base = await destination('Odyssey', ['Duna', 'Duna II'])
  expect(() => changeCampaign(base, { type: 'attach-snapshot', missionId: base.missions[0]!.id,
    missionRevision: base.missions[0]!.revision, plan: record as unknown as typeof plan })).toThrow(invalid)
  const result = (await review(base, 1, 'attach', plan)).commit(base)
  const exported = encodeBackup(result)
  state.mission.waypointIds.length = 0
  plan.sections.length = 0
  const rename = planChange([record], { kind: 'rename', expected: sourceOf(record), name: 'Updated' })
  if (!('saved' in rename)) throw new Error('Rename failed')
  const update = planChange([rename.saved], { kind: 'update', expected: sourceOf(rename.saved), draft: (await savedSource(state)).draft })
  if (!('saved' in update)) throw new Error('Update failed')
  expect(planChange([update.saved], { kind: 'delete', expected: sourceOf(record) })).toHaveProperty('error')
  expect(planChange([update.saved], { kind: 'delete', expected: sourceOf(update.saved) })).toEqual({ deleted: record.id })
  expect((await inspectPlan(undefined, () => undefined)).problem).toBeTruthy()
  expect(encodeBackup(result)).toBe(exported)
  const restored = decodeBackup(exported)
  expect(restored).toEqual(result)
  const retained = restored.missions[1]!.snapshot!.plan
  expect((await checkSystem(restored.system, [retained]))()).toBe(true)
  expect(await validatePlanningSnapshot(retained)).toMatchObject({ status: 'valid', value: { mission: fixture().mission } })
})

it('leaves events, sibling and source untouched, rotates the association revision and prevents stale or duplicate commits', async () => {
  const base = append(await destination('Odyssey', ['Duna', 'Duna II']), 0,
    [{ title: 'Check fuel', utS: 15.5, notes: 'Keep this', priority: 'high' }])
  const plan = await prepareCopy('working', planSections)
  const before = encodeBackup(base)
  const pending = await review(base, 0, 'attach', plan)
  pending.campaign.name = 'Edited review'
  expect(encodeBackup(base)).toBe(before)
  const saved = pending.commit(base)
  expect(saved.name).toBe(base.name)
  expect(() => pending.commit(base)).toThrow(expect.objectContaining({ code: 'closed' }))
  const original = saved.missions[0]!.snapshot!
  await expect(review(saved, 0, 'attach', plan)).rejects.toThrow(conflict)
  const changed = (await review(saved, 0, 'replace', await prepareCopy('working', ['mission']))).commit(saved)
  const replacement = changed.missions[0]!.snapshot!
  expect(replacement.id).toBe(original.id)
  expect(replacement.revision).not.toBe(original.revision)
  for (const owner of [changed.missions[0]!, changed.missions[1]!, saved.missions[0]!]) {
    expect(() => changeCampaign(changed, { type: 'remove-snapshot', missionId: owner.id,
      missionRevision: owner.revision, snapshotId: original.id, snapshotRevision: original.revision })).toThrow(conflict)
  }
  const owner = changed.missions[0]!
  expect(() => changeCampaign(changed, { type: 'remove-snapshot', missionId: owner.id,
    missionRevision: owner.revision, snapshotId: crypto.randomUUID(), snapshotRevision: replacement.revision })).toThrow(conflict)
  const removed = (await review(changed, 0, 'remove')).commit(changed)
  expect(removed.missions[0]!.snapshot).toBeUndefined()
  for (const value of [saved, changed, removed]) {
    expect(value.missions[0]!.events).toEqual(base.missions[0]!.events)
    expect(value.missions[1]).toEqual(base.missions[1])
  }
})

it('leaves failed and abandoned proposals unpublished and retries only after a new review', async () => {
  const empty = await destination('Odyssey', [])
  const plan = await prepareCopy('working', planSections)
  await expect(review(empty, 0, 'attach', plan)).rejects.toThrow(conflict)
  const base = changeCampaign(empty, { type: 'add-mission', title: 'Duna' })
  const before = encodeBackup(base)
  await review(base, 0, 'attach', plan)
  const stale = await review(base, 0, 'attach', plan)
  const latest = changeCampaign(base, { type: 'rename', name: 'Elsewhere' })
  expect(() => stale.commit(latest)).toThrow(conflict)
  for (const code of ['quota', 'unavailable'] as const) {
    const pending = await review(base, 0, 'attach', plan)
    expect(() => pending.commit(base, code)).toThrow(expect.objectContaining({ code }))
    expect(() => pending.commit(base)).toThrow(expect.objectContaining({ code: 'closed' }))
  }
  expect(encodeBackup(base)).toBe(before)
  expect((await review(latest, 0, 'attach', plan)).commit(latest).name).toBe('Elsewhere')
})

it('requires compatible installed custom data even when the copy includes the custom pack', async () => {
  const plan = await prepareCopy('named', ['mission'], fixture(true))
  expect(plan.customPack).toEqual(custom)
  const base = await destination('Atlas', ['Duna'], custom.id)
  const restored = decodeBackup(encodeBackup((await review(base, 0, 'attach', plan)).commit(base)))
  const embedded = restored.missions[0]!.snapshot!.plan
  expect((await checkSystem(restored.system, [embedded], () => [custom]))()).toBe(true)
  await expect(checkSystem(restored.system, [embedded], () => [])).rejects.toMatchObject({ code: 'missing-system' })
  const altered = structuredClone(custom)
  altered.maneuvers[0]!.deltaV++
  await expect(checkSystem(restored.system, [embedded], () => [altered])).rejects.toMatchObject({ code: 'incompatible-system' })
  await expect(review(await destination('Earth', ['Mars'], 'rss'), 0, 'attach', plan))
    .rejects.toMatchObject({ code: 'incompatible-system' })
})

it('accepts 8 independent copies but rejects the ninth, with measured UTF-8 payloads', async () => {
  for (const modded of [false, true]) {
    const state = fixture(modded)
    const plan = await prepareCopy('working', modded ? ['mission'] : planSections, state)
    let current = await destination('Odyssey Δ', Array(9).fill('Duna'), state.mission.packId)
    const empty = bytes(current)
    for (let i = 0; i < 8; i++) current = (await review(current, i, 'attach', plan)).commit(current)
    expect([byteLength(JSON.stringify(plan)), empty, bytes(current)])
      .toEqual(modded ? [162634, 3837, 1305829] : [3920, 3834, 36114])
    await expect(review(current, 8, 'attach', plan)).rejects.toThrow(/Too many mission snapshots/)
    const freed = (await review(current, 2, 'remove')).commit(current)
    expect((await review(freed, 8, 'attach', plan)).commit(freed).missions[8]!.snapshot).toBeDefined()
  }
})

// Size stress only. Add valid assumption text to the custom pack and recapture its fingerprints.
it('accepts a semantically valid 512 KiB plan and rejects one additional UTF-8 byte in the codec', async () => {
  const state = fixture(true)
  const ordinary = await prepareCopy('working', ['mission'], state)
  for (const extra of [0, 1]) {
    const pack = structuredClone(custom)
    let remaining = backupLimits.planBytes + extra - byteLength(JSON.stringify(ordinary))
    for (const edge of pack.maneuvers) {
      while (edge.assumptions.length < 30 && remaining >= 4) {
        const length = Math.min(1000, remaining - 3)
        edge.assumptions.push('a'.repeat(length))
        remaining -= length + 3
      }
    }
    pack.name += 'a'.repeat(remaining)
    const result = await capturePortablePlan(state, pack, ['mission'])
    if (result.status !== 'valid') throw new Error(JSON.stringify(result.issues))
    expect(byteLength(JSON.stringify(result.value))).toBe(backupLimits.planBytes + extra)
    const system = await captureSystem(pack.id, () => [pack])
    expect((await checkSystem(system, [result.value], () => [pack]))()).toBe(true)
    const base = await destination('Atlas', ['Duna'], custom.id)
    const owner = base.missions[0]!
    const staged = changeCampaign({ ...base, system }, { type: 'attach-snapshot', missionId: owner.id,
      missionRevision: owner.revision, plan: result.value })
    if (extra) expect(() => encodeBackup(staged)).toThrow(/byte limit/)
    else expect(decodeBackup(encodeBackup(staged))).toEqual(staged)
  }
})

function event(): CampaignEvent {
  return { id: crypto.randomUUID(), revision: crypto.randomUUID(), title: 'Δ', notes: '', status: 'planned',
    priority: 'normal', provenance: { kind: 'manual' }, intervention: false }
}

it('bounds missions, per-mission events, total events and the complete compact campaign independently', async () => {
  const all = await destination('Odyssey', Array(100).fill('Duna'))
  expect(() => changeCampaign(all, { type: 'add-mission', title: 'Ike' })).toThrow(/mission list/)
  all.missions[0]!.events = Array.from({ length: 500 }, event)
  expect(() => append(all, 0, [{ title: '501' }])).toThrow(/event list/)
  for (const mission of all.missions.slice(1, 4)) mission.events = Array.from({ length: 500 }, event)
  expect(() => append(all, 4, [{ title: '2001' }])).toThrow(/Too many campaign events/)
  let room = backupLimits.bytes - bytes(all)
  for (const item of all.missions.flatMap(m => m.events)) {
    const length = Math.min(4096, room)
    item.notes = 'x'.repeat(length)
    room -= length
  }
  expect(bytes(all)).toBe(backupLimits.bytes)
  expect(decodeBackup(encodeBackup(all))).toEqual(all)
  const valid = await prepareCopy('working', planSections)
  await expect(review(all, 4, 'attach', valid)).rejects.toThrow(/byte limit/)
  expect(bytes(all)).toBe(backupLimits.bytes)
  all.missions[3]!.events[499]!.notes += 'x'
  expect(() => encodeBackup(all)).toThrow(/byte limit/)
})
