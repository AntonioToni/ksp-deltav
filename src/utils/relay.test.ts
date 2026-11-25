import { describe, expect, it } from 'vitest'
import { calculateRelayPlan, calculateSurfaceExtremumRate, calculateSurfaceRotationExtrema, type RelayNetworkInput, type SuccessfulRelayPlan } from './relay'
import { getRadioProfile, type RadioProfileId } from '../data/radioProfiles'
import { calculateAntennaArray } from './antennaArray'

function example(changes: Partial<RelayNetworkInput> = {}): RelayNetworkInput {
  return {
    body: { radiusM: 600_000, gravitationalParameter: 3.5316e12, atmosphereHeightM: 70_000, sphereOfInfluenceM: 84_159_286.5 },
    hasSurface: true, satelliteCount: 3, altitudeM: 800_000,
    relayPower: 5e6, clientPower: 5e5, dsnPower: 250e9, rangeMultiplier: 1,
    occlusionFactor: 1, phaseDeg: 0, stationLongitudeDeg: 0, safetyMarginM: 10_000,
    deploymentMode: 'lower', ...changes,
  }
}

function success(input = example()): SuccessfulRelayPlan {
  const result = calculateRelayPlan(input)
  if (result.status !== 'success') throw new Error(result.errors.join('\n'))
  return result
}

function rotation(input = example()) {
  return calculateSurfaceRotationExtrema(input.body.radiusM, input, success(input).surfaceRangeM)
}

