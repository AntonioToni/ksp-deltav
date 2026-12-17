import { useLayoutEffect, useRef, useState } from 'react'
import { Box, Button, Menu, MenuItem, useMediaQuery } from '@mui/material'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import { routes, workspaces, type Route } from '../build/plannerRoutes'
import { surfaces } from '../theme'
import { routeLink } from './navigation'

export default function WorkspaceNavigation({ route, suffix }: { route?: Route; suffix: string }) {
  const compact = useMediaQuery('(max-width: 399px), (max-width: 1279px) and (max-height: 500px)')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const active = useRef<HTMLAnchorElement>(null)
  const previous = useRef(route)
  useLayoutEffect(() => {
    // The compatibility dialog manages its own focus and returns to its opener.
    if (previous.current !== route && !(previous.current === 'commnet' && route === 'mission')) {
      const destination = trigger.current ?? active.current
      destination?.focus({ preventScroll: true })
    }
    previous.current = route
  }, [route])
  if (compact) return <Box component="nav" aria-label="Workspaces">
    <Button ref={trigger} aria-haspopup="menu" aria-expanded={!!anchor} aria-label="Switch workspace" aria-description={route && routes[route].label}
      onClick={event => setAnchor(event.currentTarget)} endIcon={<ExpandMoreRounded />}
      sx={{ minHeight: { xs: 44, sm: 38 }, minWidth: 44, p: .5, fontSize: 13, bgcolor: surfaces.control,
        '@media (max-width: 599px)': { flexDirection: 'column', px: 0, py: 0, fontSize: 10, lineHeight: 1.2,
          '& .MuiButton-endIcon': { m: 0 } },
      }}>
      {route === 'network' ? 'Network' : route && routes[route].label}
    </Button>
    <Menu transitionDuration={0} open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}
      slotProps={{ list: { 'aria-label': 'Workspaces', sx: { '& .MuiMenuItem-root': { minHeight: 44 } } } }}>
      {workspaces.map(id => {
        const { href, onClick } = routeLink(id, suffix)
        return <MenuItem key={id} component="a" href={href} onClick={event => { onClick(event); setAnchor(null) }}
          selected={id === route} aria-current={id === route ? 'page' : undefined}>
          {routes[id].label}
        </MenuItem>
      })}
    </Menu>
  </Box>
  return <Box component="nav" aria-label="Workspaces" sx={{
    display: 'flex', justifyContent: { xs: 'space-between', sm: 'center' }, order: 1, flexBasis: '100%',
    borderTop: '1px solid', borderColor: 'divider', minWidth: 0,
    '@media (min-width: 1280px)': { order: 0, flex: '1 0 auto', borderTop: 0, justifyContent: 'flex-start' },
  }}>
    {workspaces.map(id => {
      const current = route === id
      const { label } = routes[id]
      return <Button key={id} component="a" {...routeLink(id, suffix)} ref={current ? active : undefined}
        aria-label={label} aria-current={current ? 'page' : undefined} sx={{
          color: current ? 'primary.light' : 'text.secondary', fontSize: { xs: 12, sm: 14 }, borderRadius: 0,
          minHeight: 44, minWidth: 44, px: { xs: .5, sm: 1.75, lg: 1, xl: 1.75 }, lineHeight: 1.2, whiteSpace: 'nowrap',
          borderBottom: '2px solid', borderColor: current ? 'primary.main' : 'transparent',
          bgcolor: current ? surfaces.control : undefined,
          '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -3 },
          '&:hover': { bgcolor: surfaces.selected, color: 'text.primary' },
        }}>
        {id === 'network' ? <>Network<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, whiteSpace: 'pre' }}> &amp; Deployment</Box></> : label}
      </Button>
    })}
  </Box>
}
