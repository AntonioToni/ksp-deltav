import { useId, useMemo, useState } from 'react'
import { Alert, Box, Button, Slider, Stack, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from '@mui/material'
import type { MetricRange, PathBounds, PathEnvelope, PathMetric } from '../utils/orbitalPathEnvelope'
import { describePathBound, pathPercent, pathRate } from '../utils/formatPathMetrics'
import type { PathRadio, PathSelectionMode } from '../utils/signalPath'
import { SignalEnvelopeFrame, SignalSection } from './SignalEnvelope'
import { signalAction, signalGap, signalResultSurface, signalToggle, signalType } from './signalsStyles'
import SignalAlignmentMetrics, { AlignmentText } from './SignalAlignmentMetrics'
import { phone } from '../responsive'
import SignalPathComparison from './SignalPathComparison'
import { useSignalPlotWidth } from './signals/useSignalPlotWidth'

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

const distance = (value: number) => value >= 1e9 ? `${decimal.format(value / 1e9)} Gm` : `${decimal.format(value / 1e3)} km`

function rangeText(range: MetricRange | null, format: (value: number) => string) {
  if (!range) return 'Unknown'
  const min = format(range.min.value), max = format(range.max.value)
  return min === max ? min : `${min} – ${max}`
}

const hopWarnings = ['Out of range in every sample', 'Out of range in some samples', 'Weak in some samples']
const possibleBlockage = 'Possible blockage'

function hopWarning(hop: PathBounds) {
  const range = hop.inRange === 0 ? hopWarnings[0] : hop.inRange < hop.checks ? hopWarnings[1] : hop.signal.min.value < .05 ? hopWarnings[2] : ''
  return [range, hop.blocked > 0 ? possibleBlockage : ''].filter(Boolean).join(' · ')
}

export function PathHopRanges({ bounds, totals, hopNames, alignment, scope, onScope, expanded, onExpand, workspace }: {
  bounds?: PathBounds[]; totals?: PathBounds[]; hopNames: readonly string[]; alignment: number; scope: number; onScope: (scope: number) => void
  expanded: boolean | null; onExpand: (expanded: boolean) => void
  workspace?: boolean
}) {
  const desktop = useMediaQuery('(min-width: 850px)')
  const open = expanded ?? desktop
  return <Box component="details" open={open} sx={{ borderTop: '1px solid', borderColor: 'divider', pt: .75 }}>
    <Box component="summary" onClick={event => { event.preventDefault(); onExpand(!open) }}
      sx={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'text.primary', py: .5 }}>
      {workspace ? 'Sampled links' : 'Individual links'} · {alignment}° alignment
    </Box>
    <Stack sx={{ mt: .25, gap: .25 }}>
      {bounds ? bounds.map((hop, index) => <Button key={index} size="small" fullWidth aria-pressed={scope === index}
        aria-label={`Inspect ${hopNames[index]}`} aria-description={`Signal range ${rangeText(hop.signal, pathPercent)}`} onClick={() => onScope(scope === index ? -1 : index)} sx={{
          ...signalAction, display: 'block', py: signalGap.xs, fontSize: 13, textAlign: 'left',
          bgcolor: scope === index ? '#73c8fa22' : 'transparent', color: 'text.primary',
          '&:hover': { bgcolor: '#73c8fa30' },
          '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' },
        }}>
          <Stack component="span" direction="row" sx={{ justifyContent: 'space-between', gap: .75, mb: .25, flexWrap: 'wrap' }}>
            <Box component="span" sx={{ overflowWrap: 'anywhere' }}>{hopNames[index]}</Box>
            <Box component="span" sx={{ color: hop.inRange === 0 ? 'error.light' : hop.signal.min.value < .05 ? 'warning.light' : 'success.main' }}>{rangeText(hop.signal, pathPercent)}</Box>
          </Stack>
          <Box component="span" aria-hidden sx={{ display: 'block', height: 3, bgcolor: 'divider', borderRadius: 1, position: 'relative' }}>
            <Box component="span" sx={{ position: 'absolute', left: `${hop.signal.min.value * 100}%`, width: `${(hop.signal.max.value - hop.signal.min.value) * 100}%`,
              height: '100%', bgcolor: hop.inRange === 0 ? 'error.light' : '#92d5c6', borderRadius: 1 }} />
          </Box>
          {totals?.[index] && hopWarning(totals[index]) && <Typography component="span" sx={{ display: 'block', mt: .25, fontSize: 11, color: 'text.secondary' }}>
            <AlignmentText value={hopWarning(hop)} alternatives={totals[index].blocked > 0
              ? [possibleBlockage, ...hopWarnings.map(text => `${text} · ${possibleBlockage}`)]
              : hopWarnings} />
          </Typography>}
      </Button>) : <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Hop estimates appear when the envelope is available.</Typography>}
    </Stack>
  </Box>
}

