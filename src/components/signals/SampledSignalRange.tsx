import { Box, Stack, Typography } from '@mui/material'
import { signalResultSurface, signalType } from '../signalsStyles'
import { pathPercent } from '../../utils/formatPathMetrics'
import { alignmentBinDegrees, type AlignmentBin } from '../../utils/signalAlignmentBins'
import { useSignalPlotWidth } from './useSignalPlotWidth'

export default function SampledSignalRange({ bins, selected, inspect }: { bins: readonly AlignmentBin[]; selected?: number; inspect: (ut: number) => void }) {
  const { ref, width } = useSignalPlotWidth(true)
  const chartWidth = Math.max(256, Math.round(width || 600))
  const height = chartWidth < 430 ? 180 : 222
  const compact = chartWidth < 440
  const x = (degrees: number) => 44 + (chartWidth - 57) * degrees / 360
  const y = (signal: number) => height - (compact ? 45 : 31) - signal * (height - (compact ? 60 : 46))
  const current = bins.find(bin => bin.index === selected)
  return <Stack sx={signalResultSurface} spacing={.5}>
    <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: .5 }}>
      <Typography sx={signalType.heading}>Signal by orbital alignment</Typography>
      <Typography component="output" data-testid="selected-alignment-range" sx={{ ...signalType.body, fontVariantNumeric: 'tabular-nums', color: 'primary.light' }}>
        {current ? `${current.index * alignmentBinDegrees}–${(current.index + 1) * alignmentBinDegrees}° · ${pathPercent(current.low)}–${pathPercent(current.high)}`
          : 'Select an alignment'}
      </Typography>
    </Stack>
    <Box ref={ref}>
      <Box component="svg" width="100%" viewBox={`0 0 ${chartWidth} ${height}`} role="group"
        aria-label="Sampled signal range by orbital alignment" data-testid="sampled-alignment-envelope" sx={{ display: 'block', fontSize: 12 }}>
        {[0, .5, 1].map(value => <g key={value}>
          <line x1={x(0)} x2={x(360)} y1={y(value)} y2={y(value)} stroke="#304259" />
          <text x={37} y={y(value) + 4} textAnchor="end" fill="#a8bad0">{pathPercent(value)}</text>
        </g>)}
        {bins.map(bin => {
          const angle = bin.index * alignmentBinDegrees
          const left = x(angle), width = x(angle + alignmentBinDegrees) - left
          const active = bin.index === selected
          return <g key={bin.index} role="button" tabIndex={0} data-ut={bin.ut} aria-pressed={active}
            aria-label={`${angle}–${angle + alignmentBinDegrees}° · ${pathPercent(bin.low)}–${pathPercent(bin.high)}`}
            style={{ cursor: 'pointer' }} onClick={() => inspect(bin.ut)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inspect(bin.ut) }
            }}>
            <rect x={left} y={y(1)} width={width} height={y(0) - y(1)} fill={active ? '#24384c' : 'transparent'} />
            <rect x={left} y={y(bin.high)} width={width} height={Math.max(1, y(bin.low) - y(bin.high))} fill="#74c6ba" fillOpacity={.35} />
            <line x1={left} x2={left + width} y1={y(bin.low)} y2={y(bin.low)} stroke="#7eaabd" strokeWidth={1.5} strokeDasharray="3 2" />
            <line x1={left} x2={left + width} y1={y(bin.high)} y2={y(bin.high)} stroke={active ? '#cbf9f2' : '#92d5c6'} strokeWidth={1.5} />
          </g>
        })}
        {[0, 180, 360].map((angle, index) => <text key={angle} x={x(angle)} y={height - (compact ? 22 : 9)} fill="#a8bad0"
          textAnchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'}>
          {`${angle}°`}{compact ? <tspan x={x(angle)} dy={14}>{angle === 180 ? 'Opposite sides' : 'Same side'}</tspan>
            : angle === 180 ? ' · Opposite sides' : ' · Same side'}
        </text>)}
      </Box>
    </Box>
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.25, ...signalType.caption, color: 'text.secondary' }}>
      <span><Box component="span" sx={{ color: '#92d5c6' }}>━</Box> Highest</span>
      <span><Box component="span" sx={{ color: '#7eaabd' }}>┄</Box> Lowest</span>
    </Stack>
    <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Observed during the selected time window. Select a range to inspect one of its dates.</Typography>
  </Stack>
}
