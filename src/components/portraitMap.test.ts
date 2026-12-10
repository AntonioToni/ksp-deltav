import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { opmKcalbelohNoWormholesPack, opmKcalbelohPack, stockKcalbelohNoWormholesPack, stockKcalbelohPack } from '../data/kcalbeloh'
import { arrowPosition, connectionPoints, createMapLayout, maneuverPoints, packForMapRegion, type Point } from './mapLayout'
import { mapModeForViewport, mapViewportFit, phoneOverviewMode } from './mapViewport'
import { mapUnderpasses, segmentCrossing } from './mapCrossings'
import { atmosphericArrowIcon } from './atmosphericArrowStyle'
import { getAerobrakingEdges } from '../utils/aerobraking'
import { createPortraitMap } from './portraitMap'

function distanceFromBand(point: Point, from: Point, to: Point) {
  const dx = to.x - from.x, dy = to.y - from.y
  const lengthSquared = dx * dx + dy * dy
  const fraction = lengthSquared ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared)) : 0
  return Math.hypot(point.x - from.x - dx * fraction, point.y - from.y - dy * fraction)
}

function bandSegments(points: Point[]) {
  return points.slice(1).map((end, index) => [points[index]!, end] as const)
}

function overlappingBands(a: Point, b: Point, c: Point, d: Point) {
  const dx = b.x - a.x, dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (!length || [c, d].some(point => Math.abs(dx * (point.y - a.y) - dy * (point.x - a.x)) / length > 1e-6)) return false
  const project = (point: Point) => (dx * (point.x - a.x) + dy * (point.y - a.y)) / length
  const from = project(c), to = project(d)
  return Math.min(length, Math.max(from, to)) - Math.max(0, Math.min(from, to)) > 1e-6
}

