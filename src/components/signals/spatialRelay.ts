import type { Vector3 } from '../../types/orbital'
import { formatOrbitalCoordinate, type StellarRelayRegion } from '../../utils/orbitalRelay'
import type { RelayPlacementDraft } from './OrbitalRelayPlacement'

type Point = Pick<Vector3, 'x' | 'y'>
export interface Projection {
  bounds: Point & { width: number; height: number }
  width: number
  height: number
  camera: Point
  scale: number
}

export function projectWorld(point: Point, { bounds, width, height, camera, scale }: Projection): Point {
  return { x: width / 2 + (point.x - bounds.x) * scale + camera.x,
    y: height / 2 - (point.y - bounds.y) * scale + camera.y }
}

export function worldAt(point: Point, { bounds, width, height, camera, scale }: Projection): Vector3 {
  return { x: bounds.x + (point.x - width / 2 - camera.x) / scale,
    y: bounds.y - (point.y - height / 2 - camera.y) / scale, z: 0 }
}

/** Client and screen CTM both use CSS pixels. Reject the letterbox outside the rendered viewBox. */
export function spatialPoint(svg: SVGSVGElement, client: Point, projection: Projection): Vector3 | undefined {
  const matrix = svg.getScreenCTM()
  if (!matrix || matrix.is2D === false) return
  const { a, b, c, d, e, f } = matrix
  const determinant = a * d - b * c
  const box = svg.viewBox.baseVal
  const { scale, width, height, bounds } = projection
  if (!determinant || ![determinant, e, f, client.x, client.y, box.x, box.y].every(Number.isFinite)
    || ![scale, width, height, bounds.width, bounds.height, box.width, box.height].every(n => Number.isFinite(n) && n > 0)) return

  // Some engines still return SVGMatrix, which exposes only the six
  // affine coefficients, inverse() and no DOMMatrix.transformPoint().
  let inverse: DOMMatrix
  try { inverse = matrix.inverse() } catch { return }
  const local = {
    x: inverse.a * client.x + inverse.c * client.y + inverse.e,
    y: inverse.b * client.x + inverse.d * client.y + inverse.f,
  }
  if (local.x < box.x || local.x > box.x + box.width || local.y < box.y || local.y > box.y + box.height) return
  const point = worldAt(local, projection)
  if (Number.isFinite(point.x) && Number.isFinite(point.y)) return point
}

/** The form's rounded strings are display values until the corresponding field is edited. */
export function placementAtPoint(draft: RelayPlacementDraft, point: Point, origin: Point) {
  const dx = point.x - origin.x, dy = point.y - origin.y
  const radiusM = Math.hypot(dx, dy), angleRad = Math.atan2(dy, dx)
  return { ...draft, radiusM, angleRad, changed: true,
    radius: formatOrbitalCoordinate(radiusM / 1e9, 3), angle: formatOrbitalCoordinate(angleRad * 180 / Math.PI, 2) }
}

/** Whole-frame failure leaves the native context menu in charge. A bad
 * individual point within a supported frame instead gets a dated reason. */
export function canPickRelay(region: StellarRelayRegion, positions: Readonly<Record<string, Vector3>>, state: {
  actual: boolean; dated: boolean; playing: boolean; blocked: boolean
}) {
  if (!state.actual || !state.dated || state.playing || state.blocked) return false
  const located = (id: string) => {
    const point = positions[id]
    return !!point && [point.x, point.y, point.z].every(Number.isFinite)
  }
  return located(region.parent.id) && region.exclusions.every(body => located(body.id))
}