const interruptionMessages = [
  '',
  'Neither alternative was usable in any sample at this alignment.',
  'Some samples at this alignment have neither alternative usable.',
]
const blockageMessages = [
  '',
  'Every sampled configuration at this alignment had blockage.',
  'Some sampled configurations at this alignment had blockage.',
]
const standardGrid = { left: 49, right: 626, top: 12, bottom: 162, width: 640, height: 203 }
const phoneGrid = { left: 40, right: 325, top: 12, bottom: 149, width: 336, height: 190 }
const colors = { band: '#92d5c6', direct: '#82b9ea', block: '#e7bd7b' }
const label = { signal: 'Signal', efficiency: 'Efficiency', science: 'Science' }

export default function SignalPathEnvelope({ envelope, radio, mode, alignment, onAlignment, scope, onScope, renderSummary }: {
  envelope: Extract<PathEnvelope, { status: 'success' }>; radio: PathRadio; mode: PathSelectionMode; alignment: number; onAlignment: (angle: number) => void
  scope: number; onScope: (scope: number) => void
  renderSummary?: (content: React.ReactNode) => React.ReactNode
}) {
  const [selectedMetric, setMetric] = useState<PathMetric>('signal')
  const gradient = useId()
  const narrow = useMediaQuery(phone)
  const { ref, width } = useSignalPlotWidth(!!renderSummary)
  const grid = renderSummary && width ? { left: width < 400 ? 45 : 55, right: width - 14, top: 12,
    bottom: width < 400 ? 144 : 194, width, height: width < 400 ? 185 : 235 } : narrow ? phoneGrid : standardGrid
  const x = (angle: number) => grid.left + angle / 360 * (grid.right - grid.left)
  const best = mode === 'best'
  const field = best ? 'best' : 'route'
  const route = envelope.total[field]
  const baseline = envelope.total.direct
  const scoped = scope < 0 ? route : envelope.total.hops[scope]!
  const metric = scoped[selectedMetric] ? selectedMetric : 'signal'
  const chosen = envelope.slices[alignment]!
  const slice = scope < 0 ? chosen[field] : chosen.hops[scope]!
  const maximum = metric === 'science' ? Math.max(scoped.science?.max.value ?? 0, scope < 0 ? baseline.science?.max.value ?? 0 : 0) || 1 : 1
  const y = (value: number) => grid.bottom - value / maximum * (grid.bottom - grid.top)
  const samples = useMemo(() => envelope.slices.map(row => scope < 0 ? row[field] : row.hops[scope]!), [envelope, scope, field])
  const boundary = (side: 'min' | 'max', reverse = false) => (reverse ? samples.toReversed() : samples)
    .map((sample, index) => `${x(reverse ? 360 - index : index)} ${y(sample[metric]?.[side].value ?? 0)}`).join(' L ')
  const upper = boundary('max'), lower = boundary('min')
  const showDirect = scope < 0 && baseline[metric] !== null
  const direct = showDirect ? envelope.slices.map((sample, index) => `${x(index)} ${y(sample.direct[metric]?.max.value ?? 0)}`).join(' L ') : ''
  const isComparison = best && scope < 0
  const blocks: { start: number; end: number }[] = []
  for (const [angle, bound] of samples.entries()) {
    if (isComparison ? bound.usable === bound.checks : !bound.blocked) continue
    const last = blocks.at(-1)
    if (last && last.end + 1 === angle) last.end = angle
    else blocks.push({ start: angle, end: angle })
  }
  const full = route.inRange === route.checks
  const insufficient = route.inRange === 0
  const poorSignal = route.signal.min.value < .05
  const poorRate = route.science !== null && route.science.min.value < 8
  const describeBound = (bound: MetricRange['min']) => describePathBound(radio.hops, bound)
  const statusMessages = isComparison ? interruptionMessages : blockageMessages
  const statusIndex = isComparison
    ? slice.usable === slice.checks ? 0 : slice.usable === 0 ? 1 : 2
    : slice.blocked === slice.checks ? 1 : slice.blocked ? 2 : 0
  const pathNames = [...new Set(samples.map(sample => describeBound(sample.signal.min)))]
  const potential = (range: MetricRange | null, formatter = pathPercent) => rangeText(range, formatter)
  const alignmentControl = renderSummary ? 'Possible planetary alignments' : 'Explore orbital alignment'
  const separation = slice.distance
    ? { label: 'Separation range', value: `${distance(slice.distance.min)} – ${distance(slice.distance.max)}` }
    : { label: isComparison ? 'Worst-case path' : 'Worst-case limiting hop', value: describeBound(slice.signal.min), alternatives: pathNames }

  const summary = <>
    <Alert severity={full ? (renderSummary ? 'info' : 'success') : insufficient ? 'error' : 'warning'} role="status" data-testid="signal-route-suitability" sx={{ py: 0, alignItems: 'center' }}>
      <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{full ? (renderSummary ? 'Within antenna range before blockage' : 'Full orbital range')
        : insufficient ? renderSummary ? 'Out of antenna range in all samples' : 'Insufficient orbital range' : 'Partial orbital range'}</Typography>
      <Typography sx={{ fontSize: 12 }}>{best
        ? full ? 'Every sampled configuration has an alternative within range, before blockage.'
          : insufficient ? 'Neither alternative is within range in any sample.' : 'Some samples have neither alternative within range, before blockage.'
        : full ? 'Every sampled configuration has positive signal on every hop, before blockage.'
          : insufficient ? 'No sampled configuration had positive signal on every hop.' : 'Some sampled configurations have a hop without positive signal.'}</Typography>
    </Alert>
    {!insufficient && (poorSignal || poorRate) && <Alert severity="warning" sx={{ py: 0, alignItems: 'center', fontSize: 12 }}>
      <strong>Poor worst-case performance.</strong> {poorSignal && 'Signal below 5%. '} {poorRate && 'Science rate below 1 B/s.'}
    </Alert>}
    {!renderSummary && <SignalSection>Route signal strength</SignalSection>}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: signalGap.sm }}>
      {(['min', 'max'] as const).map((kind, index) => <Box key={kind} sx={{ ...signalResultSurface }}>
        <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{index ? 'Best' : 'Worst'}{renderSummary ? ' case' : ' sampled case'}</Typography>
        <Typography component="output" data-testid={`signal-route-${kind}`} sx={{ ...signalType.result, display: 'block', color: index && route.signal[kind].value > 0 && !renderSummary ? 'success.main' : 'text.primary' }}>{pathPercent(route.signal[kind].value)}</Typography>
        {radio.kerbalism && <Stack spacing={.5} sx={{ mt: .5 }}>
          <Typography sx={{ ...signalType.secondary, fontWeight: 700, color: 'primary.main' }} data-testid={`signal-route-science-${kind}`}>{index ? 'Max.' : 'Min.'} science · {pathRate(route.science?.[kind].value ?? null)}</Typography>
          <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{index ? 'Max.' : 'Min.'} efficiency · {route.efficiency ? pathPercent(route.efficiency[kind].value) : 'Unknown'}</Typography>
        </Stack>}
      </Box>)}
    </Box>
    {!renderSummary && <SignalPathComparison sampled={{ envelope, alignment, best, radio }} />}
  </>
  const content = <Stack spacing={1.5} sx={{ minWidth: 0 }}>
    {renderSummary ? renderSummary(summary) : summary}
    <Box sx={signalResultSurface} data-testid="alignment-graph-panel">
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: .75 }}>
        {!renderSummary && <SignalSection>Orbital signal range</SignalSection>}
        {radio.kerbalism && <ToggleButtonGroup value={metric} size="small" exclusive aria-label="Route envelope metric" onChange={(_, value: PathMetric | null) => { if (value) setMetric(value) }}
          sx={{ ...signalToggle, ml: 'auto', maxWidth: '100%' }}>
          <ToggleButton value="signal">Signal</ToggleButton>
          <ToggleButton value="efficiency" disabled={!scoped.efficiency}>Efficiency</ToggleButton>
          <ToggleButton value="science" disabled={!scoped.science}>Science</ToggleButton>
        </ToggleButtonGroup>}
      </Stack>
      {scope >= 0 && <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: .75, flexWrap: 'wrap', mt: .5 }}>
        <Typography component="h5" data-testid="signal-hop-heading" sx={{ fontSize: 14, fontWeight: 700 }}>
          {radio.hops[scope]!.name}
        </Typography>
        <Button size="small" onClick={() => onScope(-1)} sx={signalAction}>Back to overall</Button>
      </Stack>}
      {scope >= 0 && <Typography sx={{ ...signalType.caption, color: 'text.secondary', mt: .5 }}>
        This hop uses the overall connection’s alignment.
      </Typography>}
      <Box ref={ref}>
        <Box component="svg" viewBox={`0 0 ${grid.width} ${grid.height}`} role="img" aria-label={`${label[metric]} envelope · ${scope >= 0 ? radio.hops[scope]!.name : best ? 'Best available path' : 'Forced relay path'}`} aria-describedby={`${gradient}-description`}
          data-testid="signal-path-envelope-chart" data-metric={metric} data-scope={scope} data-path-mode={mode}
          onClick={event => {
            const bounds = event.currentTarget.getBoundingClientRect()
            onAlignment(Math.round(Math.max(0, Math.min(360, ((event.clientX - bounds.left) / bounds.width * grid.width - grid.left) * 360 / (grid.right - grid.left)))))
          }} sx={{ display: 'block', width: '100%', fontSize: renderSummary ? 12 : narrow ? 13.5 : 13, cursor: 'crosshair', touchAction: 'pan-y' }}>
          <desc id={`${gradient}-description`}>Sampled performance at the shared connection alignment. Use {alignmentControl} to choose an angle with the keyboard.</desc>
          <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor={colors.band} stopOpacity=".34" /><stop offset="100%" stopColor={colors.band} stopOpacity=".1" /></linearGradient></defs>
          {[0, .25, .5, .75, 1].map(t => <g key={t}>
            <line x1={grid.left} x2={grid.right} y1={y(t * maximum)} y2={y(t * maximum)} stroke="#304259" />
            <text x={grid.left - 5} y={y(t * maximum) + 4} textAnchor="end" fill="#a8bad0">{metric === 'science' ? `${t * 100}%` : pathPercent(t)}</text>
          </g>)}
          {[0, 90, 180, 270, 360].map(angle => <g key={angle}>
            <line x1={x(angle)} x2={x(angle)} y1={grid.top} y2={grid.bottom} stroke="#304259" strokeDasharray="3 5" />
            <text data-alignment-tick={angle} x={x(angle)} y={grid.bottom + 15} textAnchor={angle === 360 ? 'end' : angle === 0 ? 'start' : 'middle'} fill="#a8bad0">{angle}°</text>
            {angle % 180 === 0 && <text x={x(angle)} y={grid.bottom + 34} textAnchor={angle === 360 ? 'end' : angle === 0 ? 'start' : 'middle'} fill="#a8bad0">{angle === 180 ? 'Opposite sides' : 'Same side'}</text>}
          </g>)}
          {blocks.map(({ start, end }) => <rect key={start} x={x(Math.max(0, start - .5))} y={grid.top}
            width={x(Math.min(360, end + .5)) - x(Math.max(0, start - .5))} height={grid.bottom - grid.top} fill={colors.block} fillOpacity=".23" />)}
          <path d={`M ${upper} L ${boundary('min', true)} Z`} fill={`url(#${gradient})`} />
          <path d={`M ${upper} M ${lower}`} fill="none" stroke={colors.band} strokeWidth={1.5} />
          {showDirect && <path d={`M ${direct}`} fill="none" stroke={colors.direct} strokeDasharray="5 4" strokeWidth={1.5} />}
          <line x1={x(alignment)} x2={x(alignment)} y1={grid.top} y2={grid.bottom} stroke="#a8bad0" strokeDasharray="4 4" />
          {[slice[metric]?.min.value ?? 0, slice[metric]?.max.value ?? 0].map((value, index) => <circle key={index} cx={x(alignment)} cy={y(value)} r={3} fill={colors.band} />)}
        </Box>
      </Box>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, fontSize: 12, color: 'text.secondary' }}>
        <span><Box component="span" sx={{ color: colors.band }}>▰</Box> {metric === 'science' ? `Science · 100% = ${pathRate(maximum)}` : metric === 'efficiency' && scope < 0 ? best ? 'Selected path efficiency' : 'Lowest hop efficiency' : `Potential ${label[metric].toLowerCase()}`}</span>
        {showDirect && <span><Box component="span" sx={{ color: colors.direct }}>┄</Box> Best sampled direct</span>}
        {(isComparison || envelope.centerKnown) && <span><Box component="span" sx={{ color: colors.block }}>▰</Box> {isComparison ? 'Possible interruption (range or blockage)' : `Possible blockage by ${envelope.centerName}`}</span>}
      </Stack>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, mt: 1.5,
        pt: renderSummary ? 0 : 1.5, borderTop: renderSummary ? 0 : '1px solid', borderColor: 'divider', fontSize: 13 }}>
        <Typography component="span" sx={{ fontSize: renderSummary ? 14 : 13, fontWeight: 700 }}>{alignmentControl}</Typography>
        <Box component="output" sx={{ color: renderSummary ? 'primary.light' : undefined, fontSize: renderSummary ? 18 : undefined,
          fontVariantNumeric: 'tabular-nums' }}>{alignment}°</Box>
      </Stack>
      <Slider min={0} max={360} value={alignment} aria-label={alignmentControl} onChange={(_, value) => { if (typeof value === 'number') onAlignment(value) }}
        getAriaValueText={value => `${value} degrees of route alignment`} sx={{ display: 'block', width: 'calc(100% - 16px)', mx: '8px' }} />
      <SignalAlignmentMetrics workspace={!!renderSummary} metrics={[
        { label: renderSummary ? 'Signal strength range' : 'Signal range', value: potential(slice.signal) },
        ...(renderSummary ? [separation] : []),
        ...(radio.kerbalism ? [
          { label: 'Efficiency range', value: potential(slice.efficiency) },
          { label: 'Science rate range', value: potential(slice.science, pathRate) },
        ] : []),
        ...(!renderSummary ? [separation] : []),
      ]} />
      <Typography sx={{ mt: .65, fontSize: 12, color: 'warning.light' }}>
        {isComparison || envelope.centerKnown
          ? <AlignmentText value={statusMessages[statusIndex]!} alternatives={statusMessages} />
          : 'Shared parent radius is unknown. Blockage could not be checked.'}
      </Typography>
      {isComparison && !envelope.centerKnown && <Typography sx={{ ...signalType.caption, color: 'warning.light' }}>
        Shared parent radius is unknown. Blockage could not be checked.
      </Typography>}
    </Box>
  </Stack>
  return renderSummary ? content : <SignalEnvelopeFrame kerbalism={!!radio.kerbalism} route>{content}</SignalEnvelopeFrame>
}
