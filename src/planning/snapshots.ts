import { planetPacks } from '../data/planetPacks'
import type { PlanetPack } from '../types/planner'
import { parsePlanetPackJson } from '../utils/planetPackImport'
import {
  checkPlanetaryCompatibility, preparePlanetaryCompatibility,
  type PlanetaryCompatibilityContext, type PlanetaryCompatibilityIssue, type PlanetaryRequirements,
} from '../utils/planetaryCompatibility'
import { validatePlanningConsumers, type ConsumerIssue } from './snapshotConsumers'
import { captureRequirements, planningDependencies, verifyCoverage, type CoverageIssue } from './snapshotDependencies'
import { decodePlanningInputs, encodePlanningInputs, isRecord, type SnapshotInputs } from './snapshotInputs'
import { defaultMission, type PlanningState } from './state'

export const PLANNING_SNAPSHOT_VERSION = 1
export type SnapshotVersion = 1 | 2
export const isSnapshotVersion = (value: unknown): value is SnapshotVersion => value === 1 || value === 2

interface Snapshot {
  version: SnapshotVersion
  inputs: SnapshotInputs
  requirements: PlanetaryRequirements
}

export interface WorkingPlanningDraft extends Snapshot {
  kind: 'ksp-deltav-working'
}

export const planSections = ['mission', 'relay', 'signals'] as const
export type PlanSection = typeof planSections[number]

export function initializedSections(state: PlanningState) {
  return planSections.filter(section => state[section] !== undefined)
}

function validSections(value: unknown): value is PlanSection[] {
  return Array.isArray(value) && value.length > 0 && value.length <= planSections.length
    && new Set(value).size === value.length && value.every(section => planSections.includes(section))
}

export interface PortablePlanningPlan extends Omit<Snapshot, 'inputs'> {
  sections: PlanSection[]
  inputs: Partial<SnapshotInputs>
  kind: 'ksp-deltav-plan'
  customPack?: PlanetPack
}

export interface NamedPlanningSnapshot {
  kind: 'ksp-deltav-named'
  version: SnapshotVersion
  id: string
  name: string
  draft: WorkingPlanningDraft
}

export type PlanningSnapshot = WorkingPlanningDraft | PortablePlanningPlan

export type PlanningSnapshotIssue =
  | { code: 'invalid-snapshot' | 'unsupported-version'; path: string }
  | { code: 'planetary-compatibility'; issue: PlanetaryCompatibilityIssue }
  | CoverageIssue
  | ConsumerIssue

type SnapshotResult<T> =
  | { status: 'valid'; value: T }
  | { status: 'invalid'; issues: readonly PlanningSnapshotIssue[] }

interface PreparedPack {
  pack: PlanetPack
  context: PlanetaryCompatibilityContext
}

const invalid = (path: string) => ({ status: 'invalid', issues: [{ code: 'invalid-snapshot', path }] } as const)
const planetaryIssue = (issue: PlanetaryCompatibilityIssue) => ({
  status: 'invalid', issues: [{ code: 'planetary-compatibility', issue }],
} as const)

const builtInPreparation = new Map<string, Promise<SnapshotResult<PreparedPack>>>()
const customPreparation = new WeakMap<PlanetPack, { json: string; result: Promise<SnapshotResult<PreparedPack>> }>()

