import { useMemo } from 'react'
import { Alert, Box, Slider, Stack, Typography } from '@mui/material'
import type { OrbitalSignalInput } from '../types/orbital'
import { prepareOrbitalPath, type DatedPathSample } from '../utils/orbitalSignals'
import { combineSignalPath, evaluatePathHop, type PathRadio } from '../utils/signalPath'
import type { CalendarKind } from '../utils/gameTime'
import { pathPercent, pathRate } from '../utils/formatPathMetrics'
import { signalPanel } from './signalPanel'

function evaluate(sample: Extract<DatedPathSample, { status: 'success' }>, radio: PathRadio) {
  const links = sample.links.map((link, i) => evaluatePathHop(radio.hops[i]!, link.distanceM, radio.kerbalism, link.blockers.length > 0))
  const route = combineSignalPath(links)
  const direct = evaluatePathHop(radio.direct, sample.direct.distanceM, radio.kerbalism, sample.direct.blockers.length > 0)
  return { links, route, direct }
}

export default function SignalPathSimulation({ input, pathIds, radio, dateWindowUT, formatTime, onPosition, calendar }: {
  input: OrbitalSignalInput; pathIds: readonly string[]; radio: PathRadio; dateWindowUT: number
  formatTime: (value: number) => string; onPosition: (value: number) => void; calendar: CalendarKind
}) {
  const { positionMode, utS, phaseDeg, ...settings } = input
  const { bodies, geometry, referenceTrueAnomalyDeg, occlusionFactor } = settings
  const isDate = positionMode === 'date'
  const anchorUT = isDate ? dateWindowUT : utS
  const geometryAt = useMemo(() => prepareOrbitalPath({
    bodies, geometry, referenceTrueAnomalyDeg, occlusionFactor, utS: anchorUT,
    positionMode, bodyAId: pathIds[0]!, bodyBId: pathIds.at(-1)!, phaseDeg: 0, powerA: 1, powerB: 1, rangeMultiplier: 1,
  }, pathIds), [bodies, geometry, referenceTrueAnomalyDeg, occlusionFactor, anchorUT, positionMode, pathIds])
  const parameter = isDate ? utS ?? 0 : phaseDeg
  const selected = geometryAt.status === 'success' && Number.isFinite(parameter) ? geometryAt.sample(parameter) : null
  const samples = useMemo(() => {
    if (geometryAt.status !== 'success') return []
    const { start, end } = geometryAt.interval
    return Array.from({ length: 241 }, (_, index) => geometryAt.sample(start + index / 240 * (end - start)))
  }, [geometryAt])
  const chart = useMemo(() => samples.map(sample => sample.status === 'success' ? evaluate(sample, radio) : null), [samples, radio])
  if (geometryAt.status !== 'success' || selected?.status !== 'success') return <Alert severity="info" sx={{ fontSize: 12 }}>
    {geometryAt.status === 'invalid' ? geometryAt.errors[0] : selected?.status === 'invalid' ? selected.errors[0] : 'Enter a valid in-game date and UT.'}
  </Alert>
  const { route, direct, links } = evaluate(selected, radio)
  const bounds = geometryAt.interval
  const start = bounds.start, end = bounds.end
  const x = (index: number) => 45 + index / 240 * 521
  const y = (value: number) => 124 - value * 112
  const path = (key: 'route' | 'direct') => chart.map((sample, index) => sample
    ? `${index === 0 || chart[index - 1] === null ? 'M' : 'L'} ${x(index)} ${y(sample[key].signal)}` : '').join(' ')
  const blockerNames = (ids: readonly string[]) => ids.map(id => bodies.find(body => body.id === id)?.name ?? id).join(', ')
  const firstBlocked = selected.links.findIndex(link => link.blockers.length)
  const firstInvalid = links.findIndex(link => !link.inRange)
  const status = firstBlocked >= 0 ? `Blocked · ${radio.hops[firstBlocked]!.name}`
    : firstInvalid >= 0 ? `Out of range · ${radio.hops[firstInvalid]!.name}` : 'Route available at selected positions'
  const timelineLabel = isDate ? 'Simulated game time' : 'Simulated relative phase'

  return <Stack spacing={.75} sx={{ minWidth: 0 }} data-testid="signal-path-simulation">
    <Typography role="status" sx={{ fontSize: 13, color: route.inRange ? '#a0dfd1' : 'warning.light' }}>{status}</Typography>
    <Box sx={{ ...signalPanel, p: 1, fontSize: 12, overflowWrap: 'anywhere' }}>
      <Typography sx={{ fontSize: 14, fontWeight: 600 }} data-testid="signal-simulated-route">Route signal {pathPercent(route.signal)} · Direct {pathPercent(direct.signal)}</Typography>
      {radio.kerbalism && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
        Weakest-hop efficiency {route.efficiency === null ? 'Unknown' : pathPercent(route.efficiency)} · Science {pathRate(route.science)} · Direct {pathRate(direct.science)}
      </Typography>}
      {route.inRange && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Lowest signal · {radio.hops[route.lowestHop]!.name}{route.scienceHop !== null && ` · Rate bottleneck · ${radio.hops[route.scienceHop]!.name}`}</Typography>}
      {selected.direct.blockers.length > 0 && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Direct blocked by {blockerNames(selected.direct.blockers)}</Typography>}
    </Box>
    <Stack spacing={.5} aria-label="Hops at simulated positions">
      {selected.links.map((segment, index) => {
        const hop = links[index]!
        return <Box key={index} sx={{ display: 'flex', gap: .5, flexWrap: 'wrap', justifyContent: 'space-between', fontSize: 12 }}>
          <span>{radio.hops[index]!.name} · {(segment.distanceM / 1e9).toPrecision(4)} Gm</span>
          <Box component="span" sx={{ color: hop.inRange ? 'text.secondary' : 'warning.light' }}>
            {segment.blockers.length ? `Blocked by ${blockerNames(segment.blockers)}` : hop.inRange ? pathPercent(hop.signal) : 'Out of range'}
            {radio.kerbalism && ` · ${pathRate(hop.science)}`}
          </Box>
        </Box>
      })}
    </Stack>
    <Box sx={{ ...signalPanel, p: 1 }}>
      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{isDate ? 'Route signal over time' : 'Route signal across selected positions'}</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{isDate
        ? `${((end - start) / (calendar === 'kerbin' ? 21600 : 86400)).toPrecision(4)} ${calendar === 'kerbin' ? 'Kerbin' : 'Earth'} days · ${bounds.label}`
        : 'Sender fixed at its reference angle. Other relay positions use the same reference UT.'}</Typography>
      <Box component="svg" viewBox="0 0 580 155" role="img" aria-label={isDate ? 'Dated route and direct signal chart' : 'Relative-phase route and direct signal chart'}
        data-testid="signal-path-simulation-chart" sx={{ display: 'block', width: '100%', fontSize: { xs: 18, sm: 13 } }}>
        {[0, .5, 1].map(fraction => <g key={fraction}>
          <line x1={45} x2={566} y1={y(fraction)} y2={y(fraction)} stroke="#304259" />
          <text x={38} y={y(fraction) + 4} textAnchor="end" fill="#a8bad0">{pathPercent(fraction)}</text>
        </g>)}
        <path d={path('route')} fill="none" stroke="#92d5c6" strokeWidth={2} />
        <path d={path('direct')} fill="none" stroke="#82b9ea" strokeWidth={1.5} strokeDasharray="5 4" />
        {parameter >= start && parameter <= end && <circle cx={x((parameter - start) / (end - start) * 240)} cy={y(route.signal)} r={4} fill="#92d5c6" />}
        <text x={45} y={146} fill="#a8bad0">{isDate ? formatTime(start) : '0°'}</text>
        <text x={566} y={146} fill="#a8bad0" textAnchor="end">{isDate ? formatTime(end) : '360°'}</text>
      </Box>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Route · dashed direct link · includes modeled blockage</Typography>
      <Slider aria-label={timelineLabel} min={start} max={end} value={Math.min(end, Math.max(start, parameter))}
        step={1} onChange={(_, value) => { if (typeof value === 'number') onPosition(value) }}
        getAriaValueText={value => isDate ? formatTime(value) : `${value}°`} sx={{ width: 'calc(100% - 16px)', mx: '8px' }} />
    </Box>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>The exact selected position is checked separately from the sampled chart. Brief blockage can fall between chart samples. Local horizons and bodies with missing data are outside the check.</Typography>
  </Stack>
}
