import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Box, Button, Typography, useMediaQuery } from '@mui/material'
import { compactWorkspace, shortLandscape } from '../responsive'
import { surfaces } from '../theme'

const views = [['setup', 'Setup'], ['analysis', 'Analysis'], ['results', 'Results']] as const
export type ReviewView = typeof views[number][0]

interface Props {
  setup: ReactNode
  analysis: ReactNode
  results: ReactNode
  summary: string
  view: ReviewView
  onView: (view: ReviewView) => void
}

export default function SignalsReviewLayout({ setup, analysis, results, summary, view, onView }: Props) {
  const compact = useMediaQuery(compactWorkspace)
  const root = useRef<HTMLDivElement>(null)
  const prefix = useId()
  const offsets = useRef<Partial<Record<ReviewView, number>>>({})
  const last = useRef(view)
  const region = (key: ReviewView) => prefix + '-' + key
  useLayoutEffect(() => {
    const changed = last.current !== view
    last.current = view
    if (!changed || !compact) return
    const panel = document.getElementById(prefix + '-' + view)
    panel?.scrollTo(0, offsets.current[view] ?? 0)
    panel?.focus({ preventScroll: true })
  }, [compact, prefix, view])

  useLayoutEffect(() => {
    const element = root.current
    if (!compact || !element) return
    const resize = new ResizeObserver(() => {
      const field = document.activeElement
      const panel = field?.closest('section[tabindex="-1"]')
      if (!(field instanceof HTMLElement) || !panel || !element.contains(panel)) return
      const viewport = panel.getBoundingClientRect()
      const bounds = field.getBoundingClientRect()
      if (bounds.top < viewport.top || bounds.bottom > viewport.bottom) field.scrollIntoView({ block: 'nearest' })
    })
    resize.observe(element)
    return () => resize.disconnect()
  }, [compact])

  return <Box ref={root} data-signals-review data-compact={compact} sx={{
    flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: surfaces.overlay,
  }}>
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)',
      gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'clamp(280px, 22%, 345px) minmax(0, 1fr) clamp(285px, 24%, 390px)' }}>
      {views.map(([key, title], index) => <Box key={key} id={region(key)} component="section" aria-label={`Signal ${title.toLowerCase()}`}
        tabIndex={-1} hidden={compact && key !== view}
        onScroll={event => { if (compact && key === view) offsets.current[key] = event.currentTarget.scrollTop }}
        sx={{ gridRow: 1, gridColumn: compact ? 1 : index + 1, minHeight: 0, minWidth: 0,
          overflowY: 'auto', overscrollBehaviorY: 'contain', scrollPaddingBlock: 12, p: { xs: 1.25, sm: 1.5 },
          bgcolor: key === 'analysis' ? surfaces.overlay : surfaces.panel,
          ...(!compact && key !== 'analysis' && {
            [key === 'setup' ? 'borderRight' : 'borderLeft']: '1px solid', borderColor: 'divider',
          }),
          ...(compact && { '& .MuiInputBase-root': { minHeight: 44 }, '& summary': { minHeight: 44, alignContent: 'center' } }),
        }}>
        <Box sx={{ width: '100%', maxWidth: key === 'analysis' ? 1190 : undefined, mx: 'auto',
          ...(key === 'analysis' && { [`@media ${shortLandscape}`]: {
            '& [data-testid="signal-path-envelope-chart"], & [data-testid="orbital-envelope-chart"]': { width: 'min(100%, 450px)', mx: 'auto' },
          } }),
        }}>
          {{ setup, analysis, results }[key]}
        </Box>
      </Box>)}
    </Box>
    {compact && <Box sx={{ flexShrink: 0, px: .5, borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.panel }}>
      <Typography role="status" sx={{ fontSize: 12, textAlign: 'center', color: 'primary.light', px: .75, pt: .5, overflowWrap: 'anywhere' }}>{summary}</Typography>
      <Box role="group" aria-label="Signals views" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: .25 }}>
        {views.map(([key, label]) => <Button key={key} aria-pressed={key === view} aria-controls={region(key)}
          sx={{ minWidth: 0, minHeight: 44, fontSize: 13,
            '&[aria-pressed="true"]': { bgcolor: surfaces.selected, color: 'text.primary' },
            '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -2 },
          }}
          onClick={() => onView(key)}>{label}</Button>)}
      </Box>
    </Box>}
  </Box>
}
