import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { planetPacks } from '../data/planetPacks'
import type { OrbitalElements } from '../types/orbital'
import type { PlanetPack } from '../types/planner'
import type { RelayBodyData } from '../types/relay'
import { connectionAllowanceEdgeId, isConnectionAllowanceCost } from './connectionAllowances'
import { isPlanetPackIdentifier, parsePlanetPackJson, planetPackCollectionLimits } from './planetPackImport'
import { validOrbitalOverrideValue } from './orbitalOverrides'
import {
  bodyFields, bodyIdentity, connectionIdentity, fingerprintPlanningData, fingerprintReferenceData,
  orbitalFields, packFingerprintPrefix, physicalFields, referenceFingerprintPrefix, stateIdentity,
  type BodyIdentity, type ConnectionIdentity, type StateIdentity,
} from './planetaryIdentity'

export const PLANETARY_COMPATIBILITY_VERSION = 1

export type PlanetaryCompatibilitySource =
  | { kind: 'built-in'; packId: string }
  | { kind: 'custom'; json: string }

export interface PlanetaryConfigurationIdentity {
  readonly kind: PlanetaryCompatibilitySource['kind']
  readonly packId: string
  readonly planningFingerprint: string
  readonly referenceFingerprint: string
}

export interface ConnectionRequirement {
  readonly connection: ConnectionIdentity
  readonly forward: number | null
  readonly reverse: number | null
}

export interface PhysicalRequirement {
  readonly body: BodyIdentity
  /** Effective values are replayed as inputs without looking up any preset. */
  readonly mode: 'reference' | 'effective'
  readonly values: Readonly<RelayBodyData>
}

export interface OrbitalRequirement {
  readonly body: BodyIdentity
  readonly referenceFingerprint: string
  readonly overrides?: Readonly<Partial<OrbitalElements>>
  readonly fixedTrueAnomalyDeg?: number
}

export interface PlanetaryRequirements {
  readonly version: typeof PLANETARY_COMPATIBILITY_VERSION
  readonly identity: PlanetaryConfigurationIdentity
  readonly bodies?: readonly BodyIdentity[]
  readonly states?: readonly StateIdentity[]
  readonly connections?: readonly ConnectionRequirement[]
  readonly physical?: readonly PhysicalRequirement[]
  readonly orbital?: readonly OrbitalRequirement[]
}

export type PlanetaryCompatibilityIssue =
  | { code: 'invalid-configuration'; path: string; reason?: 'duplicate' | 'invalid-pack'; errors?: readonly string[] }
  | { code: 'unsupported-configuration'; path: string; reason: 'version' | 'fingerprint' | 'digest-unavailable' }
  | { code: 'missing-pack'; packId: string; kind: PlanetaryConfigurationIdentity['kind'] }
  | { code: 'changed-custom-pack' | 'changed-built-in-data' | 'changed-reference-data'; packId: string; expected: string; actual: string }
  | { code: 'missing-body' | 'incompatible-body' | 'missing-state' | 'incompatible-state' | 'missing-connection' | 'incompatible-connection'; id: string; path: string }
  | { code: 'incompatible-allowance'; id: string; direction: 'forward' | 'reverse'; path: string; reason: 'invalid-value' | 'maneuver-id-conflict' }
  | { code: 'incompatible-physical-reference'; id: string; path: string; reason: 'unavailable' | 'changed' }
  | { code: 'incompatible-orbital-reference'; id: string; path: string; reason: 'unavailable' | 'changed' | 'no-parent' }

export type PlanetaryCompatibilityResult =
  | { status: 'compatible' }
  | { status: 'incompatible'; issues: readonly PlanetaryCompatibilityIssue[] }

export interface PlanetaryCompatibilityContext {
  readonly identity: PlanetaryConfigurationIdentity
  body(id: string): BodyIdentity | undefined
  state(id: string): StateIdentity | undefined
  connection(id: string): ConnectionIdentity | undefined
  physicalReference(id: string): PhysicalRequirement | undefined
  orbitalReference(id: string): OrbitalRequirement | undefined
  hasManeuver(id: string): boolean
}

export type PlanetaryPreparationResult =
  | { status: 'ready'; context: PlanetaryCompatibilityContext }
  | { status: 'unavailable'; issue: PlanetaryCompatibilityIssue }

