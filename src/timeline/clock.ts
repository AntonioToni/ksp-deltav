import {
  EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS, gameDateToUT, utToGameDate, parseCalendarDateDraft, type GameDateResult,
  type CalendarDateDraft, type CalendarKind,
} from '../utils/gameTime'
import type { DurationFields } from './types'
import { addSeconds, withFraction } from './precision'

export { addSeconds, minuteSeconds, prepMinutes } from './precision'

const daySeconds = (calendar: CalendarKind) => calendar === 'kerbin' ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS

function limits(calendar: CalendarKind) {
  function midnight(year: number, day: number) {
    const result = gameDateToUT({ year, day, hour: 0, minute: 0, second: 0 }, calendar)
    if (result.status !== 'success') throw new Error('Invalid calendar boundary.')
    return result.utS
  }
  const until = midnight(9999, calendar === 'kerbin' ? KERBIN_YEAR_DAYS : 365) + daySeconds(calendar)
  // Include fractions of the last second. Neither exclusive upper bound is
  // a power of two, so the preceding double is one unit in its last place away.
  return { first: midnight(1, 1), last: until - 2 ** (Math.floor(Math.log2(until)) - 52) }
}

const calendars = { kerbin: limits('kerbin'), earth: limits('earth') }

export function bounds(calendar: CalendarKind) {
  return calendars[calendar]
}

const pad = (n: number) => String(n).padStart(2, '0')

// Preserve decimal digits from UT itself. Subtracting large whole days or
// adding the RSS epoch first can leave spurious digits or erase a fraction.
function fraction(value: number) {
  if (Number.isInteger(value)) return ''
  const [mantissa, exponent] = String(Math.abs(value)).split('e-')
  const digits = exponent
    ? '0'.repeat(Number(exponent) - 1) + mantissa!.replace('.', '')
    : mantissa!.split('.')[1]!
  if (value >= 0) return '.' + digits
  // E.g. UT -0.1 is 0.9 seconds after the preceding whole second.
  const complement = 10n ** BigInt(digits.length) - BigInt(digits)
  return '.' + String(complement).padStart(digits.length, '0')
}

export function stamp(ut: number, calendar: CalendarKind): CalendarDateDraft & { date: string } {
  const d = utToGameDate(Math.floor(ut), calendar)
  if (!d) return { year: '', day: '', time: '', date: 'Outside calendar' }
  const sub = fraction(ut)
  const time = pad(d.hour) + ':' + pad(d.minute) + (d.second || sub ? ':' + pad(d.second) + sub : '')
  const date = (calendar === 'kerbin' ? 'Y' : '') + d.year + ' D' + d.day
  return { year: String(d.year), day: String(d.day), time, date }
}

// Validate with the planner's parser, then combine the integer calendar time
// and decimal fraction separately. Otherwise e.g. 1950 D365 23:59:59.7
// loses precision when Earth's day offset nearly cancels the seconds of day.
export function parseTimelineDate(fields: CalendarDateDraft, calendar: CalendarKind): GameDateResult {
  const parts = /^(\d{1,2}:\d{2}:\d{2})\.(\d+)$/.exec(fields.time)
  if (!parts) return parseCalendarDateDraft(fields, calendar)
  const base = parseCalendarDateDraft({ ...fields, time: parts[1]! }, calendar)
  if (base.status === 'invalid') return base
  const utS = withFraction(base.utS, parts[2]!)
  return utToGameDate(utS, calendar) ? { status: 'success', utS }
    : { status: 'invalid', errors: ['Time exceeds the campaign calendar.'] }
}

export function durationFields(seconds: number, calendar: CalendarKind): DurationFields {
  const day = daySeconds(calendar)
  const whole = Math.floor(seconds)
  return {
    days: String(Math.floor(whole / day)),
    hours: String(Math.floor(whole % day / 3600)),
    minutes: String(Math.floor(whole % 3600 / 60)),
    seconds: String(whole % 60) + fraction(seconds),
  }
}

/** Blank components contribute zero, but a known duration needs at least one
 * explicit number. Days use the campaign calendar, never the active planner.
 */
export function parseDuration(fields: DurationFields, calendar: CalendarKind, start?: number): number | string {
  const days = fields.days.trim()
  const hours = fields.hours.trim()
  const minutes = fields.minutes.trim()
  const seconds = fields.seconds.trim()
  if (!days && !hours && !minutes && !seconds) return 'Enter a duration, or zero for a milestone.'
  if ([days, hours, minutes].some(value => value && !/^\d+$/.test(value))
    || (seconds && !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(seconds))) {
    return 'Use nonnegative whole days, hours and minutes. Seconds can include a fraction.'
  }
  const whole = Number(days) * daySeconds(calendar) + Number(hours) * 3600 + Number(minutes) * 60
  const duration = addSeconds(whole, Number(seconds))
  const origin = start ?? bounds(calendar).first
  if (!utToGameDate(origin, calendar) || !utToGameDate(addSeconds(origin, duration), calendar)) {
    return 'Duration exceeds the campaign calendar.'
  }
  return duration
}

export function length(seconds: number | undefined, calendar: CalendarKind, compact = false) {
  if (seconds === undefined) return 'Duration unknown'
  if (seconds === 0) return 'Milestone'
  // Only derived summaries round. Keep a positive sub-millisecond interval
  // distinct from a point and round before splitting so 59.9999 carries.
  if (compact && !Number.isInteger(seconds)) {
    if (seconds < 0.001) return '<0.001 s'
    seconds = Math.round(seconds * 1000) / 1000
  }
  const d = durationFields(seconds, calendar)
  return [
    d.days !== '0' && d.days + ' d',
    d.hours !== '0' && d.hours + ' h',
    d.minutes !== '0' && d.minutes + ' min',
    d.seconds !== '0' && d.seconds + ' s',
  ].filter(Boolean).join(' ')
}

export function relative(ut: number, reference: number | undefined, calendar: CalendarKind) {
  if (reference === undefined) return 'No reference'
  if (ut === reference) return 'Now'
  const distance = length(Math.abs(addSeconds(ut, -reference)), calendar, true)
  return ut > reference ? 'In ' + distance : distance + ' ago'
}

export function dateTime(ut: number, calendar: CalendarKind) {
  const d = stamp(ut, calendar)
  return [d.date, d.time].join(' ')
}
