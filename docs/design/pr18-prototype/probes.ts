// Throw on a mistaken proposal or fixture. These examples do not test a product scheduler.
import { utToGameDate } from '../utils/gameTime'
import { conflict, scenario, type Item } from './scenario'

export function runProbes() {
  const passed: string[] = []
  function check(name: string, result: boolean) {
    if (!result) throw new Error('Review example failed: ' + name)
    passed.push(name)
  }
  const { items, reference } = scenario('default')
  const correction = items.find(e => e.id === 'correction')!
  const release = items.find(e => e.id === 'release')!
  const atThree = reference + 600
  const point = (utS: number, durationS?: number): Item => ({ ...release, utS, durationS })
  const span = (utS: number, durationS: number): Item => ({ ...correction, utS, durationS })
  function pair(name: string, a: Item, b: Item, prep: number, kind?: 'direct' | 'prep' | 'uncertain', from?: number, to?: number) {
    const matches = (overlap: ReturnType<typeof conflict>) =>
      overlap?.kind === kind && overlap?.from === from && overlap?.to === to
    check(name, matches(conflict(a, b, prep)) && matches(conflict(b, a, prep)))
  }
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
