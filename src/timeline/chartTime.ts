import { addSeconds, bounds, durationFields, stamp } from './clock'
import { px, units, type Dated, type Group } from './viewport'
import type { ChartProps, WindowRange } from './types'

type Calendar = ChartProps['calendar']

export function presetsFor(calendar: Calendar) {
  const { day, year } = units(calendar)
  return [600, 2700, 10800, day, 7 * day, 30 * day, 90 * day, year]
}

// Truncate the displayed viewport only. A partially elapsed minute still
// belongs to its original day, even for negative Earth UT.
export function chartStamp(ut: number, calendar: Calendar, span: number) {
  const { date, time } = stamp(Math.floor(ut), calendar)
  return { date, time: span <= 600 ? time.padEnd(8, ':00') : time.slice(0, 5) }
}

export function rangeLabel({ from, span }: WindowRange, calendar: Calendar) {
  const a = chartStamp(from, calendar, span)
  const b = chartStamp(Math.min(addSeconds(from, span), bounds(calendar).last), calendar, span)
  return a.date + ' · ' + a.time + ' – ' + (a.date === b.date ? '' : b.date + ' · ') + b.time
}

export function compactSpan(span: number, calendar: Calendar) {
  const d = durationFields(Math.round(span), calendar)
  const parts = [d.days + 'd', d.hours + 'h', d.minutes + 'm', d.seconds + 's']
  return (Number.isInteger(span) ? '' : '≈') + parts.filter(part => !part.startsWith('0')).join(' ')
}

export function instantAt(range: WindowRange, width: number, x: number) {
  return range.from + Math.max(0, Math.min(1, x / width)) * range.span
}

// At close zoom a minute is a large part of the window. Keep the nearest
// whole second there. Clamp the snapped instant, not the editor or viewport.
export function proposedTime({ from, span }: WindowRange, ut: number) {
  const step = span <= 600 ? 1 : 60
  const first = Math.ceil(from / step)
  const last = Math.floor(addSeconds(from, span) / step)
  return Math.max(first, Math.min(last, Math.round(ut / step))) * step
}

// Share the painted geometry with primary clicks and the context menu.
// Explicit labels still address their button. Several bars can be painted
// on the same pixels, so expose every possible target instead of guessing.
export function hitsAt(groups: Group[], marker: string | undefined, range: WindowRange, width: number,
  x: number, distanceFromBar: number): Dated[] {
  const hits: Dated[] = []
  for (const group of groups) {
    if (marker && group.members[0]?.id === marker) {
      hits.push(...group.members)
    } else if (Math.abs(distanceFromBar) <= (marker ? 6 : 12)) {
      for (const e of group.members) {
        const start = px(e.utS, range, width)
        const end = px(addSeconds(e.utS, e.durationS ?? 0), range, width)
        if ((e.durationS && x >= start && x < end)
          || (e.utS >= range.from && e.utS <= range.from + range.span && Math.abs(start - x) <= 7)) hits.push(e)
      }
    }
  }
  return hits
}
