import { expect, it, vi } from 'vitest'
import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { stockPack } from '../data/stock'
import { capturePortablePlan } from '../planning/snapshots'
import { defaultMission, defaultRadio, defaultRelay } from '../planning/state'
import { countWarnings } from '../releases/warnings'
import { readClock, rememberClock } from '../timeline/campaignClock'
import { addSeconds, bounds } from '../timeline/clock'
import * as schedule from '../timeline/schedule'
import type { PlanetPack } from '../types/planner'
import { backupLimits, decodeBackup, encodeBackup } from './backup'
import * as database from './database'
import { campaignIds, createCampaign, type Campaign, type CampaignEvent } from './model'
import {
  prepareReleases, stageCurrentReleases, stageReleases,
  type ReleaseChoices, type ReleaseReview, type ReleaseStage,
} from './releases'
import { campaigns, type LoadedCampaign } from './repository'
import { captureSystem } from './system'

const firstUT = 9_201_000.5
const carrier = 4923.046383054265
const all = { indices: [1, 2, 3], prep: 0 }
const dated = { ...all, firstUT }
const identity = () => ({ id: crypto.randomUUID(), revision: crypto.randomUUID() })
const invalid = expect.objectContaining({ code: 'invalid' })
const bytes = (campaign: Campaign) => new TextEncoder().encode(encodeBackup(campaign)).byteLength

function manual(): CampaignEvent {
  return {
    ...identity(), title: 'Antenna check', intervention: true, priority: 'high', status: 'active', notes: 'Keep 🛰️',
    provenance: { kind: 'manual' }, utS: firstUT - 120, durationS: 30,
  }
}

async function fixture(events = 0, custom?: PlanetPack): Promise<LoadedCampaign> {
  const pack = custom ?? stockPack
  const mission = defaultMission(pack, !custom)
  const radio = defaultRadio(pack.id)
  const duna = pack.bodies.find(b => b.id === 'stock:duna')!
  const preset = createPlanetaryReferenceResolver(stockPack).relayPreset(duna.id)!
  const relay = defaultRelay(duna, preset, radio)
  if (custom) relay.profiles.get(duna.id)!.adoptedPreset = preset
  const captured = await capturePortablePlan({ mission, radio, relay }, custom, ['relay'])
  if (captured.status !== 'valid') throw Error(JSON.stringify(captured.issues))
  const campaign = createCampaign('Red Horizon', await captureSystem(pack.id, () => custom ? [custom] : []))
  campaign.missions.push({
    ...identity(), title: 'Duna Δ', events: Array.from({ length: events }, manual),
    snapshot: { ...identity(), plan: captured.value },
  }, { ...identity(), title: 'Duna Δ', events: [] })
  return { campaign, token: crypto.randomUUID() }
}

function review(base: LoadedCampaign) {
  return prepareReleases(base, base.campaign.missions[0]!.id)
}

async function publish(session: ReleaseReview, stage: ReleaseStage, acknowledge = false) {
  const campaign = await stageCurrentReleases(session, session.base, stage, acknowledge)
  const owner = campaign.missions[0]!
  const added = stage.rows.filter(r => r.selected).map(r => r.event)
  expect(owner.events).toEqual([...session.mission.events, ...added])
  expect(owner.snapshot).toEqual(session.mission.snapshot)
  expect(owner.revision).not.toBe(session.mission.revision)
  expect(campaign.revision).not.toBe(session.base.campaign.revision)
  expect(campaign.missions.slice(1)).toEqual(session.base.campaign.missions.slice(1))
  expect(bytes(campaign)).toBe(stage.bytes)
  expect(decodeBackup(encodeBackup(campaign))).toEqual(campaign)
  return campaign
}