async function preparePack(id: string, custom?: PlanetPack): Promise<SnapshotResult<PreparedPack>> {
  const builtIn = planetPacks.find(pack => pack.id === id)
  if (builtIn) {
    if (custom) return invalid('customPack')
    const cached = builtInPreparation.get(id)
    if (cached) return cached
    const preparation = preparePlanetaryCompatibility({ kind: 'built-in', packId: id }).then(result => {
      if (result.status === 'ready') return { status: 'valid', value: { pack: builtIn, context: result.context } } as const
      builtInPreparation.delete(id)
      return planetaryIssue(result.issue)
    })
    builtInPreparation.set(id, preparation)
    return preparation
  }
  if (!custom || custom.id !== id) return planetaryIssue({ code: 'missing-pack', kind: 'custom', packId: id })
  let json: string
  try { json = JSON.stringify(custom) }
  catch { return invalid('customPack') }
  const cached = customPreparation.get(custom)
  if (cached?.json === json) return cached.result
  const parsed = parsePlanetPackJson(json)
  if (parsed.status === 'error') {
    return planetaryIssue({ code: 'invalid-configuration', path: 'source.json', reason: 'invalid-pack', errors: parsed.errors })
  }
  const result = preparePlanetaryCompatibility({ kind: 'custom', json }).then(prepared => {
    if (prepared.status === 'ready') return { status: 'valid', value: { pack: parsed.pack, context: prepared.context } } as const
    if (customPreparation.get(custom)?.json === json) customPreparation.delete(custom)
    return planetaryIssue(prepared.issue)
  })
  customPreparation.set(custom, { json, result })
  return result
}

function validateInputs(state: PlanningState, { pack, context }: PreparedPack, portable: boolean) {
  return validatePlanningConsumers(state, pack, context.identity.kind === 'built-in', portable)
}

async function capture(state: PlanningState, custom: PlanetPack | undefined, portable: boolean, includeMission = true) {
  const inputs = encodePlanningInputs(state)
  const version = state.signals?.relays.some(row => row.kind === 'orbit') ? 2 : PLANNING_SNAPSHOT_VERSION
  const copy = decodePlanningInputs(inputs, version)
  if (!copy) return invalid('inputs')
  const prepared = await preparePack(copy.mission.packId, custom)
  if (prepared.status === 'invalid') return prepared
  const { pack, context } = prepared.value
  const issues = validateInputs(copy, prepared.value, portable)
  const evidence = captureRequirements(planningDependencies(copy, pack, includeMission), context)
  if (issues.length || evidence.issues.length) return { status: 'invalid', issues: [...issues, ...evidence.issues] } as const
  const compatibility = checkPlanetaryCompatibility(evidence.requirements, context)
  if (compatibility.status === 'incompatible') {
    return { status: 'invalid', issues: compatibility.issues.map(issue => ({ code: 'planetary-compatibility', issue } as const)) } as const
  }
  return {
    status: 'valid', snapshot: { version, inputs, requirements: evidence.requirements },
    customPack: context.identity.kind === 'custom' ? pack : undefined,
  } as const
}

export async function captureWorkingDraft(state: PlanningState, custom?: PlanetPack): Promise<SnapshotResult<WorkingPlanningDraft>> {
  const result = await capture(state, custom, false)
  return result.status === 'invalid' ? result : { status: 'valid', value: { kind: 'ksp-deltav-working', ...result.snapshot } }
}

export function createNamedSnapshot(id: string, name: string, draft: WorkingPlanningDraft): NamedPlanningSnapshot {
  return { kind: 'ksp-deltav-named', version: draft.version, id, name, draft: structuredClone(draft) }
}

export async function capturePortablePlan(state: PlanningState, custom?: PlanetPack,
  selection: readonly PlanSection[] = initializedSections(state)): Promise<SnapshotResult<PortablePlanningPlan>> {
  if (!validSections(selection) || selection.some(section => !state[section])) return invalid('sections')
  const sections = planSections.filter(section => selection.includes(section))
  const mission = sections.includes('mission')
  const pack = custom ?? planetPacks.find(pack => pack.id === state.mission.packId)
  if (!pack || pack.id !== state.mission.packId) return invalid('pack')
  // Project before encoding, validating or collecting evidence. Never inspect omitted drafts.
  const projected = {
    mission: mission ? state.mission : defaultMission(pack, !custom),
    radio: sections.includes('relay') || sections.includes('signals') ? state.radio : undefined,
    relay: sections.includes('relay') ? state.relay : undefined,
    signals: sections.includes('signals') ? state.signals : undefined,
  }
  const result = await capture(projected, custom, true, mission)
  if (result.status === 'invalid') return result
  const inputs: Partial<SnapshotInputs> = result.snapshot.inputs
  if (!mission) delete inputs.mission
  return {
    status: 'valid', value: {
      kind: 'ksp-deltav-plan', ...result.snapshot, sections, inputs,
      ...(result.customPack && { customPack: structuredClone(result.customPack) }),
    },
  }
}

