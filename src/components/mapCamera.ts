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
