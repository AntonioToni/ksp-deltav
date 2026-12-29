import { describe, expect, it } from 'vitest'
import { KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS } from '../utils/gameTime'
import { analyze, contact, nextAction } from './schedule'
import { groupsFor, sharedBands } from './viewport'
import { bounds, minuteSeconds, parseTimelineDate } from './clock'
import type { Contact, Item } from './types'

function event(id: string, utS?: number, durationS?: number): Item {
  return {
    id, missionId: 'mission-' + id, revision: 'r', title: id, intervention: true,
    status: 'planned', notes: '', provenance: { kind: 'manual' }, priority: 'normal', utS, durationS,
  }
}

const reference = 41 * KERBIN_DAY_SECONDS + 2 * 3600 + 50 * 60
const three = reference + 600
const correction = event('Duna', three, 240)
const release = event('Mun', three + 180, 120)
const trim = event('Station', three + 60, 60)
const cruise = { ...event('Transfer', 0, KERBIN_YEAR_DAYS * KERBIN_DAY_SECONDS), intervention: false }
const a = (at: number, duration?: number) => event('a', at, duration)
const b = (at: number, duration?: number) => event('b', at, duration)
const direct = (from: number, to = from): Contact => ({ kind: 'direct', from, to })
const prep = (from: number, to = from): Contact => ({ kind: 'prep', from, to })
const uncertain = (from: number): Contact => ({ kind: 'uncertain', from, to: from })

// PR 18A pair probes. A campaign's event order must not affect any verdict.
const cases: [string, Item, Item, number, Contact?][] = [
  ['03:03 release', correction, release, 0, direct(three + 180, three + 240)],
  ['direct precedes prep', correction, release, 120, direct(three + 180, three + 240)],
  ['03:05 without prep', correction, b(three + 300, 120), 0],
  ['03:05 with prep', correction, b(three + 300, 120), 120, prep(three + 180, three + 240)],
  ['03:06 with prep', correction, b(three + 360, 120), 120],
  ['passive cruise', correction, cruise, 120],
  ['same event', correction, correction, 120],
  ['undated task', correction, event('task'), 120],
  ['completed', correction, { ...release, status: 'completed' }, 120],
  ['cancelled', correction, { ...release, status: 'cancelled' }, 120],
  ['active', correction, { ...release, status: 'active' }, 0, direct(three + 180, three + 240)],
  ['UT zero coincident points', a(0, 0), b(0, 0), 0, direct(0)],
  ['point at start', a(0, 1), b(0, 0), 0, direct(0)],
  ['point at end', a(0, 1), b(1, 0), 0],
  ['point at prep start', a(0, 0), b(1, 0), 1, prep(0)],
  ['adjacent intervals', a(0, 1), b(1, 1), 0],
  ['fractional overlap', a(0.5, 0.125), b(0.6, 1), 0, direct(0.6, 0.625)],
  ['known contact with unknown later end', a(0, 2), b(1), 0, direct(1)],
  ['unknown tail', a(2, 1), b(0), 0, uncertain(2)],
  ['unknown starts inside prep', a(2, 1), b(0), 2, prep(0)],
  ['Kerbin midnight', a(21599.5, 1), b(21600, 1), 0, direct(21600, 21600.5)],
  ['Earth epoch', a(-0.5, 1), b(0, 1), 0, direct(0, 0.5)],
  ['first Duna partner', correction, trim, 0, direct(three + 60, three + 120)],
  ['second Duna partner', correction, release, 0, direct(three + 180, three + 240)],
  ['independent partners', trim, release, 0],
  ['unknown correction', a(three), release, 0, uncertain(three + 180)],
  ['unknown correction before prep', a(three), release, 120, uncertain(three + 60)],
  ['preparation against preparation', a(3, 0), b(4, 0), 2, prep(2, 3)],
  ['end exactly at fractional prep start', a(3, 0.75), b(4, 0), 0.25],
  ['end just inside preparation', a(3, 0.875), b(4, 0), 0.25, prep(3.75, 3.875)],
]

describe('intervention decisions', () => {
  for (const [label, first, second, buffer, expected] of cases) {
    it(label, () => {
      expect(contact(first, second, buffer)).toEqual(expected)
      expect(contact(second, first, buffer)).toEqual(expected)
    })
  }

  it('finds every partner in stable chronological order despite filtering or priority', () => {
    const low: Item = { ...trim, priority: 'low' }
    const items = [release, correction, low]
    const graph = analyze(items, 0)
    const visible = items.filter(item => item.missionId === correction.missionId)
    expect(graph.summary(visible[0]!.id)).toEqual({ count: 2, kind: 'direct' })
    expect(graph.partners(correction.id).map(pair => pair.other)).toEqual([low, release])
    expect(graph.partners(release.id)).toHaveLength(1)
    expect(graph.partners('missing')).toEqual([])
    expect(items).toEqual([release, correction, low])
  })
})

