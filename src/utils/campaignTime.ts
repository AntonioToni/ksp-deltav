import type { TelemetryReading } from '../telemetry/session'
import { isUniversalTime } from './gameTime'

export type CampaignClock =
  | { source: 'manual'; utS: number }
  | { source: 'live'; read: () => TelemetryReading }

/** Resolve on demand. A selected live clock suspends on loss and never advances by itself. */
export function readCampaignTime(clock: CampaignClock) {
  if (clock.source === 'manual') {
    return isUniversalTime(clock.utS)
      ? { source: clock.source, status: 'ready', utS: clock.utS } as const
      : { source: clock.source, status: 'invalid' } as const
  }
  const reading = clock.read()
  if (reading.status !== 'fresh') return { source: clock.source, ...reading } as const
  const { observation, ...context } = reading
  return { source: clock.source, ...context, utS: observation.utS } as const
}