type Entry = Record<string, unknown>
const record = (value: unknown): value is Entry => typeof value === 'object' && value !== null
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const own = (value: object, key: string) => Object.hasOwn(value, key)
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const builtIns = new Map(planetPacks.map(pack => [pack.id, pack]))
const bodyKinds = new Set<unknown>(['star', 'black-hole', 'barycenter', 'wormhole', 'planet', 'moon'])
const stateKinds = new Set<unknown>(['surface', 'orbit', 'reference', 'elliptical', 'encounter'])
const maneuverKinds = new Set<unknown>(['ascent', 'descent', 'escape', 'capture', 'transfer', 'wormhole'])
const hexDigest = /^[0-9a-f]{64}$/
const { bodies: bodyLimit, nodes: stateLimit, unpricedConnections: connectionLimit } = planetPackCollectionLimits
const referenceLists = { bodies: bodyLimit, states: stateLimit, connections: connectionLimit, physical: bodyLimit, orbital: bodyLimit } as const

/** Resolve a reviewed built-in by exact ID, or validate custom JSON before hashing any of its data. */
export async function preparePlanetaryCompatibility(source: PlanetaryCompatibilitySource): Promise<PlanetaryPreparationResult> {
  if (!record(source)) return { status: 'unavailable', issue: { code: 'invalid-configuration', path: 'source' } }
  let pack: PlanetPack
  if (source.kind === 'built-in' && isPlanetPackIdentifier(source.packId)) {
    const builtIn = builtIns.get(source.packId)
    if (!builtIn) return { status: 'unavailable', issue: { code: 'missing-pack', kind: source.kind, packId: source.packId } }
    pack = structuredClone(builtIn)
  } else if (source.kind === 'custom' && typeof source.json === 'string') {
    const result = parsePlanetPackJson(source.json)
    if (result.status === 'error') {
      return { status: 'unavailable', issue: { code: 'invalid-configuration', path: 'source.json', reason: 'invalid-pack', errors: result.errors } }
    }
    pack = result.pack
  } else {
    return { status: 'unavailable', issue: { code: 'invalid-configuration', path: 'source' } }
  }
  const { kind } = source
  const resolver = createPlanetaryReferenceResolver(pack)
  const digest = globalThis.crypto?.subtle
  if (!digest) return { status: 'unavailable', issue: { code: 'unsupported-configuration', path: 'identity', reason: 'digest-unavailable' } }
  let planningFingerprint: string
  let referenceFingerprint: string
  try {
    [planningFingerprint, referenceFingerprint] = await Promise.all([
      fingerprintPlanningData(pack, digest), fingerprintReferenceData(pack, resolver, digest),
    ])
  } catch {
    return { status: 'unavailable', issue: { code: 'unsupported-configuration', path: 'identity', reason: 'digest-unavailable' } }
  }
  const identity = Object.freeze({ kind, packId: pack.id, planningFingerprint, referenceFingerprint })
  const bodies = new Map([...resolver.bodies].map(([id, body]) => [id, bodyIdentity(body)]))
  const states = new Map(pack.nodes.map(node => [node.id, stateIdentity(node, bodies.get(node.bodyId)!)]))
  const connections = new Map((pack.unpricedConnections ?? []).map(connection =>
    [connection.id, connectionIdentity(connection, states.get(connection.from)!, states.get(connection.to)!)]))
  const maneuvers = new Set(pack.maneuvers.map(maneuver => maneuver.id))
  const physical = new Map([...bodies].flatMap(([id, body]) => {
    const preset = resolver.relayPreset(id)
    if (!preset) return []
    const { radiusM, gravitationalParameter, atmosphereHeightM, sphereOfInfluenceM } = preset
    const values = Object.freeze({ radiusM, gravitationalParameter, atmosphereHeightM, sphereOfInfluenceM })
    return [[id, Object.freeze({ body, mode: 'reference', values })] as const]
  }))
  return {
    status: 'ready',
    context: Object.freeze({
      identity,
      body: (id: string) => bodies.get(id),
      state: (id: string) => states.get(id),
      connection: (id: string) => connections.get(id),
      physicalReference: (id: string) => physical.get(id),
      orbitalReference: (id: string) => {
        const body = bodies.get(id)
        return body && body.kind !== 'wormhole' ? Object.freeze({ body, referenceFingerprint }) : undefined
      },
      hasManeuver: (id: string) => maneuvers.has(id),
    }),
  }
}

function isBody(value: unknown): value is BodyIdentity {
  return record(value) && bodyFields.every(key => own(value, key))
    && isPlanetPackIdentifier(value.id) && (value.parentId === null || isPlanetPackIdentifier(value.parentId))
    && bodyKinds.has(value.kind) && typeof value.hasSurface === 'boolean'
    && typeof value.hasAtmosphere === 'boolean' && typeof value.atmosphericBraking === 'boolean'
}

function isState(value: unknown): value is StateIdentity {
  return record(value) && isPlanetPackIdentifier(value.id) && stateKinds.has(value.kind) && isBody(value.body)
    && (value.altitudeKm === null || finite(value.altitudeKm) && value.altitudeKm >= 0)
}