describe('surface link extrema over a full rotation', () => {
  it('matches independently calculated overhead and midpoint distances, signals, and directional Kerbalism rates', () => {
    const { best, worst } = rotation(example({ dampingExponent: 6 }))
    expect(best.distanceM).toBe(800_000)
    expect(worst.distanceM).toBeCloseTo(1_216_552.506059644, 6)
    expect(best.signalStrength).toBeCloseTo(.4910537859209937, 13)
    expect(worst.signalStrength).toBeCloseTo(.134987789160755, 13)
    expect(best.dampedStrength).toBeCloseTo(.014020851264399, 13)
    expect(worst.dampedStrength).toBeCloseTo(.000006050160654725, 13)
    const science = { baseRateBitsPerSecond: 4_500, antennaSpeed: 1.5, minimumBitsPerSecond: 0, dampingExponent: 6 }
    expect(calculateSurfaceExtremumRate(best.signalStrength, science)?.rateBitsPerSecond).toBeCloseTo(94.6407460346933, 10)
    expect(calculateSurfaceExtremumRate(worst.signalStrength, science)?.rateBitsPerSecond).toBeCloseTo(.0408385844193917, 11)
    expect(calculateSurfaceExtremumRate(worst.signalStrength, { ...science, minimumBitsPerSecond: 1 }))
      .toMatchObject({ rateBitsPerSecond: 1, floorApplied: true })
    expect(calculateSurfaceExtremumRate(worst.signalStrength, { ...science, baseRateBitsPerSecond: null })).toBeNull()
    expect(calculateSurfaceExtremumRate(0, { ...science, baseRateBitsPerSecond: null, minimumBitsPerSecond: 1 }))
      .toEqual({ rateBitsPerSecond: 0, floorApplied: false })
    expect(calculateSurfaceExtremumRate(worst.signalStrength, { ...science, baseRateBitsPerSecond: 0, minimumBitsPerSecond: 1 }))
      .toMatchObject({ rateBitsPerSecond: 0, floorApplied: false })
  })

  it('uses the existing exact range and horizon boundaries, including a gap narrower than a 0.25° sweep', () => {
    const boundary = example({ altitudeM: 600_000 })
    expect(rotation(boundary).worst).toMatchObject({ status: 'marginal' })
    expect(rotation(boundary).worst.signalStrength).toBeGreaterThan(0)
    expect(rotation({ ...boundary, altitudeM: boundary.altitudeM - .01 }).worst).toMatchObject({ status: 'blocked', signalStrength: 0 })
    expect(rotation({ ...boundary, altitudeM: boundary.altitudeM + .01 }).worst).toMatchObject({ status: 'available' })

    // A 3–4–5 triangle gives an exactly representable range at the midpoint.
    const exactRange = example({ body: { radiusM: 3, gravitationalParameter: 10, atmosphereHeightM: 0 },
      altitudeM: 1, safetyMarginM: 0, occlusionFactor: .5, satelliteCount: 2, relayPower: 25, clientPower: 1 })
    expect(rotation(exactRange).worst).toMatchObject({ distanceM: 5, status: 'marginal', signalStrength: 0, dampedStrength: 0 })
    expect(rotation({ ...exactRange, rangeMultiplier: 1 - 1e-8 }).worst.signalStrength).toBe(0)
    expect(rotation({ ...exactRange, rangeMultiplier: 1 + 1e-8 }).worst.signalStrength).toBeGreaterThan(0)
    expect(rotation({ ...exactRange, rangeMultiplier: .1 }).best.signalStrength).toBe(0)
  })

  it('retains the supported relay counts and the existing rejection of one-relay and invalid networks', () => {
    expect(calculateRelayPlan(example({ satelliteCount: 1 }))).toMatchObject({ status: 'invalid' })
    expect(calculateRelayPlan(example({ clientPower: NaN }))).toMatchObject({ status: 'invalid' })
    expect(calculateRelayPlan(example({ hasSurface: false }))).toMatchObject({ surfaceHalfAngleRad: null, bestStationSignalStrength: null })
  })

  const cases: [RadioProfileId, Partial<RelayNetworkInput>][] = [
    ['stock', { rangeMultiplier: .84 }],
    ['kerbalism', { satelliteCount: 2, altitudeM: 90_000, dampingExponent: 6 }],
    ['pbc', { satelliteCount: 12, altitudeM: 250_000, occlusionFactor: .75 }],
    ['pbc-kerbalism', { satelliteCount: 4, altitudeM: 500_000, occlusionFactor: .75, dampingExponent: .4 }],
    ['rss-cbk-kerbalism', { body: { radiusM: 6_371_000, atmosphereHeightM: 140_000, gravitationalParameter: 3.986e14 },
      satelliteCount: 8, altitudeM: 10_000_000, dampingExponent: 12 }],
  ]
  it.each(cases)('agrees with an independent 0.25° sweep plus critical phases for %s', (profileId, changes) => {
    const profile = getRadioProfile(profileId)
    const relay = calculateAntennaArray([{ antennaId: 'hg-5', count: 1 }], 'relay', profile.vesselAntennas)
    const surface = calculateAntennaArray([{ antennaId: 'communotron-16', count: profileId === 'rss-cbk-kerbalism' ? 2 : 1 }], 'client', profile.vesselAntennas)
    if (relay.status !== 'success' || surface.status !== 'success') throw new Error('Invalid fixture antenna array')
    const input = example({ relayPower: relay.effectivePower, clientPower: surface.effectivePower, ...changes })
    const { body, altitudeM, satelliteCount, rangeMultiplier, occlusionFactor, dampingExponent = 1 } = input
    const radius = body.radiusM
    const orbit = radius + altitudeM
    const blocker = radius * occlusionFactor
    const range = Math.sqrt(input.relayPower * input.clientPower) * rangeMultiplier
    const limb = (r: number) => Math.atan2(Math.sqrt((r - blocker) * (r + blocker)), blocker)
    const horizon = limb(radius) + limb(orbit)
    const referenceStrength = (phaseDeg: number) => Math.max(...Array.from({ length: satelliteCount }, (_, index) => {
      const angle = ((phaseDeg + index * 360 / satelliteCount + 180) % 360 - 180) * Math.PI / 180
      const d = Math.sqrt(orbit ** 2 + radius ** 2 - 2 * orbit * radius * Math.cos(angle))
      if (Math.abs(angle) > horizon || d >= range) return 0
      const ratio = d / range
      return (1 - ratio) ** 2 * (1 + 2 * ratio)
    }))
    const phases = [...Array.from({ length: 1440 }, (_, index) => index / 4), 180 / satelliteCount]
    const sweep = phases.map(referenceStrength)
    const { best, worst } = rotation(input)
    expect(worst.signalStrength).toBeCloseTo(Math.min(...sweep), 12)
    expect(best.signalStrength).toBeCloseTo(Math.max(...sweep), 12)
    expect(best.signalStrength).toBeGreaterThanOrEqual(worst.signalStrength)
    expect(best.dampedStrength).toBeCloseTo(Math.max(...sweep) ** dampingExponent, 12)
    expect(worst.dampedStrength).toBeCloseTo(Math.min(...sweep) ** dampingExponent, 12)
    for (const phaseDeg of [0, 9.34, 180 / satelliteCount, 117, 300.194, 359.99]) {
      const changed = { ...input, phaseDeg }
      const current = success(changed).bestStationSignalStrength!
      expect(current).toBeCloseTo(referenceStrength(phaseDeg), 12)
      expect(current).toBeGreaterThanOrEqual(worst.signalStrength - 1e-12)
      expect(current).toBeLessThanOrEqual(best.signalStrength + 1e-12)
      expect(rotation(changed)).toEqual({ best, worst })
    }
  })
})

