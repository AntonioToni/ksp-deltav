import { expect, it } from 'vitest'
import { changeCampaign, createCampaign } from '../campaign/model'
import { captureSystem } from '../campaign/system'
import { opmKcalbelohPack } from '../data/kcalbeloh'
import { planetPacks } from '../data/planetPacks'
import { createPlanetarySystem } from '../data/planetarySystem'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { deriveRadioConfiguration } from '../planning/radioConfiguration'
import { buildRelayInput } from '../planning/relayInput'
import { capturePortablePlan } from '../planning/snapshots'
import { defaultMission, defaultRadio, defaultRelay, type BodyDraft, type RadioPlanning, type RelayPlanning } from '../planning/state'
import { addSeconds, bounds, dateTime, parseTimelineDate, stamp } from '../timeline/clock'
import type { PlanetPack } from '../types/planner'
import { calculateRelayPlan, type RelayNetworkInput } from '../utils/relay'
import { deriveDeployment, releaseSequence } from './deployment'

// SI input to the original Network engine. Independent of profile decoding.
const duna: RelayNetworkInput = {
  body: { radiusM: 320000, gravitationalParameter: 301363211975, atmosphereHeightM: 50000, sphereOfInfluenceM: 47921.94936973182 * 1000 },
  hasSurface: true, satelliteCount: 3, altitudeM: 426667, safetyMarginM: 10000, deploymentMode: 'lower',
  relayPower: 5e6, clientPower: 5e5, dsnPower: 250e9, rangeMultiplier: 1, occlusionFactor: 1,
  dampingExponent: 1, phaseDeg: 0, stationLongitudeDeg: 0,
}
const anchor = 9201000.5

async function fixture(options: {
  pack?: PlanetPack; bodyId?: string; relay?: Partial<RelayPlanning>; radio?: Partial<RadioPlanning>; profile?: Partial<BodyDraft>
} = {}) {
  const { pack = stockPack, bodyId = 'stock:duna' } = options
  const builtIn = planetPacks.includes(pack)
  const installed = () => builtIn ? [] : [pack]
  const system = createPlanetarySystem(pack)
  const body = system.relayBodies.find(b => b.id === bodyId)!
  const radio = { ...defaultRadio(pack.id), ...options.radio }
  const relay = { ...defaultRelay(body, system.references.relayPreset(bodyId), radio), ...options.relay }
  const profile = relay.profiles.get(bodyId)!
  Object.assign(profile, options.profile)
  const planner = buildRelayInput(relay, profile, body.hasSurface, deriveRadioConfiguration(radio, system))
  const captured = await capturePortablePlan({ mission: defaultMission(pack, builtIn), radio, relay }, builtIn ? undefined : pack, ['relay'])
  if (captured.status !== 'valid') throw Error(JSON.stringify(captured.issues))
  const empty = changeCampaign(createCampaign('Red Horizon', await captureSystem(pack.id, installed)), { type: 'add-mission', title: 'Expedition' })
  const { id, revision } = empty.missions[0]!
  const campaign = changeCampaign(empty, { type: 'attach-snapshot', missionId: id, missionRevision: revision, plan: captured.value })
  const plan = campaign.missions[0]!.snapshot!.plan
  return { campaign, plan, installed, id, planner, preview: () => deriveDeployment(campaign, id, installed) }
}

