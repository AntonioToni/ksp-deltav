import { numericDraft, relayBodyInput, type BodyDraft, type PlanningState } from '../planning/state'
import type { CelestialBody } from '../types/planner'
import { applyOrbitalOverrides, orbitalElementFields } from '../utils/orbitalOverrides'
import { MAX_ORBIT_AXIS_M } from '../utils/orbitalGeometry'
import { isPhysicalRequirementValues } from '../utils/planetaryCompatibility'
import type { BodyFact } from './bodyRecord'
import type { PlanetarySystem } from './planetarySystem'

// Use the workspace's own units for comparisons. Never parse formatted display values.
function display(value: number | undefined, unit: string) {
  if (value === undefined || !Number.isFinite(value)) return 'Not supplied'
  return String(value) + (unit === '°' || !unit ? unit : ' ' + unit)
}

function networkDifferences(system: PlanetarySystem, body: CelestialBody, draft: BodyDraft): BodyFact[] {
  const values = relayBodyInput(draft)
  if (!isPhysicalRequirementValues(values)) return []
  const reviewed = system.references.relayPreset(body.id)
  const adopted = draft.adoptedPreset
  const match = adopted && system.references.matchingRelayPreset(body.id)
  if (adopted && (!match || reviewed || !isPhysicalRequirementValues(adopted)
    || adopted.bodyId !== body.id || adopted.parentBodyId !== body.parentId || adopted.sourceId !== match.preset.sourceId
    || adopted.radiusM !== match.preset.radiusM || adopted.gravitationalParameter !== match.preset.gravitationalParameter
    || adopted.atmosphereHeightM !== match.preset.atmosphereHeightM || adopted.sphereOfInfluenceM !== match.preset.sphereOfInfluenceM)) return []
  const preset = reviewed ?? adopted
  if (!preset && !draft.edited) return []

  // Match RelayPlannerDialog's baseline comparisons in km, including optional SOI removal.
  const fields = [
    ['Body radius', numericDraft(draft.radius), preset && preset.radiusM / 1000, 'km'],
    ['Atmosphere height', numericDraft(draft.atmosphere), preset && preset.atmosphereHeightM / 1000, 'km'],
    ['Gravitational parameter', values.gravitationalParameter, preset?.gravitationalParameter, 'm³/s²'],
    ['Sphere of influence', draft.soi.trim() ? numericDraft(draft.soi) : undefined, preset && preset.sphereOfInfluenceM / 1000, 'km'],
  ] as const
  return fields.flatMap(([label, current, previous, unit]) => {
    if (!match && current === previous) return []
    const origin = match ? 'Adopted ' + match.pack.name + ' preset' : reviewed ? 'Reference' : 'Custom body'
    const detail = current === previous ? origin
      : (preset ? origin + ' ' + display(previous, unit) + ' · ' : '') + 'Network edit'
    return [{ label: 'Network · ' + label, value: display(current, unit), detail }]
  })
}

export function bodyDifferences(system: PlanetarySystem, body: CelestialBody, state: PlanningState): BodyFact[] {
  const draft = state.relay?.profiles.get(body.id)
  const differences = draft && (body.kind === 'planet' || body.kind === 'moon')
    ? networkDifferences(system, body, draft) : []
  const signals = state.signals
  if (!signals || body.parentId === null || signals.geometry === 'manual' || signals.geometry === 'manual-distance') return differences
  const edits = signals.orbitalDrafts
  const fields = edits.get(body.id)
  if (!fields) return differences

  // Actual geometry rejects global draft errors. Circular geometry uses the
  // selected orbit's axis and timing, ignoring stored shape and orientation.
  const { semiMajorAxisM, periodS, epochS, meanAnomalyAtEpochRad } = fields
  const active = signals.geometry === 'actual' ? edits
    : new Map([[body.id, { semiMajorAxisM, periodS, epochS, meanAnomalyAtEpochRad }]])
  const reference = system.catalog.bodies.find(item => item.id === body.id)?.orbit
  const result = applyOrbitalOverrides(system.catalog.bodies, active)
  const effective = result.bodies.find(item => item.id === body.id)?.orbit
  if (result.errors.length || !effective) return differences
  if (semiMajorAxisM !== undefined && ((effective.semiMajorAxisM ?? 0) > MAX_ORBIT_AXIS_M
    || (effective.periodS ?? 0) <= 0)) return differences
  for (const { key, label, unit, scale } of orbitalElementFields) {
    const current = effective[key]
    const before = reference?.[key]
    if (current === undefined || !Number.isFinite(current) || current === before) continue
    const derived = key === 'periodS' && fields.periodS === undefined
    const origin = derived ? 'Derived from edited axis and parent μ' : 'Signals edit'
    differences.push({
      label: 'Signals · ' + label,
      value: display(fields[key] === undefined ? current / scale : numericDraft(fields[key]), unit),
      detail: before === undefined ? origin : 'Reference ' + display(before / scale, unit) + ' · ' + origin,
    })
  }
  return differences
}