describe('phone planetary schematics', () => {
  it('only uses authored schematic branches', () => {
    const bodyId = 'test:constructor'
    const body = { ...stockPack.bodies.find(body => body.id === 'stock:mun')!, id: bodyId }
    const node = { id: 'test:moon:orbit', bodyId, kind: 'orbit' as const, label: 'Test moon orbit' }
    const pack = { ...stockPack, bodies: [...stockPack.bodies, body], nodes: [...stockPack.nodes, node] }
    expect(createPortraitMap(pack, 'stock:kerbin:encounter')).toBeUndefined()
  })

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
    const home = pack.transferHubBodyId!
    const surface = layout.nodePositions.get(`${home}:surface`)!
    const orbit = layout.nodePositions.get(`${home}:orbit`)!
    const departure = layout.nodePositions.get(layout.hubId!)!
    expect(surface.y).toBeGreaterThan(layout.height * 2 / 3)
    expect(surface.x).toBe(orbit.x)
    expect(orbit.x).toBe(departure.x)
    expect(surface.y).toBeGreaterThan(orbit.y)
    expect(orbit.y).toBeGreaterThan(departure.y)
    const moon = layout.nodePositions.get(pack.id === 'rss' ? 'rss:moon:orbit' : 'stock:mun:orbit')!
    expect(moon.y).toBe(orbit.y)
    expect(moon.x).toBeLessThan(orbit.x)
    if (pack.id !== 'rss') {
      const minmus = layout.nodePositions.get('stock:minmus:orbit')!
      expect(minmus.y).toBe(orbit.y)
      expect(minmus.x).toBeGreaterThan(orbit.x)
    }
    expect(layout.homeTransfers!.size).toBeGreaterThan(4)
    for (const points of layout.homeTransfers!.values()) {
      expect(points[0]).toEqual(departure)
      expect(points[1]!.y).toBeLessThan(departure.y)
      expect(points.at(-1)!.y).toBeLessThan(departure.y)
    }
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

    const bands = new Map<string, { id: string; from: string; to: string; points: Point[] }>()
    for (const edge of pack.maneuvers.filter(edge => !edge.directTransfer)) {
      const pair = JSON.stringify([edge.from, edge.to].sort())
      if (!bands.has(pair)) bands.set(pair, { ...edge, points: connectionPoints(byId.get(edge.from)!, byId.get(edge.to)!, layout, pack) })
    }
    const lines = [...bands.values()]
    for (const [index, first] of lines.entries()) {
      for (const second of lines.slice(index + 1)) {
        if ([first.from, first.to].some(id => id === second.from || id === second.to)) continue
        for (const [a, b] of bandSegments(first.points)) for (const [c, d] of bandSegments(second.points)) {
          expect(overlappingBands(a, b, c, d) || Boolean(segmentCrossing(a, b, c, d)), `${first.id} vs ${second.id}`).toBe(false)
        }
      }
    }
  })

  it.each([stockPack, opmPack, rssPack, stockKcalbelohPack, opmKcalbelohPack])('spaces $id bands without resizing the markers', pack => {
    for (const mode of ['phone', 'phone-stacked', 'short'] as const) {
      const original = createMapLayout(pack, mode)
      const spaced = createMapLayout(pack, mode, true)
      expect(spaced.radius).toBe(original.radius)
      expect(spaced.hitRadius).toBe(original.hitRadius)
      expect(spaced.nodeFontSize).toBe(original.nodeFontSize)
      expect(spaced.labelFontSize).toBe(original.labelFontSize)
      expect([...spaced.nodePositions.keys()]).toEqual([...original.nodePositions.keys()])
      const nodes = new Map(pack.nodes.map(node => [node.id, node]))
      for (const edge of getAerobrakingEdges(pack).filter(edge => !edge.directTransfer)) {
        const points = maneuverPoints(edge, spaced, pack)
        const previous = maneuverPoints(edge, original, pack)
        expect(points).toEqual(previous.map(({ x, y }) => ({ x: x * 1.25, y: y * 1.25 })))
        expect(points[0]).toEqual(spaced.nodePositions.get(edge.from))
        expect(points.at(-1)).toEqual(spaced.nodePositions.get(edge.to))
        const reversed = connectionPoints(nodes.get(edge.to)!, nodes.get(edge.from)!, spaced, pack)
        expect(reversed).toEqual(points.toReversed())

        // The entire arrow must fit between the two circles on local bands.
        if (points.length !== 2) continue
        const arrow = arrowPosition(points)!
        for (const [id, point] of [[edge.from, points[0]!], [edge.to, points[1]!]] as const) {
          const radius = spaced.radius + (id === spaced.hubId && spaced.mode !== 'portrait' ? 9 : 0)
          expect(Math.hypot(arrow.x - point.x, arrow.y - point.y) - atmosphericArrowIcon.width / 2,
            `${pack.id} ${mode} ${edge.id}`).toBeGreaterThan(radius + .75)
        }
      }
    }
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('keeps the enlarged $id landscape hub clear of the capture arrow', pack => {
    const layout = createMapLayout(pack, 'compact', true)
    const edge = pack.maneuvers.find(({ from, to }) => from === layout.hubId && to === 'stock:kerbin:orbit')!
    const points = maneuverPoints(edge, layout, pack)
    const marker = arrowPosition(points)!
    const hub = layout.nodePositions.get(layout.hubId!)!
    const hubFocusRadius = layout.radius + 9 + 7
    expect(Math.hypot(marker.x - hub.x, marker.y - hub.y) - atmosphericArrowIcon.width / 2)
      .toBeGreaterThan(hubFocusRadius)
  })

  it('marks a crossing without cutting a real shared junction', () => {
    const line = (id: string, ...points: Point[]) => ({ id, points })
    const first = line('east', { x: 0, y: 50 }, { x: 100, y: 50 })
    const second = line('north', { x: 50, y: 0 }, { x: 50, y: 100 })
    const junction = line('south', { x: 100, y: 50 }, { x: 100, y: 100 })
    expect([...mapUnderpasses([first, second, junction], 10)]).toEqual([['east', [{ x: 50, y: 50 }]]])
  })

  it('keeps the shared departure intact while marking an independent crossing farther out', () => {
    const center = { x: 0, y: 50 }
    const branch = { id: 'branch', points: [center, { x: 40, y: 50 }, { x: 80, y: 90 }] }
    const trunk = { id: 'trunk', points: [center, { x: 120, y: 50 }] }
    const crossing = { id: 'crossing', points: [{ x: 90, y: 0 }, { x: 90, y: 100 }] }
    const bands = [branch, trunk, crossing]
    expect(mapUnderpasses(bands, 10).get(branch.id)).toEqual([{ x: 40, y: 50 }])
    expect([...mapUnderpasses(bands, 10, { center, radius: 60 })]).toEqual([['trunk', [{ x: 90, y: 50 }]]])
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
    for (const overview of [layout, createMapLayout(pack, 'phone-stacked')]) {
      const surface = overview.nodePositions.get('stock:kerbin:surface')!
      const orbit = overview.nodePositions.get('stock:kerbin:orbit')!
      const departure = overview.nodePositions.get(overview.hubId!)!
      expect(surface.y).toBeGreaterThan(orbit.y)
      expect(orbit.y).toBeGreaterThan(departure.y)
      const panelScale = (surface.y - orbit.y) / (kerbol.nodePositions.get('stock:kerbin:surface')!.y - kerbol.nodePositions.get('stock:kerbin:orbit')!.y)
      expect(overview.homeDepartureRadius).toBeCloseTo(kerbol.homeDepartureRadius! * panelScale)
    }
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
