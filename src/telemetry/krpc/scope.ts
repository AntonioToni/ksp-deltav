import type { GroupMode, Inventory, ObservationLimits } from '../provider'
import { batchBudget, gameLimits, requireTelemetry } from './policy.ts'

export type Scope = { readonly kind: 'full' | 'scoped' | 'validation'; readonly targets: readonly string[] }
export const full: Scope = Object.freeze({ kind: 'full', targets: Object.freeze([]) })
export interface Intent {
  readonly sessionId: string
  readonly systemId: string
  readonly revision: string
  readonly generation: number
  readonly scope: Scope
  readonly mode: GroupMode
  readonly ids: readonly string[] | null
}

export function intent(inventory: Inventory, generation: number, mode: GroupMode, ids: readonly string[] | null,
  scope = full): Intent {
  return { sessionId: inventory.sessionId, systemId: inventory.systemId, revision: inventory.configuration!.revision,
    generation, mode, ids, scope }
}

// Both ends derive this independently from the verified inventory. The caller
// can name reviewed targets, never set the measured list or the RPC ceiling.
export function resolveScope(inventory: Inventory, request: Intent, limits: ObservationLimits = gameLimits) {
  const { sessionId, systemId, revision, generation, scope, mode, ids } = request
  const { kind, targets } = scope
  const { bodies, vessels } = inventory
  requireTelemetry(sessionId === inventory.sessionId && systemId === inventory.systemId
    && revision && revision === inventory.configuration?.revision && Number.isSafeInteger(generation) && generation > 0)
  requireTelemetry(Object.hasOwn(gameLimits, mode) && (mode === 'detailed' || ids?.length)
    && (ids === null || Array.isArray(ids) && ids.length <= limits[mode] && new Set(ids).size === ids.length)
    && Array.isArray(targets) && targets.length <= 6 && new Set(targets).size === targets.length, 'inventory')
  requireTelemetry(kind === 'full' ? !targets.length
    : kind === 'validation' ? targets.length && ids?.length === 0
    : kind === 'scoped' && ids?.length && mode !== 'background', 'inventory')

  const required = new Set<string>()
  function add(id: string | undefined) {
    requireTelemetry(id, 'inventory')
    let current: string | null = id
    while (current && !required.has(current)) {
      const row = bodies.find(b => b.id === current)
      requireTelemetry(row, 'inventory')
      required.add(current)
      current = row.parentId
    }
  }
  for (const id of targets) add(bodies.find(b => b.referenceId === id)?.id)
  const indices = (ids ?? []).map(id => {
    const index = vessels.findIndex(v => v.id === id)
    requireTelemetry(index >= 0, 'inventory')
    if (mode !== 'background') add(vessels[index]!.parentId)
    return index
  })
  const measured = ids === null ? [] : bodies.filter(b => mode === 'background'
    ? b.parentId === null : kind === 'full' || required.has(b.id))
  requireTelemetry(!ids || measured.length && measured[0]!.parentId === null, 'inventory')
  requireTelemetry(kind !== 'validation' || measured.length <= 12, 'inventory')
  return {
    kind, measured, indices, calls: batchBudget(measured.length, mode === 'background', ids?.length ?? null),
    purpose: mode === 'background' ? 'background' : !ids ? 'clock' : !ids.length ? 'bodies' : mode,
  } as const
}
