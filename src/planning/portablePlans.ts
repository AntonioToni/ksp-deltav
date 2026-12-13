import { planetPacks } from '../data/planetPacks'
import type { PlanetPack } from '../types/planner'
import { parsePlanetPackJson, saveCustomPacks, validateCustomPackAddition } from '../utils/customPacks'
import { readInstalledPacks } from './browserWorkingPlan'
import { isRecord } from './snapshotInputs'
import { validatePlanningSnapshot, type PlanningSnapshotIssue, type PortablePlanningPlan } from './snapshots'
import type { PlanningState } from './state'

export function planProblem(issues: readonly PlanningSnapshotIssue[]) {
  const first = issues[0]
  if (first?.code === 'unsupported-version') return 'Unsupported plan version. Ask for a version 1 export.'
  if (first?.code === 'invalid-input') {
    if (first.path === 'signals.calendarDraft') return 'Complete the Signals calendar date or exclude Signals.'
    const field = first.path.replace('relay.', 'Network.').replace('signals.', 'Signals.').replace('radio.', 'Radio.')
      .replace('.', ' · ').replace(/([a-z])([A-Z])/g, '$1 $2')
    return `Check ${field.slice(0, 80)} or exclude the affected section.`
  }
  if (first?.code === 'planetary-compatibility') return 'Incompatible planetary data. Check the original pack and planner version.'
  if (first?.code === 'invalid-snapshot') {
    if (first.path === 'sections') return 'The selected sections and their inputs do not match.'
    if (first.path === 'customPack') return 'A custom plan needs its original planet pack embedded in the file.'
    return 'Invalid or incomplete planning inputs. Check the export.'
  }
  return 'The planetary requirements do not match the included inputs. Request a fresh export.'
}

export interface Preview {
  plan: PortablePlanningPlan
  state: PlanningState
  pack: PlanetPack
  install: boolean
  blocked?: string
}

type PackList = ReturnType<typeof readInstalledPacks>
const packConflict = 'A different pack with this ID is already installed. Review it in Planet packs before importing.'
const changed = 'Planet packs changed during preview. Reopen the file to check again.'

export async function inspectPortable(input: unknown, fromLink: boolean, local: PackList, installed: PackList): Promise<Preview> {
  if (!isRecord(input) || input.kind !== 'ksp-deltav-plan') {
    if (isRecord(input) && Array.isArray(input.bodies) && Array.isArray(input.nodes)) {
      throw new Error('This is a planet pack. Import it in Planet packs → Custom packs.')
    }
    if (isRecord(input) && (input.kind === 'ksp-deltav-working' || input.kind === 'ksp-deltav-named' || 'draft' in input)) {
      throw new Error('This is a local record. Use Share / Export to create a portable plan.')
    }
    throw new Error('Expected a portable KSP Delta-V plan.')
  }
  if (fromLink && 'customPack' in input) throw new Error('Custom planet packs require a JSON file.')
  let embedded: PlanetPack | undefined
  if ('customPack' in input) {
    const parsed = parsePlanetPackJson(JSON.stringify(input.customPack))
    if (parsed.status === 'error') throw new Error('Invalid embedded planet pack. Check its format and the 1 MiB limit.')
    embedded = parsed.pack
  }
  const result = await validatePlanningSnapshot(input)
  if (result.status === 'invalid') throw new Error(planProblem(result.issues))
  const plan = input as unknown as PortablePlanningPlan
  const state = result.value
  if (!embedded) return { plan, state, pack: planetPacks.find(pack => pack.id === state.mission.packId)!, install: false }

  const saved = installed.packs.find(pack => pack.id === embedded.id)
  const active = local.packs.find(pack => pack.id === embedded.id)
  const preview = { plan, state, pack: embedded, install: false }
  for (const candidate of new Set([saved, active])) {
    if (candidate && (await validatePlanningSnapshot(plan, candidate)).status !== 'valid') {
      return { ...preview, blocked: packConflict }
    }
  }
  if (saved) return { ...preview, pack: saved }
  // Never replace a partial/failed collection or discard session-only packs.
  if (installed.warning || local.warning || JSON.stringify(local.packs) !== JSON.stringify(installed.packs)) {
    return { ...preview, blocked: 'Check local storage and back up session packs in Planet packs before installing.' }
  }
  const problem = validateCustomPackAddition(embedded, installed.packs)
  return problem ? { ...preview, blocked: problem.slice(0, 160) } : { ...preview, install: true }
}

/** Called synchronously after a final compatibility check, inside the browser pack lock when available. */
export function acceptedPack(preview: Preview, installed: PackList) {
  if (!preview.plan.customPack) return
  if (installed !== readInstalledPacks()) throw new Error(changed)
  if (!preview.install) return preview.pack
  const packs = [...installed.packs, preview.pack]
  if (saveCustomPacks(window.localStorage, packs)) {
    throw new Error('Could not save this pack. Free browser storage and retry. Your working plan was kept.')
  }
  const saved = readInstalledPacks()
  if (saved.warning || JSON.stringify(saved.packs) !== JSON.stringify(packs)) throw new Error(changed)
  return saved.packs.at(-1)!
}
