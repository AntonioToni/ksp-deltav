// Dedicated workers have a different performance.now() origin from their
// owner. Translate the two monotonic clocks for transit only. Timer precision
// reduction can produce a small negative interval at the boundary.
export const sharedNow = () => performance.timeOrigin + performance.now()
export function transit(sentAt?: number, receivedAt = sharedNow()) {
  if (sentAt === undefined) return
  const difference = receivedAt - sentAt
  return Number.isFinite(difference) && difference >= -10 && difference <= 6000 ? Math.max(0, difference) : undefined
}
