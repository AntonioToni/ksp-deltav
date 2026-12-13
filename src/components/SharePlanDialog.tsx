import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material'
import AltRouteRounded from '@mui/icons-material/AltRouteRounded'
import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import CellTowerRounded from '@mui/icons-material/CellTowerRounded'
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded'
import DownloadRounded from '@mui/icons-material/DownloadRounded'
import { deployment } from '../build/runtime'
import { planetPacks } from '../data/planetPacks'
import { encodePlan, type PlanExport } from '../planning/planTransport'
import { planProblem } from '../planning/portablePlans'
import { capturePortablePlan, initializedSections, planSections, type PlanSection } from '../planning/snapshots'
import type { PlanningState } from '../planning/state'
import type { PlanetPack } from '../types/planner'
import { detail, footer, missionModes, panel, paper, planAction, quantity, sectionLabels, signalSummary, systemLabel } from './planPresentation'

const sectionIcons = { mission: AltRouteRounded, relay: SatelliteAltRounded, signals: CellTowerRounded }

export interface ShareSource {
  name?: string
  state: PlanningState
  pack: PlanetPack
}

function summaries({ mission, relay, signals }: PlanningState, pack: PlanetPack) {
  const name = (id: string) => pack.bodies.find(body => body.id === id)?.name ?? 'Unset'
  const node = (id: string | null) => pack.nodes.find(node => node.id === id)?.label ?? 'Unset'
  const link = signals && signalSummary(signals, pack)
  const altitude = relay?.profiles.get(relay.bodyId)?.altitude
  return {
    mission: `${node(mission.startId)} → ${node(mission.endId)} · ${missionModes[mission.missionMode]}`,
    relay: relay && `${name(relay.bodyId)} · ${relay.satelliteCount} satellites${altitude ? ' · ' + quantity(altitude, 'km') : ''}`,
    signals: link && [link.chain.map(point => point.name).join(' → '), link.description].filter(Boolean).join(' · '),
  }
}

export default function SharePlanDialog({ source, onClose }: { source: ShareSource; onClose: () => void }) {
  const { state, pack, name } = source
  const [sections, setSections] = useState(() => initializedSections(state))
  const [result, setResult] = useState<PlanExport>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const linkField = useRef<HTMLInputElement>(null)
  const summary = summaries(state, pack)

  useEffect(() => {
    let current = true
    async function generate() {
      if (!sections.length) return
      const snapshot = await capturePortablePlan(state, planetPacks.includes(pack) ? undefined : pack, sections)
      if (!current) return
      if (snapshot.status === 'invalid') return setError(planProblem(snapshot.issues))
      const output = await encodePlan(snapshot.value, deployment, location.origin)
      if (current) setResult(output)
    }
    void generate().catch(error => {
      if (current) setError(error instanceof Error ? error.message : 'Could not prepare this plan.')
    })
    return () => { current = false }
  }, [sections, pack, state])

  useEffect(() => {
    if (message !== 'Link copied.' && message !== 'Download started.') return
    const timeout = setTimeout(() => setMessage(''), 3000)
    return () => clearTimeout(timeout)
  }, [message])

  function toggle(section: PlanSection) {
    setResult(undefined)
    setMessage('')
    setError('')
    setSections(previous => previous.includes(section) ? previous.filter(key => key !== section) : [...previous, section])
  }
  async function copy() {
    const field = linkField.current
    if (!result?.url || !field) return
    try {
      await navigator.clipboard.writeText(result.url)
      if (field === linkField.current) setMessage('Link copied.')
    } catch {
      if (field !== linkField.current) return
      field.focus()
      field.select()
      setMessage('Clipboard unavailable. Copy the selected link manually.')
    }
  }
  function download() {
    if (!result) return
    try {
      const url = URL.createObjectURL(new Blob([result.json], { type: 'application/json' }))
      try {
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = 'ksp-plan-' + sections.join('-') + '.json'
        anchor.click()
        setMessage('Download started.')
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
    } catch { setMessage('Download failed. Check browser download permissions.') }
  }

  return <Dialog open fullWidth maxWidth="xs" onClose={onClose} aria-labelledby="share-heading" sx={paper}>
    <DialogTitle id="share-heading" sx={{ px: 2, py: 1.25 }}>Share / Export plan</DialogTitle>
    <DialogContent sx={{ px: 2, pb: 1.5 }}>
      <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{name ? `Saved snapshot · ${name}` : 'Current working plan'}</Typography>
      <Typography sx={detail}>{systemLabel(pack)}</Typography>
      <Typography component="h3" sx={{ fontSize: 14, fontWeight: 500, mt: 1.5 }}>Include in shared plan</Typography>
      <Stack sx={{ mt: .75, mb: 1.5, gap: .75 }}>
        {planSections.map(section => {
          const Icon = sectionIcons[section]
          return <Box component="label" key={section} sx={{
            ...panel, display: 'flex', alignItems: 'center', pr: 1, py: .75, minHeight: 48, cursor: state[section] ? 'pointer' : 'default',
          }}>
            <Checkbox checked={sections.includes(section)} disabled={!state[section]} onChange={() => toggle(section)}
              slotProps={{ input: { 'aria-label': sectionLabels[section] } }} />
            <Icon sx={{ fontSize: 18, mr: 1, color: sections.includes(section) ? 'primary.main' : 'text.secondary' }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{sectionLabels[section]}</Typography>
              <Typography sx={detail}>{summary[section] ?? 'Not configured'}</Typography>
            </Box>
          </Box>
        })}
      </Stack>
      {result?.url && <TextField fullWidth size="small" inputRef={linkField} value={result.url} onFocus={event => event.target.select()}
        label={deployment.isPreview ? 'Preview link' : 'Shareable link'} slotProps={{ input: { readOnly: true, sx: { fontSize: 13 } } }} />}
      {error && <Alert severity="error">{error}</Alert>}
      <Box role="status" sx={{ ...detail, mt: 1 }}>
        {!sections.length ? 'Select at least one section.' : !result && !error ? 'Preparing plan…' : result?.note}
        {message && <Typography sx={{ ...detail, color: 'primary.main' }}>{message}</Typography>}
      </Box>
      <Typography sx={{ ...detail, mt: 1 }}>Anyone with the link or file can view the selected inputs.</Typography>
    </DialogContent>
    <DialogActions disableSpacing sx={{ ...footer, px: 1, gap: .5, '& .MuiButton-root': { px: 1 }, '@media (max-width: 374px)': { '& .MuiButton-startIcon': { display: 'none' } } }}>
      <Button size="small" sx={{ ...planAction, mr: 'auto' }} onClick={onClose}>Close</Button>
      <Button size="small" sx={planAction} variant={result && !result.url ? 'contained' : 'outlined'} disabled={!result}
        onClick={download} startIcon={<DownloadRounded />}>Export JSON</Button>
      {(!result || result.url) && <Button size="small" sx={planAction} variant="contained" disabled={!result?.url}
        onClick={() => void copy()} startIcon={<ContentCopyRounded />}>Copy link</Button>}
    </DialogActions>
  </Dialog>
}