it.each(['lower', 'higher'] as const)('checks every Duna %s resonance against the unrounded engine result', async deploymentMode => {
  for (let satelliteCount = 2; satelliteCount <= 12; satelliteCount++) {
    const input = { ...duna, satelliteCount, deploymentMode }
    const engine = calculateRelayPlan(input)
    if (engine.status !== 'success') throw Error(engine.errors.join(' '))
    const { planner, plan, preview } = await fixture({ relay: { satelliteCount, deploymentMode } })
    expect(planner.input).toEqual(input)
    expect(plan.sections).toEqual(['relay'])
    expect(plan.inputs.relay!.profiles[0]![1]).not.toHaveProperty('altitude')
    if (satelliteCount === 2 && deploymentMode === 'lower') {
      expect(engine.deployment.status).toBe('blocked')
      await expect(preview()).rejects.toThrow(/enters the body/)
      continue
    }
    const copy = await preview()
    expect(copy.input).toEqual(input)
    expect(copy.result).toEqual(engine)
    expect(engine.deployment.status).toBe('clear')
    if (satelliteCount === 2) expect(engine.ringLinkStatus).toBe('blocked')
    const rows = releaseSequence(copy, anchor)
    expect(rows).toHaveLength(satelliteCount)
    const interval = engine.deployment.carrierPeriodS
    expect(interval).not.toBe(engine.orbitalPeriodS)
    for (const [i, row] of rows.entries()) {
      expect(row).toEqual({ index: i + 1, offsetS: i * interval, utS: addSeconds(anchor, i * interval) })
    }
    expect(rows.at(-1)!.offsetS).toBe(engine.deployment.deploymentDurationS)
  }
})

it('preserves exact calendar values, fractional rollover, UT zero and absent UT', async () => {
  const copy = await (await fixture()).preview()
  expect(copy.result.deployment.carrierPeriodS).toBe(4923.046383054265)
  expect(releaseSequence(copy).every(row => !('utS' in row))).toBe(true)
  expect(releaseSequence(copy, 0)[0]).toEqual({ index: 1, offsetS: 0, utS: 0 })
  const rows = releaseSequence(copy, anchor)
  expect(rows.map(row => dateTime(row.utS!, copy.calendar))).toEqual([
    'Y1 D426 05:50:00.5', 'Y2 D1 01:12:03.546383055', 'Y2 D1 02:34:06.592766108',
  ])
  const mars = await fixture({ pack: rssPack, bodyId: 'rss:mars' })
  const rss = await mars.preview()
  expect(rss.input).toEqual(mars.planner.input)
  expect(rss.input).toMatchObject({ relayPower: 1e8, clientPower: 1e7, altitudeM: 4501067 })
  expect(rss.result).toEqual(calculateRelayPlan(mars.planner.input))
  expect(rss.calendar).toBe('earth')
  const earth = releaseSequence(rss, -0.5)
  expect(dateTime(earth[0]!.utS!, 'earth')).toBe('1950 D365 23:59:59.5')
  expect(dateTime(earth[1]!.utS!, 'earth')).toBe('1951 D1 03:55:49.390750756127')
  for (const [plan, times] of [[copy, rows], [rss, earth]] as const) {
    for (const row of times) {
      expect(parseTimelineDate(stamp(row.utS!, plan.calendar), plan.calendar)).toEqual({ status: 'success', utS: row.utS })
    }
    const { first, last } = bounds(plan.calendar)
    expect(releaseSequence(plan, first)[0]!.utS).toBe(first)
    const latest = addSeconds(last, -plan.result.deployment.deploymentDurationS)
    // At this magnitude the nearest representable anchor can map to the
    // penultimate instant. The next representable anchor must overflow.
    const spacing = 2 ** (Math.floor(Math.log2(last)) - 52)
    expect(releaseSequence(plan, latest).at(-1)!.utS).toBe(plan.calendar === 'kerbin' ? last - spacing : last)
    for (const invalid of [NaN, Infinity, first - 1, last, last + 1, latest + spacing]) {
      expect(() => releaseSequence(plan, invalid)).toThrow(/calendar/)
    }
  }
})

it('rejects collapsed instants, invalid periods and inconsistent duration', async () => {
  // A physically extreme, but valid manual input can yield a period below the resolution of a large UT.
  const compact = await (await fixture({ profile: { edited: true, mu: '1e30' } })).preview()
  expect(() => releaseSequence(compact, 9e10)).toThrow(/distinct/)
  const copy = await (await fixture()).preview()
  for (const carrierPeriodS of [NaN, 0, -1, Infinity]) {
    const altered = structuredClone(copy)
    altered.result.deployment.carrierPeriodS = carrierPeriodS
    expect(() => releaseSequence(altered)).toThrow()
  }
  copy.result.deployment.deploymentDurationS++
  expect(() => releaseSequence(copy)).toThrow()
})