function isConnection(value: unknown): value is ConnectionIdentity {
  return record(value) && isPlanetPackIdentifier(value.id) && isPlanetPackIdentifier(value.sourceId)
    && isState(value.from) && isState(value.to) && maneuverKinds.has(value.forwardKind) && maneuverKinds.has(value.reverseKind)
}

function sameBody(expected: BodyIdentity, actual: BodyIdentity) {
  return bodyFields.every(field => expected[field] === actual[field])
}

function sameState(expected: StateIdentity, actual: StateIdentity) {
  return expected.id === actual.id && expected.kind === actual.kind && expected.altitudeKm === actual.altitudeKm
    && sameBody(expected.body, actual.body)
}

function sameConnection(expected: ConnectionIdentity, actual: ConnectionIdentity) {
  return sameState(expected.from, actual.from) && sameState(expected.to, actual.to) && expected.sourceId === actual.sourceId
    && expected.forwardKind === actual.forwardKind && expected.reverseKind === actual.reverseKind
}

export function isPhysicalRequirementValues(value: unknown): value is RelayBodyData {
  if (!record(value)) return false
  const { radiusM, gravitationalParameter, atmosphereHeightM, sphereOfInfluenceM } = value
  return finite(radiusM) && radiusM >= 1 && radiusM <= 1e11
    && finite(gravitationalParameter) && gravitationalParameter > 0 && gravitationalParameter <= 1e30
    && finite(atmosphereHeightM) && atmosphereHeightM >= 0 && atmosphereHeightM <= 1e13
    && (!own(value, 'sphereOfInfluenceM') || finite(sphereOfInfluenceM) && sphereOfInfluenceM > radiusM && sphereOfInfluenceM <= 1e15)
}

function validOverrides(value: unknown) {
  return record(value) && Object.keys(value).length <= orbitalFields.length
    && Object.keys(value).every(key => orbitalFields.some(field => field === key && validOrbitalOverrideValue(field, value[key])))
}

function fingerprintIssue(value: unknown, prefix: string, path: string): PlanetaryCompatibilityIssue | undefined {
  if (typeof value !== 'string') return { code: 'invalid-configuration', path }
  if (!value.startsWith(prefix)) return { code: 'unsupported-configuration', path, reason: 'fingerprint' }
  if (!hexDigest.test(value.slice(prefix.length))) return { code: 'invalid-configuration', path }
}

