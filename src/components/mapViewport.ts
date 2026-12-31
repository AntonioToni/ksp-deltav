import type { MapLayout, MapMode } from './mapLayout'
import type { CameraSize } from './mapCamera'
import { cameraProjection, mapToolbarCorner } from './mapCamera'

const shortMapRatio = 2.8

export function phoneOverviewMode(width: number, height: number, side: MapLayout, stacked: MapLayout, buttonSize = 44, inset = 4): MapMode {
  const viewport = { left: 0, top: 0, right: width, bottom: height, width, height } as DOMRectReadOnly
  const fitted = (layout: MapLayout) => {
    const { scale } = mapViewportFit(layout, layout, viewport, buttonSize, inset).projection
    return { diameter: 2 * layout.radius * scale, area: layout.width * layout.height * scale ** 2 }
  }
  const sideFit = fitted(side), stackFit = fitted(stacked)
  // Prefer larger stations. Break a near tie with a substantial improvement
  // in the occupied canvas, provided it keeps the stations at least as large.
  return stackFit.diameter > sideFit.diameter * 1.05
    || (stackFit.diameter >= sideFit.diameter && stackFit.area > sideFit.area * 1.15) ? 'phone-stacked' : 'phone'
}

export function mapViewportFit(layout: MapLayout, wideLayout: MapLayout, viewport: DOMRectReadOnly,
  buttonSize: number, inset: number, actions = layout.presentation !== 'overview') {
  const maximum = maximumFittedMapSize(layout, wideLayout, viewport)
  const fit = cameraProjection(layout, viewport, maximum)
  const width = viewport.width - 2 * inset
  const height = viewport.height - 2 * inset
  // The border adds two pixels. A map with a separate overview launcher
  // has just the three navigation controls inside the viewport.
  const length = 3 * buttonSize + 2 + (actions ? 44 : 0)
  const thickness = actions ? 46 : buttonSize + 2
  const column = { width: thickness, height: length }
  const compact = actions && (height < length || width < length)
  const row = { width: length, height: thickness }
  const grid = { width: 90, height: 90 }
  const fits = (size: CameraSize) => width >= size.width && height >= size.height
  const headings = layout.presentation === 'overview' && layout.mode === 'portrait'
    ? (layout.panels ?? []).flatMap(panel => panel.heading ? [{ x: panel.heading.x - 4, y: panel.heading.y - 29,
      width: panel.label.length * 17 + 8, height: 37 }] : []) : []
  const clear = (size: CameraSize, rotated: CameraSize | null) => mapToolbarCorner(viewport, size, inset, fit,
    layout.nodePositions.values(), Math.max(layout.hitRadius, layout.radius + 15) + 4, headings, rotated)
  const square = fits(grid) && layout.presentation !== 'overview'
  if (compact && square) {
    const placement = clear(grid, null)
    if (placement) return { placement, projection: fit, grid: true }
  }
  const corner = clear(row, column)
  if (corner) return { placement: corner, projection: fit, grid: false }
  if (!compact && square) {
    const placement = clear(grid, null)
    if (placement) return { placement, projection: fit, grid: true }
  }

  // Compare actual feasible footprints, independently of camera position.
  // Reserve the rendered inset plus a small gap beyond the control border.
  const candidates = [
    { size: row, vertical: false, grid: false },
    { size: column, vertical: true, grid: false },
    ...(square ? [{ size: grid, vertical: false, grid: true }] : []),
  ]
  let best
  for (const candidate of candidates) {
    if (!fits(candidate.size)) continue
    for (const side of [false, true]) {
      const bottom = side ? 0 : candidate.size.height + inset + 6
      const right = side ? candidate.size.width + inset + 6 : 0
      // A grid can fit while leaving a sliver on both axes. Keep at least
      // one control's worth of room beyond the reserved strip.
      if ((side ? viewport.width - right : viewport.height - bottom) < buttonSize) continue
      const projection = cameraProjection(layout, viewport, maximum, bottom, right)
      if (projection.scale > 0 && (!best || projection.scale > best.projection.scale)) {
        best = { projection, placement: { corner: 'bottom-right', vertical: candidate.vertical }, grid: candidate.grid }
      }
    }
  }
  // With less than one toolbar's worth of room keep a natural fit and
  // scroll the controls internally instead of exhausting the canvas.
  return best ?? { projection: fit, placement: null, grid: false }
}

