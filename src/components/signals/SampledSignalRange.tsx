import { Box, Stack, Typography } from '@mui/material'
import { signalResultSurface, signalType } from '../signalsStyles'
import { pathPercent } from '../../utils/formatPathMetrics'
import { alignmentBinDegrees, type AlignmentBin } from '../../utils/signalAlignmentBins'
import { useSignalPlotWidth } from './useSignalPlotWidth'

export default function SampledSignalRange({ bins, inspect }: { bins: readonly AlignmentBin[]; inspect: (ut: number) => void }) {
  const { ref, width } = useSignalPlotWidth(true)
  const chartWidth = Math.max(256, Math.round(width || 600))
  const height = chartWidth < 430 ? 180 : 222
  const compact = chartWidth < 440
  const x = (degrees: number) => 44 + (chartWidth - 57) * degrees / 360
  const y = (signal: number) => height - (compact ? 45 : 31) - signal * (height - (compact ? 60 : 46))
  return <Stack sx={signalResultSurface} spacing={.5}>
    <Typography sx={signalType.heading}>Sampled over selected time window</Typography>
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
          return <g key={bin.index} role="button" tabIndex={0} data-ut={bin.ut}
            aria-label={`${angle}–${angle + alignmentBinDegrees}° · ${pathPercent(bin.low)}–${pathPercent(bin.high)}`}
            style={{ cursor: 'pointer' }} onClick={() => inspect(bin.ut)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inspect(bin.ut) }
            }}>
            <rect x={left} y={y(1)} width={width} height={y(0) - y(1)} fill="transparent" />
            <rect x={left} y={y(bin.high)} width={width} height={Math.max(1.5, y(bin.low) - y(bin.high))} fill="#92d5c6" fillOpacity={.65} />
          </g>
        })}
        {[0, 180, 360].map((angle, index) => <text key={angle} x={x(angle)} y={height - (compact ? 22 : 9)} fill="#a8bad0"
          textAnchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'}>
          {`${angle}°`}{compact ? <tspan x={x(angle)} dy={14}>{angle === 180 ? 'Opposite sides' : 'Same side'}</tspan>
            : angle === 180 ? ' · Opposite sides' : ' · Same side'}
        </text>)}
      </Box>
    </Box>
    <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Observed minima and maxima. Empty bins have no verified samples. Select a bin to inspect a sampled date.</Typography>
  </Stack>
}