it('detaches once and appends every nonempty selection in original order with stable IDs and exact instants', async () => {
  const base = await fixture(3)
  const prior = base.campaign.missions[0]!.events
  Object.assign(prior[0]!, { title: 'Manual', utS: firstUT, durationS: 0 })
  Object.assign(prior[1]!, { title: 'Route', status: 'completed', provenance: { kind: 'source', text: 'Leg 1' } })
  Object.assign(prior[2]!, { title: 'Equal start', utS: firstUT })
  const before = structuredClone(base)
  const pending = review(base)
  prior.pop()
  const session = await pending
  expect(session.base).toEqual(before)
  expect(session.mission.snapshot!.plan.sections).toEqual(['relay'])
  const complete = stageReleases(session, dated)
  expect(complete.rows.map(row => row.utS)).toEqual([firstUT, 9205923.546383055, 9210846.592766108])
  expect(complete.rows.map(row => row.offsetS)).toEqual([0, carrier, 2 * carrier])
  expect(complete.rows[0]!.partners.map(p => p.other.title)).toEqual(['Manual', 'Equal start'])
  for (let mask = 1; mask < 8; mask++) {
    const indices = [3, 2, 1].filter(index => mask & (1 << (index - 1)))
    const stage = stageReleases(session, { ...dated, indices })
    const expected = complete.rows.filter(r => indices.includes(r.index))
    expect(stage.addedIds).toEqual(expected.map(row => row.event.id))
    indices.length = 0
    const saved = await publish(session, stage)
    const events = saved.missions[0]!.events.slice(3)
    expect(events).toEqual(expected.map(row => row.event))
    for (const [i, event] of events.entries()) {
      const row = expected[i]!
      expect(event).toEqual({
        id: row.event.id, revision: row.event.revision, title: 'Duna · Release ' + row.index + ' of 3',
        utS: addSeconds(firstUT, (row.index - 1) * carrier), durationS: 0,
        intervention: true, priority: 'normal', status: 'planned', notes: '',
        provenance: { kind: 'source', text: expect.stringContaining('lower carrier') },
      })
      const text = event.provenance.kind === 'source' && event.provenance.text
      for (const value of ['426667 m', carrier + ' s', 'Offset ' + row.offsetS + ' s', 'UT ' + firstUT + ' s']) {
        expect(text).toContain(value)
      }
    }
  }
  expect(session.base).toEqual(before)
})

it('has no undated placeholder, no fake contacts and no write for an empty selection', async () => {
  const session = await review(await fixture())
  const empty = stageReleases(session, { ...dated, indices: [] })
  expect(empty).toMatchObject({ addedIds: [], count: 0, total: 0, bytes: bytes(session.base.campaign) })
  await expect(publish(session, empty)).rejects.toThrow(invalid)
  const stage = stageReleases(session, { ...all, indices: [3, 2] })
  expect(stage.rows.every(row => !row.partners.length)).toBe(true)
  const saved = await publish(session, stage)
  const events = saved.missions[0]!.events
  expect(events.map(e => e.title)).toEqual(['Duna · Release 2 of 3', 'Duna · Release 3 of 3'])
  for (const event of events) {
    expect(event).not.toHaveProperty('utS')
    expect(event.durationS).toBe(0)
  }
  const zero = stageReleases(session, { ...all, firstUT: 0 })
  expect((await publish(session, zero)).missions[0]!.events[0]!.utS).toBe(0)
})

it('counts release warnings by distinct event pairs, including two releases meeting the same intervention', async () => {
  const base = await fixture()
  const chain = stageReleases(await review(base), { ...dated, prep: 5000 })
  expect(chain.rows.map(row => row.partners.length)).toEqual([1, 2, 1])
  expect(countWarnings(chain.rows)).toBe(2)

  const check = manual()
  base.campaign.missions[1]!.events.push(check)
  const session = await review(base)
  // Place the antenna check between two non-overlapping releases.
  const shared = stageReleases(session, { indices: [1, 3], firstUT: check.utS! - carrier, prep: 5000 })
  expect(shared.rows.flatMap(row => row.partners.map(p => p.other.id))).toEqual([check.id, check.id])
  expect(countWarnings(shared.rows)).toBe(2)
  // Releases 1 and 2 overlap each other and the same check (direct and preparation).
  const mixed = stageReleases(session, { indices: [1, 2], firstUT: check.utS, prep: 5000 })
  expect(countWarnings(mixed.rows)).toBe(3)
})

