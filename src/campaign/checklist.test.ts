import { expect, it, vi } from 'vitest'
import { stockPack } from '../data/stock'
import { capturePortablePlan } from '../planning/snapshots'
import { defaultMission } from '../planning/state'
import type { PlanetPack } from '../types/planner'
import { backupLimits, decodeBackup, encodeBackup } from './backup'
import {
  prepareChecklist, stageChecklist, stageCurrentChecklist,
  type ChecklistChoice, type ChecklistOrder, type ChecklistReview,
} from './checklist'
import { campaignIds, createCampaign, type Campaign, type CampaignEvent } from './model'
import type { LoadedCampaign } from './repository'
import { captureSystem } from './system'

const add = { kind: 'add' } as const
const skip = { kind: 'skip' } as const
const use = (eventId: string, title = false, source = false): ChecklistChoice => ({ kind: 'use', eventId, title, source })
const identity = () => ({ id: crypto.randomUUID(), revision: crypto.randomUUID() })
const bytes = (campaign: Campaign) => new TextEncoder().encode(encodeBackup(campaign)).byteLength
const invalid = expect.objectContaining({ code: 'invalid' })

function manual(): CampaignEvent {
  return {
    ...identity(), title: 'Mun insertion · Δ', intervention: false, status: 'completed', priority: 'high',
    notes: 'Keep 🛰️ and check the fuel margin.', provenance: { kind: 'manual' },
  }
}

async function fixture(count = 0, custom?: PlanetPack, emptyRoute = false): Promise<LoadedCampaign> {
  const pack = custom ?? stockPack
  const mission = defaultMission(pack, !custom)
  mission.startId = 'stock:kerbin:orbit'
  mission.endId = emptyRoute ? mission.startId : 'stock:duna:orbit'
  mission.waypointIds = emptyRoute ? [] : ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit']
  const result = await capturePortablePlan({ mission }, custom)
  if (result.status !== 'valid') throw Error(JSON.stringify(result.issues))
  const campaign = createCampaign('Duna', await captureSystem(pack.id, () => custom ? [custom] : []))
  campaign.missions.push({
    ...identity(), title: 'Odyssey', events: Array.from({ length: count }, manual),
    snapshot: { ...identity(), plan: result.value },
  }, { ...identity(), title: 'Odyssey', events: [] })
  return { token: crypto.randomUUID(), campaign }
}

function review(base: LoadedCampaign) {
  return prepareChecklist(base, base.campaign.missions[0]!.id)
}

function choose(review: ChecklistReview, ...rows: ChecklistChoice[]) {
  return review.route.tasks.map((_, i) => rows[i] ?? skip)
}

async function publish(review: ChecklistReview, choices: ChecklistChoice[], order: ChecklistOrder = 'keep') {
  const campaign = await stageCurrentChecklist(review, review.base, choices, order)
  if (!campaign) throw Error('Expected a change')
  const result = stageChecklist(review, choices, order)
  expect(campaign.missions[0]!.events).toEqual(result.events)
  expect(bytes(campaign)).toBe(result.bytes)
  expect(decodeBackup(encodeBackup(campaign))).toEqual(campaign)
  return campaign
}

it('allocates stable IDs once, keeps the Duna steps ordered and publishes only ordinary undated events', async () => {
  const base = await fixture()
  const original = structuredClone(base)
  const pending = review(base)
  base.campaign.missions[0]!.events.push(manual())
  const session = await pending
  expect(session.base).toEqual(original)
  const all = session.route.tasks.map(() => add)
  const complete = stageChecklist(session, all)
  const some = stageChecklist(session, choose(session, add, skip, add))
  expect(some.events).toEqual([complete.events[0], complete.events[2]])
  expect(some.eventIds[1]).toBeNull()
  expect(some).toMatchObject({ added: 2, changed: 2, moved: 0, updated: 0, total: 2 })
  expect(stageChecklist(session, all)).toEqual(complete)
  expect(complete.events).toHaveLength(10)
  expect(new Set(complete.eventIds).size).toBe(10)
  for (const [i, event] of complete.events.entries()) {
    const task = session.route.tasks[i]!
    expect(event).toEqual({
      id: complete.eventIds[i], revision: expect.any(String), status: 'planned', priority: 'normal',
      intervention: task.intervention, notes: '', title: task.title, provenance: { kind: 'source', text: task.source },
    })
  }
  const campaign = await publish(session, all)
  const owner = campaign.missions[0]!
  expect(owner.snapshot).toEqual(original.campaign.missions[0]!.snapshot)
  expect(owner.revision).not.toBe(original.campaign.missions[0]!.revision)
  expect(campaign.revision).not.toBe(original.campaign.revision)
  expect(campaign.missions[1]).toEqual(original.campaign.missions[1])
  expect(campaign.system).toEqual(original.campaign.system)
  expect(session.base).toEqual(original)

  const reopened = await review({ campaign, token: crypto.randomUUID() })
  const reuse = owner.events.map(event => use(event.id, true, true))
  for (const selection of [reuse, choose(reopened)]) {
    expect(stageChecklist(reopened, selection)).toMatchObject({ changed: 0, bytes: bytes(campaign) })
    expect(await stageCurrentChecklist(reopened, reopened.base, selection, 'route')).toBeUndefined()
  }
})

