import { Box, ListSubheader, MenuItem, TextField } from '@mui/material'
import type { ReactNode } from 'react'
import type { groupCelestialBodyOptions } from '../utils/celestialBodyOptions'
import CelestialBodyImage from './CelestialBodyImage'
import { commNetField, commNetGap, commNetType } from './commNetStyles'

interface Props {
  packId: string
  systems: ReturnType<typeof groupCelestialBodyOptions>
  eligibleBodies: readonly { id: string }[]
  value: string
  label: string
  accessibleLabel?: string
  endpoint?: 'a' | 'b'
  onChange: (bodyId: string) => void
}

const row = { display: 'flex', alignItems: 'center', gap: commNetGap.sm, minWidth: 0 } as const
const icon = { width: 28, height: 28, flexShrink: 0, display: 'grid', placeItems: 'center' } as const

// Select clones each child with option props. System labels are never interactive.
function SystemHeading({ children }: { children: ReactNode }) {
  return <ListSubheader role="presentation" disableSticky sx={{ ...commNetType.secondary, px: 2, py: .5, fontWeight: 500 }}>
    {children}
  </ListSubheader>
}

export default function CommNetBodySelect({ packId, systems, eligibleBodies, value, label, accessibleLabel, endpoint, onChange }: Props) {
  const eligible = new Set(eligibleBodies.map(body => body.id))
  const visibleSystems = systems.map(system => ({ ...system, options: system.options.filter(({ body }) => eligible.has(body.id)) }))
    .filter(({ options }) => options.length)
  const selected = visibleSystems.flatMap(({ options }) => options).find(({ body }) => body.id === value)?.body

  return <TextField select fullWidth size="small" label={label} data-signal-body={endpoint} value={value}
    onChange={event => onChange(event.target.value)} sx={{ ...commNetField, '& .MuiSelect-select': { ...commNetField['& .MuiSelect-select'], py: commNetGap.xs } }}
    slotProps={{ select: {
      SelectDisplayProps: accessibleLabel ? { 'aria-label': accessibleLabel, 'aria-labelledby': undefined } : undefined,
      MenuProps: { slotProps: { paper: { sx: { maxHeight: '56dvh', maxWidth: 'min(360px, calc(100vw - 32px))' } } } },
      renderValue: () => selected && <Box component="span" sx={row}>
        <Box component="span" sx={icon}><CelestialBodyImage packId={packId} body={selected} size={28} /></Box>
        <Box component="span" title={selected.name} sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{selected.name}</Box>
      </Box>,
    } }}>
    {visibleSystems.flatMap(({ root, options }) => [
      ...(root && visibleSystems.length > 1 && !eligible.has(root.id) ? [<SystemHeading key={root.id}>{root.name}</SystemHeading>] : []),
      ...options.map(({ body, parent, depth }) => {
        const showParent = depth > 0 && parent && !eligible.has(parent.id)
        return <MenuItem key={body.id} value={body.id} aria-label={body.name} aria-description={parent && `Orbits ${parent.name}`}
          sx={{ ...commNetType.body, ...row, minHeight: 44, fontWeight: body.kind === 'planet' || body.kind === 'star' ? 500 : 400, pl: `${16 + Math.min(depth, 2) * 21}px`, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
          <Box component="span" sx={icon}><CelestialBodyImage packId={packId} body={body} size={28} lazy /></Box>
          <Box component="span" sx={{ minWidth: 0 }}>
            {body.name}
            {showParent && <Box component="span" aria-hidden="true" sx={{ ...commNetType.caption, color: 'text.secondary', display: 'block' }}>{parent.name}</Box>}
          </Box>
        </MenuItem>
      }),
    ])}
  </TextField>
}
