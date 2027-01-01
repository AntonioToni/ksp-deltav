import type { ReleaseRow } from '../campaign/releases'

export function countWarnings(rows: readonly ReleaseRow[]) {
  // Two proposed releases each list the other. The footer counts the pair once.
  const pairs = new Set<string>()
  for (const row of rows) {
    if (!row.selected) continue
    for (const { other } of row.partners) {
      pairs.add(JSON.stringify([row.event.id, other.id].sort()))
    }
  }
  return pairs.size
}