// Keep a sparse map comfortable on large monitors without shrinking a dense
// overview at ordinary desktop widths. The interchange remains larger than
// the ordinary 60px nodes, as it is in the underlying layout.
export function maximumMapSize(layout: MapLayout): CameraSize {
  const scale = 60 / (layout.radius * 2)
  return { width: layout.width * scale, height: layout.height * scale }
}

export function maximumFittedMapSize(layout: MapLayout, wideLayout: MapLayout, viewport: CameraSize): CameraSize {
  const maximum = maximumMapSize(layout)
  if (layout.mode !== 'short') return maximum

  const wide = maximumMapSize(wideLayout)
  const wideAspect = wide.width / wide.height
  if (wideLayout.presentation === 'overview') {
    // The side-by-side overview needs the available width on ordinary screens.
    // At larger widths, use the spare horizontal room to limit how much the
    // overview can grow when its panels move from stacked to side-by-side.
    const shortRatio = wideLayout.overviewSwitchRatio ?? 3
    const excessWidth = Math.max(0, viewport.width - wide.width)
    const crossoverWidth = viewport.width / shortRatio * wideAspect
    return { ...maximum, width: Math.min(maximum.width, wide.width, Math.max(crossoverWidth, wide.width - excessWidth)) }
  }

  if (wideLayout.presentation === 'stock' || wideLayout.presentation === 'opm' || wideLayout.presentation === 'rss') {
    // Match the wide fit at the height where the capped wide viewport reflows.
    // Below that height the short layout can use less height, but cannot get
    // wider just because it has a different aspect ratio or smaller nodes.
    const crossoverWidth = wide.width / shortMapRatio * wideAspect
    return { ...maximum, width: Math.min(maximum.width, crossoverWidth) }
  }
  return maximum
}

export function mapModeForViewport(width: number, height: number, wideLayout: MapLayout, portraitWindow = true): MapMode {
  // A phone stays in portrait when the browser chrome or dock shortens the
  // map. Only fall back when there is barely enough room for the map controls.
  if (width < 600 && portraitWindow && height >= 96) {
    const { presentation } = wideLayout
    if (presentation === 'stock' || presentation === 'opm' || presentation === 'rss' || presentation === 'overview') return 'phone'
  }
  if (wideLayout.presentation === 'overview') {
    if (width < 900) return width / height > shortMapRatio ? 'compact' : 'portrait'
    return width / height > (wideLayout.overviewSwitchRatio ?? 3) ? 'short' : 'wide'
  }
  const maximum = maximumMapSize(wideLayout)
  // Use one stable wide-layout reference for mode choice. Using the currently
  // selected layout's limits could alternate between wide and short on resize.
  const usableWidth = Math.min(width, maximum.width)
  const usableHeight = Math.min(height, maximum.height)
  const ratio = usableWidth / usableHeight
  const minimumDiameter = wideLayout.presentation === 'system' ? 28 : wideLayout.presentation === 'regional' ? 36 : 0
  // Reflow the Kcalbeloh schematics before their type gets too small on a
  // laptop. Larger desktops retain the full stellar branches.
  if (minimumDiameter && 2 * wideLayout.radius * Math.min(usableWidth / wideLayout.width, usableHeight / wideLayout.height) < minimumDiameter) {
    return ratio > 1.6 ? 'short' : 'portrait'
  }
  if (ratio > shortMapRatio) return 'short'
  return width < 600 || ratio < 1.15 ? 'portrait' : 'wide'
}
