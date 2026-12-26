import { useEffect, useMemo, useState } from 'react'
import type { OrbitalSignalInput, OrbitalSweepInterval } from '../../types/orbital'
import type { PositionedEndpoint } from '../../utils/orbitalRelay'
import { scheduleOrbitalSampling } from '../../utils/orbitalEnvelope'
import { alignmentBins, sampledAlignment } from '../../utils/signalAlignmentBins'
import { prepareOrbitalPath } from '../../utils/orbitalSignals'
import { evaluateInspectedPath, type NetworkRadio, type PathRadio, type PathSelectionMode } from '../../utils/signalPath'
import { pathSampleIntervals, sampleDatedPath, type TimedPathSample, type DatedPathSweep } from '../../utils/signalPathSampling'

const intervals = pathSampleIntervals
type ReadyGeometry = Extract<ReturnType<typeof prepareOrbitalPath>, { status: 'success' }>
const emptySamples: TimedPathSample[] = []

export function useSignalPathInspection({ input, pathIds, phaseReferenceBodyId, radio, mode, dateWindowUT, dateInterval, placed, stellarIds }: {
  input: OrbitalSignalInput; pathIds: readonly string[]; phaseReferenceBodyId: string; radio: PathRadio | NetworkRadio | null
  placed?: ReadonlyMap<string, Extract<PositionedEndpoint, { kind: 'orbit' }>>; mode: PathSelectionMode; dateWindowUT: number; dateInterval?: OrbitalSweepInterval
  stellarIds: ReadonlySet<string>
}) {
  const { positionMode, utS, phaseDeg, bodies, geometry, referenceTrueAnomalyDeg, sweepBodyId, fixedTrueAnomaliesDeg, occlusionFactor } = input
  const isDate = positionMode === 'date'
  const anchorUT = isDate ? dateInterval?.start ?? dateWindowUT : utS
  const enabled = !!radio
  const network = radio && 'network' in radio ? radio.network : undefined
  const pairs = useMemo(() => network?.edges.map(({ from, to }) => [from, to] as const), [network])
  const geometryAt = useMemo(() => enabled ? prepareOrbitalPath({
    bodies, geometry, referenceTrueAnomalyDeg, sweepBodyId, fixedTrueAnomaliesDeg, occlusionFactor, utS: anchorUT,
    positionMode, dateInterval, bodyAId: pathIds[0]!, bodyBId: pathIds.at(-1)!, phaseDeg: 0, powerA: 1, powerB: 1, rangeMultiplier: 1,
  }, pathIds, phaseReferenceBodyId, placed, pairs) : null,
  [enabled, bodies, geometry, referenceTrueAnomalyDeg, sweepBodyId, fixedTrueAnomaliesDeg, occlusionFactor, anchorUT, positionMode, pathIds, phaseReferenceBodyId, dateInterval, placed, pairs])
  const parameter = isDate ? utS ?? 0 : phaseDeg
  const selected = useMemo(() => geometryAt?.status === 'success' && Number.isFinite(parameter) ? geometryAt.sample(parameter) : null, [geometryAt, parameter])
  const legacySamples = useMemo(() => {
    if (dateInterval || geometryAt?.status !== 'success') return emptySamples
    const { start, end } = geometryAt.interval
    return Array.from({ length: intervals + 1 }, (_, index) => {
      const parameter = start + index / intervals * (end - start)
      return { parameter, sample: geometryAt.sample(parameter) }
    })
  }, [dateInterval, geometryAt])
  const [sampled, setSampled] = useState<{ geometry: ReadyGeometry; sweep: DatedPathSweep }>()
  useEffect(() => {
    if (!dateInterval || geometryAt?.status !== 'success') return
    const links = pairs ?? pathIds.slice(1).map((_, index) => [index, index + 1] as const)
    return scheduleOrbitalSampling(sampleDatedPath(geometryAt, pathIds, links, stellarIds, occlusionFactor),
      sweep => setSampled({ geometry: geometryAt, sweep }))
  }, [dateInterval, geometryAt, pairs, pathIds, stellarIds, occlusionFactor])
  const sweep = sampled?.geometry === geometryAt ? sampled?.sweep : undefined
  const samples = dateInterval ? sweep?.samples ?? emptySamples : legacySamples
  const chart = useMemo(() => radio ? samples.map(({ parameter, sample }) => ({ parameter,
    result: sample.status === 'success' ? evaluateInspectedPath(sample, radio, mode) : null })) : [], [samples, radio, mode])
  const evaluated = useMemo(() => radio && selected?.status === 'success' ? evaluateInspectedPath(selected, radio, mode) : null, [radio, selected, mode])
  if (!radio) return null
  if (geometryAt?.status !== 'success' || selected?.status !== 'success' || !evaluated) return {
    status: 'invalid' as const,
    message: (mode !== 'forced' ? 'Path comparison unavailable. ' : '') +
      (geometryAt?.status === 'invalid' ? geometryAt.errors[0] : selected?.status === 'invalid' ? selected.errors[0] : 'Enter a valid in-game date and UT.'),
  }
  const { choice, direct, links, activeEdges, unknown: selectedUnknown } = evaluated
  const bodyName = (id: string) => bodies.find(body => body.id === id)?.name ?? id
  const blockerNames = (ids: readonly string[]) => ids.map(bodyName).join(', ')
  const localUnknown = selected.links.some(link => link.localVisibilityUnknown)
  const firstBlocked = selected.links.findIndex(link => link.blockers.length)
  const firstInvalid = links.findIndex(link => !link.inRange)
  const forcedStatus = mode !== 'forced' ? '' : firstBlocked >= 0 ? `Blocked · ${radio.hops[firstBlocked]!.name}`
    : firstInvalid >= 0 ? `Out of range · ${radio.hops[firstInvalid]!.name}` : localUnknown ? 'Route within modelled range · local visibility unknown' : 'Route available at selected positions'
  const routeName = choice === 'direct' ? 'Direct connection' : network ? 'Relay route' : 'Relay chain'
  const statusText = mode === 'forced' ? forcedStatus : choice === 'none' ? evaluated.unresolved ? 'No verified connection · relay geometry unavailable' : 'No usable connection in the model'
    : selectedUnknown ? `${routeName} selected · local visibility unknown`
      : choice === 'direct' ? 'Direct connection selected'
        : selected.direct.blockers.length ? `${routeName} selected · direct blocked by ${blockerNames(selected.direct.blockers)}`
          : !direct.inRange ? `${routeName} selected · direct out of range`
            : `${routeName} selected${network ? '' : ' · stronger signal'}`
  const tracks = () => geometryAt.tracksAt(selected.positions)
  return { ...evaluated, status: 'success' as const, selected, statusText, selectedUnknown, tracks,
    interval: geometryAt.interval, centerId: geometryAt.centerId, chart, samples, intervals, parameter, isDate, mode, radio, network, blockerNames,
    activeEdges, samplingUnresolved: sweep?.unresolved }
}

export type SignalPathInspection = NonNullable<ReturnType<typeof useSignalPathInspection>>
export type ValidSignalPathInspection = Extract<SignalPathInspection, { status: 'success' }>


export function useSampledSignalRange({ chart, samples, senderId, receiverId, senderParent, receiverParent }: {
  chart: ValidSignalPathInspection['chart'] | undefined; samples: ValidSignalPathInspection['samples'] | undefined
  senderId: string; receiverId: string; senderParent?: string | null; receiverParent?: string | null
}) {
  return useMemo(() => {
    if (!chart || !samples || !senderParent || senderParent !== receiverParent) return []
    return alignmentBins(chart.map(({ parameter, result }, index) => {
      const sample = samples[index]?.sample
      const positions = sample?.status === 'success' ? sample.positions : undefined
      return { ut: parameter,
        angle: sampledAlignment(positions?.[senderId], positions?.[receiverId], positions?.[senderParent]),
        signal: result && !result.unresolved && !result.unknown ? result.performance.signal : null }
    }))
  }, [chart, samples, senderId, receiverId, senderParent, receiverParent])
}
