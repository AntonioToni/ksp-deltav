import { useEffect, useMemo, useState } from 'react'
import type { OrbitalSignalInput, OrbitalSweepInterval } from '../../types/orbital'
import type { PositionedEndpoint } from '../../utils/orbitalRelay'
import { scheduleOrbitalSampling } from '../../utils/orbitalEnvelope'
import { prepareOrbitalPath, type DatedPathSample } from '../../utils/orbitalSignals'
import { chooseBestPath, combineSignalPath, evaluatePathHop, type PathRadio, type PathSelectionMode } from '../../utils/signalPath'

const intervals = 240

function evaluate(sample: Extract<DatedPathSample, { status: 'success' }>, radio: PathRadio) {
  const links = sample.links.map((link, index) => evaluatePathHop(radio.hops[index]!, link.distanceM, radio.kerbalism, link.blockers.length > 0))
  const route = combineSignalPath(links)
  const direct = evaluatePathHop(radio.direct, sample.direct.distanceM, radio.kerbalism, sample.direct.blockers.length > 0)
  return { links, route, direct }
}

type ReadyGeometry = Extract<ReturnType<typeof prepareOrbitalPath>, { status: 'success' }>

function* pathSamples(geometry: ReadyGeometry) {
  const { start, end } = geometry.interval
  const samples: DatedPathSample[] = []
  for (let index = 0; index <= intervals; index++) {
    samples.push(geometry.sample(start + index / intervals * (end - start)))
    yield
  }
  return samples
}

export function useSignalPathInspection({ input, pathIds, phaseReferenceBodyId, radio, mode, dateWindowUT, dateInterval, placed }: {
  input: OrbitalSignalInput; pathIds: readonly string[]; phaseReferenceBodyId: string; radio: PathRadio | null
  placed?: ReadonlyMap<string, Extract<PositionedEndpoint, { kind: 'orbit' }>>; mode: PathSelectionMode; dateWindowUT: number; dateInterval?: OrbitalSweepInterval
}) {
  const { positionMode, utS, phaseDeg, bodies, geometry, referenceTrueAnomalyDeg, sweepBodyId, fixedTrueAnomaliesDeg, occlusionFactor } = input
  const isDate = positionMode === 'date'
  const anchorUT = isDate ? dateInterval?.start ?? dateWindowUT : utS
  const enabled = !!radio
  const geometryAt = useMemo(() => enabled ? prepareOrbitalPath({
    bodies, geometry, referenceTrueAnomalyDeg, sweepBodyId, fixedTrueAnomaliesDeg, occlusionFactor, utS: anchorUT,
    positionMode, dateInterval, bodyAId: pathIds[0]!, bodyBId: pathIds.at(-1)!, phaseDeg: 0, powerA: 1, powerB: 1, rangeMultiplier: 1,
  }, pathIds, phaseReferenceBodyId, placed) : null,
  [enabled, bodies, geometry, referenceTrueAnomalyDeg, sweepBodyId, fixedTrueAnomaliesDeg, occlusionFactor, anchorUT, positionMode, pathIds, phaseReferenceBodyId, dateInterval, placed])
  const parameter = isDate ? utS ?? 0 : phaseDeg
  const selected = useMemo(() => geometryAt?.status === 'success' && Number.isFinite(parameter) ? geometryAt.sample(parameter) : null, [geometryAt, parameter])
  const legacySamples = useMemo(() => {
    if (dateInterval || geometryAt?.status !== 'success') return []
    const { start, end } = geometryAt.interval
    return Array.from({ length: intervals + 1 }, (_, index) => geometryAt.sample(start + index / intervals * (end - start)))
  }, [dateInterval, geometryAt])
  const [sampled, setSampled] = useState<{ geometry: ReadyGeometry; samples: DatedPathSample[] }>()
  useEffect(() => {
    if (!dateInterval || geometryAt?.status !== 'success') return
    return scheduleOrbitalSampling(pathSamples(geometryAt), samples => setSampled({ geometry: geometryAt, samples }))
  }, [dateInterval, geometryAt])
  const samples = dateInterval ? sampled?.geometry === geometryAt ? sampled.samples : legacySamples : legacySamples
  const chart = useMemo(() => radio ? samples.map(sample => sample.status === 'success' ? evaluate(sample, radio) : null) : [], [samples, radio])
  const evaluated = useMemo(() => radio && selected?.status === 'success' ? evaluate(selected, radio) : null, [radio, selected])
  if (!radio) return null
  const best = mode === 'best'
  if (geometryAt?.status !== 'success' || selected?.status !== 'success' || !evaluated) return {
    status: 'invalid' as const,
    message: (best ? 'Path comparison unavailable. ' : '') +
      (geometryAt?.status === 'invalid' ? geometryAt.errors[0] : selected?.status === 'invalid' ? selected.errors[0] : 'Enter a valid in-game date and UT.'),
  }
  const { route, direct, links } = evaluated
  const choice = best ? chooseBestPath(direct, route) : route.inRange ? 'relay' : 'none'
  const performance = !best || choice === 'relay' ? route : direct
  const bodyName = (id: string) => bodies.find(body => body.id === id)?.name ?? id
  const blockerNames = (ids: readonly string[]) => ids.map(bodyName).join(', ')
  const localUnknown = selected.links.some(link => link.localVisibilityUnknown)
  const selectedUnknown = choice === 'relay' ? localUnknown : choice === 'direct' && selected.direct.localVisibilityUnknown
  const firstBlocked = selected.links.findIndex(link => link.blockers.length)
  const firstInvalid = links.findIndex(link => !link.inRange)
  const forcedStatus = firstBlocked >= 0 ? `Blocked · ${radio.hops[firstBlocked]!.name}`
    : firstInvalid >= 0 ? `Out of range · ${radio.hops[firstInvalid]!.name}` : localUnknown ? 'Route within modelled range · local visibility unknown' : 'Route available at selected positions'
  const statusText = !best ? forcedStatus : choice === 'none' ? 'Neither alternative is usable in the model at selected positions'
    : selectedUnknown ? `${choice === 'direct' ? 'Direct connection' : 'Relay chain'} selected by modelled signal · local visibility unknown`
      : choice === 'direct' ? 'Direct connection selected'
        : direct.inRange ? 'Relay chain selected · stronger signal'
          : selected.direct.blockers.length ? `Relay chain selected · direct blocked by ${blockerNames(selected.direct.blockers)}`
            : 'Relay chain selected · direct out of range'
  const tracks = () => geometryAt.tracksAt(selected.positions)
  return { status: 'success' as const, selected, statusText, selectedUnknown, tracks, choice, performance, route, direct, links,
    interval: geometryAt.interval, centerId: geometryAt.centerId, chart, samples, intervals, parameter, isDate, mode, radio, blockerNames }
}

export type SignalPathInspection = NonNullable<ReturnType<typeof useSignalPathInspection>>
export type ValidSignalPathInspection = Extract<SignalPathInspection, { status: 'success' }>
