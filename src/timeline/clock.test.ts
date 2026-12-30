import { describe, expect, it } from 'vitest'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS, parseCalendarDateDraft, utToGameDate } from '../utils/gameTime'
import { addSeconds, bounds, durationFields, length, minuteSeconds, parseDuration, parseTimelineDate, prepMinutes, relative, stamp } from './clock'

describe('campaign calendar labels', () => {
  it('crosses the Earth epoch from the PR 18A negative reference', () => {
    expect(stamp(-600, 'earth')).toMatchObject({ date: '1950 D365', time: '23:50' })
    expect(stamp(-0.5, 'earth')).toMatchObject({ date: '1950 D365', time: '23:59:59.5' })
    expect(stamp(0, 'earth')).toMatchObject({ date: '1951 D1', time: '00:00' })
    expect(relative(0, -600, 'earth')).toBe('In 10 min')
  })
  it('shows fractional seconds across Kerbin midnight without losing UT zero', () => {
    expect(stamp(0, 'kerbin')).toMatchObject({ date: 'Y1 D1', time: '00:00' })
    expect(stamp(21599.5, 'kerbin')).toMatchObject({ date: 'Y1 D1', time: '05:59:59.5' })
    expect(stamp(21600.125, 'kerbin')).toMatchObject({ date: 'Y1 D2', time: '00:00:00.125' })
    expect(stamp(-0.5, 'kerbin').date).toBe('Outside calendar')
    expect(relative(0, undefined, 'kerbin')).toBe('No reference')
    expect(relative(0, 0, 'kerbin')).toBe('Now')
    expect(relative(0, 60, 'kerbin')).toBe('1 min ago')
  })
  it('keeps decimal input suitable for the shared parser without epoch noise', () => {
    expect(stamp(-0.1, 'earth').time).toBe('23:59:59.9')
    expect(stamp(-1e-7, 'earth').time).toBe('23:59:59.9999999')
    expect(stamp(21600.1, 'earth').time).toBe('06:00:00.1')
    for (const ut of [0, 1e-7, 0.125, 21600.1, 42 * 21600 + 0.25]) {
      expect(parseCalendarDateDraft(stamp(ut, 'kerbin'), 'kerbin')).toEqual({ status: 'success', utS: ut })
    }
  })
})

const empty = { days: '', hours: '', minutes: '', seconds: '' }

describe.each(['kerbin', 'earth'] as const)('duration entry on %s', calendar => {
  const day = calendar === 'earth' ? EARTH_DAY_SECONDS : KERBIN_DAY_SECONDS
  it('normalizes units while preserving fractions, zero and unknown duration', () => {
    expect(parseDuration({ ...empty, days: '1' }, calendar)).toBe(day)
    expect(parseDuration({ ...empty, minutes: '90' }, calendar)).toBe(5400)
    expect(parseDuration({ ...empty, seconds: '.5' }, calendar)).toBe(0.5)
    expect(length(0, calendar)).toBe('Milestone')
    expect(length(undefined, calendar)).toBe('Duration unknown')
    expect(length(day + 3661.25, calendar)).toBe('1 d 1 h 1 min 1.25 s')
    for (const seconds of [0, 0.25, 1e-8, 61.123456789, 12 * day + 3720.5]) {
      expect(parseDuration(durationFields(seconds, calendar), calendar)).toBe(seconds)
    }
  })
  it('rejects empty known durations, incomplete fields, negative and nonfinite numbers', () => {
    for (const fields of [empty, { ...empty, days: '0.5' }, { ...empty, minutes: '1e2' },
      { ...empty, hours: '-1' }, { ...empty, days: '2', seconds: '3.' }, { ...empty, seconds: 'Infinity' },
      { ...empty, seconds: '-0.2' }, { ...empty, seconds: 'NaN' }, { ...empty, seconds: '9'.repeat(320) }]) {
      expect(typeof parseDuration(fields, calendar)).toBe('string')
    }
  })
  it('checks derived ends at both calendar boundaries, including undated work', () => {
    const { first, last } = bounds(calendar)
    expect(utToGameDate(first, calendar)?.year).toBe(1)
    expect(utToGameDate(last, calendar)?.year).toBe(9999)
    expect(utToGameDate(first - 1, calendar)).toBeNull()
    expect(utToGameDate(last + 1, calendar)).toBeNull()
    expect(parseDuration({ ...empty, seconds: '0' }, calendar, last)).toBe(0)
    expect(typeof parseDuration({ ...empty, seconds: '1' }, calendar, last)).toBe('string')
    expect(typeof parseDuration({ ...empty, seconds: String(last - first + 1) }, calendar)).toBe('string')
    expect(typeof parseDuration({ ...empty, seconds: '3' }, calendar, first - 1)).toBe('string')
    expect(parseDuration({ ...empty, seconds: '0.5' }, calendar, first)).toBe(0.5)
  })
})

describe('precision at Timeline input and display boundaries', () => {
  it('uses the shared calendar rules without losing fractional UT at the RSS epoch', () => {
    for (const ut of [-0.3, -0.1, -1e-7, -1e-14, -0.012345678901234567, -5e-324, 0, 0.1, 0.3, 1e-12, 150000000000.1234]) {
      expect(parseTimelineDate(stamp(ut, 'earth'), 'earth')).toEqual({ status: 'success', utS: ut })
    }
    const fields = { year: '1', day: '1', time: '06:00:00.1' }
    expect(parseTimelineDate(fields, 'kerbin').status).toBe('invalid')
    for (const time of ['00:00:00.', '00:00.5', '00:00:60.0', '00:00:55.1.1']) {
      expect(parseTimelineDate({ ...fields, time }, 'kerbin').status).toBe('invalid')
    }
  })

  it('uses decimal seconds for arithmetic and conversion in either direction', () => {
    expect(addSeconds(-0.3, 0.2)).toBe(-0.1)
    expect(addSeconds(885600.3, 0.3)).toBe(885600.6)
    expect(addSeconds(0.1, 0.2)).toBe(0.3)
    expect(addSeconds(5e-324, 5e-324)).toBe(1e-323)
    expect(minuteSeconds(0.07)).toBe(4.2)
    expect(prepMinutes(0.42)).toBe(0.007)
    expect(prepMinutes(minuteSeconds(0.07))).toBe(0.07)
  })

  it('keeps elapsed labels short without dropping real contacts or changing exact edit fields', () => {
    expect(relative(885600.6, 885600.3, 'kerbin')).toBe('In 0.3 s')
    expect(relative(-0.012345678, 0, 'earth')).toBe('0.012 s ago')
    expect(relative(59.99999, 0, 'earth')).toBe('In 1 min')
    expect(relative(1e-12, 0, 'kerbin')).toBe('In <0.001 s')
    expect(length(1e-12, 'kerbin', true)).toBe('<0.001 s')
    expect(length(1e-12, 'kerbin')).toBe('0.000000000001 s')
    expect(stamp(885600.3000000002, 'kerbin').time).toBe('00:00:00.3000000002')
  })
})
