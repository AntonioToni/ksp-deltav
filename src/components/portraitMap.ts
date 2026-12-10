import type { NodeKind, PlanetPack } from '../types/planner'
import type { BodyLabel, MapLayout, Point } from './mapLayout'

type Direction = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
type Branch = readonly [column: number, elevation: number, direction: Direction]

// Each entry places a body's transfer state and the direction of its local
// orbit and landing band. Elevation increases upward from the home surface.
const home = { kerbin: [8, 2, 's'], mun: [5, 1, 'w'], minmus: [11, 1, 'e'] } as const
const schematics = {
  stock: {
    ...home,
    moho: [5, 4, 'w'], eve: [6, 6, 'w'], gilly: [3, 8, 'nw'], duna: [5, 11, 'w'], ike: [3, 13, 'w'],
    dres: [10, 4, 'se'], jool: [10, 7, 'e'], laythe: [13, 6, 'se'], vall: [14, 8, 'e'],
    tylo: [12, 9, 'n'], bop: [11, 12, 'e'], pol: [15, 11, 'n'], eeloo: [10, 14, 'e'],
  },
  opm: {
    ...home,
    moho: [5, 4, 'w'], eve: [6, 6, 'w'], gilly: [3, 8, 'nw'],
    duna: [5, 10, 'w'], ike: [2, 12, 'w'], dres: [6, 12, 'w'],
    // The outer families have their own bays on either side of the transfer lanes.
    jool: [10, 4, 'e'], laythe: [13, 3, 'e'], vall: [14, 5, 'e'], tylo: [12, 6, 'e'],
    bop: [10, 6, 'n'], pol: [15, 7, 'ne'],
    sarnus: [6, 15, 'w'], hale: [3, 14, 'w'], ovok: [2, 16, 'w'],
    eeloo: [4, 17, 'nw'], slate: [6, 19, 'w'], tekto: [2, 17, 'nw'],
    urlum: [11, 10, 'e'], polta: [14, 9, 'e'], priax: [15, 11, 'e'], wal: [14, 12, 'e'], tal: [15, 13, 'e'],
    neidon: [10, 14, 'ne'], thatmo: [13, 15, 'e'], nissee: [13, 17, 'e'],
    plock: [10, 19, 'e'], karen: [14, 18, 'e'],
  },
  rss: {
    earth: [8, 2, 's'], moon: [5, 1, 'w'],
    mercury: [5, 4, 'w'], venus: [6, 6, 'w'], mars: [5, 8, 'w'], phobos: [2, 9, 'w'], deimos: [4, 9, 'nw'],
    vesta: [6, 11, 'w'], ceres: [5, 13, 'w'],
    jupiter: [10, 4, 'e'], io: [12, 3, 'se'], europa: [14, 4, 'e'], ganymede: [14, 6, 'e'], callisto: [11, 6, 'e'],
    saturn: [10, 8, 'e'], mimas: [14, 7, 'e'], enceladus: [14, 9, 'e'], tethys: [12, 10, 'e'], dione: [10, 10, 'n'],
    rhea: [14, 11, 'e'], titan: [12, 12, 'e'], iapetus: [14, 8, 'e'],
    uranus: [6, 16, 'w'], miranda: [3, 15, 'w'], ariel: [2, 17, 'w'], umbriel: [4, 18, 'w'],
    titania: [5, 19, 'w'], oberon: [2, 16, 'w'],
    neptune: [10, 15, 'e'], triton: [13, 16, 'e'], pluto: [10, 18, 'e'], charon: [14, 19, 'e'],
  },
} satisfies Record<string, Record<string, Branch>>

const directions: Record<Direction, Point> = {
  n: { x: 0, y: -1 }, ne: { x: 1, y: -1 }, e: { x: 1, y: 0 }, se: { x: 1, y: 1 },
  s: { x: 0, y: 1 }, sw: { x: -1, y: 1 }, w: { x: -1, y: 0 }, nw: { x: -1, y: -1 },
}
const radius = 28
const hitRadius = 31
const pitch = 66
const labelFontSize = 23
const stateOrder: NodeKind[] = ['encounter', 'elliptical', 'orbit', 'surface']

function labelBounds({ body, x, y, anchor }: BodyLabel) {
  const width = body.name.length * labelFontSize * .61
  const left = x - (anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0)
  return { left, right: left + width, top: y - labelFontSize * .91, bottom: y + labelFontSize * .25 }
}