it('rejects invalid counts, dependencies, active selections, unknown versions and foreign destinations', async () => {
  const { campaign, plan, id, installed, preview } = await fixture()
  for (const value of [1, 3.5, 13, NaN, Infinity]) {
    plan.inputs.relay!.satelliteCount = value
    await expect(preview()).rejects.toThrow()
  }
  plan.inputs.relay!.satelliteCount = 3
  const detached = preview()
  plan.inputs.relay!.relayId = 'missing'
  expect((await detached).input).toEqual(duna)
  await expect(preview()).rejects.toThrow()
  await expect(deriveDeployment(campaign, 'other', installed)).rejects.toThrow(/mission/)
  for (const bad of [{ clientId: 'missing' }, { selectedDsnId: 'other' }, { bodyId: 'stock:mun' },
    { relayId: 'array', relayArray: null }, { profiles: [] }, { safetyMargin: 'NaN' }]) {
    const fresh = await fixture()
    Object.assign(fresh.plan.inputs.relay!, bad)
    await expect(fresh.preview()).rejects.toThrow()
  }
  const fresh = await fixture()
  const profile = fresh.plan.inputs.relay!.profiles[0]![1]
  for (const altitude of ['', 'NaN', '0', '-1', 'Infinity']) {
    Object.assign(profile, { altitudeAutomatic: false, altitude })
    await expect(fresh.preview()).rejects.toThrow()
  }
  Object.assign(profile, { altitude: '426.667' })
  Object.assign(fresh.plan, { version: 99 })
  await expect(fresh.preview()).rejects.toThrow(/version/i)
  fresh.plan.version = 1
  fresh.campaign.system.calendar = 'earth'
  await expect(fresh.preview()).rejects.toThrow(/calendar/)
  fresh.campaign.system.calendar = 'kerbin'
  delete fresh.plan.inputs.radio
  await expect(fresh.preview()).rejects.toThrow()
  delete campaign.missions[0]!.snapshot
  await expect(deriveDeployment(campaign, id, installed)).rejects.toThrow(/Attach/)
})

it('reports authoritative invalid, blocked, marginal and unchecked geometry without timing rows', async () => {
  const { result } = await (await fixture()).preview()
  const boundaryKm = (result.deployment.periapsisAltitudeM - duna.body.atmosphereHeightM) / 1000
  for (const [margin, reason] of [[boundaryKm, /exactly at/], [boundaryKm + 0.01, /less than/]] as const) {
    const f = await fixture({ relay: { safetyMargin: String(margin) } })
    await expect(f.preview()).rejects.toThrow(reason)
  }
  const higher = { deploymentMode: 'higher' } as const
  const high = await (await fixture({ relay: higher })).preview()
  const outer = high.result.deployment.apoapsisAltitudeM + duna.body.radiusM
  for (const [soi, reason] of [['', /missing/], [String((outer + 0.0001) / 1000), /very close/],
    [String((outer - 1) / 1000), /exceeds/]] as const) {
    await expect((await fixture({ relay: higher, profile: { edited: true, soi } })).preview()).rejects.toThrow(reason)
  }
  for (const [altitude, reason] of [['60', /Raise/], ['350', /reaches the atmosphere/], ['50000', /Lower/]] as const) {
    await expect((await fixture({ profile: { altitudeAutomatic: false, altitude } })).preview()).rejects.toThrow(reason)
  }
  const changed = await (await fixture({ profile: { altitudeAutomatic: false, altitude: '426.667001' } })).preview()
  expect(changed.result.deployment.carrierPeriodS).not.toBe(result.deployment.carrierPeriodS)
})