describe('circular relay network', () => {
  it('matches independently calculated Kerbin geometry, single-antenna ranges and orbit timing', () => {
    const result = success()
    expect(result.orbitRadiusM).toBe(1_400_000)
    expect(result.neighborDistanceM).toBeCloseTo(2_424_871.130596428, 6)
    expect(result.neighborClearanceM).toBeCloseTo(100_000, 6)
    expect(result.orbitalPeriodS).toBeCloseTo(5538.423582207606, 5)
    expect(result.neighborRangeM).toBe(5_000_000)
    expect(result.surfaceRangeM).toBeCloseTo(1_581_138.8300841898, 6)
    expect(result.dsnRangeM).toBeCloseTo(1_118_033_988.749895, 5)
    expect(result.ringLinkStatus).toBe('available')
    expect(result.equatorialCoverageFraction).toBe(1)
    expect(result.coverageStatus).toBe('full')
  })

  it('places every relay at the same orbital radius and connects each unique neighbor pair once', () => {
    for (const count of [2, 3, 5, 12]) {
      const result = success(example({ satelliteCount: count }))
      expect(result.satellites).toHaveLength(count)
      expect(result.neighborLinks).toHaveLength(count === 2 ? 1 : count)
      expect(new Set(result.neighborLinks.map(link => [link.fromIndex, link.toIndex].sort((a, b) => a - b).join(':'))).size)
        .toBe(count === 2 ? 1 : count)
      for (const satellite of result.satellites) expect(Math.hypot(satellite.x, satellite.y)).toBeCloseTo(result.orbitRadiusM, 6)
    }
  })

  it('keeps two opposite relays blocked even with arbitrarily strong antennas', () => {
    const result = success(example({ satelliteCount: 2, relayPower: 1e18, occlusionFactor: .75 }))
    expect(result.ringLinkStatus).toBe('blocked')
    expect(result.neighborLinks[0]?.status).toBe('blocked')
    expect(result.neighborClearanceM).toBe(-450_000)
  })

  it('marks an exactly tangent ring and its exact equatorial coverage boundary as marginal', () => {
    const result = success(example({ altitudeM: 600_000 }))
    expect(result.neighborClearanceM).toBeCloseTo(0, 6)
    expect(result.ringLinkStatus).toBe('marginal')
    expect(result.equatorialCoverageFraction).toBeCloseTo(1, 12)
    expect(result.coverageStatus).toBe('marginal')
    expect(success(example({ altitudeM: 599_000 })).ringLinkStatus).toBe('blocked')
    expect(success(example({ altitudeM: 601_000 })).ringLinkStatus).toBe('available')
  })

  it('distinguishes zero-signal antenna limits from robust and out-of-range links', () => {
    const separation = success().neighborDistanceM
    expect(success(example({ relayPower: separation })).ringLinkStatus).toBe('marginal')
    expect(success(example({ relayPower: separation * .999 })).ringLinkStatus).toBe('out-of-range')
    expect(success(example({ relayPower: separation * 1.001 })).ringLinkStatus).toBe('available')
  })

  it('scales each endpoint-pair range once with the difficulty multiplier', () => {
    const normal = success()
    const doubled = success(example({ rangeMultiplier: 2 }))
    expect(doubled.neighborRangeM).toBe(normal.neighborRangeM * 2)
    expect(doubled.surfaceRangeM).toBe(normal.surfaceRangeM * 2)
    expect(doubled.dsnRangeM).toBe(normal.dsnRangeM * 2)
    expect(doubled.orbitalPeriodS).toBe(normal.orbitalPeriodS)
  })

  it('does not claim a surface station or coverage for gas giants', () => {
    const result = success(example({ hasSurface: false }))
    expect(result.surfaceHalfAngleRad).toBeNull()
    expect(result.equatorialCoverageFraction).toBeNull()
    expect(result.coverageStatus).toBeNull()
    expect(result.stationLinks).toEqual([])
    expect(result.neighborLinks).toHaveLength(3)
    expect(result.deployment.status).toBe('clear')
  })

  it('reports no equatorial coverage when the client antenna cannot reach even the orbit directly overhead', () => {
    const result = success(example({ clientPower: 1 }))
    expect(result.surfaceHalfAngleRad).toBe(0)
    expect(result.equatorialCoverageFraction).toBe(0)
    expect(result.coverageStatus).toBe('none')
    expect(result.stationLinks[0]?.status).toBe('out-of-range')
  })

  it('treats a valid outward ground link as available even though its surface endpoint has zero limb clearance', () => {
    const result = success()
    expect(result.stationLinks[0]?.clearanceM).toBeCloseTo(0, 6)
    expect(result.stationLinks[0]?.distanceM).toBe(800_000)
    expect(result.stationLinks[0]?.status).toBe('available')
    expect(result.stationLinks[1]?.status).toBe('blocked')
  })

  it('uses the actual ground endpoint when deciding a full-radius horizon boundary', () => {
    const horizonDegrees = Math.acos(600_000 / 1_400_000) * 180 / Math.PI
    const atHorizon = success(example({ stationLongitudeDeg: horizonDegrees }))
    expect(atHorizon.stationLinks[0]?.status).toBe('marginal')
    expect(success(example({ stationLongitudeDeg: horizonDegrees - .001 })).stationLinks[0]?.status).toBe('available')
    expect(success(example({ stationLongitudeDeg: horizonDegrees + .001 })).stationLinks[0]?.status).toBe('blocked')
  })

  it('uses both endpoint angles for game occlusion instead of replacing the body radius everywhere', () => {
    const normal = success(example({ altitudeM: 500_000, occlusionFactor: .75, stationLongitudeDeg: 90 }))
    const strict = success(example({ altitudeM: 500_000, stationLongitudeDeg: 90 }))
    expect(normal.surfaceHalfAngleRad).toBeCloseTo(Math.acos(450_000 / 1_100_000) + Math.acos(.75), 12)
    expect(normal.ringLinkStatus).toBe('available')
    expect(normal.coverageStatus).toBe('full')
    expect(normal.stationLinks[0]?.status).toBe('available')
    expect(strict.ringLinkStatus).toBe('blocked')
    expect(strict.coverageStatus).toBe('partial')
    expect(strict.stationLinks[0]?.status).toBe('blocked')
  })

  it('preserves geometry under a full rotation and under equal shifts of relays and station', () => {
    const original = success(example({ phaseDeg: 17, stationLongitudeDeg: 41 }))
    const fullRotation = success(example({ phaseDeg: 377, stationLongitudeDeg: 401 }))
    const shifted = success(example({ phaseDeg: 63, stationLongitudeDeg: 87 }))
    expect(fullRotation).toEqual(original)
    for (const [index, link] of original.stationLinks.entries()) {
      expect(shifted.stationLinks[index]?.distanceM).toBeCloseTo(link.distanceM, 6)
      expect(shifted.stationLinks[index]?.status).toBe(link.status)
    }
    expect(shifted.equatorialCoverageFraction).toBe(original.equatorialCoverageFraction)
  })

  it('changes station contact in partial coverage gaps while leaving aggregate equatorial coverage invariant', () => {
    const overhead = success(example({ altitudeM: 100_000 }))
    const gap = success(example({ altitudeM: 100_000, phaseDeg: 60 }))
    expect(overhead.coverageStatus).toBe('partial')
    expect(overhead.stationLinks.some(link => link.status === 'available')).toBe(true)
    expect(gap.stationLinks.some(link => link.status === 'available')).toBe(false)
    expect(gap.equatorialCoverageFraction).toBe(overhead.equatorialCoverageFraction)
  })
})

