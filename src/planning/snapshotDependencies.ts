import { getRadioProfile } from '../data/radioProfiles'
import type { OrbitalElements } from '../types/orbital'
import type { PlanetPack } from '../types/planner'
import { orbitalElementFields, validOrbitalOverrideValue } from '../utils/orbitalOverrides'
import {
  isPhysicalRequirementValues, type ConnectionRequirement, type OrbitalRequirement, type PhysicalRequirement,
  type PlanetaryCompatibilityContext, type PlanetaryRequirements,
} from '../utils/planetaryCompatibility'
import type { BodyIdentity, StateIdentity } from '../utils/planetaryIdentity'
import { numericDraft, relayBodyInput, type PlanningState } from './state'

type OrbitalValues = Pick<OrbitalRequirement, 'overrides' | 'fixedTrueAnomalyDeg'>

export interface CoverageIssue {
  code: 'missing-requirement' | 'duplicate-requirement' | 'contradictory-requirement' | 'orphan-requirement' | 'missing-dependency'
  path: string
  id: string
}

interface Dependencies {
  bodies: Set<string>
  states: Set<string>
  connections: Map<string, Pick<ConnectionRequirement, 'forward' | 'reverse'>>
  physical: Map<string, { values: PhysicalRequirement['values']; effective: boolean }>
  orbital: Map<string, OrbitalValues>
}

/** Collect the dependencies of retained inputs, even when their controls are hidden or inactive. */
export function planningDependencies(state: PlanningState, pack: PlanetPack, includeMission = true): Dependencies {
  const { mission, relay, signals, radio } = state
  const bodies = new Set(includeMission ? mission.atmosphericPlan.map(row => row.bodyId) : [])
  const states = new Set([mission.startId, ...mission.waypointIds, mission.endId].filter(id => id !== null))
  const connections = new Map(mission.connectionPlan.map(row => [row.connectionId, { forward: row.forward, reverse: row.reverse }]))
  const physical: Dependencies['physical'] = new Map()
  const orbital = new Map<string, OrbitalValues>()

  if (radio && getRadioProfile(radio.radioId).kerbalism && pack.transferHubBodyId) bodies.add(pack.transferHubBodyId)
  if (relay?.bodyId) bodies.add(relay.bodyId)
  for (const [id, draft] of relay?.profiles ?? []) {
    bodies.add(id)
    const values = relayBodyInput(draft)
    if (isPhysicalRequirementValues(values)) physical.set(id, { values, effective: draft.edited || Boolean(draft.adoptedPreset) })
  }

  if (signals) {
    const ids = new Set([
      signals.aId, signals.bId, signals.sweepBodyId, ...signals.relays.map(relay => relay.kind === 'orbit' ? relay.orbit.parentId : relay.bodyId),
      ...signals.orbitalDrafts.keys(), ...signals.fixedAngles.keys(),
    ].filter(Boolean))
    for (const id of ids) {
      bodies.add(id)
      const draft = signals.orbitalDrafts.get(id)
      const overrides: Partial<OrbitalElements> = {}
      for (const { key, scale } of orbitalElementFields) {
        const raw = draft?.[key]
        const value = raw === undefined ? NaN : numericDraft(raw) * scale
        if (validOrbitalOverrideValue(key, value)) overrides[key] = value
      }
      const angle = signals.fixedAngles.get(id)
      const fixedTrueAnomalyDeg = angle === undefined ? NaN : numericDraft(angle)
      orbital.set(id, {
        ...(Object.keys(overrides).length > 0 && { overrides }),
        ...(Number.isFinite(fixedTrueAnomalyDeg) && { fixedTrueAnomalyDeg }),
      })
    }
  }

  return { bodies, states, connections, physical, orbital }
}

export function captureRequirements(dependencies: Dependencies, context: PlanetaryCompatibilityContext) {
  const issues: CoverageIssue[] = []
  function collect<T, R>(keys: Iterable<T>, get: (key: T) => R | undefined, id: (key: T) => string, path: string): R[] {
    const records: R[] = []
    for (const key of keys) {
      const row = get(key)
      if (row === undefined) issues.push({ code: 'missing-dependency', path, id: id(key) })
      else records.push(row)
    }
    return records
  }
  const requirements: PlanetaryRequirements = {
    version: 1, identity: context.identity,
    bodies: collect(dependencies.bodies, context.body, id => id, 'bodies'),
    states: collect(dependencies.states, context.state, id => id, 'states'),
    connections: collect(dependencies.connections, ([id, values]) => {
      const connection = context.connection(id)
      return connection && { connection, ...values }
    }, ([id]) => id, 'connections'),
    physical: collect(dependencies.physical, ([id, { values, effective }]) => {
      const body = context.body(id)
      const reference = context.physicalReference(id)
      return body && (!effective && reference && samePhysical(reference.values, values) ? reference : { body, mode: 'effective', values })
    }, ([id]) => id, 'physical'),
    orbital: collect(dependencies.orbital, ([id, values]) => {
      const reference = context.orbitalReference(id)
      return reference && { ...reference, ...values }
    }, ([id]) => id, 'orbital'),
  }
  return { requirements, issues }
}

function samePhysical(a: PhysicalRequirement['values'], b: PhysicalRequirement['values']) {
  return a.radiusM === b.radiusM && a.gravitationalParameter === b.gravitationalParameter
    && a.atmosphereHeightM === b.atmosphereHeightM && a.sphereOfInfluenceM === b.sphereOfInfluenceM
}

function sameOrbital(a: OrbitalValues, b: OrbitalValues) {
  return a.fixedTrueAnomalyDeg === b.fixedTrueAnomalyDeg
    && orbitalElementFields.every(({ key }) => a.overrides?.[key] === b.overrides?.[key])
}

/** Apply only after #105 validates the actual evidence supplied in the snapshot. */
export function verifyCoverage(requirements: PlanetaryRequirements, expected: Dependencies): CoverageIssue[] {
  const issues: CoverageIssue[] = []
  function verify<T, V>(path: string, rows: readonly T[], expected: ReadonlyMap<string, V>,
    identify: (row: T) => string, agrees: (row: T, value: V) => boolean) {
    const seen = new Set<string>()
    for (const row of rows) {
      const id = identify(row)
      const value = expected.get(id)
      if (seen.has(id)) issues.push({ code: 'duplicate-requirement', path, id })
      else if (value === undefined) issues.push({ code: 'orphan-requirement', path, id })
      else if (!agrees(row, value)) issues.push({ code: 'contradictory-requirement', path, id })
      seen.add(id)
    }
    for (const id of expected.keys()) {
      if (!seen.has(id)) issues.push({ code: 'missing-requirement', path, id })
    }
  }

  const keys = (ids: Set<string>) => new Map([...ids].map(id => [id, true] as const))
  const identify = (row: BodyIdentity | StateIdentity) => row.id
  verify('bodies', requirements.bodies ?? [], keys(expected.bodies), identify, () => true)
  verify('states', requirements.states ?? [], keys(expected.states), identify, () => true)
  verify('connections', requirements.connections ?? [], expected.connections, row => row.connection.id,
    (row, value) => row.forward === value.forward && row.reverse === value.reverse)
  verify('physical', requirements.physical ?? [], expected.physical, row => row.body.id,
    (row, input) => (!input.effective || row.mode === 'effective') && samePhysical(row.values, input.values))
  verify('orbital', requirements.orbital ?? [], expected.orbital, row => row.body.id, sameOrbital)
  return issues
}
