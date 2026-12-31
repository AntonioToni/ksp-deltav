import { expect, it } from 'vitest'
import { stockKcalbelohPack } from '../data/kcalbeloh'
import { planetPacks } from '../data/planetPacks'
import { opmPack } from '../data/opm'
import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import frozen from '../planning/fixtures/v1.3.0.json'
import {
  capturePortablePlan, planSections, validatePlanningSnapshot, type PlanSection, type PortablePlanningPlan,
} from '../planning/snapshots'
import {
  defaultMission, defaultRadio, defaultRelay, defaultSignals, relayBodyInput, type PlanningState,
} from '../planning/state'
import type { PlanetPack } from '../types/planner'
import { buildGraph } from '../utils/buildGraph'
import { findMissionRoute } from '../utils/mission'
import { relayPlane } from '../utils/orbitalRelay'
import { calculateOrbitalSignal } from '../utils/orbitalSignals'
import { calculateRelayPlan } from '../utils/relay'
import { proposeAttachment, type AttachmentRequest } from './attachment'
import { backupLimits, decodeBackup, encodeBackup } from './backup'
import { changeCampaign, createCampaign, type Campaign } from './model'
import { captureSystem, checkSystem } from './system'

const bytes = (text: string) => new TextEncoder().encode(text).length
const custom = () => ({ ...structuredClone(stockPack), id: 'my-system', name: 'Système orbital' })

function inputs(pack = stockPack) {
  const builtIn = planetPacks.includes(pack)
  const mission = defaultMission(pack, builtIn)
  mission.startId = 'stock:kerbin:orbit'
  mission.waypointIds = ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit']
  mission.endId = pack === opmPack ? 'opm:sarnus:orbit' : 'stock:duna:orbit'
  const radio = defaultRadio(pack.id)
  const home = pack.bodies.find(body => body.id === 'stock:kerbin')!
  const relay = defaultRelay(home, createPlanetaryReferenceResolver(pack).relayPreset(home.id), radio)
  const catalog = getSignalOrbitalCatalog(pack)
  const signals = defaultSignals(catalog.bodies.filter(b => catalog.selectableBodyIds.includes(b.id)), home.id,
    pack === opmPack ? 'opm:sarnus' : 'stock:duna', 'date')
  signals.ut = '86222.123456789'
  signals.windowUT = '85600.1250'
  return { mission, radio, relay, signals }
}

async function start(pack = stockPack): Promise<AttachmentRequest> {
  const installed = () => planetPacks.includes(pack) ? [] : [pack]
  const empty = createCampaign('Odyssey Δ', await captureSystem(pack.id, installed))
  const one = changeCampaign(empty, { type: 'add-mission', title: 'Mission' })
  const missionId = one.missions[0]!.id
  const campaign = changeCampaign(one, { type: 'add-event', missionId, missionRevision: one.missions[0]!.revision,
    event: { title: 'Duna', utS: 0.125, notes: 'Duna · 保持 🚀', status: 'active', priority: 'high' } })
  return { pack, installed, campaign, missionId, source: inputs(pack), sections: planSections, mode: 'update' }
}

function attached(base: Campaign, plan: PortablePlanningPlan) {
  const { id, revision } = base.missions[0]!
  return changeCampaign(base, { type: 'attach-snapshot', missionId: id, missionRevision: revision, plan })
}

async function decode(plan: unknown) {
  const result = await validatePlanningSnapshot(plan)
  if (result.status !== 'valid') throw Error(JSON.stringify(result.issues))
  return result.value
}

const subsets = Array.from({ length: 8 }, (_, mask) => planSections.filter((_, i) => mask & (1 << i)))

