import { describe, expect, it } from 'vitest'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { stockPack } from '../data/stock'
import { calculateOrbitalSignal, sampleOrbitalSignals } from '../utils/orbitalSignals'
import { selectPositionMode, selectSignalTime, signalInspectionTime } from './signalTime'
import { defaultSignals } from './state'

const { bodies } = getSignalOrbitalCatalog(stockPack)
const draft = {
  ...defaultSignals(bodies, 'stock:kerbin', 'stock:duna'),
  referenceUT: '-12.125', referenceAngle: '0', positionBDraft: '90', pathPhaseAnchor: 'b' as const,
  sweepBodyId: 'stock:duna', fixedAngles: new Map([['stock:kerbin', '0']]),
}

describe('Signals inspection', () => {
  it('only reanchors finite edits and date entry, preserving dormant phase and incomplete fields', () => {
    const partial = { ...draft, ut: '', windowUT: '-20.125', calendarDraft: { year: '8', day: '', time: '01:02:' } }
    const date = selectPositionMode(partial, 'date')
    expect(date).toEqual({ ...partial, positionMode: 'date' })
    const typing = selectSignalTime(date, '1e-', 'edit')
    expect(typing).not.toHaveProperty('calendarDraft')
    expect(typing.ut).toBe('1e-')
    expect(signalInspectionTime(typing)).toEqual({ effectivePositionMode: 'date', selectedUT: NaN, sweepUT: -20.125 })
    const zero = selectSignalTime(typing, '0', 'edit')
    expect(zero).toEqual({ ...draft, positionMode: 'date' })
    const inspected = selectSignalTime(zero, '12.125', 'navigate')
    expect(inspected).toEqual({ ...zero, ut: '12.125' })
    const phase = selectPositionMode(inspected, 'phase')
    expect(signalInspectionTime(phase)).toEqual({ effectivePositionMode: 'phase', selectedUT: -12.125, sweepUT: -12.125 })
    expect(selectPositionMode(phase, 'date')).toEqual({ ...inspected, windowUT: '12.125' })
    for (const geometry of ['manual', 'manual-distance'] as const) {
      expect(signalInspectionTime({ ...inspected, geometry })).toEqual(signalInspectionTime(phase))
    }
    expect(signalInspectionTime({ ...inspected, geometry: 'reference' })).toEqual(signalInspectionTime(inspected))
  })

  it('replays the pre-extraction Stock Kerbin–Duna marker and sampling interval', () => {
    const date = selectSignalTime(selectPositionMode(draft, 'date'), '69015723.123456', 'edit')
    const { selectedUT, sweepUT, effectivePositionMode } = signalInspectionTime(selectSignalTime(date, '70000000.25', 'navigate'))
    const input = {
      bodies, bodyAId: draft.aId, bodyBId: draft.bId, geometry: 'actual' as const, positionMode: effectivePositionMode,
      phaseDeg: 90, powerA: 1e11, powerB: 1e11, rangeMultiplier: 1, occlusionFactor: 1,
    }
    const marker = calculateOrbitalSignal({ ...input, utS: selectedUT })
    const sweep = sampleOrbitalSignals({ ...input, phaseDeg: 0, utS: sweepUT })
    if (marker.status !== 'success' || sweep.status !== 'success') throw new Error('Expected orbital samples')
    expect(marker.distanceM).toBeCloseTo(21043657272.95216, 3)
    expect(marker.signalStrength).toBeCloseTo(.8857871040348501, 13)
    expect(sweep.current.distanceM).toBeCloseTo(16377638965.052612, 3)
    expect(sweep.interval.kind).toBe('synodic')
    expect(sweep.interval.start).toBeCloseTo(59192874.49840678, 5)
    expect(sweep.interval.end).toBeCloseTo(78838571.74850522, 5)
    expect(sweep.samples).toHaveLength(2243)
  })
})
