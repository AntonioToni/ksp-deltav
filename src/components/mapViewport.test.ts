import { describe, expect, it } from 'vitest'
import { opmPack } from '../data/opm'
import { rssPack } from '../data/rss'
import { stockPack } from '../data/stock'
import { stockKcalbelohPack, opmKcalbelohPack } from '../data/kcalbeloh'
import { createMapLayout, kcalbelohSystemViewId, packForMapRegion } from './mapLayout'
import { cameraProjection } from './mapCamera'
import { mapViewportFit, mapModeForViewport, maximumFittedMapSize, maximumMapSize } from './mapViewport'

function fittedWidth(pack: typeof stockPack, wide: ReturnType<typeof createMapLayout>, width: number, height: number) {
  const layout = createMapLayout(pack, mapModeForViewport(width, height, wide))
  const viewport = { left: 0, top: 0, width, height } as DOMRectReadOnly
  const maximum = maximumFittedMapSize(layout, wide, viewport)
  return layout.width * cameraProjection(layout, viewport, maximum).scale
}

describe('comfortable map sizing', () => {
  it.each([stockPack, opmPack, rssPack, stockKcalbelohPack, opmKcalbelohPack])('bounds ordinary nodes in every $id presentation', pack => {
    for (const mode of ['wide', 'short', 'portrait'] as const) {
      const layout = createMapLayout(pack, mode)
      const maximum = maximumMapSize(layout)
      const scale = Math.min(maximum.width / layout.width, maximum.height / layout.height)
      expect(layout.radius * 2 * scale).toBeLessThanOrEqual(60 + 1e-9)
    }
  })

  it.each([stockPack, opmPack, rssPack, stockKcalbelohPack, opmKcalbelohPack])('retains designed layouts on ultrawide and large desktop screens for $id', pack => {
    const wide = createMapLayout(pack)
    for (const [width, height] of [[2560, 1220], [3440, 1220], [5120, 1220], [5120, 1940]]) {
      const mode = mapModeForViewport(width!, height!, wide)
      if (wide.presentation === 'overview') {
        expect(mode).not.toBe('portrait')
        expect(createMapLayout(pack, mode).presentation).toBe('overview')
      } else {
        expect(mode).toBe('wide')
      }
    }
  })

  it.each([stockPack, opmPack, rssPack])('keeps the fitted $id width stable across the short-layout transition', pack => {
    const wide = createMapLayout(pack)
    const boundary = maximumMapSize(wide).width / 2.8
    for (const width of [3440, 5120, 11520]) {
      expect(mapModeForViewport(width, boundary + 1, wide)).toBe('wide')
      expect(mapModeForViewport(width, boundary - 1, wide)).toBe('short')
      const widths = [12, 4, 1, -1, -4, -12].map(offset => fittedWidth(pack, wide, width, boundary + offset))
      for (const [index, value] of widths.entries()) {
        if (index) expect(value).toBeLessThanOrEqual(widths[index - 1]! + 1e-9)
      }
      expect(widths[2]! - widths[3]!).toBeGreaterThan(0)
      expect(widths[2]! - widths[3]!).toBeLessThan(3)
    }
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('preserves regular overview fits and bounds the $id reflow on wider screens', pack => {
    const wide = createMapLayout(pack)
    for (const width of [3440, 5120, 11520]) {
      const height = 1200
      const fitted = fittedWidth(pack, wide, width, height)
      if (width === 3440) {
        const layout = createMapLayout(pack, mapModeForViewport(width, height, wide))
        const previous = Math.min(width, maximumMapSize(layout).width, height * layout.width / layout.height)
        expect(fitted).toBeCloseTo(previous)
      } else {
        expect(fitted).toBeLessThanOrEqual(maximumMapSize(wide).width + 1e-9)
        const boundary = width / wide.overviewSwitchRatio!
        expect(fittedWidth(pack, wide, width, boundary - 1)).toBeLessThanOrEqual(fittedWidth(pack, wide, width, boundary + 1) + 1e-9)
      }
    }
  })

  it('keeps compact layouts when screen dimensions require them', () => {
    const wide = createMapLayout(stockPack)
    expect(mapModeForViewport(320, 350, wide)).toBe('phone')
    expect(mapModeForViewport(700, 900, wide)).toBe('portrait')
    expect(mapModeForViewport(844, 170, wide)).toBe('short')
    expect(mapModeForViewport(1440, 450, wide)).toBe('short')
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('keeps the desktop system overview wider than a 2560px screen for $id', pack => {
    const maximum = maximumMapSize(createMapLayout(pack))
    expect(maximum.width).toBeGreaterThan(2560)
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('uses readable compact arrangements for the freeform $id system map when needed', pack => {
    const combined = createMapLayout(packForMapRegion(pack, kcalbelohSystemViewId))
    expect(combined.presentation).toBe('system')
    expect(mapModeForViewport(1280, 450, combined)).toBe('short')
    // A laptop needs the compact schematic to keep body labels readable.
    expect(mapModeForViewport(1280, 500, combined)).toBe('short')
    expect(mapModeForViewport(1920, 840, combined)).toBe('wide')
    expect(mapModeForViewport(3440, 1220, combined)).toBe('wide')
    expect(mapModeForViewport(375, 500, combined)).toBe('portrait')
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('uses readable compact close-ups for the larger $id moon families', pack => {
    for (const regionId of ['sunorc', 'aralc']) {
      const regional = createMapLayout(packForMapRegion(pack, regionId))
      expect(regional.presentation, regionId).toBe('regional')
      expect(mapModeForViewport(1280, 450, regional), regionId).toBe('short')
      expect(mapModeForViewport(1920, 840, regional), regionId).toBe('wide')
      expect(mapModeForViewport(375, 500, regional), regionId).toBe('portrait')
    }
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('keeps both composed $id systems at desktop aspect ratios', pack => {
    const allSystems = createMapLayout(pack)
    expect(allSystems.panels?.map(panel => panel.id)).toEqual(['kerbol', kcalbelohSystemViewId])
    // Approximate the map area after the desktop header, mission controls and
    // view selector. Mode choice must still compose both real schematics.
    for (const [width, height] of [[1920, 1080], [1920, 720], [1280, 720], [2560, 1440], [3440, 1440]]) {
      const mode = mapModeForViewport(width! - 48, height! - 240, allSystems)
      expect(mode, `${width}×${height}`).not.toBe('portrait')
      const layout = createMapLayout(pack, mode)
      expect(layout.presentation, `${width}×${height}`).toBe('overview')
      expect(layout.panels?.map(panel => panel.id)).toEqual(['kerbol', kcalbelohSystemViewId])
      expect(layout.panelContents?.get(kcalbelohSystemViewId)?.layout.presentation).toBe('system')
      expect(layout.nodePositions.size).toBe(pack.nodes.length)
    }
    expect(mapModeForViewport(375, 500, allSystems)).toBe('phone')
  })

  it.each([stockKcalbelohPack, opmKcalbelohPack])('preserves the compact mobile landscape schematic for $id', pack => {
    const overview = createMapLayout(pack)
    expect(mapModeForViewport(375, 500, overview)).toBe('phone')
    expect(mapModeForViewport(667, 120, overview)).toBe('compact')
    const compact = createMapLayout(pack, 'compact')
    expect(compact.presentation).toBe('generated')
    expect(compact.mode).toBe('short')
    expect(compact.nodePositions.size).toBe(pack.nodes.length)
    expect(new Set(compact.nodePositions.keys())).toEqual(new Set(pack.nodes.map(node => node.id)))
    expect(new Set([...compact.nodePositions.values()].map(point => `${point.x},${point.y}`)).size).toBe(pack.nodes.length)
  })
})

describe('compact controls and regional projection', () => {
  const pack = packForMapRegion(stockKcalbelohPack, 'kcalbeloh')
  const regional = createMapLayout(pack, 'short', true)
  const wide = createMapLayout(pack, 'wide')
  const rect = (width: number, height: number) => ({
    left: 0, top: 0, right: width, bottom: height, width, height,
  }) as DOMRectReadOnly

  it.each([98, 99, 100, 101, 101.546875, 102])('reserves the side for four controls at %s px high', height => {
    const fit = mapViewportFit(regional, wide, rect(320, height), 44, 4)
    expect(2 * regional.radius * fit.projection.scale).toBeGreaterThan(10)
    expect(fit.projection.x + regional.width * fit.projection.scale).toBeLessThanOrEqual(226)
  })

  it.each([false, true])('uses full scale at a clear corner, with launcher %s', actions => {
    const sparse = { ...wide, nodePositions: new Map([['center', { x: wide.width / 2, y: wide.height / 2 }]]) }
    const bounds = rect(1280, 720)
    const result = mapViewportFit(sparse, wide, bounds, 32, 8, actions)
    expect(result.placement).toEqual({ corner: 'bottom-right', vertical: false })
    expect(result.projection).toEqual(cameraProjection(sparse, bounds, maximumMapSize(sparse)))
  })

  it('reserves the bottom for a tall canvas and a horizontal toolbar', () => {
    // All four corners contain markers, leaving no natural toolbar location.
    const corners = { ...wide, width: 300, height: 300, radius: 20,
      nodePositions: new Map(['tl', 'tr', 'bl', 'br'].map((key, index) => [key, { x: index % 2 * 300, y: index < 2 ? 0 : 300 }])) }
    const result = mapViewportFit(corners, corners, rect(300, 330), 44, 4, false)
    expect(result.projection.scale).toBeCloseTo((330 - 56) / 300)
    expect(result.projection.y).toBe(0)
    expect(result.placement?.vertical).toBe(false)
  })

  it.each([85, 97.99, 98, 102, 141.99, 142, 185.99, 186])('uses only arrangements that fit at %s px', height => {
    for (const actions of [false, true]) {
      const result = mapViewportFit(regional, wide, rect(320, height), 44, 4, actions)
      const required = result.grid ? 90 : result.placement?.vertical ? actions ? 178 : 134 : 46
      expect(required + 8).toBeLessThanOrEqual(height)
      expect(result.projection.scale * 2 * regional.radius).toBeGreaterThan(6)
    }
  })

  it.each([[120, 45], [101, 101]])('uses the scroll fallback when controls leave no usable plot at %s×%s', (width, height) => {
    const bounds = rect(width, height)
    expect(mapViewportFit(regional, wide, bounds, 44, 4).projection).toEqual(cameraProjection(regional, bounds))
  })
})
