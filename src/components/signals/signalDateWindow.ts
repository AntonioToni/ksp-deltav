import type { OrbitalSweepInterval } from '../../types/orbital'
import { EARTH_DAY_SECONDS, EARTH_EPOCH_YEAR, KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS, gameDateToUT, utToGameDate, type CalendarKind, type GameDate } from '../../utils/gameTime'
import type { signalPathPeriods } from '../../utils/orbitalSignals'

export type SignalWindowSize = 'day' | 'month' | 'year' | 'local-orbit' | 'orbit' | 'two-orbits'

export const signalWindowOptions: ReadonlyArray<{ value: SignalWindowSize; label: string }> = [
  { value: 'day', label: 'One in-game day' },
  { value: 'month', label: '30 in-game days' },
  { value: 'year', label: 'One in-game year' },
  { value: 'local-orbit', label: 'One shortest orbital period' },
  { value: 'orbit', label: 'One outer orbital period' },
  { value: 'two-orbits', label: 'Two outer orbital periods' },
]

function calendarUT(calendar: CalendarKind, year: number, rest?: Partial<GameDate>) {
  const date = gameDateToUT({ year, day: 1, hour: 0, minute: 0, second: 0, ...rest }, calendar)
  return date.status === 'success' ? date.utS : NaN
}

export function signalDateWindow(calendar: CalendarKind, size: SignalWindowSize, anchor: number,
  periods: ReturnType<typeof signalPathPeriods>): OrbitalSweepInterval {
  const day = calendar === 'kerbin' ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS
  const date = utToGameDate(anchor, calendar)
  const year = date?.year ?? EARTH_EPOCH_YEAR
  const first = calendarUT(calendar, 1)
  const last = calendarUT(calendar, 9999, calendar === 'kerbin'
    ? { day: KERBIN_YEAR_DAYS, hour: 5, minute: 59, second: 59.9999 }
    : { day: 365, hour: 23, minute: 59, second: 59.9999 })
  const yearLength = calendar === 'kerbin' ? day * KERBIN_YEAR_DAYS
    : year === 9999 ? day * 365 : calendarUT(calendar, year + 1) - calendarUT(calendar, year)
  const duration = Math.max(1, Math.min(last - first, {
    day, month: 30 * day, year: yearLength, 'local-orbit': periods?.shortest ?? yearLength, orbit: periods?.longest ?? yearLength,
    'two-orbits': periods ? 2 * periods.longest : yearLength,
  }[size]))
  const center = date ? anchor : 0
  const start = Math.min(last - duration, Math.max(center >= 0 ? 0 : first, center - duration / 2))
  const overview = periods !== null && duration > periods.shortest * 8
  return { start, end: start + duration, kind: 'fixed-time', overview: overview || undefined,
    label: overview ? 'Coarse overview · Brief interruptions may be missed' : 'Selected time window' }
}