describe('local CommNet strength and Kerbalism damping', () => {
  it('matches independent neighbor and overhead station values without changing geometry or coverage', () => {
    const raw = success()
    const damped = success(example({ dampingExponent: 6 }))
    expect(damped.neighborSignalStrength).toBeCloseTo(Number('.52253187596651196609'), 14)
    expect(damped.neighborDampedStrength).toBeCloseTo(Number('.020355263696866242907'), 14)
    expect(damped.bestStationSignalStrength).toBeCloseTo(Number('.49105378592099363488'), 14)
    expect(damped.bestStationDampedStrength).toBeCloseTo(Number('.014020851264399001108'), 14)
    expect(raw.neighborDampedStrength).toBe(raw.neighborSignalStrength)
    expect(raw.bestStationDampedStrength).toBe(raw.bestStationSignalStrength)
    for (const key of ['orbitRadiusM', 'neighborDistanceM', 'neighborClearanceM',
      'neighborRangeM', 'surfaceRangeM', 'dsnRangeM', 'ringLinkStatus', 'surfaceHalfAngleRad',
      'equatorialCoverageFraction', 'coverageStatus', 'orbitalPeriodS'] as const) {
      expect(damped[key]).toBe(raw[key])
    }
    expect(damped.satellites).toEqual(raw.satellites)
    expect(damped.deployment).toEqual(raw.deployment)
    expect(damped.neighborLinks.map(link => link.status)).toEqual(raw.neighborLinks.map(link => link.status))
    expect(damped.stationLinks.map(link => link.status)).toEqual(raw.stationLinks.map(link => link.status))
  })

  it('assigns zero strength to body-blocked neighbors regardless of antenna power or damping', () => {
    const result = success(example({ satelliteCount: 2, relayPower: 1e18, dampingExponent: .04 }))
    expect(result.neighborSignalStrength).toBe(0)
    expect(result.neighborDampedStrength).toBe(0)
    expect(result.neighborLinks[0]).toMatchObject({ status: 'blocked', signalStrength: 0, dampedStrength: 0 })
  })

  it('assigns zero to unavailable surface links without treating geometrically close blocked links as usable', () => {
    const result = success(example({ dampingExponent: 6 }))
    expect(result.stationLinks[0]).toMatchObject({ status: 'available' })
    for (const link of result.stationLinks.slice(1)) {
      expect(link.status).toBe('blocked')
      expect(link.signalStrength).toBe(0)
      expect(link.dampedStrength).toBe(0)
    }
    const unreachable = success(example({ clientPower: 1, dampingExponent: .5 }))
    expect(unreachable.bestStationSignalStrength).toBe(0)
    expect(unreachable.bestStationDampedStrength).toBe(0)
    for (const link of unreachable.stationLinks) {
      expect(link.signalStrength).toBe(0)
      expect(link.dampedStrength).toBe(0)
    }
  })

  it('keeps exact antenna limits at zero but retains raw positive strength for a marginal tangent link', () => {
    const separation = success().neighborDistanceM
    const boundary = success(example({ relayPower: separation, dampingExponent: .04 }))
    expect(boundary.ringLinkStatus).toBe('marginal')
    expect(boundary.neighborSignalStrength).toBe(0)
    expect(boundary.neighborDampedStrength).toBe(0)
    const beyond = success(example({ relayPower: separation * .99, dampingExponent: .04 }))
    expect(beyond.ringLinkStatus).toBe('out-of-range')
    expect(beyond.neighborSignalStrength).toBe(0)
    expect(beyond.neighborDampedStrength).toBe(0)
    const tangent = success(example({ altitudeM: 600_000, dampingExponent: 6 }))
    expect(tangent.ringLinkStatus).toBe('marginal')
    expect(tangent.neighborSignalStrength).toBeGreaterThan(0)
    expect(tangent.neighborDampedStrength).toBeGreaterThan(0)
  })

  it('updates the current best sample-station hop when the constellation rotates', () => {
    const overhead = success(example({ dampingExponent: 6 }))
    const rotated = success(example({ dampingExponent: 6, phaseDeg: 60 }))
    expect(rotated.equatorialCoverageFraction).toBe(overhead.equatorialCoverageFraction)
    expect(rotated.neighborSignalStrength).toBe(overhead.neighborSignalStrength)
    expect(rotated.bestStationSignalStrength!).toBeLessThan(overhead.bestStationSignalStrength!)
    expect(rotated.bestStationDampedStrength!).toBeLessThan(overhead.bestStationDampedStrength!)
    expect(rotated.stationLinks.filter(link => link.status === 'available')).toHaveLength(2)
  })

  it('does not invent a surface signal for bodies without a surface', () => {
    const result = success(example({ hasSurface: false, dampingExponent: 6 }))
    expect(result.bestStationSignalStrength).toBeNull()
    expect(result.bestStationDampedStrength).toBeNull()
    expect(result.stationLinks).toEqual([])
    expect(result.neighborDampedStrength).toBeGreaterThan(0)
  })

  it.each([0, -1, NaN, Infinity, 1e6 + 1, null, '6'])('rejects invalid supplied damping exponent %j', dampingExponent => {
    expect(calculateRelayPlan(example({ dampingExponent: dampingExponent as number })).status).toBe('invalid')
  })

  it('rejects derived ranges that underflow instead of throwing from the strength helper', () => {
    const input = example({ relayPower: Number.MIN_VALUE, rangeMultiplier: Number.MIN_VALUE })
    expect(calculateRelayPlan(input)).toMatchObject({ status: 'invalid', errors: [expect.stringContaining('too large or too small')] })
  })
})