it('analyzes all sessions against the same events and open endpoints as Timeline, including other releases', async () => {
  const base = await fixture()
  const other = base.campaign.missions[1]!
  other.events.push(manual(), { ...manual(), status: 'completed', utS: firstUT },
    { ...manual(), intervention: false, utS: firstUT }, { ...manual(), status: 'cancelled', utS: firstUT })
  const session = await review(base)
  const overlaps = stageReleases(session, { ...dated, prep: 300 })
  const earlier = stageReleases(session, { ...dated, firstUT: firstUT - 120 })
  const touching = stageReleases(session, { ...dated, prep: 90 })
  expect(overlaps.rows[0]!.partners).toMatchObject([{ other: { missionId: other.id }, contact: { kind: 'prep' } }])
  expect(earlier.rows[0]!.partners).toMatchObject([{ contact: { kind: 'direct' } }])
  expect(touching.rows[0]!.partners).toEqual([])
  const later = stageReleases(session, { ...dated, prep: 300, indices: [2, 3] })
  expect(later.rows.map(row => row.utS)).toEqual(overlaps.rows.map(row => row.utS))
  expect(later.rows.flatMap(row => row.partners)).toEqual([])
  const long = stageReleases(session, { ...dated, prep: 5000 })
  const items = [...long.rows.map(row => ({ ...row.event, missionId: session.mission.id })),
    ...other.events.map(event => ({ ...event, missionId: other.id }))]
  const expected = schedule.analyze(items, 5000)
  for (const row of long.rows) expect(row.partners).toEqual(expected.partners(row.event.id))
  expect(long.rows[2]!.partners).toMatchObject([{ other: { id: long.addedIds[1] }, contact: { kind: 'prep' } }])
  delete other.events[0]!.durationS
  const uncertain = stageReleases(await review(base), dated)
  expect(uncertain.rows[0]!.partners).toMatchObject([{ contact: { kind: 'uncertain' } }])
  expect(countWarnings(uncertain.rows)).toBe(3)
  rememberClock(session.base, { prep: 300, reference: 600 })
  await publish(session, overlaps)
  expect(readClock(session.base)).toEqual({ prep: 300, reference: 600 })
  await expect(publish(session, touching)).rejects.toThrow(/preparation changed/)
})

it('validates every date but checks preparation only for applicable interventions, without moving the anchor', async () => {
  const session = await review(await fixture())
  const { last } = bounds('kerbin')
  expect(() => stageReleases(session, { ...all, firstUT: last - carrier, indices: [1] })).toThrow()
  const options = { ...all, firstUT: 0, prep: 0.001 }
  const invalidPrep = stageReleases(session, options)
  expect(invalidPrep.issue).toMatch(/Preparation/)
  await expect(publish(session, invalidPrep)).rejects.toThrow(invalid)
  rememberClock(session.base, { prep: options.prep })
  const valid = stageReleases(session, { ...options, indices: [2] })
  const saved = await publish(session, valid)
  expect(saved.missions[0]!.events[0]!.utS).toBe(carrier)
})

