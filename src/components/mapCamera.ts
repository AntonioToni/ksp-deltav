export interface CameraSize { width: number; height: number }
export interface CameraPoint { x: number; y: number }
export interface MapCamera extends CameraPoint { zoom: number }

export const fitCamera: MapCamera = { x: 0, y: 0, zoom: 1 }
export const maximumZoom = 6
export const zoomStep = 1.4

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
const boundedZoom = (zoom: number) => zoom <= 1 + 1e-9 ? 1 : zoom >= maximumZoom - 1e-9 ? maximumZoom : zoom

export function boundCamera(camera: MapCamera, size: CameraSize): MapCamera {
  const zoom = boundedZoom(camera.zoom)
  return {
    zoom,
    x: clamp(camera.x, 0, size.width * (1 - 1 / zoom)),
    y: clamp(camera.y, 0, size.height * (1 - 1 / zoom)),
  }
}

/** Preserve the centered, capped fit while the SVG covers the whole viewport. */
export function cameraProjection(size: CameraSize, rect: DOMRectReadOnly, maximum?: CameraSize, bottomInset = 0, rightInset = 0) {
  const width = Math.max(0, rect.width - rightInset)
  const height = Math.max(0, rect.height - bottomInset)
  const scale = Math.min(width / size.width, height / size.height, maximum ? maximum.width / size.width : Infinity, maximum ? maximum.height / size.height : Infinity)
  return {
    scale,
    x: rect.left + (width - size.width * scale) / 2,
    y: rect.top + (height - size.height * scale) / 2,
  }
}

/** Extend the fitted projection to the real SVG edges without changing its scale. */
export function cameraViewBox(camera: MapCamera, rect: DOMRectReadOnly, projection: ReturnType<typeof cameraProjection>) {
  const scale = projection.scale * camera.zoom
  return {
    x: camera.x + (rect.left - projection.x) / scale,
    y: camera.y + (rect.top - projection.y) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  }
}

/** Linear in visible span so the focal point stays fixed through a zoom. */
export function interpolateMapCamera(from: MapCamera, to: MapCamera, progress: number): MapCamera {
  if (progress >= 1) return to
  const weight = 1 - (1 - Math.max(progress, 0)) ** 3
  return {
    x: from.x + (to.x - from.x) * weight,
    y: from.y + (to.y - from.y) * weight,
    zoom: 1 / ((1 - weight) / from.zoom + weight / to.zoom),
  }
}

/** Keep toolbar hit areas clear of the fitted map, even on short viewports. */
export function mapToolbarCorner(
  viewport: DOMRectReadOnly, toolbar: CameraSize, inset: number,
  projection: ReturnType<typeof cameraProjection>, nodes: Iterable<CameraPoint>, hitRadius: number,
  headings: (CameraPoint & CameraSize)[] = [],
  column: CameraSize | null = { width: toolbar.height, height: toolbar.width },
) {
  const left = viewport.left + inset
  const top = viewport.top + inset
  const candidates = [false, true].flatMap(vertical => {
    const size = vertical ? column : toolbar
    if (!size) return []
    const { width, height } = size
    const right = viewport.right - inset - width
    const bottom = viewport.bottom - inset - height
    // A top/left candidate can still extend past the opposite edge.
    if (right < left || bottom < top) return []
    return [
      { corner: 'bottom-right', x: right, y: bottom },
      { corner: 'bottom-left', x: left, y: bottom },
      { corner: 'top-right', x: right, y: top },
      { corner: 'top-left', x: left, y: top },
    ].map(candidate => ({ ...candidate, vertical, width, height, overlaps: 0 }))
  })
  const radius = hitRadius * projection.scale
  for (const node of nodes) {
    const x = projection.x + node.x * projection.scale
    const y = projection.y + node.y * projection.scale
    for (const candidate of candidates) {
      if (x + radius > candidate.x && x - radius < candidate.x + candidate.width
        && y + radius > candidate.y && y - radius < candidate.y + candidate.height) candidate.overlaps++
    }
  }
  for (const heading of headings) {
    const x = projection.x + heading.x * projection.scale
    const y = projection.y + heading.y * projection.scale
    for (const candidate of candidates) {
      if (x + heading.width * projection.scale > candidate.x && x < candidate.x + candidate.width
        && y + heading.height * projection.scale > candidate.y && y < candidate.y + candidate.height) candidate.overlaps++
    }
  }
  const clear = candidates.find(candidate => candidate.overlaps === 0 && candidate.y >= top && candidate.x >= left)
  return clear ? { corner: clear.corner, vertical: clear.vertical } : null
}

export function moveCamera(
  camera: MapCamera, size: CameraSize, projection: ReturnType<typeof cameraProjection>,
  from: CameraPoint, to: CameraPoint, factor = 1,
): MapCamera {
  if (projection.scale <= 0) return camera
  const zoom = boundedZoom(camera.zoom * factor)
  return boundCamera({
    zoom,
    x: camera.x + (from.x - projection.x) / (projection.scale * camera.zoom) - (to.x - projection.x) / (projection.scale * zoom),
    y: camera.y + (from.y - projection.y) / (projection.scale * camera.zoom) - (to.y - projection.y) / (projection.scale * zoom),
  }, size)
}

export function revealCameraPoint(camera: MapCamera, size: CameraSize, point: CameraPoint, margin: number): MapCamera {
  const width = size.width / camera.zoom
  const height = size.height / camera.zoom
  return boundCamera({
    ...camera,
    x: point.x < camera.x + margin ? point.x - margin : Math.max(camera.x, point.x + margin - width),
    y: point.y < camera.y + margin ? point.y - margin : Math.max(camera.y, point.y + margin - height),
  }, size)
}
