import { describe, expect, it } from 'vitest'
import { gameDateToUT, isUniversalTime, parseCalendarDateDraft, utToGameDate } from './gameTime'

describe('game calendar conversion', () => {
  it('starts Kerbin Year 1 Day 1 at UT0 with six-hour days and 426-day years', () => {
    expect(gameDateToUT({ year: 1, day: 1, hour: 0, minute: 0, second: 0 }, 'kerbin')).toEqual({ status: 'success', utS: 0 })
    expect(utToGameDate(426 * 21600, 'kerbin')).toEqual({ year: 2, day: 1, hour: 0, minute: 0, second: 0 })
    expect(gameDateToUT({ year: 8, day: 214, hour: 1, minute: 58, second: 0 }, 'kerbin')).toEqual({ status: 'success', utS: 69_019_080 })
  })
  it('uses the official RSS Gregorian 1951 epoch and leap years', () => {
    expect(utToGameDate(0, 'earth')).toEqual({ year: 1951, day: 1, hour: 0, minute: 0, second: 0 })
    expect(gameDateToUT({ year: 1952, day: 366, hour: 0, minute: 0, second: 0 }, 'earth')).toEqual({ status: 'success', utS: 730 * 86400 })
    expect(utToGameDate(731 * 86400, 'earth')).toEqual({ year: 1953, day: 1, hour: 0, minute: 0, second: 0 })
    expect(gameDateToUT({ year: 1951, day: 366, hour: 0, minute: 0, second: 0 }, 'earth').status).toBe('invalid')
    expect(gameDateToUT({ year: 1900, day: 366, hour: 0, minute: 0, second: 0 }, 'earth').status).toBe('invalid')
    expect(gameDateToUT({ year: 2000, day: 366, hour: 0, minute: 0, second: 0 }, 'earth').status).toBe('success')
  })
  it('round-trips fractional seconds, negative RSS epochs, and the day boundary', () => {
    for (const ut of [-31_542_641.784, 0, 86399.999, 8e8 + .125]) {
      const date = utToGameDate(ut, 'earth')!
      const result = gameDateToUT(date, 'earth')
      expect(result.status).toBe('success')
      if (result.status === 'success') expect(result.utS).toBeCloseTo(ut, 5)
    }
    const date = { year: 8, day: 214, hour: 5, minute: 59, second: 59.125 }
    const result = gameDateToUT(date, 'kerbin')
    if (result.status !== 'success') throw new Error(result.errors[0])
    expect(utToGameDate(result.utS, 'kerbin')).toEqual(date)
  })
  it('rejects invalid dates and leaves partial UT unformatted', () => {
    expect(gameDateToUT({ year: 1, day: 427, hour: 0, minute: 0, second: 0 }, 'kerbin').status).toBe('invalid')
    expect(gameDateToUT({ year: 1, day: 1, hour: 6, minute: 0, second: 0 }, 'kerbin').status).toBe('invalid')
    expect(utToGameDate(NaN, 'kerbin')).toBeNull()
    expect(utToGameDate(-1, 'kerbin')).toBeNull()
  })
})

describe('numerical UT and calendar limits', () => {
  it('keeps signed fractional UT separate from text and calendar representability', () => {
    for (const value of [-.125, 0, 1.23456789, Number.MAX_VALUE]) expect(isUniversalTime(value)).toBe(true)
    for (const value of [NaN, Infinity, null, '', '0', '1e-']) expect(isUniversalTime(value)).toBe(false)
    expect(utToGameDate(-.125, 'kerbin')).toBeNull()
    expect(utToGameDate(-.125, 'earth')).toEqual({ year: 1950, day: 365, hour: 23, minute: 59, second: 59.875 })
    expect(parseCalendarDateDraft({ year: '2100', day: '366', time: '00:00' }, 'earth')).toEqual({
      status: 'invalid', errors: ['Enter a valid year, day (1–365), and time (HH:mm, 00:00–23:59). Seconds are optional.'],
    })
    expect(parseCalendarDateDraft({ year: '2000', day: '366', time: '00:00:00.125' }, 'earth').status).toBe('success')
  })

  it.each(['earth', 'kerbin'] as const)('round-trips both limits and rejects dates beyond the %s calendar', calendar => {
    const first = { year: 1, day: 1, hour: 0, minute: 0, second: 0 }
    const last = { year: 9999, day: calendar === 'earth' ? 365 : 426, hour: calendar === 'earth' ? 23 : 5, minute: 59, second: 59.875 }
    for (const date of [first, last]) {
      const result = gameDateToUT(date, calendar)
      if (result.status !== 'success') throw new Error(result.errors[0])
      expect(utToGameDate(result.utS, calendar)).toEqual(date)
      expect(utToGameDate(result.utS + (date === first ? -.125 : .125), calendar)).toBeNull()
    }
  })
})
