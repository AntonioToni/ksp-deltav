import { useId, useMemo, useState } from 'react'
import { Alert, Box, Button, MenuItem, Slider, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import type { MetricRange, PathBounds, PathEnvelope, PathMetric } from '../utils/orbitalPathEnvelope'
import { pathPercent, pathRate } from '../utils/formatPathMetrics'
import type { PathRadio, PathSelectionMode } from '../utils/signalPath'
import { SignalSection } from './SignalEnvelope'
import { signalPanel } from './signalPanel'

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

const distance = (value: number) => value >= 1e9 ? `${decimal.format(value / 1e9)} Gm` : `${decimal.format(value / 1e3)} km`

function rangeText(range: MetricRange | null, format: (value: number) => string) {
  if (!range) return 'Unknown'
  const min = format(range.min.value), max = format(range.max.value)
  return min === max ? min : `${min} – ${max}`
}

export function PathHopRanges({ bounds, hopNames, alignment, scope, onScope }: {
  bounds: PathBounds[]; hopNames: readonly string[]; alignment: number; scope: number; onScope: (scope: number) => void
}) {
  return <Box component="details" open sx={{ borderTop: '1px solid', borderColor: 'divider', pt: .75 }}>
    <Box component="summary" sx={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: 'text.primary' }}>Individual links · {alignment}° alignment</Box>
    <Stack sx={{ mt: .5, gap: .5 }}>
      {bounds.map((hop, index) => <Box key={index} sx={{ minWidth: 0 }}>
        <Button size="small" fullWidth aria-pressed={scope === index} onClick={() => onScope(index)} sx={{
          justifyContent: 'space-between', gap: .75, px: .5, minHeight: 32, textTransform: 'none', fontSize: 12, textAlign: 'left',
        }}>
          <Box component="span" sx={{ overflowWrap: 'anywhere' }}>{hopNames[index]}</Box>
          <Box component="span" sx={{ color: hop.inRange === 0 ? 'error.light' : hop.signal.min.value < .05 ? 'warning.light' : '#a0dfd1', flexShrink: 0 }}>{rangeText(hop.signal, pathPercent)}</Box>
        </Button>
        <Box sx={{ height: 3, bgcolor: 'divider', borderRadius: 1, position: 'relative' }}>
          <Box sx={{ position: 'absolute', left: `${hop.signal.min.value * 100}%`, width: `${(hop.signal.max.value - hop.signal.min.value) * 100}%`,
            height: '100%', bgcolor: hop.inRange === 0 ? 'error.light' : '#a0dfd1', borderRadius: 1 }} />
        </Box>
        {(hop.inRange < hop.checks || hop.blocked > 0 || hop.signal.min.value < .05) && <Typography sx={{ mt: .3, fontSize: 11, color: 'text.secondary' }}>
          {hop.inRange === 0 ? 'Out of range in every sample' : hop.inRange < hop.checks ? 'Out of range in some samples' : hop.signal.min.value < .05 ? 'Weak in some samples' : ''}
          {hop.blocked > 0 && `${hop.inRange < hop.checks || hop.signal.min.value < .05 ? ' · ' : ''}Possible blockage`}
        </Typography>}
      </Box>)}
    </Stack>
  </Box>
}

const grid = { left: 49, right: 626, top: 12, bottom: 162, width: 640, height: 203 }
const x = (angle: number) => grid.left + angle / 360 * (grid.right - grid.left)
const colors = { band: '#92d5c6', direct: '#82b9ea', block: '#e7bd7b' }
const label = { signal: 'Signal', efficiency: 'Efficiency', science: 'Science' }

