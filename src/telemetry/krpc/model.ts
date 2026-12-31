import type { Vector3 } from '../../types/orbital'
import { addVectors, orbitalLineage, orbitalPositionAtUT, sharedOrbitalFrame, subtractVectors } from '../../utils/orbitalGeometry'
import type { Inventory } from '../provider'
import { orbitalVelocity, projection } from './geometry'
import { requireTelemetry } from './policy'
import { verifySystem } from './systems'

const origin: Vector3 = Object.freeze({ x: 0, y: 0, z: 0 })
export type SessionModel = ReturnType<typeof createModel>

/** Recheck the structured clone against pinned facts. Never use a saved pack
 * or substitute reference elements for effective ones. Only canonical keys
 * address calculated geometry. Runtime handles stay on the measured side. */
export function createModel(inventory: Inventory) {
  const { configuration, calendar, systemId, sessionId } = inventory
  requireTelemetry(configuration && configuration.revision.trim() && sessionId.trim() && inventory.coverage?.complete)
  const { basis, revision, rotationS } = configuration
  projection(basis)
  const { bodies: checked, profile } = verifySystem(inventory.bodies, rotationS, systemId)
  requireTelemetry(calendar === profile.calendar)
  const canonical = new Map(checked.map(b => [b.id, b.referenceId]))
  const bodies = Object.freeze(checked.map((b, i) => {
    const source = inventory.bodies[i]!
    requireTelemetry(source.id === b.id && source.referenceId === b.referenceId, 'incompatible')
    return Object.freeze({
      id: b.referenceId, runtimeId: b.id, name: b.name,
      parentBodyId: b.parentId === null ? null : canonical.get(b.parentId)!,
      radiusM: b.radiusM!, gravitationalParameter: b.gravitationalParameter!,
      orbit: b.orbit && Object.freeze({ ...b.orbit }),
    })
  }))
  const byId = new Map(bodies.map(b => [b.id, b]))
  const lines = new Map(bodies.map(b => [b.id, orbitalLineage(byId, b.id)]))
  const root = bodies[0]!.id
  for (const line of lines.values()) requireTelemetry(line.at(-1) === root, 'incompatible')

  let active = true
  function evaluate(utS: number) {
    requireTelemetry(active && Number.isFinite(utS))
    const local = new Map<string, { positionM: Vector3; velocityMps: Vector3 }>()
    function sum(edges: readonly string[]) {
      let positionM = origin
      let velocityMps = origin
      for (const id of edges) {
        let delta = local.get(id)
        if (!delta) {
          const orbit = byId.get(id)!.orbit!
          delta = { positionM: orbitalPositionAtUT(orbit, utS), velocityMps: orbitalVelocity(orbit, utS) }
          local.set(id, delta)
        }
        positionM = addVectors(positionM, delta.positionM)
        velocityMps = addVectors(velocityMps, delta.velocityMps)
      }
      return { positionM, velocityMps }
    }
    function relative(id: string, originId = root) {
      requireTelemetry(active && byId.has(id) && byId.has(originId))
      // Cancel the entire common lineage before adding metre-scale offsets.
      const { edges } = sharedOrbitalFrame([lines.get(id)!, lines.get(originId)!])!
      const a = sum(edges[0]!), b = sum(edges[1]!)
      return Object.freeze({
        source: 'calculated' as const, id, originId, revision, utS,
        positionM: Object.freeze(subtractVectors(a.positionM, b.positionM)),
        velocityMps: Object.freeze(subtractVectors(a.velocityMps, b.velocityMps)),
      })
    }
    return Object.freeze({ utS, relative })
  }
  const cache = new Map<number, ReturnType<typeof evaluate>>()
  function at(utS: number) {
    requireTelemetry(active)
    const previous = cache.get(utS)
    if (previous) return previous
    const frame = evaluate(utS)
    if (cache.size === 8) cache.delete(cache.keys().next().value!)
    cache.set(utS, frame)
    return frame
  }
  return Object.freeze({
    source: 'verified-configuration' as const, orientation: 'provisional' as const,
    periods: systemId === 'stock' ? 'derived' as const : 'measured' as const,
    basis: Object.freeze({ direction: Object.freeze([...basis.direction]), north: Object.freeze([...basis.north]) }),
    calendar, rotationS, revision, sessionId, profile: Object.freeze({ ...profile }), bodies, root, at,
    get active() { return active },
    revoke() { active = false; cache.clear() },
  })
}
