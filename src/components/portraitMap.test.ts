import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { opmKcalbelohNoWormholesPack, opmKcalbelohPack, stockKcalbelohNoWormholesPack, stockKcalbelohPack } from '../data/kcalbeloh'
import { connectionPoints, createMapLayout, packForMapRegion, type Point } from './mapLayout'
import { mapModeForViewport, mapViewportFit, phoneOverviewMode } from './mapViewport'

function distanceFromBand(point: Point, from: Point, to: Point) {
  const dx = to.x - from.x, dy = to.y - from.y
  const lengthSquared = dx * dx + dy * dy
  const fraction = lengthSquared ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared)) : 0
  return Math.hypot(point.x - from.x - dx * fraction, point.y - from.y - dy * fraction)
}

describe('phone planetary schematics', () => {
  it.each([stockPack, opmPack, rssPack])('keeps every $id state and transfer on the map', pack => {
    const layout = createMapLayout(pack, 'phone')
    expect(layout.presentation).toBe('branching')
    expect(layout.nodePositions.size).toBe(pack.nodes.length)
    const states = [...layout.nodePositions]
    for (const [index, [id, point]] of states.entries()) {
      const target = layout.hitRadius
      expect(Math.min(point.x, layout.width - point.x, point.y, layout.height - point.y), id).toBeGreaterThanOrEqual(target)
      for (const [other, next] of states.slice(index + 1)) {
        expect(Math.max(Math.abs(next.x - point.x), Math.abs(next.y - point.y)), `${id} vs ${other}`).toBeGreaterThanOrEqual(2 * target)
      }
    }

    const byId = new Map(pack.nodes.map(node => [node.id, node]))
    let diagonals = 0
    for (const edge of pack.maneuvers.filter(edge => !edge.directTransfer)) {
      const from = byId.get(edge.from)!
      const to = byId.get(edge.to)!
      const points = connectionPoints(from, to, layout, pack)
      expect(points[0], edge.id).toEqual(layout.nodePositions.get(edge.from))
      expect(points.at(-1), edge.id).toEqual(layout.nodePositions.get(edge.to))
      expect(points, edge.id).toEqual(connectionPoints(to, from, layout, pack).toReversed())
      for (const [index, end] of points.slice(1).entries()) {
        const start = points[index]!
        const dx = Math.abs(end.x - start.x), dy = Math.abs(end.y - start.y)
        expect(!dx || !dy || Math.abs(dx - dy) < 1e-6, edge.id + " " + JSON.stringify(points)).toBe(true)
        if (dx > 1 && dy > 1) diagonals += 1
        for (const [id, point] of states) {
          if (id !== edge.from && id !== edge.to) {
            expect(distanceFromBand(point, start, end), `${edge.id} vs ${id}`).toBeGreaterThanOrEqual(layout.radius)
          }
        }
      }
    }
    expect(diagonals).toBeGreaterThan(6)
  })

  it.each([opmPack, rssPack])('uses $id branches when a portrait phone has a short map viewport', pack => {
    const wide = createMapLayout(pack)
    expect(mapModeForViewport(320, 252, wide)).toBe('phone')
    expect(mapModeForViewport(390, 235, wide)).toBe('phone')
    expect(mapModeForViewport(390, 528, wide)).toBe('phone')
    expect(mapModeForViewport(667, 150, wide)).toBe('short')
    expect(mapModeForViewport(568, 120, wide, false)).toBe('short')
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack, stockKcalbelohNoWormholesPack, opmKcalbelohNoWormholesPack])('groups the original $id nodes and wormhole endpoints', pack => {
    const layout = createMapLayout(pack, 'phone')
    expect(layout.presentation).toBe('overview')
    expect(layout.panels?.map(panel => panel.label)).toEqual(['Kerbol system', 'Kcalbeloh system'])
    expect([...layout.nodePositions.keys()].sort()).toEqual(pack.nodes.map(node => node.id).sort())
    const kerbol = createMapLayout(packForMapRegion(pack, 'kerbol'), 'phone')
    expect(kerbol.presentation).toBe('branching')
    const nodes = new Map(pack.nodes.map(node => [node.id, node]))
    const crossesSystems = (edge: { from: string; to: string }) => layout.nodePanels!.get(edge.from) !== layout.nodePanels!.get(edge.to)
    expect(pack.maneuvers.filter(crossesSystems)).toEqual([])
    const crossings = pack.unpricedConnections!.filter(crossesSystems)
    expect(crossings.map(edge => edge.forwardKind)).toEqual(pack.id.endsWith('no-wormholes') ? [] : ['wormhole'])
    for (const edge of crossings) {
      const points = connectionPoints(nodes.get(edge.from)!, nodes.get(edge.to)!, layout, pack)
      expect(points[0]).toEqual(layout.nodePositions.get(edge.from))
      expect(points.at(-1)).toEqual(layout.nodePositions.get(edge.to))
    }
  })

  it('keeps a generated fallback for custom phone packs', () => {
    expect(createMapLayout({ ...opmPack, id: 'custom:opm-example' }, 'phone').presentation).toBe('generated')
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('chooses a $id overview according to fitted station size', pack => {
    const side = createMapLayout(pack, 'phone')
    const stacked = createMapLayout(pack, 'phone-stacked')
    const [first, second] = stacked.panels!
    expect(second!.y).toBeGreaterThan(first!.y + first!.height)
    expect([...stacked.nodePositions.keys()].sort()).toEqual([...side.nodePositions.keys()].sort())
    const stations = [...stacked.nodePositions.values()]
    for (const [index, point] of stations.entries()) for (const other of stations.slice(index + 1)) {
      expect(Math.max(Math.abs(point.x - other.x), Math.abs(point.y - other.y))).toBeGreaterThanOrEqual(2 * stacked.hitRadius)
    }
    expect(phoneOverviewMode(320, 105, side, stacked)).toBe('phone')
    expect(phoneOverviewMode(390, 600, side, stacked)).toBe('phone-stacked')
    const viewport = { left: 0, top: 0, right: 320, bottom: 153, width: 320, height: 153 } as DOMRectReadOnly
    const { projection } = mapViewportFit(side, side, viewport, 44, 4)
    expect(projection.scale).toBeGreaterThan(Math.min(320 / side.width, (153 - 56) / side.height))
  })
})
