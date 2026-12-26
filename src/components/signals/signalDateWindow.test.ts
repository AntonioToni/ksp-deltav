import { describe, expect, it } from 'vitest'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS, gameDateToUT } from '../../utils/gameTime'
import { signalDateWindow } from './signalDateWindow'

describe('Signals display windows', () => {
  const duration = ({ start, end }: { start: number; end: number }) => end - start

  it('uses the game calendar, including leap years in RSS', () => {
    const leap = gameDateToUT({ year: 1952, day: 60, hour: 12, minute: 34, second: 56.125 }, 'earth')
    if (leap.status !== 'success') throw new Error(leap.errors[0])
    const earth = signalDateWindow('earth', 'year', leap.utS, null)
    expect(duration(earth)).toBe(366 * EARTH_DAY_SECONDS)
    expect(earth.start).toBeLessThan(leap.utS)
    expect(earth.end).toBeGreaterThan(leap.utS)
    expect(duration(signalDateWindow('kerbin', 'year', 0, null))).toBe(KERBIN_YEAR_DAYS * KERBIN_DAY_SECONDS)
    expect(duration(signalDateWindow('kerbin', 'month', 0, null))).toBe(30 * KERBIN_DAY_SECONDS)
  })

  it('can span the full outer orbit independently of the shorter orbit sampling budget', () => {
    const periods = { shortest: 300, longest: 200_000_000 }
    const outer = signalDateWindow('kerbin', 'orbit', 0, periods)
    expect(outer).toMatchObject({ start: 0, end: periods.longest, overview: true })
    expect(duration(signalDateWindow('kerbin', 'two-orbits', 0, periods))).toBe(2 * periods.longest)
    const local = signalDateWindow('kerbin', 'local-orbit', 42.125, periods)
    expect(local).toMatchObject({ start: 0, end: periods.shortest })
    expect(local.overview).toBeUndefined()
  })
})
