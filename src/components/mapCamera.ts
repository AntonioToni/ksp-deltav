export interface CameraSize { width: number; height: number }
export interface CameraPoint { x: number; y: number }
export interface MapCamera extends CameraPoint { zoom: number }

export const fitCamera: MapCamera = { x: 0, y: 0, zoom: 1 }
export const maximumZoom = 6
export const zoomStep = 1.4

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

export function boundCamera(camera: MapCamera, size: CameraSize): MapCamera {
  const zoom = clamp(camera.zoom, 1, maximumZoom)
  return {
    zoom,
    x: clamp(camera.x, 0, size.width * (1 - 1 / zoom)),
    y: clamp(camera.y, 0, size.height * (1 - 1 / zoom)),
  }
}

/** Match SVG xMidYMid meet, including the space around the drawn viewBox. */
export function cameraProjection(size: CameraSize, rect: DOMRectReadOnly) {
  const scale = Math.min(rect.width / size.width, rect.height / size.height)
  return {
    scale,
    x: rect.left + (rect.width - size.width * scale) / 2,
    y: rect.top + (rect.height - size.height * scale) / 2,
  }
}

/** Keep toolbar hit areas clear of the fitted map, even on short viewports. */
export function mapToolbarCorner(
  viewport: DOMRectReadOnly, toolbar: CameraSize, inset: number,
  projection: ReturnType<typeof cameraProjection>, nodes: Iterable<CameraPoint>, hitRadius: number,
) {
  const left = viewport.left + inset
  const top = viewport.top + inset
  const candidates = [false, true].flatMap(vertical => {
    const { width, height } = vertical ? { width: toolbar.height, height: toolbar.width } : toolbar
    const right = viewport.right - inset - width
    const bottom = viewport.bottom - inset - height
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
  const clear = candidates.find(candidate => candidate.overlaps === 0 && candidate.y >= top && candidate.x >= left)
  return clear ? { corner: clear.corner, vertical: clear.vertical } : null
}

export function moveCamera(
  camera: MapCamera, size: CameraSize, projection: ReturnType<typeof cameraProjection>,
  from: CameraPoint, to: CameraPoint, factor = 1,
): MapCamera {
  if (projection.scale <= 0) return camera
  const zoom = clamp(camera.zoom * factor, 1, maximumZoom)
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
