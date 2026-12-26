import { pointToSegmentDistance } from './orbitalGeometry'
import type { Vector3 } from '../types/orbital'
import type { DatedPathSample, prepareOrbitalPath } from './orbitalSignals'

type Geometry = Extract<ReturnType<typeof prepareOrbitalPath>, {status: 'success'}>
export const pathSampleIntervals = 240
export type TimedPathSample = { parameter: number; sample: DatedPathSample }
export interface DatedPathSweep {
  samples: TimedPathSample[]
  unresolved: boolean
  poses: number
  probes: number
}

const maxPositions = 2800
const maxProbes = 120_000
const maxExtraSamples = 640

/** Probe distance to the finite segment in a moving body's frame. Distance
 * to a segment changes no faster than the faster endpoint in that frame. */
export function* refineDatedTimes(geometry: Pick<Geometry, 'interval' | 'occluders' | 'relativeSpeedBound' | 'positionsAt'>, ids: readonly string[], pairs: readonly (readonly [number, number])[],
  stellarIds: ReadonlySet<string>, occlusion: number, positionBudget = maxPositions) {
  const { start, end } = geometry.interval
  const coarse = Array.from({ length: pathSampleIntervals + 1 }, (_, index) => start + index / pathSampleIntervals * (end - start))
  const retained = new Set(coarse)
  const positions = new Map<number, Record<string, Vector3>>()
  let probes = 0
  let unresolved = false
  function pose(time: number) {
    const cached = positions.get(time)
    if (cached) return cached
    if (positions.size >= positionBudget) return
    const next = geometry.positionsAt(time)
    positions.set(time, next)
    return next
  }

  // The direct stellar search runs first, followed by stars on alternate
  // links, then planets and moons. Reverse links share the same obstruction.
  const seen = new Set<string>()
  const distinct = [[0, ids.length - 1] as const, ...pairs].flatMap(([from, to]) => {
    const a = ids[from]!, b = ids[to]!
    const key = JSON.stringify(a < b ? [a, b] : [b, a])
    if (seen.has(key)) return []
    seen.add(key)
    return [[a, b] as const]
  })
  const bodies = [...geometry.occluders].sort((a, b) => Number(stellarIds.has(b.id)) - Number(stellarIds.has(a.id)))
  const allPairs = bodies.flatMap(body => distinct.flatMap(([a, b]) => {
    if (a === body.id || b === body.id) return []
    const speed = Math.max(geometry.relativeSpeedBound(a, body.id), geometry.relativeSpeedBound(b, body.id))
    const radius = body.radiusM * occlusion
    return Number.isFinite(speed) ? [{ a, b, body: body.id, speed, radius }] : []
  }))
  const resolution = Math.max(.25, Math.min(20, (end - start) / 1e6))
  function clearance(time: number, target: typeof allPairs[number]) {
    const position = pose(time)
    const point = position?.[target.body]
    const from = position?.[target.a]
    const to = position?.[target.b]
    return point && from && to ? pointToSegmentDistance(point, from, to) - target.radius : undefined
  }

  sweep: for (const target of allPairs) {
    let leftClearance = clearance(start, target)
    const epsilon = Math.min(Math.max(1e-6, target.radius * 1e-9), target.radius * 1e-6)
    for (let index = 1; index < coarse.length; index++) {
      const left = coarse[index - 1]!, right = coarse[index]!
      const rightClearance = clearance(right, target)
      const pending = [{ left, right, a: leftClearance, b: rightClearance }]
      leftClearance = rightClearance
      while (pending.length) {
        if (++probes > maxProbes || retained.size >= coarse.length + maxExtraSamples || positions.size >= positionBudget) {
          unresolved = true
          break sweep
        }
        if (probes % 24 === 0) yield
        const part = pending.pop()!
        if (part.a === undefined || part.b === undefined) { unresolved = true; continue }
        const { a, b } = part
        const width = part.right - part.left
        const uncertainty = target.speed * width / 2
        if (Math.min(a, b) - uncertainty >= -epsilon || Math.max(a, b) + uncertainty < -epsilon) continue
        const mid = part.left + width / 2
        if (width <= resolution || mid === part.left || mid === part.right) {
          const value = clearance(mid, target)
          if (a < -epsilon || b < -epsilon || value !== undefined && value < -epsilon) {
            retained.add(part.left)
            retained.add(mid)
            retained.add(part.right)
          } else unresolved = true
          continue
        }
        const middle = clearance(mid, target)
        pending.push({ left: mid, right: part.right, a: middle, b }, { left: part.left, right: mid, a, b: middle })
      }
    }
  }

  return { times: [...retained].sort((a, b) => a - b), unresolved, poses: positions.size, probes }
}

export function* sampleDatedPath(geometry: Geometry, ids: readonly string[], pairs: readonly (readonly [number, number])[],
  stellarIds: ReadonlySet<string>, occlusion: number, positionBudget = maxPositions): Generator<void, DatedPathSweep> {
  const { times, ...diagnostics } = yield* refineDatedTimes(geometry, ids, pairs, stellarIds, occlusion, positionBudget)
  const samples: TimedPathSample[] = []
  for (const parameter of times) {
    samples.push({ parameter, sample: geometry.sample(parameter) })
    yield
  }
  return { samples, ...diagnostics }
}