it.each(subsets.map(sections => ({ sections })))('updates and replaces all seven selections against $sections', async ({ sections }) => {
  const base = await start()
  const campaign = sections.length ? attached(base.campaign, (await proposeAttachment({ ...base, sections })).plan) : base.campaign
  const source = inputs()
  source.mission.redundancy = 7
  source.relay.phase = 25
  source.signals.ut = '123.25'
  const before = structuredClone({ source, campaign })
  for (const mode of ['update', 'replace'] as const) {
    for (const incoming of subsets.slice(1)) {
      const result = await proposeAttachment({ ...base, campaign, source, sections: incoming, mode })
      const expected = planSections.filter(s => incoming.includes(s) || mode === 'update' && sections.includes(s))
      expect(result.plan.sections).toEqual(expected)
      expect(result.unchanged).toBe(false)
      expect(result.change.type).toBe(sections.length ? 'replace-snapshot' : 'attach-snapshot')
      const decoded = await decode(result.plan)
      for (const section of planSections) {
        const exists = sections.includes(section)
        const chosen = incoming.includes(section)
        expect(result.actions[section]).toBe(chosen ? exists ? 'Update' : 'Add'
          : !exists ? undefined : mode === 'update' ? 'Keep' : 'Remove')
        if (expected.includes(section)) expect(decoded[section]).toEqual(chosen ? source[section] : base.source[section])
        else expect(result.plan.inputs).not.toHaveProperty(section)
      }
      expect(result.plan.inputs.radio).toEqual(expected.some(s => s !== 'mission') ? source.radio : undefined)
      const next = changeCampaign(campaign, result.change)
      expect(next.missions[0]!.events).toEqual(campaign.missions[0]!.events)
      const previous = campaign.missions[0]!.snapshot
      if (previous) {
        expect(next.missions[0]!.snapshot!.id).toBe(previous.id)
        expect(next.missions[0]!.snapshot!.revision).not.toBe(previous.revision)
      }
      expect(bytes(encodeBackup(next))).toBe(result.bytes)
      expect(result.planBytes).toBe(bytes(JSON.stringify(result.plan)))
    }
  }
  expect({ source, campaign }).toEqual(before)
})

it('rejects empty or invalid selections, but never reads an omitted draft', async () => {
  const base = await start()
  for (const sections of [[], ['signals', 'signals'], ['relay']] as const) {
    await expect(proposeAttachment({ ...base, source: { mission: base.source.mission }, sections })).rejects.toThrow()
  }
  const broken = inputs()
  broken.signals.ut = 'not a date'
  await expect(proposeAttachment({ ...base, source: broken })).rejects.toThrow(/inputs/)
  Object.defineProperty(broken, 'signals', { get() { throw Error('Read omitted signals') } })
  Object.defineProperty(broken, 'radio', { get() { throw Error('Read omitted radio') } })
  const result = await proposeAttachment({ ...base, source: broken, sections: ['mission'] })
  expect(Object.keys(result.plan.inputs)).toEqual(['mission'])
  await expect(proposeAttachment({ ...base, missionId: crypto.randomUUID() })).rejects.toThrow(/mission/)
})

it.each(['relay', 'signals'] as const)('protects retained %s against every incoming shared radio difference', async kept => {
  const base = await start()
  const campaign = attached(base.campaign, (await proposeAttachment({ ...base, sections: [kept] })).plan)
  const before = encodeBackup(campaign)
  const sections: PlanSection[] = [kept === 'relay' ? 'signals' : 'relay']
  const changes = {
    radioId: 'kerbalism', dsnModifier: '1.05', extendOpmDsn: true, rangeMultiplier: '1.0',
    dampingMode: 'custom', customExponent: '5.5', antennaSpeed: '2', minimumBitsPerSecond: '1.25',
  } as const
  for (const [field, value] of Object.entries(changes)) {
    const source = inputs()
    Object.assign(source.radio, { [field]: value })
    await expect(proposeAttachment({ ...base, campaign, source, sections })).rejects.toThrow(/Network & Deployment and Signals.*attached plan.*source.*both sections/)
  }
  const source = inputs()
  source.radio.minimumBitsPerSecond = '1.25'
  await expect(proposeAttachment({ ...base, campaign, source, sections })).rejects.toThrow(/Minimum science rate.*1\.25/)
  const missionOnly = await proposeAttachment({ ...base, campaign, source, sections: ['mission'] })
  expect(missionOnly.plan.inputs.radio).toEqual(base.source.radio)
  const replace = await proposeAttachment({ ...base, campaign, source, sections, mode: 'replace' })
  expect(replace.actions[kept]).toBe('Remove')
  expect(replace.plan.inputs.radio).toEqual(source.radio)
  const together = await proposeAttachment({ ...base, campaign, source, sections: ['signals', 'relay'] })
  expect(together.actions[kept]).toBe('Update')
  expect(together.plan.inputs.radio).toEqual(source.radio)
  expect(encodeBackup(campaign)).toBe(before)
})

it('recognizes an equivalent historical plan despite object and section ordering', async () => {
  const base = await start(stockKcalbelohPack)
  const source = await decode(frozen.combined)
  const saved = (await proposeAttachment({ ...base, source })).plan
  expect(saved).toEqual(frozen.combined)
  saved.sections.reverse()
  saved.inputs.radio = Object.fromEntries(Object.entries(saved.inputs.radio!).reverse()) as typeof saved.inputs.radio
  const campaign = attached(base.campaign, saved)
  const same = await proposeAttachment({ ...base, campaign, source, sections: saved.sections })
  expect(same.unchanged).toBe(true)
  expect(same.actions).toEqual({ mission: 'Unchanged', relay: 'Unchanged', signals: 'Unchanged' })
})

