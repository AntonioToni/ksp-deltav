import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS, type CalendarKind } from '../utils/gameTime'
import { bounds } from './clock'
import { reservations, scheduled } from './schedule'
import { addSeconds, asSeconds, endsAfter } from './precision'
import type { Item, Lane, WindowRange } from './types'

export type Dated = Item & { utS: number }
export interface Group { at: number; members: Dated[] }

export function windowLimits({ from, span }: WindowRange, calendar: CalendarKind): WindowRange {
  const { first, last } = bounds(calendar)
  const size = Math.min(last - first, Math.max(300, span))
  return { from: Math.max(first, Math.min(last - size, from)), span: size }
}

export function zoomRange(range: WindowRange, span: number, anchor?: number): WindowRange {
  const { from } = range
  const fraction = anchor !== undefined && anchor >= from && anchor <= from + range.span
    ? (anchor - from) / range.span : 0.5
  return { from: from + fraction * (range.span - span), span }
}

export function units(calendar: CalendarKind) {
  const day = calendar === 'earth' ? EARTH_DAY_SECONDS : KERBIN_DAY_SECONDS
  return { day, year: day * (calendar === 'earth' ? 365 : KERBIN_YEAR_DAYS) }
}

// Include the exact mission span if present. Otherwise Fit frames event times only,
// without turning their extent into a mission span or projecting an unknown end.
export function fit(lane: Lane, events: Dated[]) {
  if (!lane.span && events.length === 0) return
  const start = lane.span?.startUT ?? Math.min(...events.map(e => e.utS))
  const end = lane.span?.endUT ?? Math.max(...events.map(e => addSeconds(e.utS, e.durationS ?? 0)))
  const extent = addSeconds(end, -start)
  const span = Math.max(600, extent)
  return { from: start - (span - extent) / 2, span }
}

function dated(item: Item): item is Dated {
  return item.utS !== undefined
}

export function rowsFor(lanes: Lane[], items: Item[]) {
  const rows = new Map(lanes.map(lane => [lane.id, { lane, events: [] as Dated[], count: 0 }]))
  for (const item of items) {
    const row = rows.get(item.missionId)
    if (!row) continue
    row.count++
    if (dated(item)) row.events.push(item)
  }
  for (const { events } of rows.values()) events.sort((a, b) => a.utS - b.utS)
  return [...rows.values()]
}

// One strip marks the union of times with at least two demands, including
// preparation. With equal buffers only the furthest earlier end can extend
// a strip. Do not materialize event pairs or draw guessed unknown tails.
export function sharedBands(items: Item[], prep: number) {
  const bands: { start: number | bigint; end: number | bigint }[] = []
  let until: number | bigint = -Infinity
  let previous: number | bigint = -Infinity
  for (const slot of reservations(items, prep)) {
    if (slot.prepare < until || previous === slot.prepare) {
      const end = slot.end < until ? slot.end : until
      const band = bands.at(-1)
      if (!band || slot.prepare > band.end) bands.push({ start: slot.prepare, end })
      else if (end > band.end) band.end = end
    }
    previous = slot.start
    if (slot.end > until) until = slot.end
  }
  return bands.map(b => ({ start: asSeconds(b.start), end: asSeconds(b.end) }))
}

export function px(t: number, { from, span }: WindowRange, width: number) {
  return Math.min(width, Math.max(0, (t - from) / span * width))
}

// The clickable centers have their own coordinates. Draw every glyph at
// its real UT, including coincident points, clipped spans and tiny burns.
export function groupsFor(events: Dated[], range: WindowRange, width: number, prep: number) {
  const groups: Group[] = []
  const lastUT = addSeconds(range.from, range.span)
  for (const event of events) {
    const t = event.utS
    if (t > lastUT && endsAfter(t, -prep, lastUT)) break
    if (t < range.from && !endsAfter(t, event.durationS ?? 0, range.from)) continue
    if (t > lastUT && !scheduled(event)) continue
    const at = Math.max(22, Math.min(px(t, range, width), width - 22))
    const last = groups.at(-1)
    if (last && at - last.at < 46) last.members.push(event)
    else groups.push({ at, members: [event] })
  }
  return groups
}

export function visibleRows(count: number, top: number, height: number, rowHeight: number, keep: number[]) {
  const first = Math.max(0, Math.floor(top / rowHeight) - 2)
  const after = Math.min(count, Math.ceil((top + height) / rowHeight) + 2)
  const rows = new Set(keep.filter(i => i >= 0 && i < count))
  for (let i = first; i < after; ++i) rows.add(i)
  return [...rows].sort((a, b) => a - b)
}

// Aligned UT ticks with room for a day or clock label and a touch target.
// Across very long spans keep the loop bounded even for fits of many years.
export function ticksFor({ from, span }: WindowRange, calendar: CalendarKind, width: number, reference?: number) {
  const { day, year } = units(calendar)
  const target = span / Math.max(1, Math.floor(width / (span > day ? 106 : 76)))
  const step = [60, 120, 180, 300, 600, 900, 1800, 3600, 7200,
    day, day * 2, day * 5, day * 10, day * 20, day * 50, day * 100, year]
    .find(seconds => seconds >= target) ?? Math.ceil(target / year) * year
  const dates = step >= day
  const gap = dates ? 100 : 60
  const margin = gap / 2 * span / width
  const first = from + margin
  const last = from + span - margin
  const times: number[] = []
  const ref = reference !== undefined && reference >= first && reference <= last ? reference : undefined
  for (let tick = Math.ceil(first / step) * step; tick <= last; tick += step) {
    if (ref === undefined || Math.abs(ref - tick) >= 2 * margin) times.push(tick)
  }
  if (ref !== undefined) times.push(ref)
  times.sort((a, b) => a - b)
  const ends = times.length < 2 && width >= 2 * gap
  return { times: ends ? [from, from + span] : times, dates, ends }
}
