// Synthetic review data. Loaded only in the disposable design archive.
import type { CampaignEvent } from '../campaign'
import { utToGameDate, gameDateToUT, KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS, type CalendarKind } from '../utils/gameTime'

export type Item = Omit<CampaignEvent, 'revision'> & { missionId: string }
export interface Lane {
  id: string
  title: string
  body: string
  startUT?: number
  endUT?: number
}
export interface Scenario {
  name: string
  packId: string
  calendar: CalendarKind
  reference: number
  lanes: Lane[]
  items: Item[]
}

type Overlap = { kind: 'direct' | 'prep' | 'uncertain'; from: number; to: number }
export const attention = (e: Item) => e.intervention && (e.status === 'planned' || e.status === 'active')

// PR 18B proposal only. Compare one pair of validated drafts, in unrounded UT seconds.
// The later start determines direct contact. A shared prep buffer shifts both starts
// equally, so only the earlier end is needed to test the second kind of contact.
export function conflict(a: Item, b: Item, prepS: number): Overlap | undefined {
  if (a.id === b.id || !attention(a) || !attention(b) || a.utS === undefined || b.utS === undefined) return
  if (a.utS > b.utS) return conflict(b, a, prepS)
  const end = a.utS + (a.durationS ?? 0)
  if (a.utS === b.utS || end > b.utS) {
    return { kind: 'direct', from: b.utS, to: Math.min(end, b.utS + (b.durationS ?? 0)) }
  }
  const prep = b.utS - prepS
  if (end > prep || a.utS === prep) return { kind: 'prep', from: prep, to: end }
  // Only the start of an unknown duration is certain. Never project a fictitious end.
  if (a.durationS === undefined) return { kind: 'uncertain', from: prep, to: prep }
}

function item(missionId: string, id: string, title: string, fields: Partial<Item> = {}): Item {
  return {
    missionId, id, title, status: 'planned', priority: 'normal', intervention: false,
    provenance: { kind: 'manual' }, notes: '', ...fields,
  }
}

export function scenario(key: string): Scenario {
  const rss = key === 'rss'
  const calendar = rss ? 'earth' : 'kerbin'
  const time = gameDateToUT({
    year: rss ? 1950 : 1, day: rss ? 365 : 42, hour: rss ? 23 : 2, minute: 50, second: 0,
  }, calendar)
  if (time.status !== 'success') throw new Error('Review clock outside calendar')
  const reference = time.utS
  const at = (minutes: number) => reference + minutes * 60
  const cruise = rss ? 365 * 86400 : KERBIN_YEAR_DAYS * KERBIN_DAY_SECONDS
  const lanes: Lane[] = [
    { id: 'duna', title: rss ? 'Mars Expedition' : 'Duna Expedition', body: rss ? 'mars' : 'duna',
      startUT: at(-7200), endUT: at(-7200) + cruise },
    { id: 'mun', title: rss ? 'Lunar Relay' : 'Mun Relay', body: rss ? 'moon' : 'mun', startUT: at(-10), endUT: at(33) },
    { id: 'minmus', title: rss ? 'Phobos Resupply' : 'Minmus Resupply', body: rss ? 'phobos' : 'minmus', startUT: at(5), endUT: at(65) },
    { id: 'kerbin', title: rss ? 'Earth Station' : 'Kerbin Station', body: rss ? 'earth' : 'kerbin' },
    { id: 'eve', title: rss ? 'Venus Survey' : 'Eve Survey', body: rss ? 'venus' : 'eve', startUT: at(16), endUT: at(44) },
  ]
  const items = [
    item('duna', 'cruise', 'Transfer cruise', { utS: at(-7200), durationS: cruise, status: 'active' }),
    item('duna', 'correction', 'Course correction', {
      utS: at(10), durationS: 240, intervention: true, priority: 'high', notes: 'Check fuel before ignition.',
    }),
    item('mun', 'release', 'Relay release', {
      utS: at(13), durationS: 120, intervention: true, priority: 'high',
      provenance: { kind: 'source', text: 'Relay team flight notes' }, notes: 'Confirm antenna lock before separation.',
    }),
    item('mun', 'test', 'Antenna test', { utS: at(25), durationS: 180 }),
    item('minmus', 'dock', 'Cargo docking', { utS: at(28), durationS: 300, intervention: true }),
    item('kerbin', 'air', 'Cabin air sample', { utS: at(-3), durationS: 60 }),
    item('kerbin', 'science', 'Materials study', { utS: at(18), durationS: 360 }),
    item('kerbin', 'visit-1', 'Station visit', { utS: at(4), durationS: 0 }),
    item('kerbin', 'visit-2', 'Station visit', { utS: at(39), durationS: 0 }),
    item('eve', 'scan', 'Spectral scan', { utS: at(34) }),
    ...['Flyby', 'Camera trigger', 'Pressure sample'].map((title, i) =>
      item('eve', 'survey-' + i, title, { utS: at(22), durationS: 0 })),
    item('mun', 'check', 'Power check', { utS: at(-2), durationS: 0, status: 'completed', intervention: true }),
    item('duna', 'test-burn', 'Thruster test', { utS: at(30), durationS: 60, status: 'cancelled', intervention: true }),
    item('minmus', 'undated', 'Inspect docking port', { intervention: true, notes: 'Before unloading.' }),
    item('minmus', 'transfer', 'Transfer supplies', { intervention: true, durationS: 180 }),
    item('minmus', 'seal', 'Check hatch seal', { durationS: 0 }),
  ]
  const base: Scenario = { name: rss ? 'Lunar programme' : 'Kerbalism career', packId: rss ? 'rss' : 'stock',
    calendar, reference, lanes, items }
  if (key === 'empty') return { ...base, name: 'New campaign', lanes: [], items: [] }
  if (key === 'checklist') return { ...base, lanes: lanes.filter(lane => lane.id === 'minmus'),
    items: items.filter(e => e.utS === undefined) }
  if (key === 'multiple') {
    items.push(item('kerbin', 'trim', 'Station trim burn', { utS: at(11), durationS: 60, intervention: true }))
    return { ...base, name: 'Concurrent maneuvers' }
  }
  if (key === 'quiet') {
    for (const e of items) {
      if (attention(e) && e.utS !== undefined && e.utS >= reference) e.intervention = false
    }
    return { ...base, name: 'Routine operations' }
  }
  if (key === 'unknown') {
    delete items.find(e => e.id === 'correction')!.durationS
    items.find(e => e.id === 'dock')!.intervention = false
    return { ...base, name: 'Uncertain burn length' }
  }
  if (key === 'dense' || key === 'large') return dense(base, key === 'large' ? 100 : 25)
  return base
}

