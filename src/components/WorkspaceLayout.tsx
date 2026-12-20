import { useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Box, Button, IconButton, Typography, useMediaQuery } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import OpenInFullRounded from '@mui/icons-material/OpenInFullRounded'
import CloseFullscreenRounded from '@mui/icons-material/CloseFullscreenRounded'
import { compactWorkspace, workspaceSheets } from '../responsive'
import { surfaces } from '../theme'

interface Panel {
  label: string
  title?: string
  content: ReactNode
  id?: string
  header?: ReactNode
  compactHeading?: ReactNode
}

interface Props {
  children: ReactNode
  configuration?: Omit<Panel, 'content'> & { content: ReactNode | ((resultsToggle: ReactNode) => ReactNode) } & { placement?: 'left' | 'dock'; pinOnDesktop?: boolean; expandOnMobile?: boolean; compactTitle?: string }
  results?: Panel & { open: boolean; onChange: (open: boolean) => void; replaceConfigurationOnMobile?: boolean; compactTitle?: string; fitContentOnDesktop?: boolean; triggerInDock?: boolean; toolbar?: ReactNode }
  resultsScrollRef?: Ref<HTMLDivElement>
  lower?: ReactNode
  summary?: ReactNode
  collapsedSummary?: ReactNode
  actions?: ReactNode
}

const scroll = { minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehaviorY: 'contain' } as const
const control = {
  minWidth: 44, minHeight: 44, p: .5, fontSize: 13, gap: .5,
  '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -3 },
} as const

function SheetSize({ label, id, expanded, toggle }: {
  label: string; id: string; expanded: boolean; toggle: () => void
}) {
  const Icon = expanded ? CloseFullscreenRounded : OpenInFullRounded
  const action = expanded ? 'Restore partial' : 'Expand'
  return <IconButton aria-label={`${action} ${label}`} aria-controls={id} title={`${action} ${label}`}
    sx={control} onClick={toggle}><Icon sx={{ fontSize: 18 }} /></IconButton>
}

