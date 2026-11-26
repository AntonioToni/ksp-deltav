import type { NodeKind, PlanetPack } from '../types/planner'
import type { BodyLabel, MapLayout, Point } from './mapLayout'

type Direction = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
type Branch = readonly [column: number, row: number, direction: Direction]

// Each entry places a body's transfer state and the direction of its local
// orbit and landing band. The coordinates carry no mission or transfer data.
const schematics = {
  stock: {
    kerbin: [5, 5, 's'], moho: [3, 2, 'nw'], eve: [3, 4, 'w'], gilly: [2, 5, 'sw'],
    mun: [3, 6, 's'], minmus: [6, 5, 's'], duna: [5, 8, 's'], ike: [6, 9, 'se'],
    dres: [5, 2, 'n'], eeloo: [1, 7, 's'],
    jool: [7, 2, 'e'], laythe: [9, 1, 'e'], vall: [10, 3, 's'],
    tylo: [8, 4, 's'], bop: [7, 4, 's'], pol: [9, 6, 'se'],
  },
  opm: {
    kerbin: [6, 3, 's'], moho: [3, 1, 'w'], eve: [3, 3, 'w'], gilly: [2, 4, 'sw'],
    mun: [4, 5, 'w'], minmus: [5, 5, 's'], duna: [5, 8, 'w'], ike: [3, 9, 'sw'], dres: [2, 6, 'e'],
    jool: [8, 1, 'e'], laythe: [11, 0, 'e'], vall: [12, 2, 'e'],
    tylo: [10, 3, 'ne'], bop: [9, 3, 's'], pol: [11, 4, 'se'],
    sarnus: [3, 12, 'e'], hale: [6, 9, 'ne'], ovok: [9, 12, 'e'],
    eeloo: [6, 11, 'ne'], slate: [5, 14, 'e'], tekto: [4, 13, 'sw'],
    urlum: [8, 6, 'e'], polta: [11, 7, 'e'], priax: [12, 8, 's'], wal: [10, 8, 's'], tal: [11, 11, 'e'],
    neidon: [8, 13, 'e'], thatmo: [11, 13, 'e'], nissee: [11, 15, 'e'],
    plock: [4, 16, 'w'], karen: [0, 13, 's'],
  },
  rss: {
    earth: [6, 3, 's'], mercury: [3, 0, 'w'], venus: [3, 2, 'w'], moon: [4, 4, 'w'],
    mars: [4, 6, 'w'], phobos: [2, 7, 'sw'], deimos: [4, 7, 's'], vesta: [5, 1, 'e'], ceres: [5, 0, 'e'],
    jupiter: [9, 2, 'e'], io: [11, 1, 'e'], europa: [12, 3, 'e'],
    ganymede: [10, 4, 'ne'], callisto: [9, 4, 's'],
    saturn: [8, 7, 'e'], mimas: [12, 5, 'e'], enceladus: [13, 6, 's'],
    tethys: [11, 6, 's'], dione: [10, 8, 's'], rhea: [12, 9, 'e'],
    titan: [11, 10, 'e'], iapetus: [13, 11, 's'],
    uranus: [4, 11, 'w'], miranda: [2, 10, 'w'], ariel: [1, 12, 's'], umbriel: [2, 12, 's'],
    titania: [5, 12, 's'], oberon: [4, 15, 'w'],
    neptune: [7, 11, 'e'], triton: [9, 12, 'se'], pluto: [8, 15, 'w'], charon: [8, 16, 'w'],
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
    const branch = schematic[body.id.split(':').at(-1)!]
    if (!branch || nodes.some(node => !stateOrder.includes(node.kind))) return
    const [column, row, direction] = branch
    const step = directions[direction]
    nodes.sort((a, b) => stateOrder.indexOf(a.kind) - stateOrder.indexOf(b.kind))
    nodes.forEach((node, i) => nodePositions.set(node.id, { x: (column + i * step.x) * pitch, y: (row + i * step.y) * pitch }))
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

  return { width: right - left, height: bottom - top, mode: 'portrait', presentation: 'branching', nodePositions, labels, hubId,
    radius, hitRadius, nodeFontSize: 17, labelFontSize }
}
