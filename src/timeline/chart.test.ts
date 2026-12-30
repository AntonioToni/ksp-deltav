import { describe, expect, it } from 'vitest'
import { bounds, stamp } from './clock'
import { chartStamp, compactSpan, hitsAt, instantAt, presetsFor, proposedTime, rangeLabel } from './chartTime'
import { fit, groupsFor, px, rowsFor, sharedBands, ticksFor, units, visibleRows, windowLimits, zoomRange } from './viewport'
import type { Item } from './types'

const lane = { id: 'm', title: 'Expedition' }
const event = (id: string, utS: number, durationS?: number) => ({
  id, missionId: lane.id, revision: 'r', title: id, intervention: true,
  status: 'planned', notes: '', provenance: { kind: 'manual' }, priority: 'normal', utS, durationS,
}) satisfies Item

describe('Timeline chart camera', () => {
  it('holds an inspected fraction through zoom and resize and otherwise zooms at centre', () => {
    const range = { from: -400, span: 1200 }
    const next = zoomRange(range, 600, -100)
    expect(px(-100, next, 200)).toBe(50)
    expect(px(-100, next, 1200)).toBe(300)
    expect(zoomRange(range, 600, -401)).toEqual({ from: -100, span: 600 })
    expect(zoomRange(range, 600)).toEqual({ from: -100, span: 600 })
  })

  it('bounds pans to the campaign calendar without losing Earth dates before UT zero', () => {
    const range = { from: -120, span: 600 }
    expect(windowLimits(range, 'kerbin')).toEqual({ from: 0, span: 600 })
    expect(windowLimits(range, 'earth')).toEqual(range)
    expect(windowLimits({ from: bounds('earth').last, span: 600 }, 'earth').from).toBe(bounds('earth').last - 600)
    expect(units('earth').day).toBe(86400)
    expect(units('kerbin')).toEqual({ day: 21600, year: 21600 * 426 })
  })

  it('uses an explicit span first, otherwise frames known starts and ends, including points', () => {
    const events = [event('point', 100, 0), event('later', 700, 400), event('unknown', 450)]
    expect(fit(lane, [])).toBeUndefined()
    expect(fit(lane, events)).toEqual({ from: 100, span: 1000 })
    expect(fit({ ...lane, span: { startUT: 300, endUT: 1000 } }, events)).toEqual({ from: 300, span: 700 })
    expect(fit({ ...lane, span: { startUT: 400, endUT: 400 } }, [])).toEqual({ from: 100, span: 600 })
    expect(lane).not.toHaveProperty('span')
  })

  it('keeps reference and tick targets separate, using absolute dates at year scale', () => {
    const range = { from: -300, span: 2700 }
    const { times } = ticksFor(range, 'earth', 1024, 0.25)
    expect(times).toContain(0.25)
    expect(times).not.toContain(0)
    expect(times.every((t, i) => !i || (t - times[i-1]!) / range.span * 1024 >= 44)).toBe(true)
    const year = ticksFor({ from: 0, span: units('kerbin').year }, 'kerbin', 218)
    expect(year.dates).toBe(true)
    expect(year.times).toHaveLength(2)
    expect(ticksFor({ from: 0, span: bounds('kerbin').last }, 'kerbin', 1440).times.length).toBeLessThan(16)
  })
})

describe('Timeline visibility, collisions and interaction', () => {
  it('sorts only the dated projection, preserving order for simultaneous visits', () => {
    const input = [event('b', 1), { ...event('task', 0), utS: undefined }, event('a', 1), event('c', 0)]
    const rows = rowsFor([lane], input)
    expect(rows[0]?.count).toBe(4)
    expect(rows[0]?.events.map(e => e.id)).toEqual(['c', 'b', 'a'])
    expect(input.map(e => e.id)).toEqual(['b', 'task', 'a', 'c'])
  })

  it('keeps the active row and selection mounted with visible rows and overscan', () => {
    expect(visibleRows(100, 64 * 70, 256, 64, [0, 98])).toEqual([0,68,69,70,71,72,73,74,75,98])
    expect(visibleRows(2, 0, 256, 128, [-1, 0, 1])).toEqual([0,1])
  })

  it('shows ongoing activity, points and preparation entering the window, respecting open ends', () => {
    const events = [event('past', 1, 99), event('ongoing', 2, 99), event('point', 100, 0),
      event('near', 205, 20), event('far', 240)]
    const groups = groupsFor(events, { from: 100, span: 100 }, 200, 10)
    expect(groups.map(g => g.members.map(e => e.id))).toEqual([['ongoing','point'],['near']])
    expect(groups.map(g => g.at)).toEqual([22,178])
  })

  it('groups distant-scale burns without modifying their proportional length or losing the last item', () => {
    const range = { from: 0, span: units('kerbin').year }
    const events = Array.from({ length: 500 }, (_, i) => event(String(i), i, 120))
    const groups = groupsFor(events, range, 1200, 0)
    expect(groups).toHaveLength(1)
    expect(groups[0]?.members.at(-1)?.id).toBe('499')
    expect(px(120, range, 1200)).toBeCloseTo(120 * 1200 / range.span)
    expect(events[0]?.utS).toBe(0)
  })

  it('merges busy stripes, excludes passive events and never draws an uncertain tail', () => {
    const events = [event('a', 0, 240), event('b', 300, 120), event('unknown', 500),
      { ...event('quiet', 50, 1800), intervention: false }, event('later', 750)]
    expect(sharedBands(events, 0)).toEqual([])
    expect(sharedBands(events, 120)).toEqual([{ start: 180, end: 240 }, { start: 380, end: 420 }])
    expect(sharedBands([event('a', 0, 0), event('b', 1, 0)], 1)).toEqual([{ start: 0, end: 0 }])
    expect(sharedBands(Array.from({ length: 2000 }, (_, i) => event(String(i), 0, 60)), 0))
      .toEqual([{ start: 0, end: 60 }])
  })
})

