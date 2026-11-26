import type { MapLayout, MapMode } from './mapLayout'
import type { CameraSize } from './mapCamera'

const shortMapRatio = 2.8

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
