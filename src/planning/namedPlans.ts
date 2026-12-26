import { planetPacks } from '../data/planetPacks'
import { createPlanetaryReferenceResolver } from '../data/planetaryReferences'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import type { PlanetPack } from '../types/planner'
import { encodePlanningInputs, isRecord } from './snapshotInputs'
import { captureWorkingDraft, createNamedSnapshot, isSnapshotVersion, validatePlanningSnapshot, type NamedPlanningSnapshot, type WorkingPlanningDraft } from './snapshots'
import { defaultMission, defaultRadio, defaultRelay, initialRelayBody, defaultSignals, type PlanningState } from './state'
import type { PlanSource } from './workingPlanDatabase'

export const MAX_PLANS = 100
export const MAX_PLAN_NAME = 80
export const stalePlan = 'This plan changed or was deleted. Open the latest copy or use Save as.'
export const packChanged = 'Restore the original planet pack before using this plan.'

export interface NamedRecord extends NamedPlanningSnapshot {
  revision: string
  createdAt: number
  updatedAt: number
}

export function sourceOf({ id, revision, name }: NamedRecord): PlanSource {
  return { id, revision, name }
}

export function planNameError(name: string) {
  if (!name.trim()) return 'Enter a plan name.'
  if (name.trim().length > MAX_PLAN_NAME) return `Use at most ${MAX_PLAN_NAME} characters.`
  if (/\p{Cc}/u.test(name.trim())) return 'Remove control characters from the name.'
}

export function readNamedRecord(value: unknown): NamedRecord | undefined {
  if (!isRecord(value) || value.kind !== 'ksp-deltav-named' || !isSnapshotVersion(value.version)
    || typeof value.id !== 'string' || !value.id || typeof value.name !== 'string' || planNameError(value.name)
    || typeof value.revision !== 'string' || !value.revision
    || typeof value.createdAt !== 'number' || !Number.isSafeInteger(value.createdAt) || value.createdAt < 0
    || typeof value.updatedAt !== 'number' || !Number.isSafeInteger(value.updatedAt)
    || value.updatedAt < value.createdAt || value.updatedAt > 8.64e15
    || !isRecord(value.draft) || value.draft.kind !== 'ksp-deltav-working' || (isSnapshotVersion(value.draft.version) && value.draft.version !== value.version)) return
  return value as unknown as NamedRecord
}

export type NamedChange =
  | { kind: 'create'; name: string; draft: WorkingPlanningDraft }
  | { kind: 'update'; expected: PlanSource; draft: WorkingPlanningDraft }
  | { kind: 'rename' | 'duplicate'; expected: PlanSource; name: string }
  | { kind: 'delete'; expected: PlanSource }

export type ChangeResult = { error: string } | { saved: NamedRecord } | { deleted: string }

// Called synchronously on the actual records inside the read/write transaction.
export function planChange(rows: unknown[], change: NamedChange): ChangeResult {
  const prior = change.kind === 'create' ? undefined : readNamedRecord(rows.find(row => isRecord(row) && row.id === change.expected.id))
  if (change.kind !== 'create' && (!prior || prior.revision !== change.expected.revision)) return { error: stalePlan }
  if (change.kind === 'delete') return { deleted: change.expected.id }
  const creating = change.kind === 'create' || change.kind === 'duplicate'
  if (creating && rows.length >= MAX_PLANS) return { error: `This browser holds up to ${MAX_PLANS} plans. Delete a plan to make room.` }
  const name = change.kind === 'update' ? prior!.name : change.name.trim()
  const error = planNameError(name)
  if (error) return { error }
  const id = creating ? crypto.randomUUID() : prior!.id
  if (rows.some(row => isRecord(row) && row.id !== id && typeof row.name === 'string'
    && row.name.trim().toLowerCase() === name.toLowerCase())) return { error: 'That name is already in use. Choose another.' }
  const draft = 'draft' in change ? change.draft : prior!.draft
  const now = Date.now()
  return { saved: {
    ...createNamedSnapshot(id, name, draft), revision: crypto.randomUUID(),
    createdAt: creating ? now : prior!.createdAt, updatedAt: creating ? now : Math.max(now, prior!.updatedAt),
  } }
}

export function newPlan(pack: PlanetPack): PlanningState {
  return { mission: defaultMission(pack, planetPacks.includes(pack)) }
}