describe('Chart display and lane actions', () => {
  it('uses the campaign calendar for intermediate elapsed scales and leaves arbitrary spans intact', () => {
    for (const calendar of ['kerbin', 'earth'] as const) {
      const day = calendar === 'kerbin' ? 21600 : 86400
      expect(presetsFor(calendar)).toEqual([600, 2700, 10800, day, 7 * day, 30 * day, 90 * day,
        (calendar === 'kerbin' ? 426 : 365) * day])
      expect(compactSpan(26 * day + 13500, calendar)).toBe('26d 3h 45m')
    }
    const original = { from: 5017468.095369393, span: 21600 }
    expect(rangeLabel(original, 'kerbin')).toBe('Y1 D233 · 01:44 – Y1 D234 · 01:44')
    expect(stamp(original.from, 'kerbin').time).toBe('01:44:28.095369393')
    const anchor = original.from + 7200
    let range = original
    for (let i = 0; i < 10; i++) {
      range = zoomRange(range, 600, anchor)
      expect(rangeLabel(range, 'kerbin')).not.toContain('.')
      range = zoomRange(range, 21600, anchor)
    }
    expect(range).toEqual(original)
    expect(px(anchor, range, 600)).toBeCloseTo(200)
  })

  it('never rolls a partially elapsed minute onto another day or beyond calendar bounds', () => {
    expect(rangeLabel({ from: 59.99999, span: 3600 }, 'kerbin')).toBe('Y1 D1 · 00:00 – 01:00')
    expect(rangeLabel({ from: 60, span: 3600 }, 'kerbin')).toBe('Y1 D1 · 00:01 – 01:01')
    expect(rangeLabel({ from: -0.5, span: 300 }, 'earth')).toBe('1950 D365 · 23:59:59 – 1951 D1 · 00:04:59')
    expect(rangeLabel({ from: 21600 * 426 - 1800, span: 3600 }, 'kerbin')).toBe('Y1 D426 · 05:30 – Y2 D1 · 00:30')
    expect(chartStamp(bounds('kerbin').last, 'kerbin', 300)).toEqual({ date: 'Y9999 D426', time: '05:59:59' })
    expect(chartStamp(bounds('earth').last, 'earth', 600)).toEqual({ date: '9999 D365', time: '23:59:59' })
  })

  it('inverts the current track and snaps to a visible minute or close-up second', () => {
    const midnight = 233 * 21600
    const hour = { from: midnight, span: 3600 }
    const rollover = { from: midnight - 1800, span: 3600 }
    expect(proposedTime(hour, instantAt(hour, 1024, 341))).toBe(midnight + 1200)
    expect(proposedTime(rollover, instantAt(rollover, 738, 553))).toBe(midnight + 900)
    expect(instantAt(hour, 360, -1)).toBe(midnight)
    expect(instantAt(hour, 360, 370)).toBe(midnight + 3600)
    const close = { from: -180.75, span: 600 }
    expect(proposedTime(close, instantAt(close, 300, 59))).toBe(-63)
    expect(proposedTime(close, close.from)).toBe(-180)
    expect(proposedTime(close, 419.25)).toBe(419)
    expect(proposedTime({ from: 1, span: 2700 }, 1)).toBe(60)
    expect(proposedTime({ from: -3600, span: 7200 }, -35)).toBe(-60)
    for (const calendar of ['earth', 'kerbin'] as const) {
      const last = bounds(calendar).last
      expect(proposedTime({ from: last - 300, span: 300 }, last)).toBe(Math.floor(last))
    }
  })

  it('selects only the visible hits in the clicked lane and keeps named groups accessible', () => {
    const range = { from: 0, span: 2700 }
    const burn = event('burn', 900, 240)
    const clip = event('clip', -100, 1150)
    const groups = groupsFor([clip, burn, event('point', 1400, 0), event('open', 1410)], range, 1024, 0)
    const hits = (t: number, y = 0, id?: string) =>
      hitsAt(groups, id, range, 1024, px(t, range, 1024), y).map(item => item.id)
    expect(hits(200)).toEqual(['clip'])
    expect(hits(1020)).toEqual(['clip', 'burn'])
    expect(hits(1130)).toEqual(['burn'])
    expect(hits(1140)).toEqual([])
    expect(hits(1130, 20)).toEqual([])
    expect(hits(900, 9, 'burn')).toEqual(['burn'])
    expect(hits(900, 0, 'burn')).toEqual(['clip', 'burn'])
    expect(hits(1400, 0, 'point')).toEqual(['point', 'open'])
  })
})
