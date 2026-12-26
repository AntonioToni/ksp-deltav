import { useMemo, useState } from 'react'
import { Box, Stack, ToggleButton, Typography } from '@mui/material'
import { useSignalPlotWidth } from './useSignalPlotWidth'
import { signalResultSurface, signalToggle, signalType } from '../signalsStyles'
import { pathPercent } from '../../utils/formatPathMetrics'
import type { OrbitalSweepInterval } from '../../types/orbital'

export interface DatedSignalPoint {
  ut: number
  signal: number | null
  efficiency: number | null
  direct: number | null
  hop?: number | null
  event?: 'direct-blockage' | 'outage'
}

const activeColor = '#92d5c6'
const efficiencyColor = '#76b4fb'
const comparisonColor = '#9bacc3'
const hopColor = '#e9c381'

export default function DatedSignalChart({ samples, exact, interval, formatTime, onPosition, kerbalism,
  comparison, focusedName, limited, visibilityLimited }: {
  samples: readonly DatedSignalPoint[]; exact: DatedSignalPoint; interval: OrbitalSweepInterval
  formatTime: (ut: number) => string; onPosition: (ut: number) => void; kerbalism: boolean
  comparison: boolean; focusedName?: string; limited?: boolean; visibilityLimited?: boolean
}) {
  const { ref, width } = useSignalPlotWidth(true)
  const [showDirect, setShowDirect] = useState(false)
  const chartWidth = Math.max(256, Math.round(width || 600))
  const height = chartWidth < 430 ? 180 : 222
  const { start, end } = interval
  const x = (fraction: number) => 44 + fraction * (chartWidth - 57)
  const y = (value: number) => height - 31 - value * (height - 46)
  const traces = useMemo(() => {
    function trace(metric: 'signal' | 'efficiency' | 'direct' | 'hop') {
      let move = true
      return samples.map(sample => {
        const value = sample[metric]
        if (value == null || !Number.isFinite(value)) { move = true; return '' }
        const px = 44 + (sample.ut - start) / (end - start) * (chartWidth - 57)
        const py = height - 31 - value * (height - 46)
        const point = `${move ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`
        move = false
        return point
      }).join(' ')
    }
    return { signal: trace('signal'), efficiency: trace('efficiency'), direct: trace('direct'), hop: trace('hop') }
  }, [samples, start, end, chartWidth, height])
  const ticks = chartWidth >= 740 ? [0, .25, .5, .75, 1] : chartWidth >= 490 ? [0, .5, 1] : [0, 1]
  const at = (ut: number) => x((ut - start) / (end - start))
  const inspect = (ut: number) => onPosition(Math.min(end, Math.max(start, ut)))
  function marker(value: number | null | undefined, color: string) {
    return value == null ? null : <circle cx={at(exact.ut)} cy={y(value)} r={4} fill={color} stroke="#101c2c" />
  }
  function swatch(label: string, color: string, dashed = false) {
    return <Stack direction="row" sx={{ alignItems: 'center', gap: .6 }}>
      <Box aria-hidden sx={{ width: 18, borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${color}` }} />{label}
    </Stack>
  }
  return <Stack sx={signalResultSurface} spacing={.5} data-testid="dated-signal-chart">
    <Box ref={ref}>
      <Box component="svg" viewBox={`0 0 ${chartWidth} ${height}`} role="img" aria-label="Modeled signal over time"
        aria-description="Use the left and right arrow keys to inspect time. Gaps indicate unavailable results." tabIndex={0}
        data-testid={comparison ? 'signal-path-simulation-chart' : 'signals-strength-chart'}
        sx={{ display: 'block', width: '100%', fontSize: 12, touchAction: 'pan-y' }}
        onClick={event => {
          const transform = event.currentTarget.getScreenCTM()
          if (!transform) return
          const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
          inspect(start + (point.x - x(0)) / (x(1) - x(0)) * (end - start))
        }}
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          inspect((Number.isFinite(exact.ut) ? exact.ut : start) + (event.key === 'ArrowLeft' ? -1 : 1) * (end - start) / 240)
        }}>
        {[0, .5, 1].map(value => <g key={value}>
          <line x1={x(0)} x2={x(1)} y1={y(value)} y2={y(value)} stroke="#304259" />
          <text x={37} y={y(value) + 4} textAnchor="end" fill="#a8bad0">{pathPercent(value)}</text>
        </g>)}
        <path d={traces.signal} fill="none" stroke={activeColor} strokeWidth={2} data-signal-curve="with-occlusion" />
        {kerbalism && <path d={traces.efficiency} fill="none" stroke={efficiencyColor} strokeWidth={1.7} data-testid="signal-path-efficiency-trace" />}
        {comparison && showDirect && <path d={traces.direct} fill="none" stroke={comparisonColor} strokeWidth={1.5} strokeDasharray="5 4" data-testid="signal-direct-comparison-trace" />}
        {focusedName && <path d={traces.hop} fill="none" stroke={hopColor} strokeWidth={1.5} data-testid="signal-focused-hop-trace" />}
        {samples.map((sample, index) => sample.event && sample.event !== samples[index - 1]?.event &&
          <circle key={sample.ut} cx={at(sample.ut)} cy={y(0)} r={3} fill={sample.event === 'outage' ? '#ee939f' : hopColor} data-event={sample.event} />)}
        {exact.ut >= start && exact.ut <= end && <>
          <line x1={at(exact.ut)} x2={at(exact.ut)} y1={y(0)} y2={y(1)} stroke="#a8bad0" opacity={.75} data-testid="signal-exact-time" data-ut={exact.ut} />
          {marker(exact.signal, activeColor)}
          {kerbalism && marker(exact.efficiency, efficiencyColor)}
          {comparison && showDirect && marker(exact.direct, comparisonColor)}
          {focusedName && marker(exact.hop, hopColor)}
        </>}
        {ticks.map(tick => <text key={tick} x={x(tick)} y={height - 9} fill="#a8bad0"
          textAnchor={tick === 0 ? 'start' : tick === 1 ? 'end' : 'middle'}>{formatTime(start + tick * (end - start))}</text>)}
      </Box>
    </Box>
    <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1.25, ...signalType.caption, color: 'text.secondary' }}>
      {swatch('Active signal', activeColor)}
      {kerbalism && swatch('Efficiency', efficiencyColor)}
      {comparison && showDirect && swatch('Direct signal', comparisonColor, true)}
      {focusedName && swatch(focusedName, hopColor)}
      {samples.some(sample => sample.event === 'direct-blockage') && <span style={{ color: hopColor }}>● Direct blocked</span>}
      {samples.some(sample => sample.event === 'outage') && <span style={{ color: '#ee939f' }}>● Connection interrupted</span>}
      {comparison && <ToggleButton value="direct" size="small" selected={showDirect} onChange={() => setShowDirect(!showDirect)}
        sx={{ ...signalToggle, ml: 'auto', minHeight: 36 }}>Direct comparison</ToggleButton>}
    </Stack>
    {!samples.length ? <Typography sx={signalType.caption}>Sampling the selected window…</Typography>
      : <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>
        {limited && 'Refinement reached its limit. '}Samples may miss brief interruptions. The inspected time is evaluated separately.
        {visibilityLimited && ' Where local visibility is unknown, the plotted signal is potential.'}
      </Typography>}
  </Stack>
}