// Non-modal disclosures. Keep a single mounted subtree per slot, including
// across breakpoints. Desktop panels share the row with the primary view.
// On mobile the dock and results can both be partial, or one can take focus.
export default function WorkspaceLayout({ children, configuration, results, resultsScrollRef, summary, collapsedSummary, actions, lower }: Props) {
  const compact = useMediaQuery(compactWorkspace)
  const [collapsed, setCollapsed] = useState(false)
  const [full, setFull] = useState<'configuration' | 'results' | null>(null)
  const configToggle = useRef<HTMLButtonElement>(null)
  const resultsClose = useRef<HTMLButtonElement>(null)
  const resultsToggle = useRef<HTMLButtonElement>(null)
  const prefix = useId()
  const configId = configuration?.id ?? prefix + '-configuration'
  const resultId = results?.id ?? prefix + '-results'
  if (full && (!compact || (full === 'results' && !results?.open))) setFull(null)
  const fullResults = compact && full === 'results' && results?.open
  const fullConfig = compact && full === 'configuration'
  const expandedHeight = 'clamp(44%, 100% - 144px, 76%)'
  const configCanCollapse = compact || !configuration?.pinOnDesktop
  const resultsOpen = !!results?.open && !fullConfig
  const replaceConfig = compact && !!results?.replaceConfigurationOnMobile
  const configOpen = !!configuration && (!collapsed || !configCanCollapse) && !fullResults && !(replaceConfig && resultsOpen)
  const dock = compact || configuration?.placement === 'dock'
  const left = !dock && configOpen
  const configLabel = configuration?.label ?? 'configuration'
  const resultLabel = results?.label ?? 'results'

  // Results precede their disclosure in reading order. Enter the panel when
  // opened from that button without moving focus for external updates.
  useLayoutEffect(() => {
    if (resultsOpen && document.activeElement === resultsToggle.current) resultsClose.current?.focus()
  }, [resultsOpen])

  function closeResults() {
    setFull(null)
    results?.onChange(false)
    resultsToggle.current?.focus({ preventScroll: true })
  }

  const dockTrigger = !compact && !!results?.triggerInDock
  const toggle = results && <Button ref={resultsToggle} aria-label={`${resultsOpen ? 'Hide' : 'Show'} ${resultLabel}`} aria-expanded={resultsOpen} aria-controls={resultId}
          onClick={() => {
            setFull(null)
            results.onChange(!resultsOpen)
          }} sx={dockTrigger ? { ...control, minHeight: 28, px: 0, '@media (pointer: coarse)': { minHeight: 44 } } : control}>
          {(compact || dockTrigger) && results.compactTitle ? results.compactTitle : `${resultsOpen ? 'Hide' : 'Show'} ${resultLabel}`}
          <ExpandMoreRounded sx={{ fontSize: 18, transform: resultsOpen ? undefined : 'rotate(180deg)' }} />
        </Button>
  const configurationPanel = configuration && <Box id={configId} role="region" aria-label={configuration.title ?? configLabel} data-configuration={configOpen ? fullConfig ? 'expanded' : 'partial' : 'collapsed'}
      sx={{ ...scroll, display: configOpen ? 'block' : 'none', bgcolor: surfaces.panel,
        [workspaceSheets]: { '@media (min-width: 600px) and (max-height: 500px)': {
          maxHeight: dockTrigger ? 'none' : fullConfig ? expandedHeight : resultsOpen ? 'min(41%, max(36%, 100% - 185px))' : '60%',
        } },
        maxHeight: dockTrigger ? 'none' : fullConfig ? expandedHeight : resultsOpen && compact ? 'min(50%, max(36%, 100% - 250px))' : '60%',
        ...(fullConfig && { height: expandedHeight }),
        ...(!dock && { gridColumn: 1, gridRow: 1, maxHeight: 'none' }),
      }}>{typeof configuration.content === 'function' ? configuration.content(dockTrigger ? toggle : null) : configuration.content}</Box>

  return <Box data-workspace-layout="" sx={{
    minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden',
    ...(left && { display: 'grid', gridTemplateColumns: 'clamp(300px, 23%, 410px) minmax(0, 1fr)', gridTemplateRows: 'minmax(0, 1fr) auto auto' }),
  }} onKeyDown={event => {
    // MUI portal events bubble through React, even from a nested dialog.
    if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return
    const inConfiguration = event.target === configToggle.current || (event.target as Element).closest('[data-configuration]')
    if (fullConfig || (configCanCollapse && configOpen && inConfiguration)) {
      setFull(null)
      setCollapsed(true)
      configToggle.current?.focus()
    } else if (resultsOpen) closeResults()
  }}>
    <Box sx={{ flex: 1, minHeight: 0, minWidth: 0, display: 'grid', containerType: 'size',
      gridColumn: 2, gridRow: 1, gridTemplateColumns: `minmax(0, 1fr) ${!compact && resultsOpen ? 'clamp(300px, 26%, 420px)' : '0px'}`,
      [workspaceSheets]: { display: 'flex', flexDirection: 'column' },
    }}>
      <Box sx={{ gridColumn: 1, gridRow: 1, display: 'flex', flex: 1, minWidth: 0, minHeight: 0,
        '& > *': { flex: 1 },
        [workspaceSheets]: resultsOpen ? {
          // Below this height a second row would clip the map toolbar.
          '@container (height < 410px)': { display: 'none' },
        } : undefined,
      }}>{children}</Box>
      {results && <Box id={resultId} role="region" aria-label={`${results.title ?? resultLabel} panel`}
        data-results={resultsOpen ? fullResults ? 'expanded' : 'partial' : 'collapsed'}
        sx={{ display: resultsOpen ? 'flex' : 'none', flexDirection: 'column', gridColumn: 2, gridRow: 1,
          ...(!compact && results.fitContentOnDesktop && { alignSelf: 'start', maxHeight: '100%', borderBottom: `1px solid ${surfaces.border}` }),
          minHeight: 0, minWidth: 0, borderLeft: '1px solid', borderColor: 'divider', bgcolor: surfaces.overlay,
          [workspaceSheets]: { borderLeft: 0, flex: replaceConfig ? '0 1 50%' : fullResults ? '0 1 76%' : '0 1 70%',
            '@container (height < 410px)': { flex: 1 } },
        }}>
        <Box sx={{ display: 'flex', alignItems: 'center', pl: 1.5, pr: .5, flexShrink: 0, bgcolor: surfaces.panel, borderBlock: '1px solid', borderColor: 'divider' }}>
          {compact && results.compactHeading
            ? <Box sx={{ flex: 1, minWidth: 0 }}>{results.compactHeading}</Box>
            : <Typography sx={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700 }}>{results.title ?? resultLabel}</Typography>}
          {results.header}
          {compact && !replaceConfig && <SheetSize label={resultLabel} id={resultId} expanded={!!fullResults} toggle={() => setFull(fullResults ? null : 'results')} />}
          <IconButton ref={resultsClose} aria-label={`Close ${resultLabel}`} onClick={closeResults} sx={control}><CloseRounded sx={{ fontSize: 20 }} /></IconButton>
        </Box>
        {results.toolbar}
        <Box ref={resultsScrollRef} data-results-scroll='' sx={{ ...scroll, flex: '1 1 auto', scrollPaddingBlock: results.toolbar ? '4px' : undefined }}><Box>{results.content}</Box></Box>
      </Box>}
    </Box>
    {!dockTrigger && (configuration || results || summary || actions) && <Box component="footer" sx={{ flexShrink: 0, gridColumn: '1 / -1', bgcolor: surfaces.panel, borderTop: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mx: 'auto', maxWidth: 1480, px: { xs: .5, sm: 2.5 }, gap: .5 }}>
        {actions}
        {configuration && configCanCollapse && !(replaceConfig && resultsOpen) && <Button ref={configToggle} aria-expanded={configOpen} aria-controls={configId}
          aria-label={`${configOpen ? 'Collapse' : 'Open'} ${configLabel}`} onClick={() => {
            setFull(null)
            setCollapsed(configOpen)
          }} sx={{ ...control, px: .75 }}>
          {configuration.compactTitle && <Box component="span" sx={{ display: results?.triggerInDock ? 'inline' : { xs: 'inline', sm: 'none' } }}>{configuration.compactTitle}</Box>}
          <Box component="span" sx={{ display: configuration.compactTitle && results?.triggerInDock ? 'none' : { xs: configuration.compactTitle ? 'none' : 'inline', sm: 'inline' } }}>{configuration.title ?? configLabel}</Box>
          <ExpandMoreRounded sx={{ fontSize: 18, transform: configOpen ? undefined : 'rotate(180deg)' }} />
        </Button>}
        {compact && configOpen && configuration?.expandOnMobile !== false && <SheetSize label={configLabel} id={configId} expanded={fullConfig} toggle={() => setFull(fullConfig ? null : 'configuration')} />}
        <Box sx={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: 13, color: 'text.secondary', overflowWrap: 'anywhere' }}>{configOpen ? summary : collapsedSummary ?? summary}</Box>
        {toggle}
      </Box>
    </Box>}
    {dockTrigger ? <Box component="footer" sx={{ minHeight: 0, maxHeight: '60%', overflow: 'auto', borderTop: '1px solid', borderColor: 'divider' }}>{configurationPanel}</Box> : configurationPanel}
    {lower && <Box sx={{ ...scroll, gridColumn: '1 / -1', maxHeight: '30dvh' }}>{lower}</Box>}
  </Box>
}
