import type { Position } from '../../../src/telemetry/provider'

// Right-handed diagnostic basis, +Z north. Use only a measured, non-rotating
// parent frame. A radial or near-zero trajectory has no reliable plane.
export function orbitalSummary({ positionM: r, velocityMps: v }: NonNullable<Position['parentFrame']>, referenceM: number) {
  const radius = Math.hypot(r.x, r.y, r.z)
  const speed = Math.hypot(v.x, v.y, v.z)
  const x = r.y * v.z - r.z * v.y
  const y = r.z * v.x - r.x * v.z
  const z = r.x * v.y - r.y * v.x
  const inclination = Math.hypot(x, y, z) > radius * speed * 1e-10
    ? Math.atan2(Math.hypot(x, y), z) * 180 / Math.PI : undefined
  return { radius, speed, altitude: radius - referenceM, inclination }
}
