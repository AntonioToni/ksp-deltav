import type { SignalOrbitalBody } from '../data/signalOrbitalCatalog'

interface BodyOption {
  body: SignalOrbitalBody
  parent?: SignalOrbitalBody
  depth: number
}

interface BodySystem {
  root?: SignalOrbitalBody
  options: BodyOption[]
}

export function groupCelestialBodyOptions(bodies: readonly SignalOrbitalBody[], includeStars = false): BodySystem[] {
  const byId = new Map(bodies.map(body => [body.id, body]))
  const children = new Map<string | null, SignalOrbitalBody[]>()
  for (const body of bodies) {
    const parentId = body.parentBodyId && byId.has(body.parentBodyId) ? body.parentBodyId : null
    const siblings = children.get(parentId) ?? []
    siblings.push(body)
    children.set(parentId, siblings)
  }

  for (const siblings of children.values()) {
    // Stable sort preserves pack order among bodies without reviewed orbital distances.
    const distance = (body: SignalOrbitalBody) => body.orbit?.semiMajorAxisM ?? Infinity
    siblings.sort((a, b) => distance(a) - distance(b))
  }

  const systems = new Map<string | undefined, BodySystem>()
  const visited = new Set<string>()
  function visit(body: SignalOrbitalBody, root?: SignalOrbitalBody, depth = 0) {
    if (visited.has(body.id)) return
    visited.add(body.id)
    const isSystemRoot = body.kind === 'star' || body.kind === 'black-hole'
    if (isSystemRoot) root = body
    const system = systems.get(root?.id) ?? { root, options: [] }
    if (!isSystemRoot || includeStars && body.kind === 'star') {
      const parent = byId.get(body.parentBodyId ?? '')
      system.options.push({ body, parent, depth: isSystemRoot ? 0 : depth })
      systems.set(root?.id, system)
    }
    for (const child of children.get(body.id) ?? []) {
      visit(child, root, isSystemRoot ? 0 : depth + 1)
    }
  }

  for (const body of children.get(null) ?? []) visit(body)
  for (const body of bodies) visit(body)
  return [...systems.values()]
}