export default function SignalPathEnvelope({ envelope, radio, mode, alignment, onAlignment, scope, onScope }: {
  envelope: Extract<PathEnvelope, { status: 'success' }>; radio: PathRadio; mode: PathSelectionMode; alignment: number; onAlignment: (angle: number) => void
  scope: number; onScope: (scope: number) => void
}) {
  const [selectedMetric, setMetric] = useState<PathMetric>('signal')
  const gradient = useId()
  const best = mode === 'best'
  const field = best ? 'best' : 'route'
  const route = envelope.total[field]
  const chain = envelope.total.route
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
  const hopName = (hop: number | null) => hop === null ? 'Unknown' : radio.hops[hop]?.name ?? 'Unknown'
  const describeBound = (bound: MetricRange['min'], limit = 'limiting hop') => bound.path === 'direct' ? 'Direct' : bound.path === 'none' ? 'Neither within range'
    : bound.path === 'relay' ? `Via relays${bound.hop === null ? '' : ` · ${limit} ${hopName(bound.hop)}`}` : hopName(bound.hop)
  const potential = (range: MetricRange | null, formatter = pathPercent) => rangeText(range, formatter)

  return <Stack spacing={1.1} sx={{ minWidth: 0 }}>
    <Alert severity={full ? 'success' : insufficient ? 'error' : 'warning'} role="status" data-testid="signal-route-suitability" sx={{ py: 0, alignItems: 'center' }}>
      <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{full ? 'Full orbital range' : insufficient ? 'Insufficient orbital range' : 'Partial orbital range'}</Typography>
      <Typography sx={{ fontSize: 12 }}>{best
        ? full ? 'Every sampled configuration has an alternative within range, before blockage.'
          : insufficient ? 'Neither alternative is within range in any sample.' : 'Some samples have neither alternative within range, before blockage.'
        : full ? 'Every sampled configuration has positive signal on every hop, before blockage.'
          : insufficient ? 'No sampled configuration had positive signal on every hop.' : 'Some sampled configurations have a hop without positive signal.'}</Typography>
    </Alert>
    {!insufficient && (poorSignal || poorRate) && <Alert severity="warning" sx={{ py: 0, alignItems: 'center', fontSize: 12 }}>
      <strong>Poor worst-case performance.</strong> {poorSignal && 'Signal below 5%. '} {poorRate && 'Science rate below 1 B/s.'}
    </Alert>}
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .75, flexWrap: 'wrap' }}>
      <SignalSection number={2}>{best ? 'Expected connection performance' : 'Expected route performance'}</SignalSection>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Before occlusion</Typography>
    </Stack>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .9 }}>
      {(['min', 'max'] as const).map((kind, index) => <Box key={kind} sx={{ ...signalPanel, p: 1, borderTop: '2px solid', borderTopColor: index ? '#92d5c6' : 'divider', overflowWrap: 'anywhere' }}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{index ? 'Best sampled case' : 'Worst sampled case'}</Typography>
        <Typography component="output" data-testid={`signal-route-${kind}`} sx={{ display: 'block', fontSize: { xs: 24, sm: 28 }, fontWeight: 700, color: index ? '#a0dfd1' : 'text.primary', lineHeight: 1.25 }}>{pathPercent(route.signal[kind].value)}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{best ? 'Signal path' : 'Lowest signal'} · {describeBound(route.signal[kind])}</Typography>
        {radio.kerbalism && <>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{index ? 'Highest' : 'Lowest'} sampled efficiency · {route.efficiency ? pathPercent(route.efficiency[kind].value) : 'Unknown'}{best && route.efficiency && ` · ${describeBound(route.efficiency[kind])}`}</Typography>
          <Typography sx={{ mt: .5, fontSize: 13, fontWeight: 600, color: 'primary.light' }} data-testid={`signal-route-science-${kind}`}>{index ? 'Highest sampled rate' : 'Lowest sampled rate'} · {pathRate(route.science?.[kind].value ?? null)}</Typography>
          {route.science && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{best ? 'Rate path' : 'Rate bottleneck'} · {describeBound(route.science[kind], 'bottleneck')}</Typography>}
        </>}
      </Box>)}
    </Box>
    <Box component="details" data-testid="signal-direct-comparison" sx={{ ...signalPanel, py: .75 }}>
      <Box component="summary" sx={{ cursor: 'pointer', fontSize: 12, color: 'primary.light' }}>
        Direct connection · <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{potential(baseline.signal)}</Box> <Box component="span" sx={{ color: 'text.secondary' }}>before blockage</Box>
      </Box>
      <Stack spacing={.5} sx={{ mt: .75, fontSize: 12, color: 'text.secondary' }}>
        <span>{baseline.inRange === 0 ? 'No sampled direct configuration is within range.' : 'Direct and relay-assisted ranges use identical endpoint positions.'}</span>
        {best && <>
          <span>Potential signal via relays · {potential(chain.signal)}</span>
          {envelope.total.choices.potentialDirect > 0 && envelope.total.choices.potentialRelay > 0 && <span>The strongest potential path varies across samples.</span>}
          {radio.kerbalism && <span>Science rates follow the path selected by CommNet signal.</span>}
        </>}
        <span>Signal after modeled blockage · Direct {potential(baseline.actualSignal)} · Via relays {potential(chain.actualSignal)}{best && ` · Best ${potential(route.actualSignal)}`}</span>
        {best && <span>At {alignment}° · Direct blockage {chosen.direct.blocked ? 'sampled' : envelope.centerKnown ? 'not detected' : 'unknown'} · Relay blockage {chosen.route.blocked ? 'sampled' : envelope.centerKnown ? 'not detected' : 'unknown'} · Neither usable {chosen.best.usable < chosen.best.checks ? 'sampled' : 'not detected'}</span>}
        {radio.kerbalism && <>
          <span>Direct efficiency {potential(baseline.efficiency)} · Science {potential(baseline.science, pathRate)}</span>
          <span>Efficiency after modeled blockage · Direct {potential(baseline.actualEfficiency)} · {best ? 'Selected path' : 'Weakest route hop'} {potential(route.actualEfficiency)}</span>
          <span>Science after modeled blockage · Direct {potential(baseline.actualScience, pathRate)} · {best ? 'Selected path' : 'Route'} {potential(route.actualScience, pathRate)}</span>
        </>}
      </Stack>
    </Box>
    <Box sx={signalPanel}>
      <SignalSection number={3}>Orbital signal envelope</SignalSection>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: .25 }}>Alignment is receiver minus sender projected longitude. {best ? 'Hop views show the configured chain at that alignment.' : 'Hop ranges use the same route alignment.'}</Typography>
      <Stack direction="row" sx={{ alignItems: 'center', gap: .75, flexWrap: 'wrap', my: .75 }}>
        <TextField select size="small" label="Graph scope" value={scope} onChange={event => onScope(Number(event.target.value))}
          sx={{ flex: '1 1 160px', minWidth: 0, '& .MuiInputBase-root': { fontSize: 13 }, '& .MuiSelect-select': { overflow: 'hidden', textOverflow: 'ellipsis' } }}>
          <MenuItem value={-1}>{best ? 'Best available connection' : 'Entire route'}</MenuItem>
          {radio.hops.map((hop, index) => <MenuItem key={index} value={index} sx={{ whiteSpace: 'normal', fontSize: 13 }}>{hop.name}</MenuItem>)}
        </TextField>
        {radio.kerbalism && <ToggleButtonGroup value={metric} size="small" exclusive aria-label="Route envelope metric" onChange={(_, value: PathMetric | null) => { if (value) setMetric(value) }}
          sx={{ '& button': { minHeight: 34, px: .9, textTransform: 'none', fontSize: 12 } }}>
          <ToggleButton value="signal">Signal</ToggleButton>
          <ToggleButton value="efficiency" disabled={!scoped.efficiency}>Efficiency</ToggleButton>
          <ToggleButton value="science" disabled={!scoped.science}>Science</ToggleButton>
        </ToggleButtonGroup>}
      </Stack>
      <Box component="svg" viewBox={`0 0 ${grid.width} ${grid.height}`} role="img" aria-label={`${label[metric]} envelope at route alignment`}
        data-testid="signal-path-envelope-chart" data-metric={metric} data-scope={scope} data-path-mode={mode}
        onPointerDown={event => {
          const bounds = event.currentTarget.getBoundingClientRect()
          onAlignment(Math.round(Math.max(0, Math.min(360, ((event.clientX - bounds.left) / bounds.width * grid.width - grid.left) * 360 / (grid.right - grid.left)))))
        }} sx={{ display: 'block', width: '100%', fontSize: { xs: 20, sm: 13 }, cursor: 'crosshair', touchAction: 'pan-y' }}>
        <title>Sampled route alignment envelope. Use Explore orbital alignment to choose a position with the keyboard.</title>
        <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor={colors.band} stopOpacity=".34" /><stop offset="100%" stopColor={colors.band} stopOpacity=".1" /></linearGradient></defs>
        {[0, .25, .5, .75, 1].map(t => <g key={t}>
          <line x1={grid.left} x2={grid.right} y1={y(t * maximum)} y2={y(t * maximum)} stroke="#304259" />
          <text x={grid.left - 5} y={y(t * maximum) + 4} textAnchor="end" fill="#a8bad0">{metric === 'science' ? `${t * 100}%` : pathPercent(t)}</text>
        </g>)}
        {[0, 90, 180, 270, 360].map(angle => <g key={angle}>
          <line x1={x(angle)} x2={x(angle)} y1={grid.top} y2={grid.bottom} stroke="#304259" strokeDasharray="3 5" />
          <text x={x(angle)} y={grid.bottom + 15} textAnchor={angle === 360 ? 'end' : angle === 0 ? 'start' : 'middle'} fill="#a8bad0">{angle}°</text>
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
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, fontSize: 12, color: 'text.secondary' }}>
        <span><Box component="span" sx={{ color: colors.band }}>▰</Box> {metric === 'science' ? `Science · 100% = ${pathRate(maximum)}` : metric === 'efficiency' && scope < 0 ? best ? 'Selected path efficiency' : 'Lowest hop efficiency' : `Potential ${label[metric].toLowerCase()}`}</span>
        {showDirect && <span><Box component="span" sx={{ color: colors.direct }}>┄</Box> Best sampled direct</span>}
        {(isComparison || envelope.centerKnown) && <span><Box component="span" sx={{ color: colors.block }}>▰</Box> {isComparison ? 'Possible interruption (range or blockage)' : `Possible blockage by ${envelope.centerName}`}</span>}
      </Stack>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mt: .75, pt: .75, borderTop: '1px solid', borderColor: 'divider', fontSize: 13 }}>
        <Typography component="span" sx={{ fontSize: 13, fontWeight: 600 }}>Explore orbital alignment</Typography><output>{alignment}°</output>
      </Stack>
      <Slider min={0} max={360} value={alignment} aria-label="Explore orbital alignment" onChange={(_, value) => { if (typeof value === 'number') onAlignment(value) }}
        getAriaValueText={value => `${value} degrees of route alignment`} sx={{ display: 'block', width: 'calc(100% - 16px)', mx: '8px' }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' }, gap: .75 }}>
        {[
          ['Signal range', potential(slice.signal)],
          ...(radio.kerbalism ? [['Efficiency range', potential(slice.efficiency)], ['Science rate range', potential(slice.science, pathRate)]] : []),
          ...(slice.distance ? [['Separation range', `${distance(slice.distance.min)} – ${distance(slice.distance.max)}`]]
            : [[isComparison ? 'Path in worst signal sample' : 'Lowest-signal hop in worst sample', describeBound(slice.signal.min)]]),
        ].map(([title, value]) => <Box key={title} sx={{ bgcolor: '#73c8fa0b', p: .75, borderRadius: .75, overflowWrap: 'anywhere' }}>
          <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{title}</Typography>
          <Typography component="output" sx={{ fontSize: 13, fontWeight: 600 }}>{value}</Typography>
        </Box>)}
      </Box>
      <Typography sx={{ mt: .65, fontSize: 12, color: 'text.secondary' }}>{isComparison ? slice.usable === slice.checks ? 'No interruption detected at this alignment under modeled conditions.'
        : slice.usable === 0 ? 'Neither alternative was usable in any sample at this alignment.'
          : 'Some samples at this alignment have neither alternative usable.' : !envelope.centerKnown ? 'Shared parent radius is unknown.' : slice.blocked === slice.checks ? 'Every sampled configuration at this alignment had blockage.' : slice.blocked ? 'Some sampled configurations at this alignment had blockage.' : 'No shared-parent blockage detected at this alignment.'}</Typography>
    </Box>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>The envelope shows sampled possibilities. {envelope.centerKnown ? 'Blockage checks cover the shared parent. Local horizons are outside this model.' : 'Shared parent radius is unknown; blockage could not be checked.'}</Typography>
  </Stack>
}
