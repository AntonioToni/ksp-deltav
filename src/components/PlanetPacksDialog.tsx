import { useEffect, useRef, useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, IconButton, Link, Stack, Switch, Tab, Tabs, Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import UploadFileRounded from '@mui/icons-material/UploadFileRounded'
import DownloadRounded from '@mui/icons-material/DownloadRounded'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import CheckRounded from '@mui/icons-material/CheckRounded'
import type { PlanetPack } from '../types/planner'
import { builtInConfigurations } from '../data/planetPacks'
import { phoneStyles, shortLandscape } from '../responsive'
import { surfaces } from '../theme'
import { MAX_CUSTOM_PACKS, MAX_PACK_BYTES, parsePlanetPackJson } from '../utils/customPacks'

interface PlanetPacksDialogProps {
  open: boolean
  currentPack: PlanetPack
  customPacks: readonly PlanetPack[]
  storageWarning: string | null
  onImport: (pack: PlanetPack) => string | null
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onEditAllowances: () => void
  onClose: () => void
}

const compactLandscape = `@media ${shortLandscape}`
const narrowPhone = '@media (max-width: 359px)'
const sectionHeading = { fontSize: 16, fontWeight: 500, lineHeight: 1.4 }
const supportingText = { fontSize: 13, lineHeight: 1.4, color: 'text.secondary' }
const packList = { listStyle: 'none', m: 0, p: 0, display: 'grid', gap: .75 }

interface PackRowProps {
  name: string
  details: string
  active: boolean
  disabled?: boolean
  onUse: () => void
  onRemove?: () => void
}

function PackRow({ name, details, active, disabled, onUse, onRemove }: PackRowProps) {
  return <Box component="li" aria-current={active || undefined} sx={{
    display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) auto', alignItems: 'center',
    gap: 1, px: 1.25, py: .75, border: '1px solid',
    borderColor: active ? 'primary.main' : 'divider', borderRadius: 1,
    bgcolor: active ? theme => alpha(theme.palette.primary.main, .12) : surfaces.inset,
    [compactLandscape]: { py: .375 },
  }}>
    <Box sx={{ gridColumn: 1, display: 'flex', color: 'primary.main' }}>
      {active && <CheckRounded sx={{ fontSize: 20 }} />}
    </Box>
    <Box sx={{ overflowWrap: 'anywhere' }}>
      <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: 1.4 }}>{name}</Typography>
      <Typography sx={supportingText}>{details}</Typography>
    </Box>
    <Stack direction="row" sx={{ alignItems: 'center' }}>
      {active
        ? <Typography sx={{ minWidth: 48, minHeight: 44, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 500, color: 'primary.main' }}>Active</Typography>
        : <Button size="small" aria-label={`Use ${name}`} disabled={disabled} onClick={onUse} sx={{ minWidth: 48, px: .75 }}>Use</Button>}
      {onRemove && <IconButton aria-label={`Remove ${name}`} disabled={disabled} onClick={onRemove} sx={{ width: 44, height: 44 }}>
        <DeleteOutlineRounded fontSize="small" />
      </IconButton>}
    </Stack>
  </Box>
}

