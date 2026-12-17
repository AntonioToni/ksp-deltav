import { useLayoutEffect, useRef } from 'react'
import { Box, Button } from '@mui/material'
import AltRouteRounded from '@mui/icons-material/AltRouteRounded'
import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import CellTowerRounded from '@mui/icons-material/CellTowerRounded'
import TimelineRounded from '@mui/icons-material/TimelineRounded'
import PublicRounded from '@mui/icons-material/PublicRounded'
import { routes, workspaces, type Route } from '../build/plannerRoutes'
import { surfaces } from '../theme'
import { workspaceSheets } from '../responsive'
import { routeLink } from './navigation'

const icons = {
  mission: AltRouteRounded, network: SatelliteAltRounded, signals: CellTowerRounded,
  timeline: TimelineRounded, bodies: PublicRounded,
}

export default function WorkspaceNavigation({ route, suffix }: { route?: Route; suffix: string }) {
  const active = useRef<HTMLAnchorElement>(null)
  const previous = useRef(route)
  useLayoutEffect(() => {
    // The compatibility dialog manages its own focus and returns to its opener.
    if (previous.current !== route && !(previous.current === 'commnet' && route === 'mission')) {
      active.current?.focus({ preventScroll: true })
    }
    previous.current = route
  }, [route])
  return <Box component="nav" aria-label="Workspaces" sx={{
    display: 'flex', justifyContent: 'center', order: 1, flexBasis: '100%', gap: .375,
    borderTop: '1px solid', borderColor: 'divider', minWidth: 0, bgcolor: surfaces.header,
    '@media (min-width: 1200px)': { order: 0, flexBasis: 'auto', borderTop: 0 },
    [workspaceSheets]: { display: 'grid', gap: 0, gridTemplateColumns: 'repeat(5, minmax(44px, 1fr))' },
  }}>
    {workspaces.map(id => {
      const current = route === id
      const { label } = routes[id]
      const Icon = icons[id]
      return <Button key={id} component="a" {...routeLink(id, suffix)} ref={current ? active : undefined}
        aria-label={label} aria-current={current ? 'page' : undefined} sx={{
          color: current ? 'primary.light' : 'text.secondary', fontSize: 14, fontWeight: current ? 700 : 500, borderRadius: 1,
          minHeight: 44, minWidth: 44, px: { sm: 1.75, lg: 1.5, xl: 2 }, lineHeight: 1.2, whiteSpace: 'nowrap',
          borderBottom: '2px solid', borderColor: current ? 'primary.main' : 'transparent',
          bgcolor: current ? surfaces.selected : undefined,
          '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -3 },
          '&:hover': { bgcolor: surfaces.selected, color: 'text.primary' },
          [workspaceSheets]: {
            borderRadius: 0, flexDirection: 'column', fontSize: 12, px: 0, py: .75, gap: .375,
            borderBottom: 0, boxShadow: current ? 'inset 0 2px currentColor' : undefined,
            '@media (min-width: 600px)': { flexDirection: 'row', fontSize: 14, gap: .75 },
            '@media (max-width: 359px)': { fontSize: 11 },
            '@media (max-height: 500px)': { py: 0 },
          },
        }}>
        <Icon sx={{ display: 'none', fontSize: 20, [workspaceSheets]: { display: 'block' } }} />
        {id === 'network' ? <>Network<Box component="span" sx={{ whiteSpace: 'pre', [workspaceSheets]: { display: 'none' } }}> &amp; Deployment</Box></> : label}
      </Button>
    })}
  </Box>
}
