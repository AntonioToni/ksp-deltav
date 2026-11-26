import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { connectionPoints, createMapLayout, type Point } from './mapLayout'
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

  it.each([opmPack, rssPack])('keeps the denser $id fit on a short phone and in landscape', pack => {
    const wide = createMapLayout(pack)
    expect(mapModeForViewport(320, 252, wide)).toBe('portrait')
    expect(mapModeForViewport(390, 528, wide)).toBe('phone')
    expect(mapModeForViewport(667, 150, wide)).toBe('short')
  })
})
