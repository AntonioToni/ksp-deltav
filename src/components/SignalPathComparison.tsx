import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import InfoOutlined from '@mui/icons-material/InfoOutlined'
import type { MetricRange, PathBounds, PathEnvelope, PathEnvelopeSlice } from '../utils/orbitalPathEnvelope'
import type { PathRadio } from '../utils/signalPath'
import { describePathBound, pathPercent, pathRate } from '../utils/formatPathMetrics'
import { signalComparisonPanel, signalComparisonTable } from './signalPanel'
import { AlignmentText } from './SignalAlignmentMetrics'

function rangeText(range: MetricRange | null, format: (value: number) => string) {
  if (!range) return 'Unknown'
  const min = format(range.min.value), max = format(range.max.value)
  return min === max ? min : `${min} – ${max}`
}

function PathFindings({ results }: { results: PathEnvelopeSlice }) {
  const { choices, best } = results
  const findings = [
    { text: 'Relays improve usable signal in some samples.', benefit: true, show: choices.strongerRelay > 0 },
    { text: choices.blockageBackup > 0 ? 'Relays can maintain a link during direct blockage.' : 'Relays can maintain a link beyond direct range.', benefit: true, show: choices.relayBackup > 0 },
    { text: 'Both alternatives can be unavailable at the same positions.', benefit: false, show: best.usable < best.checks },
    { text: 'No relay benefit detected in the modeled samples.', benefit: false, show: choices.strongerRelay === 0 && choices.relayBackup === 0 },
  ].filter(item => item.show)
  return <Stack component="ul" data-testid="signal-relay-benefit" spacing={.5} sx={{ my: .5, pl: 0, listStyle: 'none', fontSize: 12, color: 'text.secondary' }}>
    {findings.map(({ text, benefit }) => <Stack component="li" key={text} direction="row" sx={{ gap: .75, alignItems: 'flex-start' }}>
      {benefit ? <CheckCircleOutlineRounded aria-hidden sx={{ fontSize: 15, color: 'success.light' }} /> : <InfoOutlined aria-hidden sx={{ fontSize: 15 }} />}
      <span>{text}</span>
    </Stack>)}
  </Stack>
}

function ComparisonTable({ direct, selected, best, kerbalism, actual = false }: {
  direct: PathBounds; selected: PathBounds; best: boolean; kerbalism: boolean; actual?: boolean
}) {
  const quantities = [
    ['Signal strength', 'range', actual ? direct.actualSignal : direct.signal, actual ? selected.actualSignal : selected.signal],
    ...(kerbalism ? [
      ['Efficiency', 'range', actual ? direct.actualEfficiency : direct.efficiency, actual ? selected.actualEfficiency : selected.efficiency],
      ['Min. science rate', 'min', actual ? direct.actualScience : direct.science, actual ? selected.actualScience : selected.science],
      ['Max. science rate', 'max', actual ? direct.actualScience : direct.science, actual ? selected.actualScience : selected.science],
    ] as const : []),
  ] as const

  return <Table size="small" aria-label={actual ? 'Performance after modeled blockage' : 'Potential performance before blockage'}
    sx={signalComparisonTable}>
    <TableHead><TableRow>
      <TableCell scope="col" sx={{ width: '32%' }}>Metric</TableCell>
      <TableCell scope="col" align="right">Direct</TableCell>
      <TableCell scope="col" align="right">{best ? 'Best available' : 'Via relays'}</TableCell>
    </TableRow></TableHead>
    <TableBody>{quantities.map(([label, kind, baseline, alternative]) => {
      const display = (value: MetricRange | null) => kind === 'range' ? rangeText(value, pathPercent) : pathRate(value?.[kind].value ?? null)
      const directValue = display(baseline), selectedValue = display(alternative)
      let color: string | undefined
      if (baseline && alternative && directValue !== selectedValue) {
        const changes = (kind === 'range' ? ['min', 'max'] as const : [kind]).map(key => alternative[key].value - baseline[key].value)
        if (changes.every(change => change >= 0)) color = 'success.light'
        if (changes.every(change => change <= 0)) color = 'warning.light'
      }
      return <TableRow key={label}>
        <TableCell component="th" scope="row">{label}</TableCell>
        <TableCell align="right">{directValue}</TableCell>
        <TableCell align="right" sx={{ color }}>{selectedValue}</TableCell>
      </TableRow>
    })}</TableBody>
  </Table>
}

