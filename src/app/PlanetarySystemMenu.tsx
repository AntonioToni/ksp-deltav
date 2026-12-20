import { useState } from 'react'
import { Box, Button, Fade, ListSubheader, Menu, MenuItem } from '@mui/material'
import CheckRounded from '@mui/icons-material/CheckRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import ExtensionOutlined from '@mui/icons-material/ExtensionOutlined'
import { surfaces } from '../theme'
import type { PlanetPack } from '../types/planner'
import { builtInConfigurations, changeBaseConfiguration, planetPacks, primaryPlanetPacks } from '../data/planetPacks'

interface Props {
  pack: PlanetPack
  availablePacks: readonly PlanetPack[]
  onSelect: (id: string) => void
  onManage: () => void
}

export default function PlanetarySystemMenu({ pack, availablePacks, onSelect, onManage }: Props) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const open = !!anchor
  const quick = primaryPlanetPacks.map(base => {
    const id = changeBaseConfiguration(pack.id, base.id)
    return { base, option: planetPacks.find(candidate => candidate.id === id) ?? base }
  })
  const other = availablePacks.filter(option => !quick.some(({ option: quickOption }) => quickOption.id === option.id))
  const remainingBuiltIns = other.filter(option => planetPacks.some(candidate => candidate.id === option.id))
  const installed = other.filter(option => !planetPacks.some(candidate => candidate.id === option.id))
  const configuration = builtInConfigurations.find(candidate => candidate.pack.id === pack.id)
  const shortName = pack.shortName ?? pack.name
  const wormholesOff = configuration?.settings?.wormholes === false

  function item(option: PlanetPack, base?: PlanetPack) {
    const current = pack.id === option.id
    return <MenuItem key={option.id} role="menuitemradio" aria-checked={current} selected={current}
      data-base-system={base?.shortName} onClick={() => { setAnchor(null); onSelect(option.id) }}
      sx={{ gap: 1, whiteSpace: 'normal', overflowWrap: 'anywhere', fontSize: 14 }}>
      <CheckRounded aria-hidden="true" sx={{ fontSize: 17, color: 'primary.light', visibility: current ? 'visible' : 'hidden' }} />
      <Box component="span">{base?.id === option.id && base.shortName && !option.name.startsWith(base.shortName)
        ? `${base.shortName} · ${option.name}` : option.name}</Box>
    </MenuItem>
  }

  return <>
    <Button id="planetary-system" aria-label="Planetary system, planet packs & add-ons" aria-haspopup="menu"
      aria-expanded={open} aria-controls={open ? 'planetary-configurations' : undefined}
      aria-description={pack.name} title={pack.name} onClick={event => setAnchor(event.currentTarget)}
      sx={{ minHeight: 44, px: { xs: .75, sm: 1.25 }, gap: .5, fontSize: { xs: 13, sm: 14 },
        lineHeight: 1.2, minWidth: 44, maxWidth: { xs: '34vw', sm: 184, xl: 240 }, borderRadius: 1,
        color: 'text.secondary', border: '1px solid', borderColor: 'divider' }}>
      <Box component="span" sx={{ minWidth: 0, textAlign: 'left', whiteSpace: 'nowrap' }}>
        <Box component="span" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shortName}</Box>
        {wormholesOff && <Box component="span" sx={{ display: 'block', fontSize: 10 }}>Wormholes off</Box>}
      </Box>
      <ExpandMoreRounded sx={{ fontSize: 15, flexShrink: 0, '@media (max-width: 359px)': { fontSize: 12 } }} />
    </Button>
    <Menu variant="menu" anchorEl={anchor} open={open} onClose={() => setAnchor(null)}
      slots={{ transition: Fade }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{ paper: { sx: { width: 322, scrollPaddingBottom: '48px' } }, list: {
        id: 'planetary-configurations', 'aria-label': 'Planetary configurations',
        sx: { '& .MuiMenuItem-root': { minHeight: 44 } },
      } }}>
      <ListSubheader role="presentation" disableSticky sx={{ lineHeight: 2, bgcolor: 'transparent' }}>Quick switch</ListSubheader>
      {quick.map(({ base, option }) => item(option, base))}
      <ListSubheader role="presentation" disableSticky sx={{ lineHeight: 2, bgcolor: 'transparent' }}>Other built-in configurations</ListSubheader>
      {remainingBuiltIns.map(option => item(option))}
      {installed.length > 0 && <ListSubheader role="presentation" disableSticky sx={{ lineHeight: 2, bgcolor: 'transparent' }}>Installed packs</ListSubheader>}
      {installed.map(option => item(option))}
      <MenuItem onClick={() => { setAnchor(null); onManage() }}
        sx={{ gap: 1, fontSize: 14, position: 'sticky', bottom: 0, zIndex: 2,
          borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.overlay,
          '&:hover, &.Mui-focusVisible': { bgcolor: surfaces.selected } }}>
        <ExtensionOutlined sx={{ fontSize: 17 }} />Manage planet packs
      </MenuItem>
    </Menu>
  </>
}
