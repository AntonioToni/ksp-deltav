import { Button, Stack, TextField, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { signalAction, signalField, signalType } from '../signalsStyles'

export interface RelayPlacementDraft {
  id?: number
  session: string
  radius: string
  phase: string
}

export default function OrbitalRelayPlacement({ draft, change, parent, status, valid, confirm, cancel }: {
  draft: RelayPlacementDraft
  change: (draft: RelayPlacementDraft) => void
  parent?: string
  status: ReactNode
  valid: boolean
  confirm: () => void
  cancel: () => void
}) {
  return <Stack component="form" aria-label="Orbital relay placement" spacing={1} sx={{ px: 1.25, pb: 1.25 }} onSubmit={event => {
    event.preventDefault()
    if (valid) confirm()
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
    <Stack direction="row" sx={{ gap: .75, flexWrap: 'wrap', '& button': { minHeight: { xs: 44, sm: 34 } } }}>
      <Button sx={signalAction} type="submit" disabled={!valid}>{draft.id === undefined ? 'Confirm placement' : 'Confirm orbit edit'}</Button>
      <Button sx={signalAction} onClick={cancel}>Cancel</Button>
    </Stack>
  </Stack>
}