describe('resonant carrier deployment', () => {
  it('matches the independent lower-carrier Kerbin example and separates carrier and per-relay burns', () => {
    const result = success().deployment
    expect(result.mode).toBe('lower')
    expect(result.carrierPeriodS).toBeCloseTo(3692.282388138404, 5)
    expect(result.periapsisAltitudeM).toBeCloseTo(136_799.91943281563, 5)
    expect(result.apoapsisAltitudeM).toBe(800_000)
    expect(result.injectionDeltaVMps).toBeCloseTo(269.306685329415, 5)
    expect(result.relayCircularizationDeltaVMps).toBe(result.injectionDeltaVMps)
    expect(result.deploymentDurationS).toBe(result.carrierPeriodS * 2)
    expect(result.status).toBe('clear')
  })

  it('matches an independently calculated higher-carrier alternative', () => {
    const result = success(example({ deploymentMode: 'higher' })).deployment
    expect(result.carrierPeriodS).toBeCloseTo(7384.564776276809, 5)
    expect(result.periapsisAltitudeM).toBe(800_000)
    expect(result.apoapsisAltitudeM).toBeCloseTo(1_391_958.4399533274, 5)
    expect(result.injectionDeltaVMps).toBeCloseTo(133.019840051071, 5)
    expect(result.status).toBe('clear')
  })

  it.each(['lower', 'higher'] as const)('releases all relays into equal final spacing with a %s carrier', mode => {
    const result = success(example({ satelliteCount: 5, deploymentMode: mode }))
    const deploymentTime = result.deployment.deploymentDurationS
    const finalAngles = Array.from({ length: 5 }, (_, index) => {
      const releasedAt = index * result.deployment.carrierPeriodS
      return ((deploymentTime - releasedAt) / result.orbitalPeriodS * 360) % 360
    }).sort((a, b) => a - b)
    for (let index = 0; index < 5; index++) expect(finalAngles[index]).toBeCloseTo(index * 72, 8)
  })

  it('rejects a carrier intersecting the atmosphere while keeping valid network geometry available', () => {
    const result = success(example({ altitudeM: 600_000 }))
    expect(result.deployment.periapsisAltitudeM).toBeCloseTo(31_542.788085270557, 5)
    expect(result.deployment.status).toBe('blocked')
    expect(result.deployment.issues.join(' ')).toContain('atmosphere')
    expect(result.orbitalPeriodS).toBeGreaterThan(0)
    expect(success(example({ altitudeM: 600_000, deploymentMode: 'higher' })).deployment.status).toBe('clear')
  })

  it('checks an upper carrier against the SOI independently of a valid target orbit', () => {
    const input = example({ deploymentMode: 'higher' })
    input.body.sphereOfInfluenceM = 1_900_000
    const result = success(input)
    expect(result.deployment.status).toBe('blocked')
    expect(result.deployment.issues.join(' ')).toContain('sphere of influence')
  })

  it('uses the requested clearance rather than calling every vacuum periapsis safe', () => {
    const result = success(example({ safetyMarginM: 70_000 }))
    expect(result.deployment.status).toBe('blocked')
    expect(result.deployment.issues.join(' ')).toContain('safety margin')
  })

  it('marks missing SOI bounds unchecked without hiding a known atmospheric collision', () => {
    const input = example()
    delete input.body.sphereOfInfluenceM
    const unchecked = success(input)
    expect(unchecked.deployment.status).toBe('unchecked')
    expect(unchecked.warnings.join(' ')).toContain('cannot be checked')
    expect(unchecked.deployment.issues.join(' ')).toContain('sphere of influence is missing')
    input.altitudeM = 600_000
    expect(success(input).deployment.status).toBe('blocked')
  })
})