/** Compare expected facts with one prepared pack. Incompatibilities are reported without changing inputs. */
export function checkPlanetaryCompatibility(input: unknown, context?: PlanetaryCompatibilityContext): PlanetaryCompatibilityResult {
  const issues: PlanetaryCompatibilityIssue[] = []
  const reject = (issue: PlanetaryCompatibilityIssue): PlanetaryCompatibilityResult => ({ status: 'incompatible', issues: [issue] })
  const invalid = (path: string) => { issues.push({ code: 'invalid-configuration', path }) }
  if (!record(input) || !own(input, 'version') || !Number.isInteger(input.version)) {
    return reject({ code: 'invalid-configuration', path: 'version' })
  }
  if (input.version !== PLANETARY_COMPATIBILITY_VERSION) {
    return reject({ code: 'unsupported-configuration', path: 'version', reason: 'version' })
  }
  const identity = input.identity
  if (!record(identity) || (identity.kind !== 'built-in' && identity.kind !== 'custom') || !isPlanetPackIdentifier(identity.packId)) {
    return reject({ code: 'invalid-configuration', path: 'identity' })
  }
  for (const [field, prefix] of [['planningFingerprint', packFingerprintPrefix], ['referenceFingerprint', referenceFingerprintPrefix]] as const) {
    const issue = fingerprintIssue(identity[field], prefix, `identity.${field}`)
    if (issue) issues.push(issue)
  }
  for (const [key, limit] of Object.entries(referenceLists)) {
    if (own(input, key) && (!Array.isArray(input[key]) || input[key].length > limit)) invalid(key)
  }
  if (issues.length) return { status: 'incompatible', issues }
  if (context?.identity.packId !== identity.packId || context.identity.kind !== identity.kind) {
    return reject({ code: 'missing-pack', kind: identity.kind, packId: identity.packId })
  }
  const current = context
  const rows = input
  if (identity.planningFingerprint !== context.identity.planningFingerprint) issues.push({
    code: identity.kind === 'custom' ? 'changed-custom-pack' : 'changed-built-in-data', packId: identity.packId,
    expected: identity.planningFingerprint as string, actual: context.identity.planningFingerprint,
  })
  if (identity.referenceFingerprint !== context.identity.referenceFingerprint) issues.push({
    code: 'changed-reference-data', packId: identity.packId,
    expected: identity.referenceFingerprint as string, actual: context.identity.referenceFingerprint,
  })

  function checkBody(expected: BodyIdentity, path: string) {
    const actual = current.body(expected.id)
    if (!actual) issues.push({ code: 'missing-body', id: expected.id, path })
    else if (!sameBody(expected, actual)) issues.push({ code: 'incompatible-body', id: expected.id, path })
    else return true
    return false
  }

  function checkRows(key: keyof typeof referenceLists, check: (row: unknown, path: string) => void) {
    if (!own(rows, key)) return
    for (const [index, row] of (rows[key] as unknown[]).entries()) check(row, `${key}[${index}]`)
  }

  function unique(seen: Set<string>, id: string, path: string) {
    if (seen.has(id)) {
      issues.push({ code: 'invalid-configuration', path, reason: 'duplicate' })
      return false
    }
    seen.add(id)
    return true
  }

  checkRows('bodies', (row, path) => {
    if (!isBody(row)) invalid(path)
    else checkBody(row, path)
  })
  checkRows('states', (row, path) => {
    if (!isState(row)) return invalid(path)
    const actual = context.state(row.id)
    checkBody(row.body, `${path}.body`)
    if (!actual) issues.push({ code: 'missing-state', id: row.id, path })
    else if (!sameState(row, actual)) issues.push({ code: 'incompatible-state', id: row.id, path })
  })
  const seenConnections = new Set<string>()
  checkRows('connections', (row, path) => {
    if (!record(row) || !isConnection(row.connection)) return invalid(path)
    const { connection: expected } = row
    if (!unique(seenConnections, expected.id, path)) return
    const actual = context.connection(expected.id)
    if (!actual) issues.push({ code: 'missing-connection', id: expected.id, path })
    else if (!sameConnection(expected, actual)) issues.push({ code: 'incompatible-connection', id: expected.id, path })
    for (const direction of ['forward', 'reverse'] as const) {
      const value = row[direction]
      const details = { id: expected.id, direction, path: `${path}.${direction}` }
      if (!own(row, direction) || value !== null && !isConnectionAllowanceCost(value)) {
        issues.push({ code: 'incompatible-allowance', ...details, reason: 'invalid-value' })
      } else if (value !== null && context.hasManeuver(connectionAllowanceEdgeId(expected.id, direction))) {
        issues.push({ code: 'incompatible-allowance', ...details, reason: 'maneuver-id-conflict' })
      }
    }
  })
  const seenPhysical = new Set<string>()
  checkRows('physical', (row, path) => {
    if (!record(row) || !isBody(row.body) || (row.mode !== 'effective' && row.mode !== 'reference')) return invalid(path)
    if (!isPhysicalRequirementValues(row.values)) return invalid(`${path}.values`)
    const { body, values } = row
    if (!unique(seenPhysical, body.id, path) || !checkBody(body, `${path}.body`)) return
    const preset = context.physicalReference(body.id)
    if (body.kind !== 'planet' && body.kind !== 'moon' || row.mode === 'reference' && !preset) {
      issues.push({ code: 'incompatible-physical-reference', id: body.id, path, reason: 'unavailable' })
    } else if (row.mode === 'reference' && preset && physicalFields.some(field => values[field] !== preset.values[field])) {
      issues.push({ code: 'incompatible-physical-reference', id: body.id, path, reason: 'changed' })
    }
  })
  const seenOrbital = new Set<string>()
  checkRows('orbital', (row, path) => {
    if (!record(row) || !isBody(row.body)) return invalid(path)
    const { body } = row
    const fingerprintError = fingerprintIssue(row.referenceFingerprint, referenceFingerprintPrefix, `${path}.referenceFingerprint`)
    if (fingerprintError) issues.push(fingerprintError)
    if (own(row, 'overrides') && !validOverrides(row.overrides)) invalid(`${path}.overrides`)
    if (own(row, 'fixedTrueAnomalyDeg') && !finite(row.fixedTrueAnomalyDeg)) invalid(`${path}.fixedTrueAnomalyDeg`)
    if (!unique(seenOrbital, body.id, path) || !checkBody(body, `${path}.body`)) return
    const current = context.orbitalReference(body.id)
    if (!current) issues.push({ code: 'incompatible-orbital-reference', id: body.id, path, reason: 'unavailable' })
    else if (!fingerprintError && current.referenceFingerprint !== row.referenceFingerprint) {
      issues.push({ code: 'incompatible-orbital-reference', id: body.id, path, reason: 'changed' })
    } else if (body.parentId === null && (own(row, 'fixedTrueAnomalyDeg') || record(row.overrides) && Object.keys(row.overrides).length)) {
      issues.push({ code: 'incompatible-orbital-reference', id: body.id, path, reason: 'no-parent' })
    }
  })
  return issues.length ? { status: 'incompatible', issues } : { status: 'compatible' }
}