it('requires explicit consent for selected possible repeats, even after manual edits, restore or changed settings', async () => {
  const session = await review(await fixture())
  const prior = await publish(session, stageReleases(session, { ...all, indices: [2, 3] }))
  const restored = { token: crypto.randomUUID(), campaign: decodeBackup(encodeBackup(prior)) }
  const exact = await review(restored)
  expect(stageReleases(exact, all).rows.map(r => r.prior.length)).toEqual([0, 1, 1])
  const changed = restored.campaign.missions[0]!
  Object.assign(changed.events[0]!, { title: 'Adjusted manually', status: 'completed', utS: 17 })
  changed.events[1]!.provenance = { kind: 'manual' }
  const revised = await review(restored)
  const skipped = stageReleases(revised, { ...dated, indices: [1] })
  expect(skipped.repeat).toBe(false)
  await publish(revised, skipped)
  const again = stageReleases(revised, dated)
  expect(again.repeat).toBe(true)
  expect(again.rows[1]!.prior).toEqual([changed.events[0]])
  expect(again.rows[2]!.prior).toEqual([changed.events[1]])
  await expect(publish(revised, again)).rejects.toThrow(/duplicates/)
  await expect(stageCurrentReleases(revised, restored, again, 1 as unknown as boolean)).rejects.toThrow(invalid)
  await publish(revised, again, true)
  Object.assign(changed.snapshot!.plan.inputs.relay!, { satelliteCount: 2, deploymentMode: 'higher' })
  const shorter = await review(restored)
  const newBatch = stageReleases(shorter, { ...all, indices: [1, 2] })
  expect(newBatch.otherPrior).toEqual([changed.events[1]])
  expect(newBatch.rows[1]!.prior).toEqual([changed.events[0]])
  await expect(publish(shorter, newBatch)).rejects.toThrow(/duplicates/)
  await publish(shorter, newBatch, true)
  // No durable pairing survives editing both hints.
  for (const event of changed.events) Object.assign(event, { title: 'Manual burn', provenance: { kind: 'manual' } })
  expect(stageReleases(await review(restored), { ...all, indices: [1, 2] }).repeat).toBe(false)
})

it('rejects forged review, deployment, anchor, indices, event payloads and a foreign preview', async () => {
  const base = await fixture(1)
  await expect(prepareReleases(base, crypto.randomUUID())).rejects.toThrow(invalid)
  const session = await review(base)
  const stage = stageReleases(session, dated)
  for (const bad of [0, -1, 2.5, 2, 4, NaN, Infinity, '3', {}, null, undefined]) {
    expect(() => stageReleases(session, { ...dated, indices: [1, 2, bad as number] })).toThrow(invalid)
  }
  for (const bad of [{ event: manual() }, { interval: 42 }, { indices: Array(2) }, { indices: '123' }, { prep: -1 },
    { prep: NaN }, { prep: Infinity }, { firstUT: NaN }, { firstUT: Infinity }, { firstUT: null }]) {
    expect(() => stageReleases(session, { ...dated, ...bad } as ReleaseChoices)).toThrow(invalid)
  }
  expect(() => stageReleases(structuredClone(session), dated)).toThrow(invalid)
  expect(() => { session.deployment.input.satelliteCount = 4 }).toThrow()
  expect(() => { stage.rows[0]!.event.utS = 0 }).toThrow()
  for (const forged of [structuredClone(stage), { ...stage }, stageReleases(await review(base), dated)]) {
    await expect(stageCurrentReleases(session, base, forged, true)).rejects.toThrow(invalid)
  }
  expect(stageReleases(session, dated)).toEqual(stage)
  expect(base).toEqual(session.base)
})

it('refuses a change of token, order, owner, association, plan, radio or any event, including outside the mission', async () => {
  const base = await fixture(1)
  base.campaign.missions[1]!.events.push(manual())
  const session = await review(base)
  const stage = stageReleases(session, dated)
  const changes: ((data: LoadedCampaign) => void)[] = [
    data => { data.token = crypto.randomUUID() },
    data => { data.campaign.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.snapshot!.id = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.snapshot!.revision = crypto.randomUUID() },
    data => { data.campaign.missions[0]!.snapshot!.plan.inputs.relay!.phase++ },
    data => { data.campaign.missions[0]!.snapshot!.plan.inputs.radio!.dsnModifier = '2' },
    data => { data.campaign.missions[0]!.events[0]!.revision = crypto.randomUUID() },
    data => { data.campaign.missions[1]!.events[0]!.notes += ' later' },
    data => { data.campaign.missions.reverse() },
    data => { data.campaign.missions.shift() },
  ]
  for (const change of changes) {
    const current = structuredClone(base)
    change(current)
    await expect(stageCurrentReleases(session, current, stage, true)).rejects.toMatchObject({ code: 'conflict' })
  }
  expect(session.base).toEqual(base)
})