interface SampledComparison {
  envelope: Extract<PathEnvelope, { status: 'success' }>
  alignment: number
  best: boolean
  radio: PathRadio
}

function SampledPathComparison({ envelope, alignment, best, radio }: SampledComparison) {
  const { total, centerKnown } = envelope
  const chosen = envelope.slices[alignment]!
  const kerbalism = !!radio.kerbalism
  const describeBound = (bound: MetricRange['min'], limit?: string) => describePathBound(radio.hops, bound, limit)
  const selected = best ? total.best : total.route
  const props = { direct: total.direct, selected, best, kerbalism }
  const blockage = (bounds: PathBounds) => bounds.blocked ? 'sampled' : centerKnown ? 'not detected' : 'unknown'
  const blockageSummary = (angle: number, direct: string, relay: string) => `At ${angle}° · Direct blockage ${direct} · Relay blockage ${relay}`
  const interruptionSummary = (angle: number, status: string) => `Neither alternative usable at ${angle}° · ${status}`
  return <>
      <Typography component="h5" sx={{ fontSize: 13, fontWeight: 600, color: 'text.primary' }}>Potential performance · Before blockage</Typography>
      <ComparisonTable {...props} />
      {best && <span>Configured relay signal · {rangeText(total.route.signal, pathPercent)}</span>}
      <Stack component="ul" sx={{ m: 0, pl: 2, gap: .5 }}>
        {(['min', 'max'] as const).map(kind => <li key={kind}>
          <strong>{kind === 'min' ? 'Worst-case signal' : 'Best-case signal'}</strong> · {describeBound(selected.signal[kind])}
          {kerbalism && selected.efficiency && <> · Efficiency {describeBound(selected.efficiency[kind])}</>}
          {kerbalism && selected.science && <> · Science {describeBound(selected.science[kind], 'bottleneck')}</>}
        </li>)}
      </Stack>
      <PathFindings results={total} />
      <Typography sx={{ fontSize: 12 }}>The alternatives share endpoint positions. {kerbalism && 'Science rates follow the strongest signal path. A weaker path can carry science faster.'}</Typography>
      <Box component="details" sx={{ borderTop: '1px solid', borderColor: 'divider', pt: .5 }}>
        <Box component="summary">Performance after modeled blockage</Box>
        <ComparisonTable {...props} actual />
        {best && <Stack component="ul" sx={{ pl: 2, mt: .75, gap: .4 }}>
          <li>Configured relay signal · {rangeText(total.route.actualSignal, pathPercent)}</li>
          <li><AlignmentText value={blockageSummary(alignment, blockage(chosen.direct), blockage(chosen.route))}
            alternatives={[blockageSummary(360, 'not detected', 'not detected')]} /></li>
          <li><AlignmentText value={interruptionSummary(alignment, chosen.best.usable < chosen.best.checks ? 'sampled' : 'not detected')}
            alternatives={[interruptionSummary(360, 'not detected')]} /></li>
        </Stack>}
      </Box>
  </>
}

export default function SignalPathComparison({ sampled, current }: { sampled?: SampledComparison; current?: React.ReactNode }) {
  return <Box component="details" data-testid="signal-direct-comparison" sx={signalComparisonPanel}>
    <Box component="summary">
      Compare connection paths {!current && sampled && <Box component="span" sx={{ color: 'text.secondary', ml: .75 }}>
        · Direct {rangeText(sampled.envelope.total.direct.signal, pathPercent)}
      </Box>}
    </Box>
    <Stack spacing={.75} sx={{ mt: .75, fontSize: 12, color: 'text.secondary' }}>
      {current}
      {sampled && <SampledPathComparison {...sampled} />}
    </Stack>
  </Box>
}
