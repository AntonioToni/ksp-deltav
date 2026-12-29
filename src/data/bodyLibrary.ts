import type { PlanningState } from '../planning/state'
import type { CelestialBody, PlanetPack } from '../types/planner'
import { bodyDifferences } from './bodyDifferences'
import { referenceRecord, type BodyRecord } from './bodyRecord'
import { createPlanetarySystem } from './planetarySystem'

export type { BodyFact, BodyRecord, BodySection } from './bodyRecord'

/** One index per pack instance. Browse all authored rows without changing any workspace's eligibility list. */
export function createBodyLibrary(pack: PlanetPack) {
  const system = createPlanetarySystem(pack)
  const byId = system.references.bodies
  const axes = new Map(system.catalog.bodies.map(item => [item.id, item.orbit?.semiMajorAxisM ?? Infinity]))
  const groups = new Map<string | null, CelestialBody[]>()
  for (const body of pack.bodies) {
    const siblings = groups.get(body.parentId) ?? []
    siblings.push(body)
    groups.set(body.parentId, siblings)
  }
  // Match groupCelestialBodyOptions. Unknown distances keep pack order after known orbits.
  for (const siblings of groups.values()) siblings.sort((a, b) => (axes.get(a.id) ?? Infinity) - (axes.get(b.id) ?? Infinity))

  const roots = groups.get(null) ?? []
  const children = (id: string) => groups.get(id) ?? []
  const paths = new Map<string, CelestialBody[]>()
  const labels = new Map<string, string>()
  const duplicates = new Set<string>()
  const ordered: CelestialBody[] = []
  function index(body: CelestialBody, ancestors: CelestialBody[]) {
    if (paths.has(body.id)) return
    paths.set(body.id, ancestors)
    ordered.push(body)
    const path = [...ancestors, body]
    const key = JSON.stringify(path.map(item => item.name.toLowerCase()))
    const previous = labels.get(key)
    if (previous !== undefined) {
      duplicates.add(previous)
      duplicates.add(body.id)
    }
    labels.set(key, body.id)
    for (const child of children(body.id)) index(child, path)
  }
  for (const root of roots) index(root, [])
  const hub = pack.transferHubBodyId
  const initialId = hub && byId.has(hub) ? hub : system.browsableBodies[0]?.id ?? roots[0]?.id

  const records = new Map<string, Omit<BodyRecord, 'differences'>>()
  function record(id: string, state?: PlanningState): BodyRecord | undefined {
    const body = byId.get(id)
    if (!body) return
    // Keep references cacheable. Always compare against the caller's current store snapshot.
    let entry = records.get(id)
    if (!entry) {
      entry = referenceRecord(system, body, children(id))
      records.set(id, entry)
    }
    return { ...entry, differences: state?.mission.packId === pack.id ? bodyDifferences(system, body, state) : [] }
  }

  return {
    pack, byId, roots, children, initialId, record,
    ancestors: (id: string) => paths.get(id) ?? [],
    duplicate: (id: string) => duplicates.has(id),
    search(query: string) {
      const term = query.trim().toLowerCase()
      return ordered.filter(body => body.name.toLowerCase().includes(term))
    },
  }
}

export type BodyLibrary = ReturnType<typeof createBodyLibrary>
