import { expect, it } from 'vitest'
import exampleJson from '../../docs/examples/custom-pack.json?raw'
import { stockPack } from '../data/stock'
import { planetPacks } from '../data/planetPacks'
import type { PlanetPack, RouteNode } from '../types/planner'
import { MAX_PACK_BYTES } from './customPacks'
import {
  checkPlanetaryCompatibility, PLANETARY_COMPATIBILITY_VERSION, preparePlanetaryCompatibility,
  type PlanetaryCompatibilityContext, type PlanetaryCompatibilitySource, type PlanetaryRequirements,
} from './planetaryCompatibility'

const home = 'example:haven'
const moon = 'example:pebble'
const stateId = 'example:extra-orbit'
const fixtureId = 'example:whole-link'
const fixtureState: RouteNode = { id: stateId, bodyId: home, kind: 'orbit', altitudeKm: 80, label: 'Extra reference' }
const example = (): PlanetPack => JSON.parse(exampleJson) as PlanetPack

function withConnection() {
  const pack = example()
  pack.nodes.push({ ...fixtureState })
  pack.unpricedConnections = [{ id: fixtureId, from: stateId, to: `${moon}:orbit`, forwardKind: 'transfer', reverseKind: 'transfer',
    label: 'Whole link', sourceId: pack.sources[0]!.id, assumptions: [] }]
  return pack
}

async function ready(source: PlanetaryCompatibilitySource) {
  const result = await preparePlanetaryCompatibility(source)
  if (result.status !== 'ready') throw new Error(JSON.stringify(result.issue))
  return result.context
}
const builtIn = (packId: string) => ready({ kind: 'built-in', packId })
const custom = (pack: PlanetPack) => ready({ kind: 'custom', json: JSON.stringify(pack) })

function requirements(context: PlanetaryCompatibilityContext, refs: Omit<PlanetaryRequirements, 'version' | 'identity'> = {}): PlanetaryRequirements {
  return { version: PLANETARY_COMPATIBILITY_VERSION, identity: context.identity, ...refs }
}

function reorderKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reorderKeys)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reorderKeys(child)]))
}

const effective = { radiusM: 600_000, gravitationalParameter: 3.5316e12, atmosphereHeightM: 0 }

it.each(planetPacks)('captures the exact $id configuration and compares every pack-scoped identity', async pack => {
  const context = await builtIn(pack.id)
  const previous = JSON.stringify(pack)
  expect(context.identity).toMatchObject({ kind: 'built-in', packId: pack.id })
  const plan = requirements(context, {
    bodies: pack.bodies.map(body => context.body(body.id)!),
    states: pack.nodes.map(node => context.state(node.id)!),
    connections: pack.unpricedConnections?.map(({ id }) => ({ connection: context.connection(id)!, forward: 0, reverse: null })) ?? [],
    physical: pack.bodies.flatMap(({ id }) => context.physicalReference(id) ?? []),
    orbital: pack.bodies.flatMap(({ id }) => context.orbitalReference(id) ?? []),
  })
  expect(checkPlanetaryCompatibility(JSON.parse(JSON.stringify(plan)), await builtIn(pack.id))).toEqual({ status: 'compatible' })
  expect(JSON.stringify(pack)).toBe(previous)
})

it.each(['stock-kcalbeloh', 'opm-kcalbeloh'])('keeps %s and its portal-free variant distinct', async packId => {
  const enabled = await builtIn(packId)
  const disabled = await builtIn(`${packId}-no-wormholes`)
  expect(disabled.identity.planningFingerprint).not.toBe(enabled.identity.planningFingerprint)
  expect(enabled.connection('kcalbeloh:wormhole')).toBeDefined()
  expect(disabled.connection('kcalbeloh:wormhole')).toBeUndefined()
  expect(disabled.body('kcalbeloh:wh3141a')).toBeUndefined()
  expect(checkPlanetaryCompatibility(requirements(enabled), disabled)).toEqual({ status: 'incompatible', issues: [
    { code: 'missing-pack', kind: 'built-in', packId },
  ] })
})

it('pins the legacy example fingerprint across equivalent JSON representations', async () => {
  const original = await ready({ kind: 'custom', json: exampleJson })
  const reordered = await ready({ kind: 'custom', json: '\uFEFF' + JSON.stringify(reorderKeys(example()), null, 2) })
  expect(original.identity).toEqual(reordered.identity)
  expect(original.identity.planningFingerprint).toBe('planet-pack-v1:sha256:18520d27d2045045f36e8d99b0b11290076c2635d434b3a9d6c6fa981e64b0f6')
  expect(checkPlanetaryCompatibility(requirements(original), reordered)).toEqual({ status: 'compatible' })
})