/**
 * Check a snapshot against a candidate already selected by the caller, or its
 * embedded pack for preview. Returns detached data and never installs a pack.
 */
export async function validatePlanningSnapshot(input: unknown, installedCustom?: PlanetPack): Promise<SnapshotResult<PlanningState>> {
  let snapshot: unknown
  try { snapshot = structuredClone(input) }
  catch { return invalid('snapshot') }
  if (!isRecord(snapshot) || (snapshot.kind !== 'ksp-deltav-working' && snapshot.kind !== 'ksp-deltav-plan')
    || typeof snapshot.version !== 'number' || !Number.isInteger(snapshot.version)) return invalid('snapshot')
  if (!isSnapshotVersion(snapshot.version)) return { status: 'invalid', issues: [{ code: 'unsupported-version', path: 'version' }] }
  const portable = snapshot.kind === 'ksp-deltav-plan'
  const inputs = snapshot.inputs
  if (!isRecord(inputs)) return invalid('inputs')
  const includeMission = Object.hasOwn(inputs, 'mission')
  if (portable) {
    const sections = snapshot.sections
    if (!validSections(sections) || planSections.some(key => sections.includes(key) !== Object.hasOwn(inputs, key))
      || Object.hasOwn(inputs, 'radio') !== (sections.includes('relay') || sections.includes('signals'))) return invalid('sections')
    if (Object.keys(snapshot).some(key => !['kind', 'version', 'sections', 'inputs', 'requirements', 'customPack'].includes(key))) return invalid('snapshot')
  } else if (!includeMission) return invalid('inputs')
  const identity = isRecord(snapshot.requirements) && snapshot.requirements.identity
  const packId = isRecord(inputs.mission) ? inputs.mission.packId : isRecord(identity) && identity.packId
  if (typeof packId !== 'string') return invalid('inputs')
  if (portable && !planetPacks.some(pack => pack.id === packId) && !snapshot.customPack) return invalid('customPack')
  let embedded: PreparedPack | undefined
  if (Object.hasOwn(snapshot, 'customPack')) {
    if (!portable || !isRecord(snapshot.customPack) || snapshot.customPack.id !== packId) return invalid('customPack')
    // Normal custom-pack validation, including its byte and collection limits.
    const result = await preparePack(packId, snapshot.customPack as unknown as PlanetPack)
    if (result.status === 'invalid') return result
    embedded = result.value
  }
  const result = installedCustom || !embedded
    ? await preparePack(packId, installedCustom)
    : { status: 'valid', value: embedded } as const
  if (result.status === 'invalid') return result
  const { pack, context } = result.value

  const state = decodePlanningInputs(includeMission ? inputs
    : { ...inputs, mission: defaultMission(pack, context.identity.kind === 'built-in') }, snapshot.version)
  if (!state) return invalid('inputs')

  // Check the sender's evidence against both contexts when an attachment and an
  // installed pack are supplied. A same-ID conflict is never silently resolved.
  const compatibilities = [checkPlanetaryCompatibility(snapshot.requirements, context)]
  if (embedded && embedded !== result.value) compatibilities.push(checkPlanetaryCompatibility(snapshot.requirements, embedded.context))
  const mismatches = compatibilities.flatMap(result => result.status === 'incompatible'
    ? result.issues.map(issue => ({ code: 'planetary-compatibility', issue } as const)) : [])
  if (mismatches.length) return { status: 'invalid', issues: mismatches }

  const coverage = verifyCoverage(snapshot.requirements as PlanetaryRequirements, planningDependencies(state, pack, includeMission))
  const issues = [...coverage, ...validateInputs(state, result.value, portable)]
  return issues.length ? { status: 'invalid', issues } : { status: 'valid', value: state }
}
