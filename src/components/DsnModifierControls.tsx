import { Alert, Button, Checkbox, FormControlLabel, InputAdornment, TextField, Typography } from '@mui/material'
import { MAX_DSN_MODIFIER } from '../data/radioProfiles'
import { commNetField, commNetTouchField } from './commNetStyles'

interface DsnModifierControlsProps {
  value: string
  onChange: (value: string) => void
  networkStyle?: boolean
  pbc?: boolean
}

export function DsnModifierWarning({ onEdit }: { onEdit?: () => void }) {
  return <Alert severity="warning" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>Enter a valid DSN modifier to calculate ground-station links and automatic Kerbalism transmission efficiency.</Typography>
    {onEdit && <Button size="small" onClick={onEdit} sx={{ mt: .5, minHeight: 32, fontSize: 12 }}>Edit DSN modifier in Advanced mode</Button>}
  </Alert>
}

export function OpmDsnControl({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return <FormControlLabel control={<Checkbox size="small" checked={checked} onChange={event => onChange(event.target.checked)} />}
    label={<Typography sx={{ fontSize: 13 }}>OPM + CustomBarnKit DSN
      <Typography component="span" sx={{ display: 'block', fontSize: 12, color: 'text.secondary' }}>Adds level 4 (2 Tm). Requires CustomBarnKit and no GPP.</Typography>
    </Typography>} />
}

export default function DsnModifierControls({ value, onChange, networkStyle, pbc = true }: DsnModifierControlsProps) {
  const modifier = value.trim() === '' ? NaN : Number(value)
  const invalid = !Number.isFinite(modifier) || modifier <= 0 || modifier > MAX_DSN_MODIFIER
  return <TextField fullWidth size="small" type="number" label="DSN modifier" value={value}
    error={invalid} onChange={event => onChange(event.target.value)}
    helperText={invalid ? `Enter a multiplier greater than 0, up to ${MAX_DSN_MODIFIER}.` : [
      'Match your save’s DSN Modifier.', pbc && 'PBC recommends 0.35×.',
      !networkStyle && 'This scales DSN presets only. Custom effective powers stay as entered.',
    ].filter(Boolean).join(' ')}
    slotProps={{
      htmlInput: { 'aria-label': 'DSN modifier', min: Number.MIN_VALUE, max: MAX_DSN_MODIFIER, step: 'any' },
      input: { endAdornment: <InputAdornment position="end"><Typography sx={{ fontSize: 13 }}>×</Typography></InputAdornment> },
    }} sx={networkStyle ? commNetField : {
      minWidth: 0, mt: .5, ...commNetTouchField,
      '& .MuiInputBase-root': { fontSize: 13, minHeight: 40 },
      '& .MuiInputLabel-root': { fontSize: 16 },
      '& .MuiOutlinedInput-notchedOutline legend': { fontSize: 12 },
      '& .MuiFormHelperText-root': { mx: 0, fontSize: 12, lineHeight: 1.4 },
    }} />
}