it('only changes explicitly approved generated fields on paired events, even with conflicting player edits', async () => {
  const base = await fixture(5)
  const rows = base.campaign.missions[0]!.events
  Object.assign(rows[0]!, { utS: 0, durationS: 0 })
  Object.assign(rows[1]!, { status: 'cancelled', utS: 86400.125, durationS: 60 })
  Object.assign(rows[2]!, { utS: 315.5 })
  rows[3]!.provenance = { kind: 'source', text: 'Old source · 🛰️' }
  const session = await review(base)
  const { tasks } = session.route
  const choices = choose(session, use(rows[0]!.id), use(rows[1]!.id, true),
    use(rows[2]!.id, false, true), use(rows[3]!.id, true, true))
  const stage = stageChecklist(session, choices)
  expect(stage.updatedIds).toEqual(rows.slice(1, 4).map(row => row.id))
  expect(stage).toMatchObject({ updated: 3, changed: 3, moved: 0, added: 0 })
  const campaign = await publish(session, choices)
  const after = campaign.missions[0]!.events
  for (const [i, old] of rows.entries()) {
    if (i === 0 || i === 4) expect(after[i]).toEqual(old)
    else expect(after[i]).toEqual({
      ...old, revision: expect.not.stringMatching(old.revision),
      ...(i !== 2 && { title: tasks[i]!.title }),
      ...(i !== 1 && { provenance: { kind: 'source', text: tasks[i]!.source } }),
    })
  }
  expect(base).toEqual(session.base)
  const again = await review({ campaign, token: crypto.randomUUID() })
  expect(stageChecklist(again, choices).changed).toBe(0)
})

it('inserts before, between and after matching anchors, preserving interleaved manual events and skipped positions', async () => {
  const session = await review(await fixture(5))
  const old = session.mission.events
  const choices = choose(session, add, use(old[1]!.id), skip, add, add, use(old[3]!.id), add)
  const { events, addedIds } = stageChecklist(session, choices)
  expect(events.map(e => e.id)).toEqual([
    old[0]!.id, addedIds[0], old[1]!.id, old[2]!.id, addedIds[1], addedIds[2], old[3]!.id, addedIds[3], old[4]!.id,
  ])
  const noAnchors = stageChecklist(session, choose(session, add, skip, add))
  expect(noAnchors.events.slice(0, old.length)).toEqual(old)
  expect(noAnchors.events.slice(-2).map(row => row.id)).toEqual(noAnchors.addedIds)
  const campaign = await publish(session, choices)
  const after = await review({ campaign, token: crypto.randomUUID() })
  const matches = stageChecklist(session, choices).eventIds.map(id => id ? use(id) : skip)
  expect(stageChecklist(after, matches).changed).toBe(0)
})

it('previews equal-UT tie changes, counts an edited and moved row once, and never rotates revisions on a move alone', async () => {
  const base = await fixture(3)
  const old = base.campaign.missions[0]!.events
  for (const e of old) e.utS = 0
  const session = await review(base)
  const choices = choose(session, use(old[2]!.id, true), add, use(old[0]!.id))
  const keep = stageChecklist(session, choices)
  expect(keep).toMatchObject({ moved: 0, inverted: true, tieChanged: false })
  expect(keep.events.map(e => e.id)).toEqual([...old.map(e => e.id), keep.addedIds[0]])
  const ordered = stageChecklist(session, choices, 'route')
  expect(ordered).toMatchObject({ moved: 2, updated: 1, added: 1, changed: 3, inverted: true, tieChanged: true })
  expect(ordered.movedIds).toEqual([old[2]!.id, old[0]!.id])
  const campaign = await publish(session, choices, 'route')
  const events = campaign.missions[0]!.events
  expect(events[1]).toEqual(old[1])
  expect(events[2]!.id).toBe(keep.addedIds[0])
  expect(events[3]).toEqual(old[0])
  const again = await review({ campaign, token: crypto.randomUUID() })
  const matches = ordered.eventIds.map(id => id ? use(id) : skip)
  expect(stageChecklist(again, matches, 'route')).toMatchObject({ inverted: false, changed: 0 })
})

