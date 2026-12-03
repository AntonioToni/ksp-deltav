import { useId, useState } from 'react'
import { Box, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { groupCommNetDecimal } from '../utils/commNetNumberInput'
import CommNetNumberField from './CommNetNumberField'
import { commNetField, commNetGap, commNetType } from './commNetStyles'

interface Props {
  label: string
  unitLabel: string
  units: readonly string[]
  value: string
  fromBase: (value: string, places: number) => string | null
  toBase: (value: string, places: number) => string | null
  onChange: (value: string) => void
  min: number
  max: number
  errorText: string
  hint?: string
  readoutLabel?: string
  placeholder?: string
}

export default function CommNetUnitField({ label, unitLabel, units, value, fromBase, toBase, onChange,
  min, max, errorText, hint, readoutLabel, placeholder }: Props) {
  const id = useId()
  const equivalent = fromBase(value, 0)
  const [unitIndex, setUnitIndex] = useState(() => {
    const largest = units.findLastIndex((_, index) => Number(equivalent) >= 10 ** (index * 3))
    return Math.max(0, largest)
  })
  const [draft, setDraft] = useState(() => fromBase(value, unitIndex * 3) ?? value)
  const numeric = Number(value)
  const invalid = draft !== '' && (value === '' || !Number.isFinite(numeric) || numeric < min || numeric > max)
  const supplied = equivalent !== null && Number.isFinite(numeric)
  const help = invalid ? errorText : hint
  const descriptionId = [readoutLabel && `${id}-value`, help && `${id}-help`].filter(Boolean).join(' ')

  return <Stack spacing={.5}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 88px', gap: commNetGap.sm }}>
      <CommNetNumberField grouped label={label} value={draft} min={min} error={invalid} descriptionId={descriptionId} placeholder={placeholder}
        onChange={next => {
          setDraft(next)
          onChange(next === '' ? '' : toBase(next, unitIndex * 3) ?? 'NaN')
        }} />
      <TextField select size="small" label={unitLabel} value={unitIndex} sx={commNetField}
        onChange={event => {
          const next = Number(event.target.value)
          setUnitIndex(next)
          if (equivalent !== null) setDraft(fromBase(value, next * 3) ?? draft)
        }}>
        {units.map((unit, index) => <MenuItem key={unit} value={index} sx={commNetType.body}>{unit}</MenuItem>)}
      </TextField>
    </Box>
    {readoutLabel && <Typography component="output" id={`${id}-value`} aria-label={readoutLabel} aria-live="off"
      sx={{ ...commNetType.secondary, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
      {supplied ? `${groupCommNetDecimal(equivalent)} ${units[0]}` : '—'}
    </Typography>}
    {help && <Typography id={`${id}-help`} sx={{ ...commNetType.caption, color: invalid ? 'error.main' : 'text.secondary' }}>{help}</Typography>}
  </Stack>
}
