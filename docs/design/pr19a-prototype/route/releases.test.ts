import { expect, it } from 'vitest'
import { addSeconds, bounds, length, parseTimelineDate } from '../../../../src/timeline/clock'
import { calculateRelayPlan } from '../../../../src/utils/relay'
import { anchorUT, check, dunaInput, releases } from './index'

it.each(['lower', 'higher'] as const)('uses the %s engine interval and exact first-to-last duration', deploymentMode => {
  for (const satelliteCount of [2, 3, 4, 6, 12]) {
    const input = { ...dunaInput, deploymentMode, satelliteCount }
    const result = calculateRelayPlan(input)
    if (result.status !== 'success') throw new Error(result.errors.join(', '))
    if (satelliteCount === 2 && deploymentMode === 'lower') {
      expect(result.deployment.status).toBe('blocked')
      expect(() => releases(anchorUT, 'kerbin', 300, input)).toThrow(/body/)
      continue
    }
    const { rows, interval } = releases(anchorUT, 'kerbin', 300, input)
    expect(interval).toBe(result.deployment.carrierPeriodS)
    expect(interval).not.toBe(result.orbitalPeriodS)
    expect(rows).toHaveLength(satelliteCount)
    expect(rows[0]!.utS).toBe(anchorUT)
    expect(rows.at(-1)!.offset).toBe(result.deployment.deploymentDurationS)
    for (const [i, row] of rows.entries()) {
      expect(row.offset).toBe(i * result.deployment.carrierPeriodS)
      expect(row.utS).toBe(addSeconds(anchorUT, row.offset))
    }
  }
})

it('rejects invalid or unchecked schedules and recomputes when settings change', () => {
  for (const satelliteCount of [1, 3.5, 13]) {
    expect(() => releases(0, 'kerbin', 300, { ...dunaInput, satelliteCount })).toThrow()
  }
  expect(() => releases(0, 'kerbin', 300, { ...dunaInput, body: { ...dunaInput.body, sphereOfInfluenceM: undefined } })).toThrow()
  expect(() => releases(0, 'kerbin', 300, { ...dunaInput, altitudeM: NaN })).toThrow()
  expect(() => releases(0, 'kerbin', -1)).toThrow()
  const changed = releases(0, 'kerbin', 0, { ...dunaInput, altitudeM: dunaInput.altitudeM + 1 })
  expect(changed.rows[1]!.utS).not.toBe(releases(0, 'kerbin', 0).rows[1]!.utS)
})

it('distinguishes no anchor, UT zero, milestones and unknown durations', () => {
  const relative = releases()
  expect(relative.rows.every(row => row.date === 'Unscheduled' && row.utS === undefined && !row.conflict)).toBe(true)
  expect(relative.rows[0]!.offset).toBe(0)
  expect(releases(0, 'kerbin', 0).rows[0]!.date).toBe('Y1 D1 00:00')
  expect(length(0, 'kerbin')).toBe('Milestone')
  expect(length(undefined, 'kerbin')).toBe('Duration unknown')
})

it('keeps exact fractional times across both year boundaries and rejects out-of-range final releases', () => {
  const kerbin = releases(anchorUT).rows
  expect(kerbin[0]!.date).toBe('Y1 D426 05:50:00.5')
  expect(kerbin[1]!.date).toBe('Y2 D1 01:12:03.546383055')
  const earth = releases(-0.5, 'earth').rows
  expect(earth[0]!.date).toBe('1950 D365 23:59:59.5')
  expect(earth[1]!.date).toBe('1951 D1 01:22:02.546383054265')
  for (const calendar of ['kerbin', 'earth'] as const) {
    const range = bounds(calendar)
    expect(() => releases(range.first, calendar, 1)).toThrow(/Preparation/)
    expect(releases(range.first, calendar, 0).rows[0]!.utS).toBe(range.first)
    for (const bad of [NaN, Infinity, range.first - 1, range.last, range.last + 1]) {
      expect(() => releases(bad, calendar)).toThrow()
    }
    for (const row of calendar === 'kerbin' ? kerbin : earth) {
      const [year, day, time] = row.date.split(' ')
      expect(parseTimelineDate({ year: year!.replace('Y', ''), day: day!.slice(1), time: time! }, calendar))
        .toEqual({ status: 'success', utS: row.utS })
    }
  }
})

it('checks existing and selected interventions with current preparation, never shifts UT', () => {
  const first = (prep: number, when = anchorUT) => releases(when, 'kerbin', prep).rows[0]!
  expect(first(300)).toMatchObject({ conflict: 'Preparation overlap', utS: anchorUT })
  expect(first(90).conflict).toBe('') // Check ends just as preparation starts.
  expect(first(0, anchorUT - 120).conflict).toBe('Direct overlap')
  expect(first(0).conflict).toBe('')
  const concurrent = { ...check, utS: anchorUT }
  expect(releases(anchorUT, 'kerbin', 300, dunaInput, [concurrent]).rows[0]!.conflict).toBe('Direct overlap')
  const pending = { ...check, durationS: undefined }
  expect(releases(anchorUT, 'kerbin', 0, dunaInput, [pending]).rows[0]!.conflict).toBe('Duration unknown')
  const partial = releases(anchorUT, 'kerbin', 300, dunaInput, [check], [1, 2])
  expect(partial.rows.every(row => !row.conflict)).toBe(true)
  expect(partial.rows[1]!.utS).toBe(releases(anchorUT).rows[1]!.utS)
  expect(releases(anchorUT, 'kerbin', 5000, dunaInput, []).rows[1]!.conflict).toBe('Preparation overlap')
  expect(releases(anchorUT, 'kerbin', 5000, dunaInput, [], [1]).rows[1]!.conflict).toBe('')
})