it('preserves the full event set and manual interleaving across every permutation of four explicit anchors', async () => {
  const session = await review(await fixture(9))
  const old = session.mission.events.map(row => row.id)
  const anchors = old.filter((_, i) => i % 2)
  function permutations(ids: string[]): string[][] {
    return ids.length ? ids.flatMap(id => permutations(ids.filter(other => other !== id)).map(rest => [id, ...rest])) : [[]]
  }
  for (const ids of permutations(anchors)) {
    const choices = choose(session, ...ids.flatMap(id => [add, use(id)]), add)
    for (const order of ['keep', 'route'] as const) {
      const result = stageChecklist(session, choices, order)
      const all = result.events.map(e => e.id)
      expect(new Set(all).size).toBe(old.length + 5)
      const retained = all.filter(id => old.includes(id))
      if (order === 'keep') expect(retained).toEqual(old)
      else {
        expect(retained.filter((_, i) => i % 2 === 0)).toEqual(old.filter((_, i) => i % 2 === 0))
        expect(retained.filter((_, i) => i % 2)).toEqual(ids)
        expect(all.filter(id => result.eventIds.includes(id))).toEqual(result.eventIds.filter(Boolean))
      }
    }
  }
})

it('rejects foreign, duplicate, malformed and stale final operations, invalid order and fabricated reviews', async () => {
  const base = await fixture(1)
  const foreign = manual()
  base.campaign.missions[1]!.events.push(foreign)
  const session = await review(base)
  const reuse = use(session.mission.events[0]!.id)
  const choices = choose(session, reuse, add)
  const stage = stageChecklist(session, choices)
  for (const bad of [reuse, use(foreign.id), use(stage.addedIds[0]!), null, {}, { kind: 'delete' },
    { kind: 'add', id: crypto.randomUUID() }, { kind: 'skip', order: [] }, { ...reuse, source: 1 },
    { ...reuse, utS: NaN }, { ...reuse, durationS: Infinity }, { ...reuse, notes: 'clobber' }]) {
    const invalidLast = choices.with(-1, bad as ChecklistChoice)
    expect(() => stageChecklist(session, invalidLast)).toThrow(invalid)
    await expect(stageCurrentChecklist(session, base, invalidLast, 'keep')).rejects.toThrow(invalid)
  }
  for (const order of ['append', 'Route', [], { ids: [foreign.id] }]) {
    await expect(stageCurrentChecklist(session, base, choices, order as ChecklistOrder)).rejects.toThrow(invalid)
  }
  expect(() => stageChecklist(session, choices.slice(1))).toThrow(invalid)
  expect(() => stageChecklist(session, Array(choices.length))).toThrow(invalid)
  expect(() => stageChecklist(structuredClone(session), choices)).toThrow(invalid)
  expect(stageChecklist(session, choices)).toEqual(stage)
  expect(base).toEqual(session.base)
})

it('refuses any token, campaign, mission, attachment or event drift, even an identical restore or a changed last note', async () => {
  const session = await review(await fixture(2))
  const choices = choose(session, use(session.mission.events[1]!.id), add)
  const changes: ((loaded: LoadedCampaign) => void)[] = [
    data => { data.token = crypto.randomUUID() },
    data => { data.campaign.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.snapshot!.id = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.snapshot!.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.events[1]!.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.events[1]!.notes += ' later' },
    data => { data.campaign.missions.reverse() },
  ]
  for (const change of changes) {
    const current = structuredClone(session.base)
    change(current)
    await expect(stageCurrentChecklist(session, current, choices, 'keep')).rejects.toMatchObject({ code: 'conflict' })
  }
})

it('rejects duplicate stored identities and collisions with generated IDs before staging', async () => {
  const base = await fixture(1)
  const row = base.campaign.missions[0]!.events[0]!
  const collision = vi.spyOn(crypto, 'randomUUID').mockReturnValue(row.id as ReturnType<typeof crypto.randomUUID>)
  try { await expect(review(base)).rejects.toThrow(/distinct events/) }
  finally { collision.mockRestore() }
  base.campaign.missions[1]!.events.push({ ...row })
  await expect(review(base)).rejects.toThrow(/Duplicate/)
})

it('cannot clear an existing mission with a zero-task or missing route', async () => {
  const base = await fixture(3, undefined, true)
  const session = await review(base)
  expect(stageChecklist(session, [])).toMatchObject({ issue: expect.stringMatching(/no actionable/), events: session.mission.events })
  await expect(stageCurrentChecklist(session, base, [], 'keep')).rejects.toThrow(invalid)
  delete base.campaign.missions[0]!.snapshot
  await expect(review(base)).rejects.toThrow(/Attach a Mission/)
})

