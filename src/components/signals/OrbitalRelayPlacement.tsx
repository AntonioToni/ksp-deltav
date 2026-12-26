import { MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { signalField, signalType } from '../signalsStyles'

export interface RelayPlacementDraft {
  id?: number
  session: string
  radius: string
  phase: string
}

export default function OrbitalRelayPlacement({ draft, change, parent, status, valid, confirm, radii }: {
  draft: RelayPlacementDraft
  change: (draft: RelayPlacementDraft) => void
  parent?: string
  status: ReactNode
  valid: boolean
  confirm: () => void
  radii: { id: number; label: string; radius: string }[]
}) {
  return <Stack role="group" aria-label="Orbital relay placement" spacing={1} sx={{ px: 1.25, pb: 1.25 }}
    onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && valid) {
        event.preventDefault()
        confirm()
      }
    }}>
    <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
      <Typography sx={signalType.heading}>{draft.id === undefined ? 'Place relay' : 'Edit orbital relay'}</Typography>
      {parent && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{parent} · Circular prograde</Typography>}
    </Stack>
    <Stack direction="row" sx={{ alignItems: 'start', gap: 1 }}>
      <TextField size="small" label="Orbital radius (Gm)" value={draft.radius}
        onChange={event => change({ ...draft, radius: event.target.value })} sx={{ ...signalField, flex: 1 }}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
      <TextField size="small" label="Phase (°)" value={draft.phase}
        onChange={event => change({ ...draft, phase: event.target.value })} sx={{ ...signalField, flex: 1 }}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
    </Stack>
    <Typography role="status" sx={{ ...signalType.caption, minHeight: '1.4em', color: valid ? 'text.secondary' : 'warning.light' }}>{status}</Typography>
    {radii.length > 0 && <TextField select size="small" label="Reuse orbit radius" value=""
      onChange={event => {
        const selected = radii.find(item => String(item.id) === event.target.value)
        if (selected) change({ ...draft, radius: selected.radius })
      }} sx={{ ...signalField, maxWidth: 240 }}>
      {radii.map(item => <MenuItem key={item.id} value={String(item.id)}>{item.label}</MenuItem>)}
    </TextField>}
  </Stack>
}
