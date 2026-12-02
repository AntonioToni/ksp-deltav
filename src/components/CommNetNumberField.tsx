import { useState } from 'react'
import { InputAdornment, TextField, Typography } from '@mui/material'
import { groupCommNetDecimal, parseCommNetDraft } from '../utils/commNetNumberInput'
import { commNetField, commNetType } from './commNetStyles'

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  unit?: string
  unitSize?: number
  min?: number
  max?: number
  grouped?: boolean
  error?: boolean
  helperText?: string
  descriptionId?: string
  placeholder?: string
}

function replaceTextPreservingSelection(input: HTMLInputElement, next: string) {
  if (next === input.value) return
  const offset = (index: number) => input.value.slice(0, index).trimStart().replaceAll(',', '').length
  const start = offset(input.selectionStart ?? 0)
  const end = offset(input.selectionEnd ?? 0)
  const direction = input.selectionDirection ?? 'none'
  input.value = next
  input.setSelectionRange(start, end, direction)
}

export default function CommNetNumberField({ label, value, onChange, unit, unitSize, min, max, grouped, error, helperText, descriptionId, placeholder }: Props) {
  const [focused, setFocused] = useState(false)
  const parsed = Number(value)
  const invalid = error ?? (value !== '' && (!Number.isFinite(parsed) || min !== undefined && parsed < min || max !== undefined && parsed > max))

  return <TextField fullWidth size="small" type={grouped ? 'text' : 'number'} label={label}
    value={grouped && !focused ? groupCommNetDecimal(value) : value}
    error={invalid} helperText={helperText} placeholder={placeholder} sx={commNetField}
    onFocus={grouped ? event => {
      const input = event.target as HTMLInputElement
      // The browser may finish a click or Select All after dispatching focus.
      queueMicrotask(() => {
        if (input.ownerDocument.activeElement !== input) return
        replaceTextPreservingSelection(input, input.value.replaceAll(',', ''))
        setFocused(true)
      })
    } : undefined}
    onBlur={grouped ? () => setFocused(false) : undefined}
    onChange={event => {
      const input = event.target as HTMLInputElement
      const next = grouped ? parseCommNetDraft(input.value) : input.value
      if (next === null) return
      // A grouped paste is normalized once. Ordinary edits leave the native caret alone.
      if (grouped) replaceTextPreservingSelection(input, next)
      onChange(next)
    }}
    slotProps={{
      htmlInput: grouped ? {
        'aria-label': label,
        ...(descriptionId ? { 'aria-describedby': descriptionId } : {}),
        // Some mobile decimal keyboards have no minus key.
        inputMode: min !== undefined && min >= 0 ? 'decimal' : 'text',
      } : { 'aria-label': label, min, max, step: 'any' },
      input: unit ? { endAdornment: <InputAdornment position="end"><Typography sx={unitSize ? { fontSize: unitSize } : commNetType.caption}>{unit}</Typography></InputAdornment> } : undefined,
    }} />
}