it('counts only additions across 499, 500 and 501 events and at 1,999, 2,000 and 2,001 campaign events', async () => {
  for (const other of [0, 1500, 1501]) {
    const base = await fixture(other === 1501 ? 498 : 499)
    const { campaign } = base
    for (let count = other; count > 0; count -= 500) {
      campaign.missions.push({ ...identity(), title: 'Odyssey', events: Array.from({ length: Math.min(500, count) }, manual) })
    }
    const session = await review(base)
    const reuse = use(session.mission.events[0]!.id, true)
    const one = choose(session, add, reuse)
    const stage = stageChecklist(session, one)
    expect(stage.issue).toBeUndefined()
    expect(stage.events).toHaveLength(other === 1501 ? 499 : 500)
    expect(stage.total).toBe(other ? 2000 : 500)
    const next = await publish(session, one)
    expect(new Set(campaignIds(next)).size).toBe(campaignIds(next).length)
    const full = await review({ campaign: next, token: crypto.randomUUID() })
    const edit = choose(full, use(session.mission.events[0]!.id, false, true))
    expect(stageChecklist(full, edit)).toMatchObject({ added: 0, updated: 1, total: stage.total })
    await expect(publish(full, edit)).resolves.toBeDefined()
    const two = choose(session, add, reuse, add)
    const over = stageChecklist(session, two)
    expect(over.total).toBe(stage.total + 1)
    expect(over.issue).toMatch(other === 1501 ? /2,000/ : /500/)
    await expect(stageCurrentChecklist(session, base, two, 'keep')).rejects.toThrow(invalid)
    expect(base).toEqual(session.base)
  }
})

it('refuses an aggregate that fits in bytes but would exceed the v1 JSON value limit', async () => {
  const pack = { ...structuredClone(stockPack), id: 'my-duna', name: 'Duna Atlas' }
  while (pack.maneuvers.length < 340) pack.maneuvers.push({
    ...pack.maneuvers[0]!, id: 'alternative-' + pack.maneuvers.length,
  })
  for (const edge of pack.maneuvers) edge.assumptions = Array(30).fill('x')
  const base = await fixture(0, pack)
  const owner = base.campaign.missions[0]!
  for (let i = 0; i < 6; i++) base.campaign.missions.push({
    ...identity(), title: 'Moon', events: [], snapshot: { ...identity(), plan: owner.snapshot!.plan },
  })
  function nodes(text: string) {
    let total = 0
    JSON.parse(text, (_, value) => { total++; return value })
    return total
  }
  const room = backupLimits.nodes - nodes(encodeBackup(base.campaign))
  const padding = Math.floor(room / nodes(JSON.stringify(manual())))
  for (let i = 0; i < padding; i++) base.campaign.missions[i % 8]!.events.push(manual())
  const original = encodeBackup(base.campaign)
  const session = await prepareChecklist(base, owner.id, () => [pack])
  const stage = stageChecklist(session, choose(session, add))
  expect(stage.total).toBeLessThan(2000)
  expect(stage.bytes).toBeLessThan(backupLimits.bytes)
  expect(stage.issue).toMatch(/content limits/)
  expect(encodeBackup(base.campaign)).toBe(original)
})

it('preflights the compact UTF-8 envelope exactly at 2 MiB and one byte over with an embedded custom pack', async () => {
  const pack = { ...structuredClone(stockPack), id: 'my-duna', name: 'Δούνα 🛰️' }
  for (const edge of pack.maneuvers) edge.assumptions.push('a'.repeat(1000))
  const base = await fixture(499, pack)
  const owner = base.campaign.missions[0]!
  const installed = () => [pack]
  const initial = await prepareChecklist(base, owner.id, installed)
  const choices = choose(initial, add)
  expect(initial.mission.snapshot!.plan.customPack).toBeDefined()
  let remaining = backupLimits.bytes - stageChecklist(initial, choices).bytes
  for (const row of owner.events) {
    const n = Math.min(4096 - row.notes.length, remaining)
    row.notes += 'x'.repeat(n)
    remaining -= n
  }
  expect(remaining).toBe(0)
  const exact = await prepareChecklist(base, owner.id, installed)
  expect(stageChecklist(exact, choices)).toMatchObject({ bytes: backupLimits.bytes, changed: 1 })
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ version: 1, packs: [pack] }) })
  try {
    expect(bytes(await publish(exact, choices))).toBe(backupLimits.bytes)
    owner.events.at(-1)!.notes += 'x'
    const over = await prepareChecklist(base, owner.id, installed)
    const original = encodeBackup(base.campaign)
    expect(stageChecklist(over, choices)).toMatchObject({ bytes: backupLimits.bytes + 1, issue: expect.stringMatching(/2 MiB/) })
    await expect(stageCurrentChecklist(over, base, choices, 'keep')).rejects.toThrow(/2 MiB/)
    expect(encodeBackup(base.campaign)).toBe(original)
    pack.maneuvers[0]!.deltaV++
    await expect(stageCurrentChecklist(exact, exact.base, choices, 'keep')).rejects.toThrow(/system/)
  } finally { vi.unstubAllGlobals() }
})
