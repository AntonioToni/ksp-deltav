// Throw on a mistaken proposal or fixture. These examples do not test a product scheduler.
import { utToGameDate } from '../utils/gameTime'
import { attention, conflict, scenario, type Item } from './scenario'

function examples() {
  const passed: string[] = []
  function check(name: string, result: boolean) {
    if (!result) throw new Error('Review example failed: ' + name)
    passed.push(name)
  }
  function pair(name: string, a: Item, b: Item, prep: number, kind?: 'direct' | 'prep' | 'uncertain', from?: number, to?: number) {
    const matches = (overlap: ReturnType<typeof conflict>) =>
      overlap?.kind === kind && overlap?.from === from && overlap?.to === to
    check(name, matches(conflict(a, b, prep)) && matches(conflict(b, a, prep)))
  }
  return { passed, check, pair }
}

export function runProbes() {
  const { passed, check, pair } = examples()
  const { items, reference } = scenario('default')
  const correction = items.find(e => e.id === 'correction')!
  const release = items.find(e => e.id === 'release')!
  const atThree = reference + 600
  const point = (utS: number, durationS?: number): Item => ({ ...release, utS, durationS })
  const span = (utS: number, durationS: number): Item => ({ ...correction, utS, durationS })
  pair('03:03 release', correction, release, 0, 'direct', atThree + 180, atThree + 240)
  pair('direct takes precedence', correction, release, 120, 'direct', atThree + 180, atThree + 240)
  pair('03:05 without prep', correction, point(atThree + 300, 120), 0)
  pair('03:05 with prep', correction, point(atThree + 300, 120), 120, 'prep', atThree + 180, atThree + 240)
  pair('03:06 with prep', correction, point(atThree + 360, 120), 120)
  pair('passive cruise', correction, items.find(e => e.id === 'cruise')!, 120)
  pair('same event', correction, correction, 120)
  pair('undated', correction, items.find(e => e.id === 'undated')!, 120)
  for (const status of ['completed', 'cancelled'] as const) pair(status, correction, { ...release, status }, 120)
  pair('active', correction, { ...release, status: 'active' }, 0, 'direct', atThree + 180, atThree + 240)
  pair('UT zero and simultaneous points', span(0, 0), point(0, 0), 0, 'direct', 0, 0)
  pair('point at start', span(0, 1), point(0, 0), 0, 'direct', 0, 0)
  pair('point at end', span(0, 1), point(1, 0), 0)
  pair('point at prep start', span(0, 0), point(1, 0), 1, 'prep', 0, 0)
  pair('adjacent', span(0, 1), point(1, 1), 0)
  pair('fractional overlap', span(0.5, 0.125), point(0.6, 1), 0, 'direct', 0.6, 0.625)
  pair('known later start with unknown duration', span(0, 2), point(1), 0, 'direct', 1, 1)
  pair('uncertain tail', span(2, 1), point(0), 0, 'uncertain', 2, 2)
  pair('unknown overlaps prep at its start', span(2, 1), point(0), 2, 'prep', 0, 0)
  pair('Kerbin midnight', span(21599.5, 1), point(21600, 1), 0, 'direct', 21600, 21600.5)
  pair('Earth epoch from negative UT', span(-0.5, 1), point(0, 1), 0, 'direct', 0, 0.5)
  const rss = scenario('rss')
  check('Earth rollover', rss.reference === -600 && utToGameDate(rss.reference, 'earth')?.day === 365
    && rss.items.find(e => e.id === 'correction')?.utS === 0 && utToGameDate(0, 'earth')?.year === 1951)
  const dense = scenario('dense')
  check('dense identities', dense.lanes.length === 20 && dense.items.length === 500
    && new Set(dense.items.map(e => e.id)).size === 500
    && dense.lanes.every(lane => dense.items.filter(e => e.missionId === lane.id).length === 25))
  return passed
}

export function runHybridProbes() {
  const { passed, check, pair } = examples()
  const large = scenario('large')
  const repeat = scenario('large')
  const dense = scenario('dense')
  check('large identities', large.lanes.length === 20 && large.items.length === 2000
    && new Set(large.items.map(e => e.id)).size === 2000
    && large.items.every((e, i) => e.id === repeat.items[i]?.id))
  check('large extends every dense mission', large.packId === dense.packId && dense.lanes.every(({ id }) => {
    const events = large.items.filter(e => e.missionId === id)
    return events.length === 100
      && JSON.stringify(events.slice(0, 25)) === JSON.stringify(dense.items.filter(e => e.missionId === id))
  }))

  const { items, reference } = scenario('multiple')
  const correction = items.find(e => e.id === 'correction')!
  const release = items.find(e => e.id === 'release')!
  const trim = items.find(e => e.id === 'trim')!
  pair('first Duna partner', correction, trim, 0, 'direct', reference + 660, reference + 720)
  pair('second Duna partner', correction, release, 0, 'direct', reference + 780, reference + 840)
  pair('independent partners', trim, release, 0)

  const quiet = scenario('quiet')
  const upcoming = quiet.items.filter(e => e.utS !== undefined && e.utS >= quiet.reference)
  check('dated schedule without upcoming interventions', upcoming.length > 0 && !upcoming.some(attention))
  const unknown = scenario('unknown')
  const burn = unknown.items.find(e => e.id === 'correction')!
  const relay = unknown.items.find(e => e.id === 'release')!
  pair('unknown burn before release', burn, relay, 0, 'uncertain', unknown.reference + 780, unknown.reference + 780)
  pair('unknown burn before release prep', burn, relay, 120, 'uncertain', unknown.reference + 660, unknown.reference + 660)

  // Two points at UT 3 and 4 reserve [1,3) and [2,4). The shared interval begins before either point.
  const later = { ...release, utS: 4, durationS: 0 }
  pair('preparation against preparation', { ...correction, utS: 3, durationS: 0 }, later, 2, 'prep', 2, 3)
  pair('end exactly at fractional prep start', { ...correction, utS: 3, durationS: 0.75 }, later, 0.25)
  pair('end just inside preparation', { ...correction, utS: 3, durationS: 0.875 }, later, 0.25, 'prep', 3.75, 3.875)
  return passed
}