it('ignores presentation, author versions and equivalent defaults of valid imports', async () => {
  const pack = example()
  pack.sources.push({ id: 'editorial-source', title: 'Editorial notes', url: 'https://example.com/notes' })
  const original = await custom(pack)
  pack.version = '500'
  pack.name = 'Edited display title'
  pack.shortName = 'New title'
  pack.dataNotice = 'Revised note'
  pack.description = 'Updated copy'
  pack.assumptions = ['New explanatory content']
  pack.mapRegions = [{ id: 'overview', label: 'Overview', bodyIds: [moon, home] }]
  pack.bodies[1]!.name = 'Renamed in the UI'
  pack.bodies[1]!.color = '#123456'
  pack.bodies[1]!.supportsAtmosphericBraking = false
  pack.nodes[0]!.label = 'Changed surface label'
  pack.maneuvers[0]!.label = 'Changed maneuver label'
  pack.maneuvers[0]!.assumptions = ['Reworded assumption']
  pack.maneuvers[0]!.directTransfer = false
  pack.sources[0]!.title = 'Revised title'
  pack.sources[0]!.url = 'https://example.com/updated'
  pack.sources.reverse()
  pack.unpricedConnections = []
  expect((await custom(pack)).identity).toEqual(original.identity)
})

it.each<[string, (pack: PlanetPack) => void]>([
  ['maneuver budget', pack => { pack.maneuvers[0]!.deltaV += 1 }],
  ['maneuver order', pack => { pack.maneuvers.reverse() }],
  ['state order', pack => { pack.nodes.reverse() }],
  ['body order', pack => { pack.bodies.reverse() }],
  ['body capabilities', pack => { pack.bodies[1]!.hasAtmosphere = true }],
  ['home body', pack => { delete pack.transferHubBodyId }],
  ['source budget provenance', pack => { pack.sources[0]!.budgetType = 'model' }],
  ['connection definitions', pack => { delete pack.unpricedConnections }],
])('detects changed %s even with the same custom ID and version', async (_, edit) => {
  const pack = withConnection()
  const original = await custom(pack)
  edit(pack)
  const changed = await custom(pack)
  expect(checkPlanetaryCompatibility(requirements(original), changed)).toMatchObject({ status: 'incompatible', issues: [
    { code: 'changed-custom-pack', packId: pack.id, expected: original.identity.planningFingerprint, actual: changed.identity.planningFingerprint },
  ] })
})

it('reports a missing pack, missing bodies and missing states without selecting an alternative', async () => {
  const pack = example()
  const original = await custom(pack)
  const plan = requirements(original, { bodies: [original.body(moon)!], states: [original.state(`${moon}:orbit`)!] })
  expect(checkPlanetaryCompatibility(plan)).toMatchObject({ issues: [{ code: 'missing-pack', packId: pack.id }] })
  pack.bodies = pack.bodies.filter(body => body.id !== moon)
  pack.nodes = pack.nodes.filter(node => node.bodyId !== moon)
  const retained = new Set(pack.nodes.map(node => node.id))
  pack.maneuvers = pack.maneuvers.filter(edge => retained.has(edge.from) && retained.has(edge.to))
  expect(checkPlanetaryCompatibility(plan, await custom(pack))).toMatchObject({ issues: [
    { code: 'changed-custom-pack' }, { code: 'changed-reference-data' }, { code: 'missing-body', id: moon },
    { code: 'missing-body', id: moon }, { code: 'missing-state', id: `${moon}:orbit` },
  ] })
})

it.each<Partial<RouteNode>>([{ bodyId: moon }, { kind: 'elliptical' }, { altitudeKm: 0 }, { altitudeKm: undefined }])(
  'rejects a reused state ID with changed body, kind or altitude %j', async changes => {
    const pack = example()
    pack.nodes.push({ ...fixtureState })
    const original = await custom(pack)
    Object.assign(pack.nodes.at(-1)!, changes)
    expect(checkPlanetaryCompatibility(requirements(original, { states: [original.state(stateId)!] }), await custom(pack)))
      .toMatchObject({ issues: [{ code: 'changed-custom-pack' }, { code: 'incompatible-state', id: stateId }] })
  },
)

it('rejects changed body capabilities and parent context independently of display names', async () => {
  const pack = example()
  const original = await custom(pack)
  pack.bodies[2]!.parentId = 'example:ember'
  pack.bodies[2]!.kind = 'planet'
  pack.bodies[2]!.hasAtmosphere = true
  // Remove now-inapplicable transfers. The selected low state still belongs to the same body ID.
  pack.maneuvers = pack.maneuvers.filter(edge => !['example:haven-to-pebble', 'example:pebble-to-haven'].includes(edge.id))
  expect(checkPlanetaryCompatibility(requirements(original, { bodies: [original.body(moon)!], states: [original.state(`${moon}:orbit`)!] }), await custom(pack)))
    .toMatchObject({ issues: expect.arrayContaining([{ code: 'incompatible-body', id: moon, path: 'bodies[0]' },
      { code: 'incompatible-state', id: `${moon}:orbit`, path: 'states[0]' }]) })
})