export function createPortraitMap(pack: PlanetPack, hubId: string | undefined): MapLayout | undefined {
  const schematic: Record<string, Branch> | undefined = pack.transferHubBodyId === 'rss:earth' ? schematics.rss
    : pack.transferHubBodyId === 'stock:kerbin' ? (pack.bodies.some(body => body.id === 'opm:sarnus') ? schematics.opm : schematics.stock) : undefined
  if (!schematic || !hubId) return
  const nodePositions = new Map<string, Point>()
  const branches: { body: BodyLabel['body']; points: Point[]; direction: Point }[] = []
  for (const body of pack.bodies) {
    const nodes = pack.nodes.filter(node => node.bodyId === body.id)
    if (!nodes.length) continue
    const shortId = body.id.split(':').at(-1)!
    if (!Object.hasOwn(schematic, shortId) || nodes.some(node => !stateOrder.includes(node.kind))) return
    const [column, elevation, direction] = schematic[shortId]!
    const step = directions[direction]
    nodes.sort((a, b) => stateOrder.indexOf(a.kind) - stateOrder.indexOf(b.kind))
    nodes.forEach((node, i) => nodePositions.set(node.id, { x: (column + i * step.x) * pitch, y: (-elevation + i * step.y) * pitch }))
    branches.push({ body, points: nodes.map(node => nodePositions.get(node.id)!).reverse(), direction: step })
  }

  // Keep each name by its own outer state, choosing a clear side where families
  // meet. Placement depends only on the fixed schematic, never on the route.
  const labels: BodyLabel[] = []
  const points = [...nodePositions.values()]
  const leftEdge = Math.min(...points.map(point => point.x)) - 38
  const rightEdge = Math.max(...points.map(point => point.x)) + 38
  for (const { body, points: states, direction } of branches) {
    const priority = direction.x < 0 ? [0, 2, 3, 1] : direction.x > 0 ? [1, 2, 3, 0] : direction.y < 0 ? [2, 1, 0, 3] : [3, 1, 0, 2]
    const candidates = states.flatMap(({ x, y }) => {
      const positions: BodyLabel[] = [
        { body, x: x - 35, y: y + 7, anchor: 'end' },
        { body, x: x + 35, y: y + 7, anchor: 'start' },
        { body, x, y: y - 37, anchor: 'middle' },
        { body, x, y: y + 53, anchor: 'middle' },
      ]
      return priority.map(index => positions[index]!)
    })
    const clear = candidates.filter(candidate => {
      const box = labelBounds(candidate)
      if (box.bottom < -2.55 * pitch && box.left < 9.5 * pitch && box.right > 6.5 * pitch) return false
      return points.every(point => Math.hypot(Math.max(box.left - point.x, 0, point.x - box.right),
        Math.max(box.top - point.y, 0, point.y - box.bottom)) >= radius + 2)
        && labels.every(existing => {
          const other = labelBounds(existing)
          return box.right + 4 < other.left || other.right + 4 < box.left || box.bottom + 3 < other.top || other.bottom + 3 < box.top
        })
    })
    labels.push(clear.find(candidate => {
      const box = labelBounds(candidate)
      return box.left >= leftEdge && box.right <= rightEdge
    }) ?? clear[0] ?? candidates[0]!)
  }
  const boxes = labels.map(labelBounds)
  const left = Math.min(...points.map(point => point.x - hitRadius), ...boxes.map(box => box.left)) - 16
  const right = Math.max(...points.map(point => point.x + hitRadius), ...boxes.map(box => box.right)) + 16
  const top = Math.min(...points.map(point => point.y - hitRadius), ...boxes.map(box => box.top)) - 16
  const bottom = Math.max(...points.map(point => point.y + hitRadius), ...boxes.map(box => box.bottom)) + 16
  for (const point of points) { point.x -= left; point.y -= top }
  for (const label of labels) { label.x -= left; label.y -= top }

  const origin = nodePositions.get(hubId)!
  const destinations = new Set(pack.maneuvers.filter(edge => !edge.directTransfer && (edge.from === hubId || edge.to === hubId))
    .map(edge => edge.from === hubId ? edge.to : edge.from))
  const homeTransfers = new Map<string, Point[]>()
  const outerDeparture = 1.46 * pitch
  for (const side of [-1, 1]) {
    const transfers = [...destinations].filter(id => {
      const end = nodePositions.get(id)!
      return end.y < origin.y && Math.sign(end.x - origin.x) === side
    }).sort((a, b) => nodePositions.get(b)!.y - nodePositions.get(a)!.y)
    for (const [index, id] of transfers.entries()) {
      const end = nodePositions.get(id)!
      // The nearest bay takes the outer lane. Farther branches stay in the
      // middle until their own exit, clear of earlier planetary families.
      const run = outerDeparture - index * .23 * pitch
      const lane = origin.x + side * run
      const turn = .3 * pitch
      homeTransfers.set(id, [origin, { x: lane, y: origin.y - run },
        { x: lane, y: end.y + turn }, { x: lane + side * turn, y: end.y }, end])
    }
  }
  return { width: right - left, height: bottom - top, mode: 'portrait', presentation: 'branching', nodePositions, labels, hubId, homeTransfers,
    homeDepartureRadius: Math.SQRT2 * outerDeparture, radius, hitRadius, nodeFontSize: 17, labelFontSize }
}
