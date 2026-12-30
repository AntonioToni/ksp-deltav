import type { MouseEvent } from 'react'
import { ListSubheader, Menu, MenuItem } from '@mui/material'
import type { ChartProps, Lane } from './types'
import { stamp } from './clock'
import type { Dated } from './viewport'

export type ChartTarget = {
  left: number
  top: number
  lane: Lane
  hits: Dated[]
  proposed: number
  anchor: number
  trigger: HTMLButtonElement
}

export function ChartMenu({ target, calendar, retarget, close, choose, edit, add, zoom }: {
  target: ChartTarget
  calendar: ChartProps['calendar']
  retarget: (event: MouseEvent<HTMLElement>) => void
  close: () => void
  choose: () => void
  edit: () => void
  add: () => void
  zoom?: () => void
}) {
  const { left, top, hits, lane, proposed } = target
  const date = stamp(proposed, calendar)
  const label = lane.title + ' · ' + date.date + ' · ' + date.time
  const single = hits.length === 1 ? hits[0] : undefined
  const existing = single && stamp(single.utS, calendar)
  return <Menu open variant="menu" anchorReference="anchorPosition" anchorPosition={{ left, top }}
    transitionDuration={0} disableRestoreFocus onClose={close}
    transformOrigin={{ horizontal: left + 288 > window.innerWidth ? 'right' : 'left',
      vertical: top + (hits.length ? 268 : 156) > window.innerHeight ? 'bottom' : 'top' }}
    slotProps={{
      backdrop: { onContextMenu: retarget },
      list: { 'aria-label': label, sx: { '& .MuiMenuItem-root': { minHeight: 44, fontSize: '.9375rem' } } },
      paper: { sx: { width: '17rem', maxWidth: 'calc(100vw - 32px)' } },
    }}>
    <ListSubheader role="presentation" disableSticky sx={{ py: 1, lineHeight: 1.4, overflowWrap: 'anywhere',
      color: 'primary.light', bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider' }}>
      {label}
      {single && existing && <div style={{ color: 'inherit', fontWeight: 400 }}>
        {single.title} · {existing.date} · {existing.time}
      </div>}
    </ListSubheader>
    {single && <MenuItem onClick={choose}>View event</MenuItem>}
    {single && <MenuItem onClick={edit}>Edit event</MenuItem>}
    {hits.length > 1 && <MenuItem onClick={choose}>Choose event ({hits.length})</MenuItem>}
    <MenuItem onClick={add}>Add event here</MenuItem>
    <MenuItem disabled={!zoom} onClick={zoom}>Zoom in here</MenuItem>
  </Menu>
}