it('binds directional allowances to the whole connection and retains zero and null separately', async () => {
  const pack = withConnection()
  const context = await custom(pack)
  const row = { connection: context.connection(fixtureId)!, forward: 0, reverse: null }
  const plan = requirements(context, { connections: [row] })
  expect(checkPlanetaryCompatibility(plan, context)).toEqual({ status: 'compatible' })
  const changed = pack.unpricedConnections![0]!
  Object.assign(changed, { from: changed.to, to: changed.from })
  expect(checkPlanetaryCompatibility(plan, await custom(pack))).toMatchObject({ issues: [
    { code: 'changed-custom-pack' }, { code: 'incompatible-connection', id: fixtureId },
  ] })
  pack.unpricedConnections = []
  expect(checkPlanetaryCompatibility(plan, await custom(pack))).toMatchObject({ issues: [
    { code: 'changed-custom-pack' }, { code: 'missing-connection', id: fixtureId },
  ] })
  expect(checkPlanetaryCompatibility({ ...plan, connections: [{ connection: row.connection, reverse: -1 }] }, context))
    .toMatchObject({ issues: [{ code: 'incompatible-allowance', direction: 'forward', reason: 'invalid-value' },
      { code: 'incompatible-allowance', direction: 'reverse', reason: 'invalid-value' }] })
  expect(row).toMatchObject({ forward: 0, reverse: null })
})

it('diagnoses an authored maneuver that would collide with a generated allowance edge', async () => {
  const pack = withConnection()
  pack.maneuvers[0]!.id = `allowance:${fixtureId}:forward`
  const context = await custom(pack)
  const plan = requirements(context, { connections: [{ connection: context.connection(fixtureId)!, forward: 0, reverse: null }] })
  expect(checkPlanetaryCompatibility(plan, context)).toMatchObject({ issues: [
    { code: 'incompatible-allowance', direction: 'forward', reason: 'maneuver-id-conflict' },
  ] })
})

it('reports changed built-in budgets separately from the physical and orbital reference contexts', async () => {
  const stock = await builtIn('stock')
  const opm = await builtIn('opm')
  const oldEeloo = stock.physicalReference('stock:eeloo')!
  const currentEeloo = opm.physicalReference('stock:eeloo')!
  const plan = requirements(opm, {
    physical: [{ ...oldEeloo, body: currentEeloo.body }],
    orbital: [{ ...stock.orbitalReference('stock:eeloo')!, body: currentEeloo.body }],
  })
  expect(oldEeloo.values.sphereOfInfluenceM).not.toBe(currentEeloo.values.sphereOfInfluenceM)
  expect(checkPlanetaryCompatibility({ ...plan, identity: { ...plan.identity,
    planningFingerprint: stock.identity.planningFingerprint, referenceFingerprint: stock.identity.referenceFingerprint,
  } }, opm)).toMatchObject({ issues: [
    { code: 'changed-built-in-data' }, { code: 'changed-reference-data' },
    { code: 'incompatible-physical-reference', id: 'stock:eeloo', reason: 'changed' },
    { code: 'incompatible-orbital-reference', id: 'stock:eeloo', reason: 'changed' },
  ] })
})

it('compares explicit effective custom physics without consulting a matching built-in preset', async () => {
  const context = await custom({ ...stockPack, id: 'adopted-stock' })
  const body = context.body('stock:kerbin')!
  expect(context.physicalReference(body.id)).toBeUndefined()
  const values = Object.freeze({ ...effective, radiusM: 620_000 })
  const record = Object.freeze({ body, mode: 'effective' as const, values })
  const plan = Object.freeze(requirements(context, { physical: Object.freeze([record]) }))
  expect(checkPlanetaryCompatibility(plan, context)).toEqual({ status: 'compatible' })
  expect(record.values).toEqual({ ...effective, radiusM: 620_000 })
  expect(checkPlanetaryCompatibility(requirements(context, { physical: [{ ...record, mode: 'reference' }] }), context))
    .toMatchObject({ issues: [{ code: 'incompatible-physical-reference', id: body.id, reason: 'unavailable' }] })
  expect(checkPlanetaryCompatibility(requirements(context, { physical: [{ ...record, values: { ...values, sphereOfInfluenceM: 0 } }] }), context))
    .toMatchObject({ issues: [{ code: 'invalid-configuration', path: 'physical[0].values' }] })
})

