import type { ReactNode } from 'react'
import { Box, Button, Slider, Stack, Typography, useMediaQuery } from '@mui/material'
import { signalAction, signalResultSurface, signalType } from './signalsStyles'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS, type CalendarKind } from '../utils/gameTime'
import { pathPercent, pathRate } from '../utils/formatPathMetrics'
import { formatScienceRateBitsPerSecond } from '../utils/formatScienceRate'
import { phone } from '../responsive'
import type { ValidSignalPathInspection } from './signals/useSignalPathInspection'
import { useSignalPlotWidth } from './signals/useSignalPlotWidth'

interface Props {
  inspection: ValidSignalPathInspection
  formatTime: (value: number) => string
  onPosition: (value: number) => void
  calendar: CalendarKind
  sweepBodyId?: string
  workspace?: boolean
  scope?: number
  directSelected?: boolean
}

export function SignalPathCurrent({ inspection, scope, onHop, relatedHops, formatDistance, afterCurrent, configuredRelays }: {
  inspection: ValidSignalPathInspection; scope?: number; onHop?: (scope: number) => void; relatedHops?: readonly number[]
  formatDistance?: (metres: number) => string
  afterCurrent?: ReactNode
  configuredRelays?: number
}) {
  const { radio, network, activeEdges, selected, statusText, selectedUnknown, mode, choice, performance, route, direct, links, blockerNames } = inspection
  const best = mode !== 'forced'
  const selectedTitle = best ? 'Selected signal' : 'Route signal'
  const currentLabel = choice === 'relay' || !best ? 'Weakest-hop efficiency' : 'Transmission efficiency'
  const nameFor = (index: number) => (network?.edges[index]?.hop ?? radio.hops[index])?.name
  const shown = network ? choice === 'relay' ? activeEdges : [] : links.map((_, index) => index)
  const lowest = nameFor(network ? activeEdges[route.lowestHop]! : route.lowestHop)
  const bottleneck = route.scienceHop === null ? undefined : nameFor(network ? activeEdges[route.scienceHop]! : route.scienceHop)
  return <Stack spacing={.75} sx={{ minWidth: 0 }} data-testid={onHop ? "signal-path-simulation" : undefined} data-path-mode={onHop ? mode : undefined} data-selected-path={onHop ? choice : undefined}>
    {!(onHop && network && performance.inRange && !selectedUnknown && (choice === 'direct' || direct.inRange)) &&
      <Typography role="status" sx={{ fontSize: 13, color: performance.inRange && !selectedUnknown ? 'success.main' : 'warning.light' }}>{statusText}</Typography>}
    <Box sx={{ ...signalResultSurface, ...signalType.caption }}>
      {onHop ? <Stack spacing={.5}>
        <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: .75 }}>
          <Box>
            <Typography sx={signalType.caption}>Signal strength</Typography>
            <Typography component="output" data-testid="signal-simulated-route" sx={{ ...signalType.result,
              color: performance.signal > 0 && !selectedUnknown ? 'primary.light' : 'text.primary' }}>{inspection.unresolved ? 'Unknown' : pathPercent(performance.signal)}</Typography>
          </Box>
          {choice === 'direct' && formatDistance && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>
            Distance · {formatDistance(selected.direct.distanceM)}
          </Typography>}
        </Stack>
        {radio.kerbalism && <Stack spacing={.25}>
          <Typography sx={signalType.body}>{currentLabel} · {inspection.unresolved || performance.efficiency === null ? 'Unknown' : pathPercent(performance.efficiency)}</Typography>
        </Stack>}
      </Stack> : <>
        <Typography sx={{ ...signalType.body, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} data-testid="signal-simulated-route">
          {selectedTitle} {pathPercent(performance.signal)} · Direct {pathPercent(direct.signal)}
        </Typography>
        {radio.kerbalism && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {currentLabel} {performance.efficiency === null ? 'Unknown' : pathPercent(performance.efficiency)} · Science {pathRate(performance.science)} · Direct {pathRate(direct.science)}
        </Typography>}
      </>}
      {choice === 'relay' && !network && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Lowest signal · {lowest}{bottleneck && ` · Rate bottleneck · ${bottleneck}`}</Typography>}
      {!onHop && selected.direct.localVisibilityUnknown && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Direct local visibility unknown</Typography>}
      {!onHop && selected.direct.blockers.length > 0 && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Direct blocked by {blockerNames(selected.direct.blockers)}</Typography>}
    </Box>
    {onHop && radio.kerbalism && <Box sx={signalResultSurface}>
      <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>
        {choice === 'relay' || !best ? network ? 'Science rate' : 'Modeled relay-chain science rate' : 'Science rate · ' + radio.direct.name}
      </Typography>
      <Typography component="output" data-testid="signal-path-science-rate" sx={{ ...signalType.result, color: 'primary.light', whiteSpace: 'nowrap' }}>
        {inspection.unresolved || performance.science === null ? 'Unknown' : formatScienceRateBitsPerSecond(performance.science, 2)}
      </Typography>
    </Box>}
    {afterCurrent}
    {shown.length > 0 && <Stack spacing={.5} aria-label="Hops at simulated positions">
      {onHop && <Typography component="h4" sx={signalType.heading}>{choice === 'relay' ? network ? `Active hops · ${activeEdges.length - 1}/${configuredRelays} relays` : 'Link details' : 'Configured relay hops'}</Typography>}
      {shown.map(index => {
        const segment = selected.links[index]!
        const hop = links[index]!
        const name = nameFor(index)
        const maximumRange = (network?.edges[index]?.hop ?? radio.hops[index]!).maximumRangeM
        const distance = formatDistance ? formatDistance(segment.distanceM) : (segment.distanceM / 1e9).toPrecision(4) + ' Gm'
        const status = segment.unavailable ? 'Geometry unavailable' : segment.blockers.length
          ? `Blocked by ${blockerNames(segment.blockers)}${segment.distanceM > maximumRange ? ' · also out of range' : ''}`
          : hop.inRange ? `${pathPercent(hop.signal)}${segment.localVisibilityUnknown ? ' · local visibility unknown' : ''}` : 'Out of range'
        const highlighted = scope === index || (scope === -1 && relatedHops?.includes(index))
        return <Box key={index} data-testid={`signal-simulated-hop-${index}`} data-distance-m={segment.distanceM}
          sx={{ ...(onHop ? { display: 'block' } : { display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }), gap: .5, fontSize: 12 }}>
          {onHop ? <Button fullWidth onClick={() => onHop(index)} aria-pressed={!!highlighted}
            aria-label={`Select hop ${name}`} sx={{ ...signalAction, justifyContent: 'space-between', gap: 1, textAlign: 'left', px: .75,
              bgcolor: highlighted ? 'action.selected' : 'transparent' }}>
            <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>
              <Box component="strong" sx={{ display: 'block', fontWeight: 600, color: 'text.primary' }}>{name}</Box>{segment.unavailable ? '—' : distance}
              {network && (name === lowest || name === bottleneck) && <Box component="span" sx={{ display: 'block', color: 'text.secondary' }}>
                {name === lowest ? 'Weakest signal' : ''}{name === lowest && name === bottleneck ? ' · ' : ''}{name === bottleneck ? 'Rate bottleneck' : ''}
              </Box>}
            </Box>
            <Box component="span" sx={{ textAlign: 'right', color: hop.inRange ? 'text.primary' : 'warning.light' }}>
              {status}{radio.kerbalism && <Box component="span" sx={{ display: 'block', color: 'text.secondary' }}>{pathRate(hop.science)}</Box>}
            </Box>
          </Button> : <>
            <span>{name} · {distance}</span>
            <Box component="span" sx={{ color: hop.inRange ? 'text.secondary' : 'warning.light' }}>
              {status}{radio.kerbalism && ` · ${pathRate(hop.science)}`}
            </Box>
          </>}
        </Box>
      })}
    </Stack>}
  </Stack>
}

