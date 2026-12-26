import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Box, Button, Typography } from '@mui/material'
import { shortLandscape } from '../../responsive'
import { surfaces } from '../../theme'

const views = [['setup', 'Setup'], ['analysis', 'Analysis'], ['results', 'Results']] as const
export type SignalsView = typeof views[number][0]

export default function SignalsLayout({ setup, analysis, results, summary, view, setView, compact }: {
  setup: ReactNode; analysis: ReactNode; results: ReactNode; summary: string
  compact: boolean; view: SignalsView; setView: (view: SignalsView) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const panels = useRef<Partial<Record<SignalsView, HTMLElement | null>>>({})
  const offsets = useRef<Partial<Record<SignalsView, number>>>({})
  const previous = useRef({ view, compact })
  const focusInWorkspace = useRef<HTMLElement | null>(null)
  const prefix = useId()

  useLayoutEffect(() => {
    const last = previous.current
    previous.current = { view, compact }
    const panel = panels.current[view]
    if (compact && (last.view !== view || last.compact !== compact)) {
      panel?.scrollTo(0, offsets.current[view] ?? 0)
    }
    const focused = focusInWorkspace.current
    if (compact && (last.view !== view || (last.compact !== compact && focused && !focused.getClientRects().length))) {
      panel?.focus({ preventScroll: true })
    }
  }, [compact, view])

  useLayoutEffect(() => {
    function track(event: FocusEvent) {
      const target = event.target as HTMLElement
      focusInWorkspace.current = root.current?.contains(target) ? target : null
    }
    document.addEventListener('focusin', track)
    return () => document.removeEventListener('focusin', track)
  }, [])

  useLayoutEffect(() => {
    const element = root.current
    if (!element || !compact) return
    const resize = new ResizeObserver(() => {
      const focused = document.activeElement
      const panel = focused?.closest('section[tabindex="-1"]')
      if (!(focused instanceof HTMLElement) || !panel || !element.contains(panel)) return
      const bounds = panel.getBoundingClientRect()
      const field = focused.getBoundingClientRect()
      if (field.top < bounds.top || field.bottom > bounds.bottom) focused.scrollIntoView({ block: 'nearest' })
    })
    resize.observe(element)
    return () => resize.disconnect()
  }, [compact])

  return <Box ref={root} data-signals-workspace data-compact={compact}
    sx={{ display: 'flex', flex: 1, flexDirection: 'column', minHeight: 0, minWidth: 0, bgcolor: surfaces.overlay }}
    onKeyDown={event => {
      if (compact && view !== 'analysis' && event.key === 'Escape' && !event.defaultPrevented &&
        event.currentTarget.contains(event.target as Node)) setView('analysis')
    }}>
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)',
      gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'clamp(280px, 23%, 345px) minmax(0, 1fr) clamp(285px, 24%, 390px)' }}>
      {views.map(([key, title], index) => <Box key={key} component="section" id={prefix + '-' + key}
        ref={element => { panels.current[key] = element instanceof HTMLElement ? element : null }}
        aria-label={`Signal ${title.toLowerCase()}`} tabIndex={-1} hidden={compact && view !== key}
        onScroll={event => { if (compact && view === key) offsets.current[key] = event.currentTarget.scrollTop }}
        sx={{ gridRow: 1, gridColumn: compact ? 1 : index + 1, minWidth: 0, minHeight: 0,
          overflowY: 'auto', overscrollBehaviorY: 'contain', scrollPaddingBlock: 12, p: { xs: 1.25, sm: 1.5 },
          bgcolor: key === 'analysis' ? surfaces.overlay : surfaces.panel,
          ...(!compact && key !== 'analysis' && { [key === 'setup' ? 'borderRight' : 'borderLeft']: '1px solid', borderColor: 'divider' }),
          ...(compact && { '& .MuiInputBase-root': { minHeight: 44 }, '& summary': { minHeight: 44, alignContent: 'center' } }),
          [`@media ${shortLandscape}`]: { py: .75 },
        }}>
        {{ setup, analysis, results }[key]}
      </Box>)}
    </Box>
    {compact && <Box sx={{ flexShrink: 0, px: .5, borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.panel }}>
      <Typography role="status" data-testid="signals-compact-summary" sx={{ fontSize: 13, lineHeight: 1.25, textAlign: 'center',
        color: 'text.primary', fontVariantNumeric: 'tabular-nums', px: .5, py: .5, overflowWrap: 'anywhere' }}>{summary}</Typography>
      <Box role="group" aria-label="Signals views" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: .25 }}>
        {views.map(([key, label]) => <Button key={key} aria-pressed={key === view} aria-controls={prefix + '-' + key}
          onClick={() => setView(key)} sx={{ minWidth: 0, minHeight: 44, fontSize: 13,
            '&[aria-pressed="true"]': { bgcolor: surfaces.selected, color: 'text.primary' },
            '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -2 },
          }}>{label}</Button>)}
      </Box>
    </Box>}
  </Box>
}
