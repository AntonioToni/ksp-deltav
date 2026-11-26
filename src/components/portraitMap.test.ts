import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { opmKcalbelohNoWormholesPack, opmKcalbelohPack, stockKcalbelohNoWormholesPack, stockKcalbelohPack } from '../data/kcalbeloh'
import { connectionPoints, createMapLayout, packForMapRegion, type Point } from './mapLayout'
import { mapModeForViewport } from './mapViewport'

function distanceFromBand(point: Point, from: Point, to: Point) {
  const dx = Math.max(Math.min(from.x, to.x) - point.x, point.x - Math.max(from.x, to.x), 0)
  const dy = Math.max(Math.min(from.y, to.y) - point.y, point.y - Math.max(from.y, to.y), 0)
  return Math.hypot(dx, dy)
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
    for (const edge of pack.maneuvers.filter(edge => !edge.directTransfer)) {
      const from = byId.get(edge.from)!
      const to = byId.get(edge.to)!
      const points = connectionPoints(from, to, layout, pack)
      expect(points[0], edge.id).toEqual(layout.nodePositions.get(edge.from))
      expect(points.at(-1), edge.id).toEqual(layout.nodePositions.get(edge.to))
      expect(points, edge.id).toEqual(connectionPoints(to, from, layout, pack).reverse())
      for (const [index, end] of points.slice(1).entries()) {
        const start = points[index]!
        expect(start.x === end.x || start.y === end.y, edge.id).toBe(true)
        for (const [id, point] of states) {
          if (id !== edge.from && id !== edge.to) {
            expect(distanceFromBand(point, start, end), `${edge.id} vs ${id}`).toBeGreaterThanOrEqual(layout.radius)
          }
        }
      }
    }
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
})