function PackContent({ currentPack, customPacks, storageWarning, onImport, onSelect, onRemove, onEditAllowances, onClose }: Omit<PlanetPacksDialogProps, 'open'>) {
  const scrollContent = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const mounted = useRef(false)
  const currentConfiguration = builtInConfigurations.find(configuration => configuration.pack.id === currentPack.id)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [tab, setTab] = useState<'addons' | 'custom'>(() => currentConfiguration ? 'addons' : 'custom')
  const [wormholes, setWormholes] = useState(() => currentConfiguration?.settings?.wormholes ?? true)
  const matchingConfigurations = builtInConfigurations.filter(configuration => (configuration.settings?.wormholes ?? true) === wormholes)
  const pendingWormholes = currentConfiguration && (currentConfiguration.settings?.wormholes ?? true) !== wormholes
  const canEditAllowances = (currentPack.unpricedConnections?.length ?? 0) > 0
  const atLimit = customPacks.length >= MAX_CUSTOM_PACKS

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function importFile(file: File | undefined) {
    if (!file || busy) return
    setErrors([])
    setNotice(null)
    if (file.size > MAX_PACK_BYTES) {
      setErrors(['Choose a JSON file no larger than 1 MiB.'])
      return
    }
    setBusy(true)
    try {
      const text = await file.text()
      if (!mounted.current) return
      const result = parsePlanetPackJson(text)
      if (result.status === 'error') {
        setErrors(result.errors)
      } else {
        const error = onImport(result.pack)
        if (error) setErrors([error])
        else setNotice(`${result.pack.name} imported. Choose Use to open its map.`)
      }
    } catch {
      if (mounted.current) setErrors(['The file could not be read. Choose a local JSON file and try again.'])
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  function exportCurrentPack() {
    setErrors([])
    setNotice(null)
    try {
      const blob = new Blob([`${JSON.stringify(currentPack, null, 2)}\n`], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${currentPack.id.replace(/[^a-z0-9._-]/gi, '_')}.json`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setErrors(['The pack could not be exported. Please try again.'])
    }
  }

  return <>
    <DialogTitle id="planet-packs-heading" sx={{ px: 2, py: 1, fontSize: { xs: 18, sm: 20 }, fontWeight: 500, lineHeight: 1.4, [compactLandscape]: { py: .75 } }}>
      Planet packs
    </DialogTitle>
    <Tabs value={tab} onChange={(_, value: typeof tab) => {
      setTab(value)
      scrollContent.current?.scrollTo(0, 0)
    }} variant="fullWidth" aria-label="Planet pack sections" sx={{
      px: 2, flexShrink: 0, minHeight: 44, borderBottom: '1px solid', borderColor: 'divider',
      '& .MuiTab-root': { minWidth: 0, minHeight: 44, py: .75, fontSize: 14 },
      '& .MuiTab-root.Mui-focusVisible': { outlineOffset: -3 },
    }}>
      <Tab id="planet-packs-addons-tab" aria-controls="planet-packs-addons-panel" value="addons" label="Add-ons" />
      <Tab id="planet-packs-custom-tab" aria-controls="planet-packs-custom-panel" value="custom" label="Custom packs" />
    </Tabs>
    <DialogContent ref={scrollContent} sx={{
      px: 2, py: { xs: 1.5, sm: 2 }, minWidth: 0, minHeight: 0, scrollPaddingBlock: 8,
      [compactLandscape]: { py: 1 }, [narrowPhone]: { py: 1 },
    }}>
      <Box role="tabpanel" id="planet-packs-addons-panel" aria-labelledby="planet-packs-addons-tab" tabIndex={0} hidden={tab !== 'addons'}>
        <Typography component="h3" sx={{ ...sectionHeading, mb: 1, [narrowPhone]: { mb: .75 } }}>Built-in configurations</Typography>
        <Box component="ul" aria-label="Built-in planet configurations" sx={packList}>
          {matchingConfigurations.map(({ pack }) => <PackRow key={pack.id} name={pack.name}
            details="Official map · set missing costs in Link allowances" active={pack.id === currentPack.id}
            onUse={() => onSelect(pack.id)} />)}
        </Box>
        <Divider sx={{ my: 1.25, [compactLandscape]: { my: 1 }, [narrowPhone]: { my: 1 } }} />
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
          <Box>
            <Typography component="label" htmlFor="planet-packs-wormholes" sx={{ display: 'block', fontSize: 14, fontWeight: 500 }}>
              Wormholes
            </Typography>
            <Typography id="wormhole-setting-help" sx={supportingText}>
              Match your Kcalbeloh installation, then choose Use beside a configuration.
            </Typography>
            {pendingWormholes && <Typography role="status" sx={{ ...supportingText, mt: .5 }}>
              Still active: {currentPack.name}.
            </Typography>}
          </Box>
          <Switch checked={wormholes} onChange={(_, checked) => setWormholes(checked)} slotProps={{
            input: {
              id: 'planet-packs-wormholes',
              'aria-describedby': wormholes ? 'wormhole-setting-help' : 'wormhole-setting-help wormhole-setting-warning',
            },
          }} sx={{
            flexShrink: 0, height: 44, py: '15px',
            '& .MuiSwitch-switchBase': { py: '12px' },
            '&:has(.Mui-focusVisible)': { outline: `2px solid ${surfaces.focus}`, outlineOffset: -2 },
          }} />
        </Stack>
        {!wormholes && <Typography id="wormhole-setting-warning" sx={{ ...supportingText, mt: .75 }}>
          Routes within each system remain available. This planner has no Kerbol–Kcalbeloh connection with wormholes off.
        </Typography>}
        {(currentConfiguration || canEditAllowances) && <Stack direction="row" sx={{
          flexWrap: 'wrap', justifyContent: 'space-between', gap: .75, mt: 1,
        }}>
          {currentConfiguration && <Button size="small" onClick={() => onSelect(currentConfiguration.basePackId)}>Disable Kcalbeloh</Button>}
          {canEditAllowances && <Button variant="outlined" size="small" onClick={onEditAllowances}>Link allowances</Button>}
        </Stack>}
        <Divider sx={{ my: 1 }} />
        <Typography sx={supportingText}>Switching Stock ↔ OPM keeps Kcalbeloh and your wormhole choice. Choosing RSS turns Kcalbeloh off.</Typography>
      </Box>

      <Box role="tabpanel" id="planet-packs-custom-panel" aria-labelledby="planet-packs-custom-tab" hidden={tab !== 'custom'}>
        <Box sx={{
          display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1,
          [phoneStyles]: { gridTemplateColumns: 'minmax(0, 1fr)' },
        }}>
          <Button variant="contained" startIcon={<UploadFileRounded />} aria-describedby="pack-import-privacy" disabled={busy || atLimit} onClick={() => fileInput.current?.click()}>
            {busy ? 'Reading…' : 'Import JSON'}
          </Button>
          <Button variant="outlined" startIcon={<DownloadRounded />} disabled={busy} onClick={exportCurrentPack}>Export current pack</Button>
          <input ref={fileInput} type="file" aria-label="Import planet pack" accept=".json,application/json" disabled={busy || atLimit} hidden onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            void importFile(file)
          }} />
        </Box>
        <Typography id="pack-import-privacy" sx={{ ...supportingText, mt: .75 }}>Files stay in this browser.</Typography>
        <Typography sx={{ mt: 1.5, fontSize: 14, color: 'text.secondary', overflowWrap: 'anywhere' }}>
          Current pack: <Box component="strong" sx={{ color: 'text.primary', fontWeight: 500 }}>{currentPack.name}</Box>
        </Typography>
        {(storageWarning || errors.length > 0 || notice) && <Stack spacing={.75} sx={{ mt: 1.25 }}>
          {storageWarning && <Alert severity="warning" sx={{ py: .25, fontSize: 13, overflowWrap: 'anywhere', '& .MuiAlert-message': { minWidth: 0 } }}>{storageWarning}</Alert>}
          {errors.length > 0 && <Alert severity="error" sx={{ py: .25, fontSize: 13, overflowWrap: 'anywhere', '& .MuiAlert-message': { minWidth: 0 } }}>
            <Box component="ul" sx={{ m: 0, pl: 2, '& li + li': { mt: .25 } }}>
              {errors.slice(0, 5).map((error, index) => <li key={index}>{error}</li>)}
              {errors.length > 5 && <li>{errors.length - 5} more issues. Check the pack format guide below.</li>}
            </Box>
          </Alert>}
          {notice && <Alert severity="success" role="status" sx={{ py: .25, fontSize: 13, overflowWrap: 'anywhere', '& .MuiAlert-message': { minWidth: 0 } }}>{notice}</Alert>}
        </Stack>}
        <Divider sx={{ my: 1.25, [compactLandscape]: { my: 1 }, [narrowPhone]: { my: 1 } }} />
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, mb: 1 }}>
          <Typography component="h3" sx={sectionHeading}>Your packs</Typography>
          <Typography sx={{ ...supportingText, fontVariantNumeric: 'tabular-nums' }}>{customPacks.length}/{MAX_CUSTOM_PACKS}</Typography>
        </Stack>
        {customPacks.length === 0 && <Typography sx={{
          ...supportingText, px: 1.25, py: 1.5, textAlign: 'center',
          border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: surfaces.inset,
        }}>No custom packs yet.</Typography>}
        <Box component="ul" aria-label="Custom planet packs" sx={packList}>
          {customPacks.map(pack => <PackRow key={pack.id} name={pack.name}
            details={`v${pack.version} · ${pack.bodies.length} bodies · ${pack.nodes.length} map points`}
            active={pack.id === currentPack.id} disabled={busy} onUse={() => onSelect(pack.id)} onRemove={() => {
              onRemove(pack.id)
              setNotice(null)
              setErrors([])
            }} />)}
        </Box>
        {atLimit && <Typography role="status" sx={{ ...supportingText, mt: 1 }}>All {MAX_CUSTOM_PACKS} pack slots are in use. Remove a pack to import another.</Typography>}
      </Box>
    </DialogContent>
    <DialogActions disableSpacing sx={{
      px: 2, py: 1, flexShrink: 0, justifyContent: 'flex-end', gap: .75,
      borderTop: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset,
      [compactLandscape]: { py: .75 },
      [phoneStyles]: { flexDirection: 'column', alignItems: 'stretch' },
    }}>
      {tab === 'custom' && <Link href="https://github.com/AntonioToni/ksp-deltav/blob/main/docs/CUSTOM_PACKS.md" target="_blank" rel="noreferrer"
        sx={{ mr: 'auto', display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13 }}>Pack format guide</Link>}
      <Button variant="contained" onClick={onClose} sx={{ px: 2.5 }}>Done</Button>
    </DialogActions>
  </>
}

export default function PlanetPacksDialog({ open, ...props }: PlanetPacksDialogProps) {
  return <Dialog open={open} onClose={props.onClose} fullWidth maxWidth="sm" aria-labelledby="planet-packs-heading" sx={{ '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' } }}>
    <PackContent key={String(open)} {...props} />
  </Dialog>
}
