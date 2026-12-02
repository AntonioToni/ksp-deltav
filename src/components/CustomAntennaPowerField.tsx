import { useId, useState } from 'react'
import { Box, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { groupCommNetDecimal, shiftCommNetDecimal } from '../utils/commNetNumberInput'
import CommNetNumberField from './CommNetNumberField'
import { commNetField, commNetGap, commNetType } from './commNetStyles'

const units = ['m', 'km', 'Mm', 'Gm', 'Tm'] as const
type Unit = typeof units[number]
const places = (unit: Unit) => units.indexOf(unit) * 3

export default function CustomAntennaPowerField({ label, metres, onChange, helperText }: {
  label: string; metres: string; onChange: (value: string) => void; helperText: string
}) {
  const id = useId()
  const [unit, setUnit] = useState<Unit>(() => units.findLast(candidate => Number(metres) >= 10 ** places(candidate)) ?? 'm')
  const [draft, setDraft] = useState(() => shiftCommNetDecimal(metres, -places(unit)) ?? metres)
  const numeric = Number(metres)
  const valid = numeric > 0 && numeric <= 1e18
  const equivalent = shiftCommNetDecimal(metres, 0)
  const raw = equivalent !== null && Number.isFinite(numeric) ? `${groupCommNetDecimal(equivalent)} m` : '—'
  return <Stack spacing={.5}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 88px', gap: commNetGap.sm }}>
      <CommNetNumberField grouped label={label} value={draft} min={Number.MIN_VALUE} error={draft !== '' && !valid} descriptionId={`${id}-metres ${id}-help`}
        onChange={value => {
          setDraft(value)
          onChange(shiftCommNetDecimal(value, places(unit)) ?? '')
        }} />
      <TextField select size="small" label="Power unit" value={unit} sx={commNetField}
        onChange={event => {
          const next = event.target.value as Unit
          setUnit(next)
          if (equivalent !== null) setDraft(shiftCommNetDecimal(metres, -places(next)) ?? draft)
        }}>
        {units.map(candidate => <MenuItem key={candidate} value={candidate}>{candidate}</MenuItem>)}
      </TextField>
    </Box>
    <Typography component="output" id={`${id}-metres`} aria-label="Equivalent antenna power in metres" aria-live="off"
      sx={{ ...commNetType.secondary, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
      {raw}
    </Typography>
    <Typography id={`${id}-help`} sx={{ ...commNetType.caption, color: draft !== '' && !valid ? 'error.main' : 'text.secondary' }}>
      {draft !== '' && !valid ? 'Enter a rating greater than 0 and up to 10¹⁸ m.' : helperText}
    </Typography>
  </Stack>
}
