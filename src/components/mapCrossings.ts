import type { Point } from './mapLayout'

interface Band {
  id: string
  points: Point[]
}

export function segmentCrossing(a: Point, b: Point, c: Point, d: Point): Point | undefined {
  const x = b.x - a.x, y = b.y - a.y
  const u = d.x - c.x, v = d.y - c.y
  const cross = x * v - y * u
  if (Math.abs(cross) < 1e-7) return
  const t = ((c.x - a.x) * v - (c.y - a.y) * u) / cross
  const s = ((c.x - a.x) * y - (c.y - a.y) * x) / cross
  if (t < -1e-7 || t > 1 + 1e-7 || s < -1e-7 || s > 1 + 1e-7) return
  return { x: a.x + x * t, y: a.y + y * t }
}

/** Cut the lower band at a crossing while leaving both real paths intact. */
export function mapUnderpasses(bands: Band[], stationClearance: number, sharedDeparture?: { center: Point; radius: number }): Map<string, Point[]> {
  const gaps = new Map<string, Point[]>()
  const near = (a: Point, b: Point, distance: number) => Math.hypot(a.x - b.x, a.y - b.y) < distance
  for (const [index, band] of bands.entries()) {
    const points: Point[] = []
    for (const upper of bands.slice(index + 1)) {
      const junctions = [band, upper].flatMap(line => [line.points[0], line.points.at(-1)])
      for (const [i, b] of band.points.slice(1).entries()) for (const [j, d] of upper.points.slice(1).entries()) {
        const point = segmentCrossing(band.points[i]!, b, upper.points[j]!, d)
        if (point && junctions.every(end => !end || !near(point, end, stationClearance))
          && (!sharedDeparture || !near(point, sharedDeparture.center, sharedDeparture.radius))
          && points.every(existing => !near(point, existing, 2))) points.push(point)
      }
    }
    if (points.length) gaps.set(band.id, points)
  }
  return gaps
}