function dense(base: Scenario, perMission: number): Scenario {
  const extra = [
    ['opm:sarnus', 'Sarnus polar magnetosphere observatory'],
    ['kcalbeloh:noira', 'Noira long-baseline relay deployment'],
    ['opm:tekto', 'Tekto atmospheric sampling and return'],
    ['opm:neidon', 'Neidon cryogenic fuel transfer'],
    ['opm:slate', 'Slate south pole expedition'],
    ['opm:hale', 'Hale station crew exchange'],
    ['opm:priax', 'Priax sample return'],
    ['opm:urlum', 'Urlum mapping constellation'],
    ['opm:plock', 'Plock deep space observatory'],
    ['opm:wal', 'Wal communications relay'],
    ['opm:tal', 'Tal ice prospecting'],
    ['opm:ovok', 'Ovok orbital laboratory'],
    ['opm:thatmo', 'Thatmo upper atmosphere survey'],
    ['opm:nissee', 'Nissee flyby'],
    ['opm:karen', 'Karen ring search'],
  ] as const
  const lanes = [...base.lanes, ...extra.map(([body, title]) => ({ id: body, body, title }))]
  const items = [...base.items]
  const tasks = ['Radiation sample', 'Power report', 'Surface survey', 'Downlink', 'Thermal scan']
  lanes.forEach(({ id }, i) => {
    const count = items.filter(e => e.missionId === id).length
    for (let n = 0; n < perMission - count; n++) {
      // Three simultaneous samples and staggered follow-ups, then a long quiet tail.
      const minutes = n < 3 ? 5 + i % 7 : n < 6 ? n * 6 + i % 4 : n * 100
      items.push(item(id, id + '-sample-' + n, tasks[n % tasks.length]! + ' ' + (n + 1), {
        utS: base.reference + minutes * 60, durationS: n < 3 ? 0 : (1 + n % 4) * 60,
      }))
    }
  })
  return { ...base, lanes, items, name: 'Outer systems', packId: 'opm-kcalbeloh' }
}

const pad = (n: number) => String(n).padStart(2, '0')
export function stamp(t: number, calendar: CalendarKind) {
  const d = utToGameDate(t, calendar)
  if (!d) return { year: '', day: '', time: '', date: 'Outside calendar' }
  const time = pad(d.hour) + ':' + pad(d.minute) + (d.second ? ':' + pad(Math.floor(d.second)) + String(d.second % 1).slice(1) : '')
  return { year: String(d.year), day: String(d.day), time, date: (calendar === 'earth' ? '' : 'Y') + d.year + ' D' + d.day }
}

export function length(s?: number) {
  if (s === undefined) return 'Duration unknown'
  if (s === 0) return 'Milestone'
  const min = Math.floor(s / 60)
  return [min >= 60 && Math.floor(min / 60) + ' h', min % 60 && min % 60 + ' min', s % 60 && +(s % 60).toFixed(6) + ' s'].filter(Boolean).join(' ')
}
export function relative(ut: number, reference?: number) {
  if (reference === undefined) return 'No reference'
  const gap = ut - reference
  if (gap === 0) return 'Now'
  return gap > 0 ? 'In ' + length(gap) : length(-gap) + ' ago'
}
