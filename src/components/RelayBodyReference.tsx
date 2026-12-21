import type { ReactNode } from 'react'
import { Alert, Box, Button, Link, Stack, Typography } from '@mui/material'
import { RelayTooltip as Tooltip } from './RelayOverlays'
import { surfaces } from '../theme'
import type { DataSource } from '../types/planner'
import { CommNetHelp, CommNetSection, CommNetTopic } from './CommNetSections'
import { commNetAction, commNetGap, commNetPanel, commNetType } from './commNetStyles'

interface RelayBodyReferenceProps {
  bodyName: string
  values: { radius: string; atmosphere: string; mu: string; soi: string }
  reference: boolean
  onEdit?: () => void
  heading?: string
  provenance?: ReactNode
  children: ReactNode
}

type Field = keyof RelayBodyReferenceProps['values']

const number = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 })
const scientific = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 6 })
const superscript: Record<string, string> = {
  '-': '⁻', '+': '⁺', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
}
const fields: { key: Field; label: string; unit: string }[] = [
  { key: 'radius', label: 'Body radius', unit: 'km' },
  { key: 'atmosphere', label: 'Atmosphere height', unit: 'km' },
  { key: 'mu', label: 'Gravitational parameter', unit: 'm³/s²' },
  { key: 'soi', label: 'Sphere of influence', unit: 'km' },
]

function valid(raw: string, key: Field): boolean {
  const value = Number(raw)
  return raw.trim() !== '' && Number.isFinite(value) && (key === 'atmosphere' ? value >= 0 : value > 0)
}

/** Display formatting only: calculations continue using the parent's raw strings. */
function display(raw: string, key: Field): string {
  if (!raw.trim()) return 'Not supplied'
  if (!valid(raw, key)) return 'Invalid value'
  const value = Number(raw)
  return key === 'mu' || value >= 1e9 || value > 0 && value < .001
    ? scientific.format(value).replace(/E([+-]?\d+)/, (_, exponent: string) => ` × 10${[...exponent].map(character => superscript[character]).join('')}`)
    : number.format(value)
}

export default function RelayBodyReference({ bodyName, values, reference, onEdit, heading, provenance, children }: RelayBodyReferenceProps) {
  const requiredIssues = fields.filter(field => field.key !== 'soi' && !valid(values[field.key], field.key))
  const invalidSoi = values.soi.trim() !== '' && !valid(values.soi, 'soi')
  const missingSoi = values.soi.trim() === ''

  return <Stack component="section" spacing={1.5} aria-label={`${bodyName} body data`} data-testid="relay-body-reference" sx={commNetPanel}>
    <CommNetSection>
      {heading ?? (!onEdit ? 'Stellar reference data' : reference ? 'Reference body data' : 'Custom body data')}
    </CommNetSection>
    {children}
    {provenance}
    {onEdit && requiredIssues.length > 0 && <Alert severity="warning" sx={{ py: .5, minWidth: 0, ...commNetType.secondary, '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'anywhere' } }}>
      {bodyName} needs valid {requiredIssues.map(field => field.label.toLowerCase()).join(', ')} before relay orbits can be calculated. Enter or correct these values in Advanced mode.
    </Alert>}
    {onEdit && invalidSoi && <Alert severity="warning" sx={{ py: .5, ...commNetType.secondary }}>
      The sphere of influence is invalid. Correct it in Advanced mode to check the outer orbit limit.
    </Alert>}
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: commNetGap.md, m: 0, minWidth: 0 }}>
      {fields.filter(field => onEdit || valid(values[field.key], field.key)).map(field => {
        const raw = values[field.key]
        const hasValue = valid(raw, field.key)
        const exact = hasValue ? `Full value: ${raw} ${field.unit}` : undefined
        const value = <Box component="output" aria-label={field.label} data-testid={`relay-body-reference-${field.key}`}
          aria-description={exact} tabIndex={hasValue ? 0 : undefined}
          sx={{ display: 'block', ...commNetType.heading, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', color: !hasValue && raw.trim() ? 'secondary.main' : 'text.primary', '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: 2 } }}>
          {display(raw, field.key)}{hasValue && <> <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{field.unit}</Box></>}
        </Box>
        return <Box key={field.key} sx={{ minWidth: 0 }}>
          <Typography component="dt" sx={{ ...commNetType.caption, color: 'text.secondary' }}>{field.label}</Typography>
          <Typography component="dd" sx={{ m: 0, mt: commNetGap.xs, minWidth: 0 }}>
            {exact ? <Tooltip describeChild disableInteractive enterTouchDelay={350} leaveTouchDelay={3000} title={<span>{exact}</span>}>{value}</Tooltip> : value}
          </Typography>
        </Box>
      })}
    </Box>
    {onEdit && missingSoi && <Typography sx={{ ...commNetType.secondary, color: 'text.secondary' }}>
      The sphere of influence is not supplied, so the outer orbit limit cannot be checked.
    </Typography>}
    {onEdit && <Button size="small" onClick={onEdit} sx={{ ...commNetAction, alignSelf: 'flex-start' }}>
      Edit in Advanced mode
    </Button>}
  </Stack>
}

export function RelayBodyHelp({ source, radioSources, blockingRadius, stellar, calculationOnly }: {
  source?: DataSource; radioSources: readonly DataSource[]; blockingRadius: string; stellar?: boolean; calculationOnly?: boolean
}) {
  const sources = [...new Map(radioSources.filter(reference => /^commnet-(rss|kerbalism|pbc)-/.test(reference.id)
    && reference.id !== source?.id).map(reference => [reference.id, reference])).values()]
  return <CommNetHelp title="Body field guide">
    <CommNetTopic title="Physical values and precision">
      {stellar ? <Typography>Stellar data uses reference values from the active pack. Browse stars in either mode while retaining the active relay body.</Typography>
        : !calculationOnly && <Typography>Planet and moon selection is shared with Network and Deployment. Edits are saved per body during the planner session.</Typography>}
      {!stellar && <Typography>Body radius is measured from the center to the surface. Atmosphere height is measured above that surface. Gravitational parameter (GM) uses m³/s² and is distinct from surface gravity in m/s². Calculations use every digit entered in Advanced mode.</Typography>}
    </CommNetTopic>
    {!stellar && <CommNetTopic title="Signal and orbit limits">
      <Typography>The sphere of influence measures the body’s region of dominant gravity from its center. Leave it blank if unknown. The outer orbit limit then remains unchecked.</Typography>
      <Typography>Signal blocking uses {blockingRadius}. Surface craft stay on the actual surface. Range multiplier scales radio distances. Choose antenna rules under Radio setup on Network.</Typography>
      <Typography>This model excludes terrain and gravity from other bodies. RealAntennas and RemoteTech are not simulated.</Typography>
    </CommNetTopic>}
    {!calculationOnly && <CommNetTopic title="Body data and radio sources">
      {source ? <Link href={source.url} target="_blank" rel="noreferrer" sx={{ ...commNetType.secondary, overflowWrap: 'anywhere' }}>{source.title}</Link>
        : <Typography>No built-in body source is available. These values are supplied by you.</Typography>}
      {sources.map(reference => <Link key={reference.id} href={reference.url} target="_blank" rel="noreferrer" sx={{ ...commNetType.secondary, overflowWrap: 'anywhere' }}>{reference.title}</Link>)}
    </CommNetTopic>}
  </CommNetHelp>
}