it('preserves ordered relays, independent loadouts, direction, precision, overrides and minimum version', async () => {
  const base = await start()
  const source = inputs()
  const { signals } = source
  signals.relays = [{ id: 21, bodyId: 'stock:jool' }, { kind: 'orbit', id: 3, orbit: {
    systemId: 'stock', parentId: 'stock:kerbol', plane: relayPlane, radiusM: 17e9, phaseRad: Math.PI / 7, epochS: -207.123456,
  } }]
  signals.receivingEndpoint = 'a'
  signals.orbitalDrafts = new Map([['stock:duna', { inclinationDeg: '1.666666667' }]])
  signals.relayLoadouts = new Map([[21, signals.savedADraft], [3, { ...signals.savedBDraft, selection: 'ra-15' }]])
  const two = await proposeAttachment({ ...base, source, sections: ['signals'] })
  expect(two.plan.version).toBe(2)
  const campaign = attached(base.campaign, two.plan)
  const retained = await proposeAttachment({ ...base, campaign, sections: ['mission'] })
  expect((await decode(retained.plan)).signals).toEqual(signals)
  signals.relayLoadouts = new Map([...signals.relayLoadouts].reverse())
  const same = await proposeAttachment({ ...base, campaign, source, sections: ['signals'] })
  expect(same.unchanged).toBe(true)
  const wrongVersion = attached(base.campaign, { ...two.plan, version: 3 }) // v3 requires explicit network mode
  await expect(proposeAttachment({ ...base, campaign: wrongVersion, source, sections: ['signals'] })).rejects.toThrow(/system/)
  signals.relays.reverse()
  expect((await proposeAttachment({ ...base, campaign, source, sections: ['signals'] })).actions.signals).toBe('Update')
  signals.pathMode = 'network'
  const three = await proposeAttachment({ ...base, campaign, source })
  expect(three.plan.version).toBe(3)
  expect((await decode(three.plan)).signals).toEqual(signals)
  const downgrade = await proposeAttachment({ ...base, campaign: attached(base.campaign, three.plan), sections: ['signals'] })
  expect(downgrade.plan.version).toBe(1)
  expect(downgrade.plan.requirements.orbital?.map(entry => entry.body.id)).not.toContain('stock:jool')
})

function estimates({ mission, relay, signals, radio }: PlanningState, pack: PlanetPack) {
  const profile = relay!.profiles.get(relay!.bodyId)!
  const multiplier = Number(radio!.rangeMultiplier)
  return {
    route: findMissionRoute(buildGraph(pack), mission.startId!, mission.endId!, mission.missionMode, mission.waypointIds),
    relay: calculateRelayPlan({
      body: relayBodyInput(profile), altitudeM: Number(profile.altitude) * 1000, satelliteCount: relay!.satelliteCount,
      safetyMarginM: Number(relay!.safetyMargin) * 1000, phaseDeg: relay!.phase, stationLongitudeDeg: 0,
      relayPower: 5e6, clientPower: 5e5, dsnPower: 250e9, rangeMultiplier: multiplier, occlusionFactor: 1,
      deploymentMode: relay!.deploymentMode, hasSurface: true,
    }),
    signal: calculateOrbitalSignal({
      bodies: getSignalOrbitalCatalog(pack).bodies, bodyAId: signals!.aId, bodyBId: signals!.bId,
      positionMode: signals!.positionMode, geometry: 'actual', powerA: 100e9, powerB: 100e9,
      phaseDeg: signals!.phase, utS: Number(signals!.ut), rangeMultiplier: multiplier, occlusionFactor: 1,
    }),
  }
}