it('fails the whole proposal for a collision or invalid revision in the final generated event', async () => {
  const base = await fixture(1)
  const original = encodeBackup(base.campaign)
  const existing = base.campaign.missions[0]!.events[0]!.id
  const collision = vi.spyOn(crypto, 'randomUUID').mockReturnValue(existing as ReturnType<typeof crypto.randomUUID>)
  try { await expect(review(base)).rejects.toThrow(/distinct events/) }
  finally { collision.mockRestore() }
  // Controlled allocator fault. Two parent revisions followed by three pairs.
  const real = crypto.randomUUID.bind(crypto)
  let calls = 0
  const damaged = vi.spyOn(crypto, 'randomUUID').mockImplementation(() => ++calls === 8
    ? 'bad-last-revision' as ReturnType<typeof crypto.randomUUID> : real())
  let session
  try { session = await review(base) }
  finally { damaged.mockRestore() }
  const invalidBatch = stageReleases(session, dated)
  expect(invalidBatch.rows.at(-1)!.event.revision).toBe('bad-last-revision')
  expect(invalidBatch.issue).toMatch(/content limits/)
  await expect(publish(session, invalidBatch)).rejects.toThrow(invalid)
  expect(encodeBackup(base.campaign)).toBe(original)
})

it('preflights the selected subset at 500/501 mission and 2,000/2,001 campaign events without taking a prefix', async () => {
  for (const other of [0, 1501]) {
    const base = await fixture(other ? 497 : 498)
    for (let rest = other; rest > 0; rest -= 500) {
      base.campaign.missions.push({ ...identity(), title: 'Orbit', events: Array.from({ length: Math.min(500, rest) }, manual) })
    }
    const session = await review(base)
    const exact = stageReleases(session, { ...all, indices: [3, 1] })
    expect(exact).toMatchObject({ count: other ? 499 : 500, total: other ? 2000 : 500 })
    expect(exact.issue).toBeUndefined()
    const saved = await publish(session, exact)
    expect(new Set(campaignIds(saved)).size).toBe(campaignIds(saved).length)
    const over = stageReleases(session, all)
    expect(over.total).toBe(exact.total + 1)
    expect(over.issue).toMatch(other ? /2,000/ : /500/)
    await expect(publish(session, over)).rejects.toThrow(invalid)
    expect(base).toEqual(session.base)
  }
})

it('fits exact multibyte v1 capacity, rejects one more byte, and recovers by choosing fewer releases', async () => {
  const pack = { ...structuredClone(stockPack), id: 'my-duna', name: 'Δούνα 🛰️' }
  const duna = pack.bodies.find(b => b.id === 'stock:duna')!
  duna.name = '👩‍🚀'.repeat(16)
  const base = await fixture(497, pack)
  const owner = base.campaign.missions[0]!
  const installed = () => [pack]
  const initial = await prepareReleases(base, owner.id, installed)
  const before = stageReleases(initial, dated)
  expect(before.rows[2]!.event.title).toMatch(/👩‍🚀 · Release 3 of 3$/)
  let room = backupLimits.bytes - before.bytes
  for (const event of owner.events) {
    const n = Math.min(4096 - event.notes.length, room)
    event.notes += 'x'.repeat(n)
    room -= n
  }
  expect(room).toBe(0)
  const session = await prepareReleases(base, owner.id, installed)
  const exact = stageReleases(session, dated)
  expect(exact.bytes).toBe(backupLimits.bytes)
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ version: 1, packs: [pack] }) })
  try {
    expect(bytes(await publish(session, exact))).toBe(backupLimits.bytes)
    owner.events.at(-1)!.notes += 'x'
    const over = await prepareReleases(base, owner.id, installed)
    const original = encodeBackup(base.campaign)
    const full = stageReleases(over, dated)
    expect(full).toMatchObject({ bytes: backupLimits.bytes + 1, issue: expect.stringMatching(/2 MiB/) })
    await expect(publish(over, full)).rejects.toThrow(invalid)
    expect(encodeBackup(base.campaign)).toBe(original)
    await publish(over, stageReleases(over, { ...dated, indices: [2, 3] }))
    pack.maneuvers[0]!.deltaV++
    await expect(publish(session, exact)).rejects.toMatchObject({ code: 'incompatible-system' })
  } finally { vi.unstubAllGlobals() }
})