it('preserves explicit zero orbital values and diagnoses invalid or non-applicable overrides', async () => {
  const context = await custom(example())
  const orbital = context.orbitalReference(moon)!
  const overrides = Object.freeze({ inclinationDeg: 0, eccentricity: 0, epochS: 0, meanAnomalyAtEpochRad: 0 })
  const withOverrides = Object.freeze({ ...orbital, overrides, fixedTrueAnomalyDeg: 0 })
  expect(checkPlanetaryCompatibility(requirements(context, { orbital: [orbital] }), context)).toEqual({ status: 'compatible' })
  expect(checkPlanetaryCompatibility(requirements(context, { orbital: [withOverrides] }), context)).toEqual({ status: 'compatible' })
  expect(withOverrides.overrides).toEqual(overrides)
  for (const bad of [{ periodS: 0 }, { inclinationDeg: undefined }, { eccentricity: NaN }, { unexpected: 0 }, null]) {
    const invalid = { ...withOverrides, overrides: bad }
    expect(checkPlanetaryCompatibility({ ...requirements(context), orbital: [invalid] }, context))
      .toMatchObject({ issues: [{ code: 'invalid-configuration', path: 'orbital[0].overrides' }] })
  }
  const root = context.orbitalReference('example:ember')!
  expect(checkPlanetaryCompatibility(requirements(context, { orbital: [{ ...root, fixedTrueAnomalyDeg: 0 }] }), context))
    .toMatchObject({ issues: [{ code: 'incompatible-orbital-reference', reason: 'no-parent' }] })
})

it('accepts inherited property names as independent, full pack-scoped identifiers', async () => {
  const pack = withConnection()
  pack.id = 'constructor'
  pack.bodies[2]!.id = 'toString'
  pack.nodes.filter(node => node.bodyId === moon).forEach(node => { node.bodyId = 'toString' })
  pack.nodes.at(-1)!.id = 'constructor'
  const connection = pack.unpricedConnections![0]!
  connection.id = 'hasOwnProperty'
  connection.from = 'constructor'
  const context = await custom(pack)
  const plan = requirements(context, {
    bodies: [context.body('toString')!], states: [context.state('constructor')!],
    connections: [{ connection: context.connection('hasOwnProperty')!, forward: null, reverse: 0 }],
  })
  expect(checkPlanetaryCompatibility(plan, context)).toEqual({ status: 'compatible' })
  expect(context.body('valueOf')).toBeUndefined()
  expect(context.state('toString')).toBeUndefined()
  expect(context.connection('constructor')).toBeUndefined()
})

it('rejects malformed, oversized, invalid and reserved pack files before fingerprinting', async () => {
  const reserved = { ...example(), id: 'stock' }
  const malformed = { ...example(), bodies: [{ id: 'bad' }] }
  const tooMany = { ...example(), bodies: Array.from({ length: 101 }, () => example().bodies[0]) }
  for (const json of ['{', 'null', 'é'.repeat(MAX_PACK_BYTES / 2 + 1), JSON.stringify(reserved), JSON.stringify(malformed), JSON.stringify(tooMany)]) {
    expect(await preparePlanetaryCompatibility({ kind: 'custom', json })).toMatchObject({ status: 'unavailable', issue: {
      code: 'invalid-configuration', path: 'source.json', reason: 'invalid-pack', errors: expect.any(Array),
    } })
  }
  expect(await preparePlanetaryCompatibility({ kind: 'built-in', packId: 'constructor' })).toMatchObject({
    status: 'unavailable', issue: { code: 'missing-pack', packId: 'constructor' },
  })
})

it('fails closed on unsupported versions and malformed or oversized compatibility data', async () => {
  const context = await custom(example())
  const valid = requirements(context)
  expect(checkPlanetaryCompatibility({ ...valid, version: 2 }, context)).toMatchObject({ issues: [{ code: 'unsupported-configuration', reason: 'version' }] })
  expect(checkPlanetaryCompatibility(null, context)).toMatchObject({ issues: [{ code: 'invalid-configuration', path: 'version' }] })
  expect(checkPlanetaryCompatibility({ ...valid, identity: { ...valid.identity, planningFingerprint: 'unknown:123' } }, context))
    .toMatchObject({ issues: [{ code: 'unsupported-configuration', path: 'identity.planningFingerprint', reason: 'fingerprint' }] })
  expect(checkPlanetaryCompatibility({ ...valid, bodies: Array(101).fill(context.body(home)) }, context))
    .toMatchObject({ issues: [{ code: 'invalid-configuration', path: 'bodies' }] })
  expect(checkPlanetaryCompatibility({ ...valid, states: [{ id: 'constructor' }] }, context))
    .toMatchObject({ issues: [{ code: 'invalid-configuration', path: 'states[0]' }] })
})
