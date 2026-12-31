import { useId, useLayoutEffect, useRef } from 'react'
import { Box, Button, IconButton, Paper, Typography, useMediaQuery } from '@mui/material'
import TouchAppOutlined from '@mui/icons-material/TouchAppOutlined'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import { surfaces } from '../../theme'
import { compactWorkspace } from '../../responsive'
import { beside, type Bounds } from './geometry'
import type { ActionPage } from './model'

interface Props {
  anchor: Bounds
  subject: Bounds
  target?: string
  page: ActionPage
  returnKey?: string
  choose: (key: string) => void
  close: () => void
  pick?: () => void
  back?: () => void
}

export default function ActionPanel({ anchor, subject, target, page, returnKey, choose, close, back, pick }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const compact = useMediaQuery(compactWorkspace) && target !== undefined
  const id = useId()
  const minimum = compact ? 48 : 44

  useLayoutEffect(() => {
    const element = panel.current!
    const style = getComputedStyle(element.parentElement!)
    const viewport = window.visualViewport
    const x = viewport?.offsetLeft ?? 0
    const y = viewport?.offsetTop ?? 0
    const frame = {
      left: x + parseFloat(style.paddingLeft), top: y + parseFloat(style.paddingTop),
      right: x + (viewport?.width ?? window.innerWidth) - parseFloat(style.paddingRight),
      bottom: y + (viewport?.height ?? window.innerHeight) - parseFloat(style.paddingBottom),
    }
    const available = frame.bottom - frame.top
    element.style.width = Math.min(compact ? 480 : 288, frame.right - frame.left) + 'px'
    element.style.maxHeight = (compact ? Math.min(available, Math.max(240, available * .7)) : available) + 'px'
    function position() {
      const { width, height } = element.getBoundingClientRect()
      const bottom = frame.bottom - height
      const { left, top } = compact ? {
        left: (frame.left + frame.right - width) / 2,
        top: bottom < subject.bottom + 8 && frame.top + height + 8 <= subject.top ? frame.top : bottom,
      } : beside(anchor, frame, width, height)
      element.style.left = left + 'px'
      element.style.top = top + 'px'
    }
    position()
    element.scrollTop = 0
    const buttons = Array.from(element.querySelectorAll('button'))
    const restore = buttons.find(button => button.dataset.command === returnKey && returnKey !== undefined)
    const initial = restore ?? element.querySelector<HTMLButtonElement>('[data-initial]')!
    initial.focus({ preventScroll: true })
    if (restore || page.review) initial.scrollIntoView({ block: 'nearest' })
    const observer = new ResizeObserver(position)
    observer.observe(element)
    return () => observer.disconnect()
  }, [anchor, compact, page, returnKey, subject])

  return <>
    {target !== undefined && <Box data-action-target={target} aria-hidden sx={{
      position: 'fixed', pointerEvents: 'none', left: subject.left - 5, top: subject.top - 5,
      width: subject.right - subject.left + 10, height: subject.bottom - subject.top + 10,
      border: '2px solid #a4e7ff', borderRadius: '7px', boxShadow: '0 0 0 2px #081323, inset 0 0 0 1px #081323',
      clipPath: 'polygon(0 0,32% 0,32% 35%,68% 35%,68% 0,100% 0,100% 32%,65% 32%,65% 68%,100% 68%,100% 100%,68% 100%,68% 65%,32% 65%,32% 100%,0 100%,0 68%,35% 68%,35% 32%,0 32%)',
    }} />}
    <Paper ref={panel} data-context-panel={target ?? 'location'} role="dialog" aria-modal="true" aria-labelledby={id}
      aria-describedby={id + '-context'} onContextMenu={event => event.stopPropagation()}
      sx={{ position: 'fixed', overflow: 'auto', overscrollBehavior: 'contain', overflowWrap: 'anywhere',
        bgcolor: surfaces.overlay, borderColor: surfaces.controlBorder, boxShadow: '0 8px 26px #0007',
        '& button:focus-visible': { outline: '2px solid ' + surfaces.focus, outlineOffset: -3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', pl: 1.75, pr: .75, pt: .5, gap: .75 }}>
        <Typography id={id} component="h2" sx={{ flex: 1, fontSize: '1rem', fontWeight: 600, lineHeight: 1.3 }}>{page.title}</Typography>
        <IconButton data-initial={!page.review ? '' : undefined} aria-label="Close actions" onClick={close}
          sx={{ width: minimum, height: minimum }}><CloseRounded fontSize="small" /></IconButton>
      </Box>
      <Box id={id + '-context'} sx={{ px: 1.75, pb: 1.25, whiteSpace: 'pre-line', fontSize: '.875rem', lineHeight: 1.4 }}>
        {page.detail && <Box sx={{ color: page.review ? 'text.primary' : 'primary.main' }}>{page.detail}</Box>}
        {page.description && <Box sx={{ color: 'text.secondary', mt: page.detail ? .5 : 0 }}>{page.description}</Box>}
      </Box>
      {(back || pick || page.commands.length > 0) && <Box sx={{ p: .5, borderTop: 1, borderColor: 'divider', '& button': { minHeight: minimum,
        justifyContent: 'start', gap: 1.25, textAlign: 'left', px: 1.25, fontSize: '.9375rem', lineHeight: 1.35,
        '& svg': { fontSize: 20 }, '&:hover': { bgcolor: surfaces.selected } } }}>
        {back && <Button fullWidth color="inherit" data-initial={page.review ? '' : undefined}
          onClick={back}><ArrowBackRounded />{page.review ? 'Cancel' : 'Back'}</Button>}
        {page.commands.map(({ key, label, icon: Icon, disabled, danger, separate }, index) =>
          <Button fullWidth key={key} data-command={key} color={danger ? 'error' : 'inherit'}
            aria-disabled={!!disabled} aria-label={label} aria-describedby={disabled ? id + index : undefined}
            onClick={() => { if (!disabled) choose(key) }}
            sx={{ color: disabled ? 'text.secondary' : undefined,
              ...(!disabled && !danger && { '& svg': { color: 'primary.main' } }),
              ...((separate || danger) && { borderTop: 1, borderColor: 'divider', borderTopLeftRadius: 0, borderTopRightRadius: 0 }) }}>
            {Icon ? <Icon /> : <ChevronRightRounded />}
            <span>{label}{disabled && <Box component="span" id={id + index} sx={{ display: 'block', fontSize: '.8125rem' }}>{disabled}</Box>}</span>
          </Button>)}
        {pick && <Button fullWidth color="inherit" onClick={pick}><TouchAppOutlined />Choose another target</Button>}
      </Box>}
    </Paper>
  </>
}