it('refuses a full backup tree even with room for more rows and bytes', async () => {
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
    let count = 0
    JSON.parse(text, (_, value) => { count++; return value })
    return count
  }
  const room = backupLimits.nodes - nodes(encodeBackup(base.campaign))
  const padding = Math.floor(room / nodes(JSON.stringify(manual())))
  for (let i = 0; i < padding; i++) base.campaign.missions[i % 8]!.events.push(manual())
  const original = encodeBackup(base.campaign)
  const session = await prepareReleases(base, owner.id, () => [pack])
  const stage = stageReleases(session, dated)
  expect(stage.total).toBeLessThan(2000)
  expect(stage.bytes).toBeLessThan(backupLimits.bytes)
  expect(stage.issue).toMatch(/content limits/)
  await expect(publish(session, stage)).rejects.toThrow(invalid)
  expect(encodeBackup(base.campaign)).toBe(original)
})

it('requires a new review if recomputed contacts differ at publication', async () => {
  const base = await fixture(1)
  base.campaign.missions[0]!.events[0]!.utS = firstUT
  const session = await review(base)
  const stage = stageReleases(session, dated)
  expect(stage.rows[0]!.partners).toHaveLength(1)
  const empty = schedule.analyze([], 0)
  const drift = vi.spyOn(schedule, 'analyze').mockReturnValueOnce(empty)
  try {
    await expect(publish(session, stage)).rejects.toMatchObject({ code: 'conflict' })
    expect(base).toEqual(session.base)
  } finally { drift.mockRestore() }
})

it('offers one complete CAS, retries only explicitly and notifies once after durable success', async () => {
  const session = await review(await fixture(1))
  const stage = stageReleases(session, dated)
  const { campaign, token } = session.base
  const prior = { campaign, token, json: encodeBackup(campaign) }
  const read = vi.spyOn(database, 'read').mockResolvedValue(prior)
  const commit = vi.spyOn(database, 'commit')
  const postMessage = vi.fn()
  vi.stubGlobal('BroadcastChannel', class { postMessage = postMessage; close() {} })
  try {
    const save = () => campaigns.addReleases(session, stage)
    const none = stageReleases(session, { ...all, indices: [] })
    for (const rejected of [structuredClone(stage), none]) {
      await expect(campaigns.addReleases(session, rejected)).resolves.toMatchObject({ status: 'error', code: 'invalid' })
    }
    read.mockResolvedValueOnce({ ...prior, token: crypto.randomUUID() })
    await expect(save()).resolves.toMatchObject({ status: 'error', code: 'conflict' })
    expect(commit).not.toHaveBeenCalled()

    commit.mockRejectedValueOnce(new DOMException('', 'QuotaExceededError'))
    await expect(save()).resolves.toMatchObject({ status: 'error', code: 'quota' })
    commit.mockRejectedValueOnce(new DOMException('', 'AbortError'))
    await expect(save()).resolves.toMatchObject({ status: 'error', code: 'aborted' })
    expect(postMessage).not.toHaveBeenCalled()
    const savedToken = crypto.randomUUID()
    commit.mockImplementationOnce(async () => {
      expect(postMessage).not.toHaveBeenCalled()
      return savedToken
    })
    await expect(save()).resolves.toMatchObject({ status: 'ok', value: { token: savedToken } })
    expect(commit).toHaveBeenCalledTimes(3)
    expect(postMessage).toHaveBeenCalledExactlyOnceWith('changed')
    for (const [id, slot, next, current] of commit.mock.calls) {
      expect(id).toBe(campaign.id)
      expect(slot).toBe(prior)
      expect(current()).toBe(true)
      expect(next!.campaign.missions[0]!.events).toEqual([...session.mission.events, ...stage.rows.map(r => r.event)])
      expect(next!.json).toBe(encodeBackup(next!.campaign))
      expect(bytes(next!.campaign)).toBe(stage.bytes)
    }
  } finally {
    read.mockRestore()
    commit.mockRestore()
    vi.unstubAllGlobals()
  }
})