describe('relay input validation', () => {
  it.each([null, [], {}, { body: null }])('handles malformed runtime shapes %j without throwing', raw => {
    expect(calculateRelayPlan(raw as unknown as RelayNetworkInput).status).toBe('invalid')
  })

  it.each([
    { satelliteCount: 1 }, { satelliteCount: 13 }, { satelliteCount: 3.5 },
    { altitudeM: 0 }, { relayPower: 0 }, { clientPower: -1 }, { dsnPower: 1e19 },
    { rangeMultiplier: 0 }, { rangeMultiplier: 101 }, { occlusionFactor: 0 },
    { occlusionFactor: 1.1 }, { safetyMarginM: -1 }, { phaseDeg: Infinity },
    { stationLongitudeDeg: NaN }, { hasSurface: 'yes' }, { deploymentMode: 'sideways' },
  ])('rejects invalid network choices %j', changes => {
    expect(calculateRelayPlan(example(changes as Partial<RelayNetworkInput>)).status).toBe('invalid')
  })

  it('rejects circular orbits inside clearance limits or outside the SOI', () => {
    expect(calculateRelayPlan(example({ altitudeM: 80_000 }))).toMatchObject({ status: 'invalid', errors: [expect.stringContaining('safety margin')] })
    const outside = example()
    outside.body.sphereOfInfluenceM = 1_400_000
    expect(calculateRelayPlan(outside)).toMatchObject({ status: 'invalid', errors: [expect.stringContaining('sphere of influence')] })
  })

  it.each([
    { radiusM: 0 }, { gravitationalParameter: 0 }, { atmosphereHeightM: -1 },
    { sphereOfInfluenceM: 500_000 }, { radiusM: NaN }, { gravitationalParameter: Infinity },
  ])('rejects invalid physical body data %j', changes => {
    const input = example()
    Object.assign(input.body, changes)
    expect(calculateRelayPlan(input).status).toBe('invalid')
  })

  it('rejects finite inputs whose derived orbit overflows instead of returning NaN or Infinity', () => {
    const input = example()
    input.body.gravitationalParameter = Number.MIN_VALUE
    expect(calculateRelayPlan(input)).toMatchObject({ status: 'invalid', errors: [expect.stringContaining('too large or too small')] })
  })

  it('does not mutate either the supplied body or network input', () => {
    const input = example()
    const before = structuredClone(input)
    Object.freeze(input.body)
    Object.freeze(input)
    success(input)
    expect(input).toEqual(before)
  })
})