describe('manual reference and action selection', () => {
  it('finds the true next action despite a passive 02:54 visit and an earlier overdue point', () => {
    const visit = { ...event('visit', reference + 240, 0), intervention: false }
    const past = event('past', reference - 1, 0)
    const events = [release, cruise, past, visit, correction]
    expect(nextAction(events, reference)).toBe(correction)
    expect(nextAction(events)).toBe(past)
    expect(past.status).toBe('planned')
  })

  it('keeps ongoing spans through the last fraction, including ties in stored order', () => {
    const tie: Item = { ...a(three, 300), status: 'active' }
    const events = [correction, tie, release]
    expect(nextAction(events, three)).toBe(correction)
    expect(nextAction(events, three + 239.99)).toBe(correction)
    expect(nextAction(events, three + 240)).toBe(tie)
    expect(nextAction(events, three + 300)).toBeUndefined()
    expect(nextAction([a(0), b(1, 0)], 0)).toEqual(a(0))
    expect(nextAction([a(0), b(1, 0)], 0.1)).toEqual(b(1, 0))
  })

  it('can have a dated schedule without upcoming interventions', () => {
    const quiet = [cruise, { ...correction, intervention: false }, event('check'),
      { ...release, status: 'completed' as const }, a(reference - 1)]
    expect(nextAction(quiet, reference)).toBeUndefined()
  })
})

function fixture(missions: number, perMission: number) {
  return Array.from({ length: missions }, (_, m) => Array.from({ length: perMission }, (_, n) => ({
    ...event(m + '/' + n, reference + (n < 3 ? 5 : n * 100) * 60, 0),
    missionId: String(m),
  }))).flat()
}

describe('bounded summaries', () => {
  it('preserves the 20 × 25 distribution and distinct stable identities at 20 × 100', () => {
    const dense = fixture(20, 25)
    const large = fixture(20, 100)
    expect(new Set(dense.map(item => item.id)).size).toBe(500)
    expect(new Set(large.map(item => item.id)).size).toBe(2000)
    expect(large.map(item => item.id)).toEqual(fixture(20, 100).map(item => item.id))
    for (let m = 0; m < 20; m++) {
      const owned = large.filter(item => item.missionId === String(m))
      expect(owned).toHaveLength(100)
      expect(owned.slice(0, 25)).toEqual(dense.filter(item => item.missionId === String(m)))
    }
    const graph = analyze(large, 0)
    expect(graph.summary('19/0')).toEqual({ count: 59, kind: 'direct' })
    expect(graph.summary('19/99')).toEqual({ count: 19, kind: 'direct' })
  })

  it('counts 1,999,000 distinct collisions without allocating that many pairs', () => {
    const all = fixture(4, 500).map(item => ({ ...item, utS: 0 }))
    const graph = analyze(all, 1)
    expect(all.reduce((sum, item) => sum + graph.summary(item.id).count, 0) / 2).toBe(1_999_000)
    expect(graph.partners('3/499').map(p => p.other.id)).toEqual(all.slice(0, -1).map(item => item.id))
  })
})

// Independent pairwise oracle. Intersect both sets symmetrically, first with
// actions only and then with each preparation window added.
function oracle(x: Item, y: Item, buffer: number): Contact | undefined {
  if (x.id === y.id || x.utS === undefined || y.utS === undefined ||
    [x, y].some(item => !item.intervention || ['completed', 'cancelled'].includes(item.status))) return
  const stop = Math.min(x.utS + (x.durationS ?? 0), y.utS + (y.durationS ?? 0))
  function occupies(item: Item, time: number, before: number) {
    return time === item.utS || (time >= item.utS! - before && time < item.utS! + (item.durationS ?? 0))
  }
  for (const before of [0, buffer]) {
    const start = Math.max(x.utS - before, y.utS - before)
    if (occupies(x, start, before) && occupies(y, start, before)) {
      return before === 0 ? direct(start, stop) : prep(start, stop)
    }
  }
  if ((x.durationS === undefined && x.utS < y.utS) || (y.durationS === undefined && y.utS < x.utS)) {
    return uncertain(Math.max(x.utS, y.utS) - buffer)
  }
}

it('matches pairwise intersections across deterministic random schedules', () => {
  let seed = 2381
  const random = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * n)
  }
  for (let trial = 0; trial < 40; trial++) {
    const items = Array.from({ length: 20 }, (_, i) => {
      const item = event(String(i), random(10) ? random(25) / 4 - 3 : undefined,
        [0, 0.125, undefined, 0.5, 1, 2][random(6)])
      item.status = (['completed', 'cancelled', 'active', 'planned', 'planned', 'active'] as const)[random(6)]!
      item.intervention = random(5) > 0
      return item
    })
    const buffer = [0, 0.25, 0.75, 2, 5][trial % 5]!
    const graph = analyze(items, buffer)
    for (const item of items) {
      const pairs = items.flatMap(other => {
        const match = oracle(item, other, buffer)
        return match ? [{ other, contact: match }] : []
      }).sort((a, b) => a.other.utS! - b.other.utS!)
      const kind = ['direct', 'prep', 'uncertain'].find(k => pairs.some(pair => pair.contact.kind === k))
      expect(graph.partners(item.id)).toEqual(pairs)
      expect(graph.summary(item.id)).toEqual({ count: pairs.length, kind })
    }
  }
})