// Compare encoded inputs, including raw text and policy flags, never derived altitudes.
// Map iteration and object key order carry no meaning. Route and relay arrays do.
function comparisonKeys(state: PlanningState) {
  const { relay, signals, mission, radio } = encodePlanningInputs(state)
  relay?.profiles.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  signals?.relayLoadouts.sort(([a], [b]) => a - b)
  for (const map of [signals?.orbitalDrafts, signals?.fixedAngles]) map?.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  const key = (slice: unknown) => JSON.stringify(slice, (_, value: unknown) =>
    isRecord(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value)
  return { mission: key(mission), radio: key(radio), relay: key(relay), signals: key(signals) }
}

function changedSections(state: PlanningState, pack: PlanetPack, baseline: PlanningState) {
  const expected = { ...baseline }
  // Visiting CommNet and Signals seeds defaults. Only expand absent slices for comparison.
  const initialId = pack.nodes.find(node => node.id === baseline.mission.endId)?.bodyId ?? pack.transferHubBodyId ?? null
  if (state.radio && !expected.radio) expected.radio = defaultRadio(pack.id)
  if (state.relay && !expected.relay && expected.radio) {
    const refs = createPlanetaryReferenceResolver(pack)
    const bodies = pack.bodies.filter(body => body.kind === 'planet' || body.kind === 'moon')
    const body = initialRelayBody(bodies, initialId, pack.transferHubBodyId)
    expected.relay = defaultRelay(body, body && refs.relayPreset(body.id), expected.radio,
      refs.configuration?.basePackId === 'opm' && expected.radio.extendOpmDsn)
  }
  if (state.signals && !expected.signals) {
    const catalog = getSignalOrbitalCatalog(pack)
    expected.signals = defaultSignals(catalog.bodies.filter(body => catalog.selectableBodyIds.includes(body.id)), pack.transferHubBodyId, initialId,
      state.signals.positionMode)
  }
  const current = comparisonKeys(state)
  const defaults = comparisonKeys(expected)
  return (['mission', 'radio', 'relay', 'signals'] as const).filter(section => current[section] !== defaults[section])
}

export function hasPlanChanges(state: PlanningState, pack: PlanetPack, baseline = newPlan(pack)) {
  return baseline.mission.packId !== state.mission.packId || changedSections(state, pack, baseline).length > 0
}

export function changedCommunicationSections(state: PlanningState, pack: PlanetPack) {
  return changedSections(state, pack, { mission: state.mission }).filter(section => section !== 'mission')
}


type InstalledPack = (id: string) => PlanetPack | undefined

export async function inspectPlan(value: unknown, installed: InstalledPack) {
  const record = readNamedRecord(value)
  if (!record) return { problem: 'Unreadable or unsupported saved record.' } as const
  const inputs: unknown = record.draft.inputs
  const id = isRecord(inputs) && isRecord(inputs.mission) && typeof inputs.mission.packId === 'string' ? inputs.mission.packId : ''
  const custom = installed(id)
  const checked = await validatePlanningSnapshot(record.draft, custom)
  if (checked.status === 'invalid') {
    const problem = checked.issues.some(item => item.code === 'unsupported-version') ? 'Unsupported plan version.'
      : checked.issues.some(item => item.code === 'planetary-compatibility' && item.issue.code === 'missing-pack')
        ? `Install the original planet pack “${id}”.`
        : checked.issues.some(item => item.code === 'planetary-compatibility' && item.issue.code === 'changed-custom-pack')
          ? packChanged : 'Invalid plan or incompatible planetary data. Keep this copy for recovery.'
    return { record, problem } as const
  }
  const pack = custom ?? planetPacks.find(pack => pack.id === id)!
  return { record, state: checked.value, pack, custom } as const
}

export type PlanRow = Awaited<ReturnType<typeof inspectPlan>>

export async function captureNamedDraft(state: PlanningState, pack: PlanetPack, installed: InstalledPack) {
  const custom = planetPacks.includes(pack) ? undefined : pack
  const capture = await captureWorkingDraft(state, custom)
  if (capture.status === 'invalid') throw new Error('These planning inputs could not be saved.')
  if (custom) {
    const copy = installed(pack.id)
    if (!copy || (await validatePlanningSnapshot(capture.value, copy)).status !== 'valid' || installed(pack.id) !== copy) {
      throw new Error('Install a matching copy of this custom pack before saving.')
    }
  }
  return capture.value
}