it.each([stockPack, opmPack])('reproduces $id engine outputs after independent additions and a v1 backup restore', async pack => {
  const base = await start(pack)
  let campaign = base.campaign
  for (const section of ['signals', 'mission', 'relay'] as const) {
    const { change } = await proposeAttachment({ ...base, campaign, sections: [section] })
    campaign = changeCampaign(campaign, change)
  }
  const saved = decodeBackup(encodeBackup(campaign))
  const plan = saved.missions[0]!.snapshot!.plan
  expect((await checkSystem(saved.system, [plan], base.installed))()).toBe(true)
  const state = await decode(plan)
  expect(state).toEqual(base.source)
  const result = estimates(state, pack)
  expect(result).toMatchObject({ route: { status: 'success' }, relay: { status: 'success' }, signal: { status: 'success' } })
  expect(result).toEqual(estimates(base.source, pack))
  base.source.mission.waypointIds.length = 0
  base.source.signals!.ut = '0'
  expect(encodeBackup(saved)).toBe(encodeBackup(campaign))
  expect(await decode(plan)).toEqual(state)
})

it('rejects a different system or calendar and damaged old evidence even on full replacement', async () => {
  const base = await start()
  const plan = (await proposeAttachment(base)).plan
  await expect(proposeAttachment({ ...base, pack: opmPack, source: inputs(opmPack) })).rejects.toThrow(/system/)
  for (const mutate of [
    (campaign: Campaign) => { campaign.system.calendar = 'earth' },
    (campaign: Campaign) => { Object.assign(campaign.missions[0]!.snapshot!.plan.requirements, { states: [] }) },
    (campaign: Campaign) => { Object.assign(campaign.missions[0]!.snapshot!.plan.requirements.identity, { referenceFingerprint: 'invalid' }) },
    (campaign: Campaign) => { campaign.missions[0]!.snapshot!.plan.inputs.signals!.ut = 'invalid' },
  ]) {
    const campaign = attached(base.campaign, plan)
    mutate(campaign)
    await expect(proposeAttachment({ ...base, campaign, mode: 'replace' })).rejects.toThrow(/system/)
  }
})

it('retains the complete custom attachment and refuses missing, changed or invalid data', async () => {
  const pack = custom()
  const base = await start(pack)
  const first = await proposeAttachment({ ...base, sections: ['mission'] })
  const campaign = attached(base.campaign, first.plan)
  const add = { ...base, campaign, sections: ['relay'] as const }
  const second = await proposeAttachment(add)
  expect(second.plan.customPack).toEqual(first.plan.customPack)
  expect(second.plan.inputs.mission).toEqual(first.plan.inputs.mission)
  const restored = decodeBackup(encodeBackup(changeCampaign(campaign, second.change)))
  expect((await checkSystem(restored.system, [restored.missions[0]!.snapshot!.plan], base.installed))()).toBe(true)
  const edited = structuredClone(pack)
  edited.maneuvers[0]!.deltaV++
  for (const installed of [() => [], () => [edited]]) await expect(proposeAttachment({ ...add, installed })).rejects.toThrow(/system/)
  await expect(proposeAttachment({ ...add, pack: edited })).rejects.toThrow(/system/)
  const plan = campaign.missions[0]!.snapshot!.plan
  plan.customPack!.maneuvers[0]!.deltaV++
  await expect(proposeAttachment(add)).rejects.toThrow(/system/)
  delete plan.customPack
  await expect(proposeAttachment(add)).rejects.toThrow(/system/)
})

async function fullOwners(base: AttachmentRequest, count: number) {
  const first = await proposeAttachment({ ...base, sections: ['mission'] })
  let campaign = changeCampaign(base.campaign, first.change)
  for (let i = 1; i <= count; i++) {
    campaign = changeCampaign(campaign, { type: 'add-mission', title: 'Mission' })
    const last = campaign.missions[i]!
    if (i < count) campaign = changeCampaign(campaign, {
      type: 'attach-snapshot', missionId: last.id, missionRevision: last.revision, plan: first.plan,
    })
  }
  return { campaign, plan: first.plan }
}

it('accepts replacement at eight, refuses the ninth and never displaces a sibling plan', async () => {
  const base = await start()
  const { campaign } = await fullOwners(base, 8)
  const saved = encodeBackup(campaign)
  await expect(proposeAttachment({ ...base, campaign, missionId: campaign.missions[8]!.id })).rejects.toThrow(/eight/)
  expect(encodeBackup(campaign)).toBe(saved)
  const replacement = await proposeAttachment({ ...base, campaign, mode: 'replace' })
  expect(changeCampaign(campaign, replacement.change).missions.slice(1)).toEqual(campaign.missions.slice(1))
})

