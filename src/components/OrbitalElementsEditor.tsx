import { Box, Button, MenuItem, Stack, TextField } from '@mui/material'
import { signalAction, signalDisclosureContent, signalDisclosurePanel, signalField, signalType } from './signalsStyles'
import CommNetNumberField from './CommNetNumberField'
import type { OrbitalBody, OrbitalElements } from '../types/orbital'
import { orbitalDraftValue, orbitalElementFields, validOrbitalDraft, type OrbitalOverrideDrafts } from '../utils/orbitalOverrides'

interface Props {
  bodies: readonly OrbitalBody[]
  bodyAId: string
  bodyBId: string
  drafts: OrbitalOverrideDrafts
  selection: string
  onSelectionChange: (selection: string) => void
  onChange: (bodyId: string, key: keyof OrbitalElements, value: string) => void
  onRestore: (bodyId?: string) => void
}

const bodyOptionPrefix = 'body:'

export default function OrbitalElementsEditor({ bodies, bodyAId, bodyBId, drafts, selection, onSelectionChange, onChange, onRestore }: Props) {
  // Encode authored IDs separately from the endpoint shortcut values.
  const selectedBodyId = selection.startsWith(bodyOptionPrefix) ? selection.slice(bodyOptionPrefix.length) : undefined
  const selectedOption = selectedBodyId === bodyAId ? 'a' : selectedBodyId === bodyBId ? 'b' : selection
  const bodyId = selectedOption === 'a' ? bodyAId : selectedOption === 'b' ? bodyBId : selectedBodyId
  const body = bodies.find(candidate => candidate.id === bodyId)
  const draft = body ? drafts.get(body.id) : undefined
  return <Box component="details" sx={signalDisclosurePanel}>
    <Box component="summary">Orbital elements and overrides{drafts.size > 0 ? ' · customized' : ''}</Box>
    <Stack spacing={1.5} sx={signalDisclosureContent}>
      <TextField select fullWidth size="small" label="Orbital data body" value={selectedOption} onChange={event => onSelectionChange(event.target.value)} sx={signalField}>
        <MenuItem value="a" sx={signalType.body}>A · {bodies.find(candidate => candidate.id === bodyAId)?.name ?? 'Endpoint A'}</MenuItem>
        <MenuItem value="b" sx={signalType.body}>B · {bodies.find(candidate => candidate.id === bodyBId)?.name ?? 'Endpoint B'}</MenuItem>
        {bodies.filter(candidate => candidate.parentBodyId !== null && candidate.id !== bodyAId && candidate.id !== bodyBId)
          .map(candidate => <MenuItem key={candidate.id} value={bodyOptionPrefix + candidate.id} sx={signalType.body}>{candidate.name ?? candidate.id}</MenuItem>)}
      </TextField>
      {body && <Box sx={{
        display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 1, rowGap: 1.5,
        '@media (max-width: 359px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
      }}>
        {orbitalElementFields.map(field => {
          const value = orbitalDraftValue(body, field.key, drafts)
          const edited = draft?.[field.key] !== undefined
          const invalid = edited && !validOrbitalDraft(field.key, value)
          const positive = field.key === 'semiMajorAxisM' || field.key === 'periodS'
          return <CommNetNumberField key={field.key} label={field.label} value={value} error={invalid} unit={field.unit}
            grouped={positive || field.key === 'epochS'} min={positive ? Number.MIN_VALUE : undefined}
            onChange={next => onChange(body.id, field.key, next)}
            helperText={invalid ? field.key === 'eccentricity' ? 'Use 0 ≤ e < 1.' : field.key === 'inclinationDeg' ? 'Use 0–180°.' : 'Enter a finite, valid value.' : value === '' ? 'Unknown in source' : undefined} />
        })}
      </Box>}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: .5 }}>
        <Button size="small" disabled={!draft} onClick={() => { if (body) onRestore(body.id) }} sx={signalAction}>Restore this body</Button>
        <Button size="small" disabled={drafts.size === 0} onClick={() => onRestore()} sx={signalAction}>Restore all orbital data</Button>
      </Stack>
    </Stack>
  </Box>
}