describe('decimal boundaries across scheduling and chart projections', () => {
  it('clears the Y1 D42 .3 + .3 adjacency and removes the finished event from the next window', () => {
    function at(tenth: string) {
      const result = parseTimelineDate({ year: '1', day: '42', time: '00:00:00.' + tenth }, 'kerbin')
      if (result.status !== 'success') throw Error('Invalid example')
      return result.utS
    }
    const start = at('3'), stop = at('6')
    const items = [{ ...a(start, 0.3), utS: start }, { ...b(stop, 1), utS: stop }]
    expect(start).toBe(885600.3)
    expect(stop).toBe(885600.6)
    expect(contact(items[0]!, items[1]!, 0)).toBeUndefined()
    const result = analyze(items, 0)
    expect(result.summary('a').count).toBe(0)
    expect(result.partners('b')).toEqual([])
    expect(nextAction(items, stop)?.id).toBe('b')
    expect(sharedBands(items, 0)).toEqual([])
    expect(groupsFor(items, { from: stop, span: 300 }, 1024, 0)[0]?.members).toEqual([items[1]])
  })

  it('keeps real decimal overlaps and gaps including widths below one step of representable UT', () => {
    const start = 885600.3
    const next = b(885600.6, 1)
    expect(contact(a(start, 0.3000000001), next, 0)).toEqual(direct(885600.6, 885600.6000000001))
    expect(contact(a(start, 0.2999999999), next, 0)).toBeUndefined()
    const late = 90_000_000_000.6
    const narrow = a(90_000_000_000.3, 0.300000000001)
    const items = [narrow, b(late, 1)]
    expect(analyze(items, 0).partners('a')[0]?.contact).toEqual({ ...direct(late), durationS: 1e-12 })
    expect(nextAction(items, late)).toBe(narrow)
    expect(sharedBands(items, 0)).toEqual([{ start: late, end: late }])
    expect(contact(a(90_000_000_000.3, 0.299999999999), items[1]!, 0)).toBeUndefined()
  })

  it('matches exact fractional preparation, points, negative UT, rollover and small decimal exponents', () => {
    const buffer = minuteSeconds(0.005)
    expect(contact(a(0.3, 0.3), b(0.9, 1), buffer)).toBeUndefined()
    expect(sharedBands([a(0.3, 0.3), b(0.9, 1)], buffer)).toEqual([])
    expect(contact(a(0.3, 0.301), b(0.9, 1), buffer)).toEqual(prep(0.6, 0.601))
    expect(contact(a(-0.3, 0), b(0, 0), buffer)).toEqual(prep(-0.3))
    expect(contact(a(-0.3, 0.3), b(0, 0), 0)).toBeUndefined()
    expect(contact(a(0.1, 0), b(0.1, 0), buffer)).toEqual(direct(0.1))
    expect(contact(a(21599.7, 0.4), b(21600.1, 0), 0)).toBeUndefined()
    expect(contact(a(1e-12, 2e-12), b(3e-12, 0), 0)).toBeUndefined()
    expect(contact(a(1e-12, 2e-12), b(2.9e-12, 1), 0)).toEqual(direct(2.9e-12, 3e-12))
  })

  it('matches the independent symmetric oracle in integer milliseconds at early and late dates', () => {
    let seed = 134
    const random = (n: number) => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0
      return seed % n
    }
    for (const origin of [-86400, 0, 885600, Math.floor(bounds('earth').last) - 60]) {
      for (const buffer of [0, 100, 301]) {
        const ms = Array.from({ length: 20 }, (_, i) =>
          event(String(i), origin * 1000 + random(10) * 100, [0, 99, 100, 300, 301, undefined][random(6)]))
        const items = ms.map(item => ({
          ...item, utS: item.utS! / 1000,
          durationS: item.durationS === undefined ? undefined : item.durationS / 1000,
        }))
        const graph = analyze(items, buffer / 1000)
        ms.forEach(item => {
          const expected = ms.flatMap(other => {
            const c = oracle(item, other, buffer)
            return c ? [{ id: other.id, kind: c.kind, from: c.from / 1000, to: c.to / 1000 }] : []
          }).sort((x, y) => ms[Number(x.id)]!.utS! - ms[Number(y.id)]!.utS!)
          expect(graph.summary(item.id).count).toBe(expected.length)
          expect(graph.partners(item.id).map(pair => ({ id: pair.other.id, ...pair.contact }))).toEqual(expected)
        })
      }
    }
  })
})