// Pad permitted custom assumptions and recapture, so both section plans fit alone and remain valid.
it.each([0, 1])('checks the combined 512 KiB plan boundary plus %i byte', async extra => {
  const pack = custom()
  const sections = ['mission', 'relay'] as const
  const baseline = await capturePortablePlan(inputs(pack), pack, sections)
  if (baseline.status !== 'valid') throw Error(JSON.stringify(baseline.issues))
  let remaining = backupLimits.planBytes + extra - bytes(JSON.stringify(baseline.value))
  for (const edge of pack.maneuvers) {
    while (edge.assumptions.length < 30 && remaining >= 4) {
      const length = Math.min(1000, remaining - 3)
      edge.assumptions.push('a'.repeat(length))
      remaining -= length + 3
    }
  }
  pack.name += 'a'.repeat(remaining)
  const base = await start(pack)
  const plan = await capturePortablePlan(base.source, pack, sections)
  if (plan.status !== 'valid') throw Error(JSON.stringify(plan.issues))
  expect(bytes(JSON.stringify(plan.value))).toBe(backupLimits.planBytes + extra)
  const first = await proposeAttachment({ ...base, sections: ['mission'] })
  const campaign = attached(base.campaign, first.plan)
  const before = encodeBackup(campaign)
  const add = { ...base, campaign, sections: ['relay'] as const }
  expect((await proposeAttachment({ ...add, mode: 'replace' })).planBytes).toBeLessThan(backupLimits.planBytes)
  if (extra) await expect(proposeAttachment(add)).rejects.toThrow(/512 KiB/)
  else expect((await proposeAttachment(add)).planBytes).toBe(backupLimits.planBytes)
  expect(encodeBackup(campaign)).toBe(before)
})

it('preflights the compact 2 MiB campaign boundary and one extra byte with a valid combined plan', async () => {
  const base = await start()
  const first = await proposeAttachment({ ...base, sections: ['mission'] })
  const campaign = attached(base.campaign, first.plan)
  const rows = campaign.missions[0]!.events
  while (rows.length < 500) rows.push({ ...rows[0]!, id: crypto.randomUUID(), revision: crypto.randomUUID(), notes: '' })
  const request = { ...base, campaign, sections: ['relay'] as const }
  let remaining = backupLimits.bytes - (await proposeAttachment(request)).bytes
  for (const row of rows.slice(1)) {
    row.notes = 'x'.repeat(Math.min(remaining, 4096))
    remaining -= row.notes.length
  }
  const exact = await proposeAttachment(request)
  expect(exact.bytes).toBe(backupLimits.bytes)
  expect(bytes(encodeBackup(changeCampaign(campaign, exact.change)))).toBe(backupLimits.bytes)
  rows.at(-1)!.notes += 'x'
  const original = encodeBackup(campaign)
  await expect(proposeAttachment(request)).rejects.toThrow(/2 MiB/)
  expect(encodeBackup(campaign)).toBe(original)
})

it('captures only the reviewed inputs and owner, and refuses a pack change during review', async () => {
  const request = await start()
  const before = structuredClone(request.source)
  const pending = proposeAttachment(request)
  request.source.mission.waypointIds.length = 0
  request.campaign.missions[0]!.revision = crypto.randomUUID()
  const result = await pending
  expect(await decode(result.plan)).toEqual(before)
  expect(() => changeCampaign(request.campaign, result.change)).toThrow(/changed/)

  const pack = custom()
  const base = await start(pack)
  let reads = 0
  const installed = () => ++reads === 1 ? [pack] : []
  await expect(proposeAttachment({ ...base, installed })).rejects.toThrow(/changed/)
})

it('rejects a campaign that fits in bytes but exceeds the backup JSON value limit', async () => {
  const pack = custom()
  // Stress the permitted collection and text shapes, keeping below 512 KiB per plan.
  while (pack.maneuvers.length < 340) pack.maneuvers.push({
    ...pack.maneuvers[0]!, id: 'alternate-' + pack.maneuvers.length,
  })
  for (const edge of pack.maneuvers) edge.assumptions = Array(30).fill('x')
  const base = await start(pack)
  const request = { ...base, sections: ['mission'] as const }
  const { campaign, plan } = await fullOwners(base, 7)
  const last = campaign.missions[7]!
  const before = encodeBackup(campaign)
  const tooMany = changeCampaign(campaign, {
    type: 'attach-snapshot', missionId: last.id, missionRevision: last.revision, plan,
  })
  expect(bytes(JSON.stringify(tooMany))).toBeLessThan(backupLimits.bytes - 100)
  expect(() => encodeBackup(tooMany)).toThrow(/Too many values/)
  await expect(proposeAttachment({ ...request, campaign, missionId: last.id })).rejects.toThrow(/content limits/)
  expect(encodeBackup(campaign)).toBe(before)
})