it('reconstructs both antenna arrays and applies active OPM, PBC and Kerbalism settings on Kcalbeloh', async () => {
  const f = await fixture({ pack: opmKcalbelohPack, bodyId: 'kcalbeloh:suluco',
    radio: { radioId: 'pbc-kerbalism', dsnModifier: '0.35', extendOpmDsn: true, rangeMultiplier: '1.23',
      dampingMode: 'custom', customExponent: '3.2' },
    relay: { phase: 123.45, occlusion: 'normal', selectedDsnId: 'dsn4', deploymentMode: 'higher',
      relayId: 'array', relayArray: [{ antennaId: 'hg-5', count: 2 }],
      clientId: 'array', clientArray: [{ antennaId: 'communotron-8', count: 3 }] },
  })
  const copy = await f.preview()
  expect(copy.input).toEqual(f.planner.input)
  expect(copy.input).toMatchObject({
    body: { radiusM: 520000, gravitationalParameter: 2253960436000, atmosphereHeightM: 65000 },
    dsnPower: 2e12 * 0.35, relayPower: 20e6 * 2 ** 0.75, clientPower: 750000,
    occlusionFactor: 0.75, phaseDeg: 123.45, rangeMultiplier: 1.23, dampingExponent: 3.2,
  })
  expect(copy.result).toEqual(calculateRelayPlan(f.planner.input))
})

it('honors custom powers and inactive DSN/array settings exactly like Network', async () => {
  const f = await fixture({ radio: { radioId: 'pbc', dsnModifier: '0.25', dampingMode: 'custom', customExponent: '3' },
    relay: { relayId: 'custom', relayCustomPower: '126', clientId: 'custom', clientCustomPower: '35',
      relayArray: [{ antennaId: 'hg-5', count: 4 }], selectedDsnId: 'custom', dsnCustomPower: '4.3e10' } })
  expect((await f.preview()).input).toEqual({ ...duna, relayPower: 126, clientPower: 35, dsnPower: 4.3e10 })
  const inactive = await fixture({ relay: { selectedDsnId: 'dsn4' }, radio: { dsnModifier: '0.25' } })
  expect(inactive.planner.dsnId).toBe('dsn3')
  expect((await inactive.preview()).input).toEqual(duna)
})

it('uses only the verified matching custom system and manual body data', async () => {
  const pack = { ...structuredClone(stockPack), id: 'my-planets', name: 'My planets' }
  const f = await fixture({ pack, profile: { edited: true, radius: '315', mu: '2.98e11', atmosphere: '39.3',
    soi: '2000.347', altitude: '455.55', altitudeAutomatic: false } })
  const copy = await f.preview()
  expect(copy.input).toEqual(f.planner.input)
  expect(copy.input).toMatchObject({ body: { radiusM: 315000, gravitationalParameter: 2.98e11,
    atmosphereHeightM: 39300, sphereOfInfluenceM: 2000347 }, altitudeM: 455550 })
  await expect(deriveDeployment(f.campaign, f.id, () => [])).rejects.toThrow(/restore/i)
  const different = structuredClone(pack)
  different.maneuvers[0]!.deltaV++
  await expect(deriveDeployment(f.campaign, f.id, () => [different])).rejects.toThrow(/restore/i)
  delete f.plan.customPack
  await expect(f.preview()).rejects.toThrow(/restore/i)
})

it('resolves the selected profile by body and rehydrates an adopted preset without falling back to a suggestion', async () => {
  const pack = { ...structuredClone(stockPack), id: 'my-stock', name: 'My Stock' }
  const system = createPlanetarySystem(pack)
  const { references } = system
  const bodyId = 'stock:duna'
  const preset = references.matchingRelayPreset(bodyId)!.preset
  const { profiles } = defaultRelay(references.bodies.get(bodyId), preset, defaultRadio(pack.id))
  const prior = defaultRelay(references.bodies.get('stock:mun'), undefined, defaultRadio(pack.id))
  const selected = { ...profiles.get(bodyId)!, adoptedPreset: preset }
  const f = await fixture({ pack, relay: { profiles: new Map([...prior.profiles, [bodyId, selected]]) } })
  expect((await f.preview()).input).toEqual(duna)
  await expect((await fixture({ pack })).preview()).rejects.toThrow(/Body radius/)
  await expect(deriveDeployment(f.campaign, f.id, () => { throw Error('denied') })).rejects.toThrow(/storage/)
})
