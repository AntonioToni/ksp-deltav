// Bound only in the study bundle. Keep the real filters, chart, selection,
// clock and editor guard. No calls to the app repository or layout storage.
import { useState } from 'react'
import type { LoadedCampaign } from '../../../src/campaign'
import type { Preferences } from '../../../src/timeline/session'
export { useLeaveGuard } from '../../../src/timeline/session'
export type { Preferences }

export function readPreferences(): Preferences {
  return { folded: false, rail: 'default', collapsed: false }
}
export function writePreferences() { /* page only */ }
export function useRecord(base: LoadedCampaign) {
  const [error, fail] = useState('')
  const unavailable = () => fail('Manual edits are read-only in this study. Cancel to continue.')
  return { base, latest: undefined, accept: unavailable, save: unavailable, busy: false, error, fail }
}
