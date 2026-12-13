export const intervalMs = 1000
export const staleMs = 3000

// Use local elapsed time since the START of a read as a conservative age.
// A selection change while a request is pending must suppress its reply.
export function freshness(ageMs: number, requested: string, selected: string) {
  if (requested !== selected || !Number.isFinite(ageMs) || ageMs < 0) return 'unavailable'
  return ageMs >= staleMs ? 'stale' : 'live'
}
