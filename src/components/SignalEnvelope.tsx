import { useId, useMemo, useState } from 'react'
import { Alert, Box, Slider, Stack, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from '@mui/material'
import { envelopeBlockage, envelopeRange, type OrbitalEnvelope } from '../utils/orbitalEnvelope'
import { envelopePerformance, type EnvelopeScienceSettings } from '../utils/signalEnvelopePerformance'
import SignalAlignmentMetrics, { AlignmentText } from './SignalAlignmentMetrics'
import { phone } from '../responsive'
import { signalPanel } from './signalPanel'
import { formatScienceRateBitsPerSecond } from '../utils/formatScienceRate'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const axisNumber = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 })
function rateAxis(bits: number) {
  if (bits >= 8e9) return { divisor: 8e9, unit: 'GB/s' }
  if (bits >= 8e6) return { divisor: 8e6, unit: 'MB/s' }
  if (bits >= 8e3) return { divisor: 8e3, unit: 'kB/s' }
  if (bits >= 8) return { divisor: 8, unit: 'B/s' }
  return { divisor: 1, unit: 'bit/s' }
}
const compactAxisNumber = (value: number) => value !== 0 && (value < .01 || value >= 1000) ? value.toExponential(1) : axisNumber.format(value)
function spanText(lower: string, upper: string) {
  if (lower === upper) return lower
  const unit = upper.slice(upper.lastIndexOf(' '))
  return `${unit.startsWith(' ') && lower.endsWith(unit) ? lower.slice(0, -unit.length) : lower} – ${upper}`
}
const signalStrengthText = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${percent.format(value * 100)}%`
function signalDistanceText(value: number) {
  const [scale, unit] = value >= 1e12 ? [1e12, 'Tm'] : value >= 1e9 ? [1e9, 'Gm']
    : value >= 1e6 ? [1e6, 'Mm'] : value >= 1000 ? [1000, 'km'] : [1, 'm']
  return `${number.format(value / scale)} ${unit}`
}


export function SignalSection({ number, children }: { number: number; children: React.ReactNode }) {
  return <Stack component="h4" direction="row" sx={{ m: 0, gap: .75, alignItems: 'center', fontSize: 14, fontWeight: 600 }}>
    <Box component="span" aria-hidden="true" sx={{ bgcolor: '#73c8fa22', color: 'primary.main', borderRadius: .75, minWidth: 23, py: .25, textAlign: 'center', fontSize: 12 }}>{number}</Box>
    {children}
  </Stack>
}

type Metric = 'signal' | 'efficiency' | 'science'
const metricLabel = { signal: 'Signal', efficiency: 'Efficiency', science: 'Science' }
const blockageMessages = {
  possible: 'Some sampled positions at this alignment are blocked.',
  'all-sampled': 'All checked positions at this alignment are blocked.',
  unknown: 'Shared parent radius is unknown. Blockage could not be checked.',
  undetected: 'No shared-parent blockage detected at this alignment.',
} as const
const statuses = {
  full: ['Full orbital range', 'All sampled and refined separations have positive signal before blockage.', 'success'],
  partial: ['Partial orbital range', 'Some modeled separations reach or exceed antenna range.', 'warning'],
  insufficient: ['Insufficient orbital range', 'No sampled or refined separation has positive signal.', 'error'],
} as const
const standardGrid = { left: 55, right: 636, top: 12, bottom: 164, width: 650 }
const shortGrid = { ...standardGrid, bottom: 109 }
const phoneGrid = { left: 48, right: 325, top: 12, bottom: 149, width: 336 }
const compactDesktopQuery = '(min-width: 850px) and (max-height: 1000px)'
const chartHeight = (grid: typeof standardGrid) => grid.bottom + 41
const x = (alignment: number, grid: typeof standardGrid) => grid.left + (grid.right - grid.left) * alignment / 360
const formatMetric = (metric: Metric, value: number) => metric === 'science' ? formatScienceRateBitsPerSecond(value) : signalStrengthText(value)

export function PendingSignalEnvelope({ kerbalism }: { kerbalism: boolean }) {
  // Reserve the chart aspect ratio and the space taken by its surrounding
  // results and controls so they don't move the centered dialog on arrival.
  return <Box sx={{ display: 'grid' }}>
    <Box sx={signalPanel} role="status">
      <SignalSection number={3}>Orbital signal envelope</SignalSection>
      <Typography sx={{ mt: 1, fontSize: 13, color: 'text.secondary' }}>Calculating orbital configurations…</Typography>
    </Box>
    <Box aria-hidden sx={{
      display: 'none', mx: '13px',
      '@media (min-width: 850px)': {
        display: 'block', aspectRatio: `${standardGrid.width} / ${chartHeight(standardGrid)}`,
        mb: kerbalism ? '478px' : '447px',
      },
      [`@media ${compactDesktopQuery}`]: {
        aspectRatio: `${shortGrid.width} / ${chartHeight(shortGrid)}`,
        mb: kerbalism ? '470px' : '439px',
      },
    }} />
  </Box>
}

interface Props {
  envelope: Extract<OrbitalEnvelope, { status: 'success' }>
  maximumRangeM: number
  exponent?: number
  science?: EnvelopeScienceSettings
  scienceUnavailable?: string
  occlusionFactor: number
  alignment: number
  alignmentLabel: string
  onAlignmentChange: (angle: number) => void
}

export default function SignalEnvelope({ envelope, maximumRangeM, exponent, science, scienceUnavailable, occlusionFactor, alignment, onAlignmentChange, alignmentLabel }: Props) {
  const [metric, setMetric] = useState<Metric>('signal')
  const gradient = useId()
  const compactDesktop = useMediaQuery(compactDesktopQuery)
  const narrow = useMediaQuery(phone)
  const grid = narrow ? phoneGrid : compactDesktop ? shortGrid : standardGrid
  const evaluated = useMemo(() => {
    const evaluate = (distanceM: number) => envelopePerformance(distanceM, maximumRangeM, exponent, science)
    return {
      best: evaluate(envelope.closest.distanceM),
      worst: evaluate(envelope.farthest.distanceM),
      samples: envelope.slices.map(slice => ({ min: evaluate(slice.farthest.distanceM), max: evaluate(slice.closest.distanceM) })),
    }
  }, [envelope, maximumRangeM, exponent, science])
  const activeMetric = (metric === 'efficiency' && exponent === undefined || metric === 'science' && evaluated.best.science === null) ? 'signal' : metric
  const status = envelopeRange(envelope.closest.distanceM, envelope.farthest.distanceM, maximumRangeM)
  const [title, description, severity] = statuses[status]
  const poorSignal = evaluated.worst.signal < .05
  const poorScience = evaluated.worst.science !== null && evaluated.worst.science < 8
  const plot = useMemo(() => {
    const chartMaximum = activeMetric === 'science' ? evaluated.best.science || 1 : 1
    const y = (value: number) => grid.bottom - (grid.bottom - grid.top) * Math.min(1, value / chartMaximum)
    const line = (side: 'min' | 'max', reverse = false) => (reverse ? evaluated.samples.toReversed() : evaluated.samples)
      .map((sample, index) => `${x(reverse ? 360 - index : index, grid)} ${y(sample[side][activeMetric] ?? 0)}`).join(' L ')
    return { maximum: chartMaximum, y, lower: line('min'), upper: line('max'), returnPath: line('min', true) }
  }, [evaluated, activeMetric, grid])
  const bands = useMemo(() => {
    const intervals: { start: number; end: number }[] = []
    for (const [angle, slice] of envelope.slices.entries()) {
      const blockage = envelopeBlockage(envelope, slice, occlusionFactor)
      if (blockage === 'unknown' || blockage === 'undetected') continue
      const previous = intervals.at(-1)
      if (previous && angle === previous.end + 1) previous.end = angle
      else intervals.push({ start: angle, end: angle })
    }
    return intervals
  }, [envelope, occlusionFactor])
  const sample = evaluated.samples[alignment]!
  const slice = envelope.slices[alignment]!
  const blockage = envelopeBlockage(envelope, slice, occlusionFactor)
  const axis = rateAxis(plot.maximum)
  const range = (key: Metric) => spanText(formatMetric(key, sample.min[key] ?? 0), formatMetric(key, sample.max[key] ?? 0))
  return <Stack spacing={compactDesktop ? 1 : 1.25} sx={{ minWidth: 0 }}>
    <Alert severity={severity} role="status" data-testid="signal-envelope-suitability" sx={{ py: 0, alignItems: 'center' }}>
      <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{title}</Typography>
      <Typography sx={{ fontSize: 12 }}>{description}</Typography>
    </Alert>
    {status !== 'insufficient' && (poorSignal || poorScience) && <Alert severity="warning" sx={{ py: 0, alignItems: 'center', fontSize: 12 }}>
      <strong>Poor worst-case performance.</strong> {poorSignal ? 'Signal below 5%.' : ''} {poorScience ? 'Science rate below 1 B/s.' : ''}
    </Alert>}
    <Stack direction="row" sx={{ gap: .5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <SignalSection number={2}>Expected link performance</SignalSection>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Before occlusion</Typography>
    </Stack>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
      {(['worst', 'best'] as const).map(key => {
        const data = evaluated[key]
        return <Box key={key} sx={{ ...signalPanel, borderTop: '2px solid', borderTopColor: key === 'best' ? 'success.main' : 'divider' }}>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{key === 'best' ? 'Best case · closest' : 'Worst case · farthest'}</Typography>
          <Typography component="output" data-testid={`envelope-${key}-signal`} sx={{ display: 'block', fontWeight: 700, color: key === 'best' ? 'success.main' : 'text.primary', fontSize: { xs: 24, sm: 29 }, lineHeight: 1.25 }}>{signalStrengthText(data.signal)}</Typography>
          {data.science !== null && <Typography component="output" data-testid={`envelope-${key}-science`} sx={{ display: 'block', fontSize: 14, color: 'primary.main', fontWeight: 600, overflowWrap: 'anywhere' }}>{formatScienceRateBitsPerSecond(data.science)}</Typography>}
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: .5 }}>
            {signalDistanceText(envelope[key === 'best' ? 'closest' : 'farthest'].distanceM)}
            {data.efficiency !== null && ` · ${signalStrengthText(data.efficiency)} efficiency`}
          </Typography>
        </Box>
      })}
    </Box>
    {scienceUnavailable && <Typography sx={{ fontSize: 12, color: 'warning.light' }}>Science rate unavailable. {scienceUnavailable}</Typography>}
    <Box sx={signalPanel} data-testid="alignment-graph-panel">
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: .75 }}>
        <SignalSection number={3}>Orbital signal envelope</SignalSection>
        {exponent !== undefined && <ToggleButtonGroup value={activeMetric} exclusive size="small" aria-label="Envelope metric" onChange={(_, value: Metric | null) => { if (value) setMetric(value) }}
          sx={{ ml: 'auto', flexShrink: 0, '& .MuiToggleButton-root': { minHeight: 32, px: 1, textTransform: 'none', fontSize: 12 } }}>
          <ToggleButton value="signal">Signal</ToggleButton>
          <ToggleButton value="efficiency">Efficiency</ToggleButton>
          <ToggleButton value="science" disabled={evaluated.best.science === null}>Science</ToggleButton>
        </ToggleButtonGroup>}
      </Stack>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: .5 }}>
        {envelope.geometry === 'circular' ? 'Circular reference orbits' : 'Estimated range across orbital configurations'} · before blockage
      </Typography>
      <Box component="svg" role="img" aria-label={`${metricLabel[activeMetric]} envelope before obstruction, from 0 to 360 degrees`} aria-describedby={`${gradient}-description`}
        viewBox={`0 0 ${grid.width} ${chartHeight(grid)}`} data-testid="orbital-envelope-chart" data-metric={activeMetric}
        onClick={event => {
          const bounds = event.currentTarget.getBoundingClientRect()
          const position = (event.clientX - bounds.left) * grid.width / bounds.width
          onAlignmentChange(Math.round(Math.max(0, Math.min(360, (position - grid.left) * 360 / (grid.right - grid.left)))))
        }}
        sx={{ width: '100%', display: 'block', mt: .75, cursor: 'crosshair', fontSize: narrow ? 13.5 : 13, touchAction: 'pan-y' }}>
        <desc id={`${gradient}-description`}>{`Distance-based potential. Orbital alignment is ${alignmentLabel}, wrapped to 0–360°. Use the alignment slider to choose an angle with the keyboard.`}</desc>
        <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="#92d5c6" stopOpacity=".32" /><stop offset="100%" stopColor="#92d5c6" stopOpacity=".1" /></linearGradient></defs>
        {[0, .25, .5, .75, 1].map(fraction => {
          const at = plot.y(fraction * plot.maximum)
          return <g key={fraction}><line x1={grid.left} x2={grid.right} y1={at} y2={at} stroke="#304259" />
            <text x={grid.left - 5} y={at + 4} textAnchor="end" fill="#a8bad0">{activeMetric === 'science' ? compactAxisNumber(fraction * (plot.maximum / axis.divisor)) : `${fraction * 100}%`}</text></g>
        })}
        {[0, 90, 180, 270, 360].map(angle => <g key={angle}>
          <line x1={x(angle, grid)} x2={x(angle, grid)} y1={grid.top} y2={grid.bottom} stroke="#304259" strokeDasharray="3 5" />
          <text data-alignment-tick={angle} x={x(angle, grid)} y={grid.bottom + 15} textAnchor={angle === 360 ? 'end' : angle === 0 ? 'start' : 'middle'} fill="#a8bad0">{angle}°</text>
          {angle % 180 === 0 && <text x={x(angle, grid)} y={grid.bottom + 34} textAnchor={angle === 360 ? 'end' : angle === 0 ? 'start' : 'middle'} fill="#a8bad0">{angle === 180 ? 'Opposite sides' : 'Same side'}</text>}
        </g>)}
        {bands.map(band => <rect key={band.start} x={x(Math.max(0, band.start - .5), grid)} y={grid.top}
          width={x(Math.min(360, band.end + .5), grid) - x(Math.max(0, band.start - .5), grid)} height={grid.bottom - grid.top} fill="#e7bd7b" fillOpacity=".23" data-envelope-occlusion="possible" />)}
        <path d={`M ${plot.upper} L ${plot.returnPath} Z`} fill={`url(#${gradient})`} />
        <path d={`M ${plot.upper} M ${plot.lower}`} fill="none" stroke="#92d5c6" strokeWidth={1.5} />
        <line x1={x(alignment, grid)} x2={x(alignment, grid)} y1={grid.top} y2={grid.bottom} stroke="#a8bad0" strokeDasharray="4 4" />
        {[sample.min, sample.max].map((value, index) => <circle key={index} cx={x(alignment, grid)} cy={plot.y(value[activeMetric] ?? 0)} r={3} fill="#a0dfd1" />)}
      </Box>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, fontSize: 12, color: 'text.secondary' }}>
        {activeMetric === 'science' && <span>Science rate ({axis.unit})</span>}
        <span><Box component="span" sx={{ color: '#92d5c6' }}>▰</Box> Potential {metricLabel[activeMetric].toLowerCase()}</span>
        {envelope.centerRadiusM !== null && <span><Box component="span" sx={{ color: '#e7bd7b' }}>▰</Box> Possible blockage by {envelope.centerName}</span>}
      </Stack>
      <Stack direction="row" sx={{ mt: 1, pt: .75, borderTop: '1px solid', borderColor: 'divider', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
        <Box component="label" htmlFor="envelope-alignment" sx={{ fontWeight: 600 }}>Explore orbital alignment</Box>
        <Box component="output" sx={{ color: 'primary.main' }}>{alignment}°</Box>
      </Stack>
      <Slider id="envelope-alignment" data-testid="envelope-alignment-control" aria-label="Explore orbital alignment" min={0} max={360} step={1} value={alignment}
        onChange={(_, value) => { if (typeof value === 'number') onAlignmentChange(value) }} getAriaValueText={value => `${value} degrees, ${alignmentLabel}`}
        sx={{ display: 'block', width: 'calc(100% - 16px)', mx: '8px' }} />
      <SignalAlignmentMetrics metrics={[
        { label: 'Signal range', value: range('signal'), testId: 'envelope-alignment-signal' },
        ...(exponent === undefined ? [] : [{ label: 'Efficiency range', value: range('efficiency'), testId: 'envelope-alignment-efficiency' }]),
        ...(sample.min.science === null ? [] : [{ label: 'Science rate range', value: range('science'), testId: 'envelope-alignment-science' }]),
        { label: 'Separation range', value: spanText(signalDistanceText(slice.closest.distanceM), signalDistanceText(slice.farthest.distanceM)), testId: 'envelope-alignment-distance' },
      ]} />
      <Typography sx={{ mt: .75, fontSize: 12, color: 'text.secondary' }} data-testid="envelope-alignment-blockage">
        <AlignmentText value={blockageMessages[blockage]} alternatives={Object.values(blockageMessages)} />
      </Typography>
    </Box>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Sampled alignments have no time or probability axis. Yellow marks possible blockage. A clear band does not establish visibility.</Typography>
  </Stack>
}
