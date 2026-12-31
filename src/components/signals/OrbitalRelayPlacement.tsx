import { MenuItem, Stack, TextField, Typography } from '@mui/material'
import { useLayoutEffect, useRef } from 'react'
import type { RadioPlanning, SignalPlanning } from '../../planning/state'
import { signalField, signalType } from '../signalsStyles'
import { formatOrbitalCoordinate } from '../../utils/orbitalRelay'

export interface RelayPlacementDraft {
  id?: number
  session: string
  proposal?: Readonly<{ epochS: number; session: number; signals: SignalPlanning; radio: RadioPlanning }>
  count: number
  antenna: string
  radius: string
  angle: string
  radiusM?: number
  angleRad?: number
  changed: boolean
}

export default function OrbitalRelayPlacement({ draft, change, parent, status, valid, confirm, radii, slots, antennas }: {
  draft: RelayPlacementDraft
  change: (draft: RelayPlacementDraft) => void
  parent?: string
  status: string | undefined
  valid: boolean
  confirm: () => void
  radii: { id: number; label: string; radiusM: number }[]
  slots: number
  antennas: readonly { id: string; name: string }[]
}) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [])
  const creation = draft.id === undefined
  const coordinateField = { ...signalField, width: { xs: 'calc(50% - 4px)', sm: 148 }, minWidth: 0 }
  return <Stack ref={panel} tabIndex={-1} role="group" aria-label="Orbital relay placement" spacing={1}
    sx={{ px: 1.25, pt: .5, pb: 1.25 }}
    onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && valid) {
        event.preventDefault()
        confirm()
      }
    }}>
    <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
      <Typography sx={signalType.heading}>{creation ? 'Place orbital relays' : 'Edit orbital relay'}</Typography>
      {parent && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{parent} · Circular prograde</Typography>}
    </Stack>
    <Stack direction="row" sx={{ alignItems: 'start', gap: 1, flexWrap: 'wrap' }}>
      {creation && <TextField select size="small" label="Relay count" value={draft.count}
        onChange={event => change({ ...draft, count: Number(event.target.value) })}
        sx={{ ...signalField, width: { xs: 'calc(50% - 4px)', sm: 112 } }}>
        {Array.from({ length: slots }, (_, index) => <MenuItem key={index} value={index + 1}>
          {index + 1} {index === 0 ? 'relay' : 'relays'}
        </MenuItem>)}
      </TextField>}
      {creation && <TextField select size="small" label="Relay antenna" value={draft.antenna}
        onChange={event => change({ ...draft, antenna: event.target.value })}
        sx={{ ...signalField, width: { xs: 'calc(50% - 4px)', sm: 156 } }}>
        {antennas.map(antenna => <MenuItem key={antenna.id} value={antenna.id}>{antenna.name}</MenuItem>)}
      </TextField>}
      <TextField size="small" label="Orbital radius (Gm)" value={draft.radius}
        onChange={event => change({ ...draft, radius: event.target.value, radiusM: undefined, changed: true })}
        sx={coordinateField} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
      <TextField size="small" label="Orbital angle (°)" value={draft.angle}
        onChange={event => change({ ...draft, angle: event.target.value, angleRad: undefined, changed: true })}
        sx={coordinateField} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
      {radii.length > 0 && <TextField select size="small" label="Reuse orbit radius" value=""
        onChange={event => {
          const selected = radii.find(item => String(item.id) === event.target.value)
          if (selected) change({ ...draft, radius: formatOrbitalCoordinate(selected.radiusM / 1e9, 3), radiusM: selected.radiusM, changed: true })
        }} sx={{ ...signalField, width: { xs: '100%', sm: 176 } }}>
        {radii.map(item => <MenuItem key={item.id} value={String(item.id)}>{item.label}</MenuItem>)}
      </TextField>}
    </Stack>
    <Typography role="status" sx={{ ...signalType.caption, minHeight: '1.4em', color: valid ? 'text.secondary' : 'warning.light' }}>{status}</Typography>
    {valid && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Results show the current plan until you confirm.</Typography>}
  </Stack>
}
