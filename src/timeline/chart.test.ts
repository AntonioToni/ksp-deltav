import { describe, expect, it } from 'vitest'
import { bounds } from './clock'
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
