import { useCallback, type ReactNode } from 'react'
import { Box, Button, Dialog, Stack, Typography, useMediaQuery } from '@mui/material'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import type { BodyTarget } from '../../app/bodyNavigation'
import { routes } from '../../build/plannerRoutes'
import type { BodyRecord } from '../../data/bodyLibrary'
import { compactWorkspace } from '../../responsive'
import { surfaces } from '../../theme'
import type { PlanetPack } from '../../types/planner'
import { beside as besidePoint, glyph } from '../contextActions/geometry'
import CelestialBodyImage from '../CelestialBodyImage'

interface Props {
  target: BodyTarget
  pack: PlanetPack
  record?: BodyRecord
  children: ReactNode
  full: () => void
  close: () => void
}

// Anchor to the trigger, prefer space outside the plotted path and keep
// the entire surface inside the visual viewport even after browser zoom.
function usePlacement(target: BodyTarget, full: boolean, sheet: boolean) {
  const trigger = target.trigger.deref()
  const source = target.source
  // The dialog portal attaches after its owner mounts. Bind viewport
  // observers to the actual paper and release them when its ref detaches.
  return useCallback((paper: HTMLDivElement | null) => {
    if (!paper) return
    const element = paper
    if (!full && !paper.contains(document.activeElement)) paper.focus({ preventScroll: true })
    const viewport = window.visualViewport
    function position() {
      const x = viewport?.offsetLeft ?? 0
      const y = viewport?.offsetTop ?? 0
      const w = viewport?.width ?? window.innerWidth
      const h = viewport?.height ?? window.innerHeight
      const gap = 12
      if (source && !sheet && !full) {
        const marker = source.marker.deref()
        const frame = { left: x + gap, top: y + gap, right: x + w - gap, bottom: y + h - gap }
        element.style.width = Math.min(370, w - 2 * gap) + 'px'
        element.style.maxHeight = (h - 2 * gap) + 'px'
        element.style.height = 'auto'
        const { width, height } = element.getBoundingClientRect()
        const live = marker?.isConnected && marker.dataset.actionKey === source.key ? glyph(marker) : source.subject
        const moved = live.left !== source.subject.left || live.top !== source.subject.top
        const anchor = moved ? live : source.anchor
        const { left, top } = besidePoint(anchor, frame, width, height, moved ? undefined : source.panel)
        element.style.left = left + 'px'
        element.style.top = top + 'px'
        return
      }
      const panel = sheet || full || !trigger
      const rect = trigger?.getBoundingClientRect() ?? { right: 0, top: 0, bottom: 0 }
      const right = x + w - rect.right - gap * 2
      const beside = right >= 292
      element.style.width = (panel ? w : Math.min(beside ? right : w - gap * 2, 370)) + 'px'
      element.style.maxHeight = (panel ? h : h - gap * 2) + 'px'
      element.style.height = full ? h + 'px' : 'auto'
      const { width, height } = element.getBoundingClientRect()
      const below = rect.bottom + gap
      const top = beside ? rect.bottom - height
        : below + height <= y + h - gap ? below : rect.top - height - gap
      const left = beside ? rect.right + gap : rect.right - width
      element.style.top = (panel ? y + h - height : Math.max(y + gap, Math.min(top, y + h - height - gap))) + 'px'
      element.style.left = (panel ? x : Math.max(x + gap, Math.min(left, x + w - width - gap))) + 'px'
    }
    const observer = new ResizeObserver(position)
    if (trigger) observer.observe(trigger)
    const map = source?.map.deref()
    if (map) observer.observe(map)
    observer.observe(paper)
    const frame = requestAnimationFrame(position)
    position()
    window.addEventListener('resize', position)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
    }
  }, [trigger, source, full, sheet])
}

export default function BodyInspection({ target, children, pack, record, full, close }: Props) {
  const sheet = useMediaQuery(compactWorkspace + ', (pointer: coarse), (max-height: 500px)')
  const expanded = !!children
  const paper = usePlacement(target, expanded, sheet)
  const title = record ? 'Body information for ' + record.body.name : 'Body unavailable'
  return <Dialog open disableRestoreFocus transitionDuration={0} maxWidth={false}
    onClose={close}
    slotProps={{
      backdrop: { sx: { bgcolor: 'rgba(0, 5, 15, .38)', touchAction: 'none' } },
      paper: {
        ref: paper, tabIndex: -1, 'aria-label': expanded ? 'Body library' : title,
        sx: {
          position: 'fixed', m: 0, maxWidth: 'none', overscrollBehavior: 'contain',
          bgcolor: expanded ? surfaces.canvas : surfaces.panel, backgroundImage: 'none',
          borderRadius: expanded ? 0 : sheet ? '16px 16px 0 0' : '12px',
          overflow: expanded ? 'hidden' : 'auto', overflowWrap: 'anywhere',
          pt: 'env(safe-area-inset-top)', pb: 'env(safe-area-inset-bottom)',
          pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)',
        },
      },
    }}>
    {expanded ? <>
      <Box sx={{ flexShrink: 0, px: 1, bgcolor: surfaces.header, borderBottom: 1, borderColor: 'divider' }}>
        <Button onClick={close} startIcon={<ArrowBackRounded />} sx={{ minHeight: 48 }}>
          Return to {routes[target.host].label}
        </Button>
      </Box>
      {children}
    </> : <Box sx={{ p: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25 }}>
        {record && <CelestialBodyImage packId={pack.id} body={record.body} size={28} />}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h2" sx={{ fontWeight: 600, fontSize: '1.25rem' }}>{record?.body.name ?? title}</Typography>
          {record && <Typography variant="body2" color="text.secondary">{record.type}</Typography>}
        </Box>
        <Button onClick={close} sx={{ minHeight: 44 }}>Close</Button>
      </Stack>
      {record && <>
        <Box component="dl" sx={{ my: 1.5, typography: 'body2' }}>
          {record.summary.map(({ label, value }) => <Box key={label} sx={{
            display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1,
            py: .75, borderBottom: 1, borderColor: 'divider',
          }}>
            <Box component="dt" sx={{ color: 'text.secondary' }}>{label}</Box>
            <Box component="dd" sx={{ ml: 'auto', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{value}</Box>
          </Box>)}
        </Box>
        <Typography variant="body2" color="text.secondary">Reference · {record.summarySource}</Typography>
        <Button fullWidth onClick={full} endIcon={<ArrowForwardRounded />} variant="outlined"
          sx={{ mt: 2, minHeight: 44 }}>View full body details</Button>
      </>}
    </Box>}
  </Dialog>
}
