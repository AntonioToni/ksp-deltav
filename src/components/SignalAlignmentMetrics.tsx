import { Box, Typography } from '@mui/material'

interface AlignmentMetric {
  label: string
  value: string
  testId?: string
  alternatives?: readonly string[]
}

/** Keep enough room for every possible status or path label at the current width. */
export function AlignmentText({ value, alternatives }: { value: string; alternatives: readonly string[] }) {
  return <Box component="span" sx={{ display: 'grid', overflowWrap: 'anywhere', '& > span': { gridArea: '1 / 1' } }}>
    {alternatives.map(text => <Box component="span" key={text} aria-hidden sx={{ visibility: 'hidden', userSelect: 'none' }}>{text}</Box>)}
    <span>{value}</span>
  </Box>
}

export default function SignalAlignmentMetrics({ metrics, workspace = false }: { metrics: AlignmentMetric[]; workspace?: boolean }) {
  const desktopColumns = metrics.length === 4 ? 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr) minmax(0, 1.2fr)'
    : `repeat(${metrics.length}, minmax(0, 1fr))`
  const mobileColumns = metrics.length === 4 ? 'minmax(0, 1.12fr) minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))'
  return <Box sx={{ display: 'grid', gridTemplateColumns: workspace
    ? 'repeat(auto-fit, minmax(min(100%, 138px), 1fr))' : { xs: mobileColumns, md: desktopColumns }, gap: .75 }}>
    {metrics.map(({ label, value, testId, alternatives }) => <Box key={label} data-alignment-card sx={{ minWidth: 0, bgcolor: '#73c8fa0b', p: .75, borderRadius: .75 }}>
      <Typography sx={{ fontSize: workspace ? 12 : 11, color: 'text.secondary' }}>{label}</Typography>
      <Typography component="output" data-testid={testId} sx={{
        display: 'block', fontSize: workspace ? alternatives ? 14 : 18 : 13, fontWeight: 600,
        fontVariantNumeric: 'tabular-nums', lineHeight: workspace ? 1.3 : 1.5, minHeight: workspace ? undefined : '3em',
      }}>
        {alternatives ? <AlignmentText value={value} alternatives={alternatives} />
          : value.split(' – ').map((bound, index) => <span key={index}>{index > 0 && ' – '}<Box component="span" sx={{ whiteSpace: 'nowrap' }}>{bound}</Box></span>)}
      </Typography>
    </Box>)}
  </Box>
}
