import type { NodeKind, PlanetPack, RouteNode } from '../types/planner'
import type { BodyLabel, MapLayout, Point } from './mapLayout'

// The two sides balance the longer satellite families around a real home-world
// interchange. Rows are schematic positions and never enter the route graph.
const schematics = {
  stock: {
    left: 'moho eve gilly mun minmus duna ike',
    right: 'dres eeloo jool laythe vall tylo bop pol',
    homeRow: 3,
  },
  opm: {
    left: 'moho eve gilly mun minmus duna ike sarnus hale ovok eeloo slate tekto plock karen',
    right: 'jool laythe vall tylo bop pol dres urlum polta priax wal tal neidon thatmo nissee',
    homeRow: 3,
  },
  rss: {
    left: 'mercury venus moon mars phobos deimos vesta ceres uranus miranda ariel umbriel titania oberon pluto charon',
    right: 'jupiter io europa ganymede callisto saturn mimas enceladus tethys dione rhea titan iapetus neptune triton',
    homeRow: 2,
  },
}

const radius = 24
const hitRadius = 28
const stateSpacing = 58
const stateOrder: NodeKind[] = ['encounter', 'elliptical', 'orbit', 'surface']
const shortId = (id: string) => id.split(':').at(-1)

export function createPortraitMap(pack: PlanetPack, hubId: string | undefined): MapLayout | undefined {
  const homeId = pack.transferHubBodyId
  const home = pack.bodies.find(body => body.id === homeId)
  const nodes = new Map<string, RouteNode[]>()
  for (const node of pack.nodes) {
    const states = nodes.get(node.bodyId) ?? []
    states.push(node)
    nodes.set(node.bodyId, states)
  }
  const homeNodes = home && nodes.get(home.id)
  const schematic = home?.id === 'rss:earth' ? schematics.rss
    : home?.id === 'stock:kerbin' ? (nodes.has('opm:sarnus') ? schematics.opm : schematics.stock) : undefined
  if (!schematic || !home || homeNodes?.length !== 3 || !homeNodes.some(node => node.id === hubId && node.kind === 'encounter')) return

  const left = schematic.left.split(' ')
  const right = schematic.right.split(' ')
  const dense = schematic !== schematics.stock
  // Put the names beyond the ends of the dense branches. This gives the two
  // wings room to use shorter rows without running labels into other states.
  const center = dense ? 455 : 315
  const rowY = (index: number) => 38 + index * (dense ? 64 : 80)
  const bodiesByName = new Map(pack.bodies.map(body => [shortId(body.id), body]))
  const bodyRails = new Map<string, number>()
  const nodePositions = new Map<string, Point>()
  const labels: BodyLabel[] = []
  for (const [bodies, direction] of [[left, -1], [right, 1]] as const) {
    for (const [row, name] of bodies.entries()) {
      const body = bodiesByName.get(name)
      const bodyNodes = body && nodes.get(body.id)
      if (!body || !bodyNodes?.length || bodyNodes.some(node => !stateOrder.includes(node.kind))) return
      const parent = pack.bodies.find(candidate => candidate.id === body.parentId)
      const indent = parent?.kind === 'moon' ? 28 : body.kind === 'moon' ? 16 : 0
      const y = rowY(row)
      const encounterX = center + direction * (79 + indent)
      const ordered = [...bodyNodes].sort((a, b) => stateOrder.indexOf(a.kind) - stateOrder.indexOf(b.kind))
      ordered.forEach((node, index) => nodePositions.set(node.id, { x: encounterX + direction * index * stateSpacing, y }))
      // A moon with moons of its own has a separate junction for that family.
      bodyRails.set(body.id, center + direction * (parent?.kind === 'moon' ? 93 : 66))
      labels.push(dense
        ? { body, x: encounterX + direction * ((ordered.length - 1) * stateSpacing + 34), y: y + 8, anchor: direction < 0 ? 'end' : 'start', maxWidth: 128 }
        : { body, x: direction < 0 ? 32 : 598, y: y + 49, anchor: direction < 0 ? 'start' : 'end', maxWidth: 190 })
    }
  }
  const homeY = rowY(schematic.homeRow)
  const homeStates = new Map<NodeKind, number>([['encounter', -58], ['orbit', 0], ['surface', 58]])
  for (const node of homeNodes) {
    const offset = homeStates.get(node.kind)
    if (offset === undefined) return
    nodePositions.set(node.id, { x: center, y: homeY + offset })
  }
  if (nodePositions.size !== pack.nodes.length) return
  labels.push({ body: home, x: center, y: homeY + 108, anchor: 'middle', maxWidth: dense ? 74 : 104, fontWeight: 700 })

  return {
    width: center * 2, height: rowY(Math.max(left.length, right.length) - 1) + 56,
    mode: 'portrait', presentation: 'branching', nodePositions, labels, bodyRails, hubId,
    radius, hitRadius, nodeFontSize: 15, labelFontSize: 24,
  }
}

export function portraitConnection(from: RouteNode, to: RouteNode, a: Point, b: Point, layout: MapLayout, pack: PlanetPack): Point[] | undefined {
  if (from.bodyId === to.bodyId) return [a, b]
  const hubLink = from.id === layout.hubId || to.id === layout.hubId
  const fromIsParent = pack.bodies.find(body => body.id === to.bodyId)?.parentId === from.bodyId
  const toIsParent = pack.bodies.find(body => body.id === from.bodyId)?.parentId === to.bodyId
  if (!hubLink && !fromIsParent && !toIsParent) return

  const forward = hubLink ? from.id === layout.hubId : fromIsParent
  const parent = forward ? from : to
  const child = forward ? to : from
  const start = forward ? a : b
  const end = forward ? b : a
  const center = layout.width / 2
  const direction = Math.sign(end.x - center)
  const departureY = start.y + Math.sign(end.y - start.y) * (radius + 8)
  const lane = layout.bodyRails?.get(child.bodyId)
  const points = hubLink || parent.bodyId === pack.transferHubBodyId
    ? [start, { x: center + direction * 38, y: start.y }, { x: center + direction * 38, y: end.y }, end]
    : [start, { x: start.x, y: departureY }, { x: lane ?? end.x, y: departureY }, { x: lane ?? end.x, y: end.y }, end]
  const distinct = points.filter((point, index) => !index || point.x !== points[index - 1]!.x || point.y !== points[index - 1]!.y)
  return forward ? distinct : distinct.reverse()
}
