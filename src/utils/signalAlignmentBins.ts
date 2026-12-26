import type { Vector3 } from '../types/orbital'
import { normalizeDegrees } from './orbitalGeometry'

export function sampledAlignment(a: Vector3 | undefined, b: Vector3 | undefined, parent: Vector3 | undefined) {
  if (!a || !b || !parent) return
  const ax = a.x - parent.x, ay = a.y - parent.y
  const bx = b.x - parent.x, by = b.y - parent.y
  if (Math.hypot(ax, ay) === 0 || Math.hypot(bx, by) === 0) return
  const angle = normalizeDegrees((Math.atan2(by, bx) - Math.atan2(ay, ax)) * 180 / Math.PI)
  return Number.isFinite(angle) ? angle : undefined
}

export const alignmentBinDegrees = 10
export interface AlignmentBin { index: number; low: number; high: number; ut: number }

export function alignmentBins(samples: Iterable<{ angle: number | undefined; signal: number | null; ut: number }>) {
  const bins = new Map<number, AlignmentBin>()
  for (const { angle, signal, ut } of samples) {
    if (angle === undefined || signal === null || !Number.isFinite(signal)) continue
    const index = Math.floor(angle / alignmentBinDegrees)
    const previous = bins.get(index)
    bins.set(index, { index, low: Math.min(previous?.low ?? signal, signal), high: Math.max(previous?.high ?? signal, signal), ut: previous?.ut ?? ut })
  }
  return [...bins.values()].sort((a, b) => a.index - b.index)
}