export function SignalPathChart({ inspection, formatTime, onPosition, calendar, sweepBodyId, workspace = false, scope = -1, directSelected = false }: Props) {
  const { radio, network, interval, mode, chart, intervals, isDate, parameter, performance, links, samplingUnresolved } = inspection
  const narrow = useMediaQuery(phone)
  const { ref, width } = useSignalPlotWidth(workspace)
  const best = mode !== 'forced'
  const chartLabel = best ? 'Best available signal' : 'Route signal'
  const { start, end } = interval
  const chartWidth = workspace && width ? Math.max(260, Math.round(width)) : narrow ? 336 : 580
  const chartHeight = workspace ? chartWidth < 400 ? 176 : 222 : 155
  const x = (fraction: number) => 45 + fraction * (chartWidth - 59)
  const atTime = (time: number) => x((time - start) / (end - start))
  const y = (value: number) => chartHeight - 31 - value * (chartHeight - 43)
  const path = (kind: 'direct' | 'route' | 'hop' | 'efficiency') => {
    let move = true
    return chart.map(({ parameter, result }) => {
      const value = kind === 'efficiency' ? result?.unresolved ? null : result?.performance.efficiency
        : kind === 'hop' ? result?.unavailableEdges.includes(scope) ? null : result?.links[scope]?.signal : kind === 'direct' ? result?.direct.signal
          : result?.unresolved ? null : result?.performance.signal
      if (value === null || value === undefined) { move = true; return '' }
      const command = move ? 'M' : 'L'
      move = false
      return `${command} ${atTime(parameter).toFixed(2)} ${y(value).toFixed(2)}`
    }).join(' ')
  }
  const timeTicks = isDate && chartWidth >= 500 ? chartWidth >= 720 ? [.25, .5, .75] : [.5] : []
  const focusedName = (network?.edges[scope]?.hop ?? radio.hops[scope])?.name
  const inWindow = parameter >= start && parameter <= end
  const scoped = scope >= 0 && scope < links.length && (!network || scope !== 0)
  function selectTime(value: number) {
    onPosition(Math.min(end, Math.max(start, isDate ? Math.round(value) : value)))
  }

  return <Stack spacing={.5} sx={{ minWidth: 0 }}>
    <Box sx={signalResultSurface}>
      {!workspace && <Typography sx={signalType.heading}>{chartLabel} {isDate ? 'over time' : 'over orbit'}</Typography>}
      {(!workspace && (isDate || sweepBodyId) || workspace && !isDate && sweepBodyId) && <Typography sx={{ ...signalType.body, color: 'text.secondary' }}>{isDate
        ? `${((end - start) / (calendar === 'kerbin' ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS)).toPrecision(4)} ${calendar === 'kerbin' ? 'Kerbin' : 'Earth'} days · ${interval.label}`
        : interval.label}</Typography>}
      <Box ref={ref}>
        <Box component="svg" viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img"
          aria-label={`${isDate ? 'Dated' : 'Relative-phase'} ${best ? 'best available' : 'route'} and direct signal chart`}
          aria-description="The curves show modeled results at evaluated positions. The dashed blue curve shows the direct connection."
          tabIndex={workspace ? 0 : undefined}
          data-testid="signal-path-simulation-chart" sx={{ display: 'block', width: '100%', fontSize: workspace ? 12 : 14, touchAction: 'pan-y' }}
          onClick={workspace ? event => {
            const transform = event.currentTarget.getScreenCTM()
            if (!transform) return
            const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
            selectTime(start + (point.x - x(0)) / (x(1) - x(0)) * (end - start))
          } : undefined}
          onKeyDown={workspace ? event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            selectTime(parameter + (event.key === 'ArrowLeft' ? -1 : 1) * (isDate ? Math.max(1, (end - start) / intervals) : 1))
          } : undefined}>
          {[0, .5, 1].map(fraction => <g key={fraction}>
            <line x1={45} x2={x(1)} y1={y(fraction)} y2={y(fraction)} stroke="#304259" />
            <text x={38} y={y(fraction) + 4} textAnchor="end" fill="#a8bad0">{pathPercent(fraction)}</text>
          </g>)}
          <path d={path('route')} fill="none" stroke="#92d5c6" strokeWidth={2} />
          {radio.kerbalism && <path d={path('efficiency')} data-testid="signal-path-efficiency-trace" fill="none" stroke="#c7a6eb" strokeWidth={1.5} strokeDasharray="3 3" />}
          <path d={path('direct')} fill="none" stroke={directSelected ? '#e9c381' : '#82b9ea'} strokeWidth={directSelected ? 2 : 1.5} strokeDasharray="5 4" />
          {scoped && <path d={path('hop')} fill="none" stroke="#e9c381" strokeWidth={2} data-testid="signal-focused-hop-trace" />}
          {inWindow && !inspection.unresolved && <circle cx={atTime(parameter)} cy={y(performance.signal)} r={4} fill="#92d5c6" />}
          {isDate && chart.map(({ parameter, result }, index) => {
            if (!result || !result.directBlocked && !result.outage) return null
            const prior = chart[index - 1]?.result
            if (prior?.directBlocked === result.directBlocked && prior.outage === result.outage) return null
            return <circle key={parameter} cx={atTime(parameter)} cy={y(0)} r={result.outage ? 3 : 2}
              fill={result.outage ? '#ee939f' : '#eac57c'} data-event={result.outage ? 'outage' : 'direct-blockage'} />
          })}
          {timeTicks.map(value => <text key={value} x={x(value)} y={chartHeight - 9} fill="#a8bad0" textAnchor="middle">
            {formatTime(start + value * (end - start))}</text>)}
          <text x={45} y={chartHeight - 9} fill="#a8bad0">{isDate ? formatTime(start) : '0°'}</text>
          <text x={x(1)} y={chartHeight - 9} fill="#a8bad0" textAnchor="end">{isDate ? formatTime(end) : '360°'}</text>
        </Box>
      </Box>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{best ? 'Active signal' : 'Route signal'} · dashed direct link
        {radio.kerbalism && ' · dotted efficiency'}
        {scoped && ` · Focused hop: ${focusedName}`}
        {isDate && chart.some(({ result }) => result?.directBlocked && !result.outage) && <Box component="span" sx={{ color: '#eac57c' }}> · Direct blocked</Box>}
        {isDate && chart.some(({ result }) => result?.outage) && <Box component="span" sx={{ color: '#ee939f' }}> · {best ? 'Outage' : 'Route interrupted'}</Box>}</Typography>
      {workspace && !chart.length && <Typography role="status" sx={{ ...signalType.caption, color: 'text.secondary' }}>Sampling the selected window…</Typography>}
      {isDate && !workspace && <Slider aria-label="Simulated game time" min={start} max={end} value={Math.min(end, Math.max(start, parameter))}
        step={1} onChange={(_, value) => { if (typeof value === 'number') onPosition(value) }}
        getAriaValueText={formatTime} sx={{ width: 'calc(100% - 16px)', mx: '8px' }} />}
    </Box>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{workspace
      ? samplingUnresolved ? 'Refinement was limited. Short interruptions may be missed. The inspected date is calculated separately.'
        : 'Samples may miss brief interruptions. The inspected date is calculated separately.'
      : 'The selected position is calculated separately. The chart may miss brief blockage. Distances use body centres; local visibility and bodies with missing data are not checked.'}</Typography>
  </Stack>
}

export default function SignalPathSimulation(props: Props) {
  return <Stack spacing={.75} sx={{ minWidth: 0 }} data-testid="signal-path-simulation"
    data-path-mode={props.inspection.mode} data-selected-path={props.inspection.choice}>
    <SignalPathCurrent inspection={props.inspection} />
    <SignalPathChart {...props} />
  </Stack>
}
