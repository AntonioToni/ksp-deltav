import { useId, useRef, useState } from 'react'
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import { RelayTooltip as Tooltip } from './RelayOverlays'
import { surfaces } from '../theme'
import AddRounded from '@mui/icons-material/AddRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { vesselAntennas, type CommNetAntenna } from '../data/commnet'
import { calculateAntennaArray, type AntennaArrayEntry } from '../utils/antennaArray'
import { resolveSignalEndpointPower } from '../utils/signalEndpoint'
import { phoneSheet } from '../responsive'
import { commNetAction, commNetEditorActions, commNetEditorContent, commNetEditorTitle, commNetField, commNetGap, commNetPanel, commNetType } from './commNetStyles'

interface AntennaArrayDialogProps {
  open: boolean
  role: 'relay' | 'client'
  entries: readonly AntennaArrayEntry[]
  antennas?: readonly CommNetAntenna[]
  title?: string
  requireRelay?: boolean
  showReceivingPower?: boolean
  onApply: (entries: AntennaArrayEntry[]) => void
  onClose: () => void
}

interface DraftEntry {
  key: number
  antennaId: string
  count: string
}

const powerFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 })
const exactFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })

function formatPower(power: number): string {
  if (power >= 1e9) return `${powerFormat.format(power / 1e9)} Gm`
  if (power >= 1e6) return `${powerFormat.format(power / 1e6)} Mm`
  if (power >= 1e3) return `${powerFormat.format(power / 1e3)} km`
  return `${powerFormat.format(power)} m`
}

function validCount(text: string): boolean {
  const count = Number(text)
  return text.trim() !== '' && Number.isInteger(count) && count >= 1 && count <= 100
}

function ArrayContent({ role, entries, antennas: catalog = vesselAntennas, title: customTitle, requireRelay, showReceivingPower, onApply, onClose, headingId }: Omit<AntennaArrayDialogProps, 'open'> & { headingId: string }) {
  const antennas = role === 'relay' ? catalog.filter(antenna => antenna.relay) : catalog
  const [draft, setDraft] = useState<DraftEntry[]>(() => entries.map((entry, index) => ({ key: index, antennaId: entry.antennaId, count: String(entry.count) })))
  const nextKey = useRef(entries.length)
  const parsed = draft.map(entry => ({ antennaId: entry.antennaId, count: entry.count.trim() === '' ? NaN : Number(entry.count) }))
  const result = calculateAntennaArray(parsed, role, catalog)
  const missingRelay = requireRelay && !parsed.some(entry => catalog.some(antenna => antenna.id === entry.antennaId && antenna.relay))
  const receiving = showReceivingPower && result.status === 'success'
    ? resolveSignalEndpointPower({ selection: 'array', array: parsed, customPower: '' }, 'receiver', catalog, [])
    : null
  const available = antennas.filter(antenna => !draft.some(entry => entry.antennaId === antenna.id))
  const enteredCount = draft.reduce((sum, entry) => sum + (validCount(entry.count) ? Number(entry.count) : 0), 0)
  const atLimit = available.length === 0 || enteredCount >= 100
  const title = customTitle ?? (role === 'relay' ? 'Relay antenna array' : 'Surface antenna array')

  function update(key: number, changes: Partial<Omit<DraftEntry, 'key'>>) {
    setDraft(previous => previous.map(entry => entry.key === key ? { ...entry, ...changes } : entry))
  }

  function add() {
    const antenna = available[0]
    if (atLimit || !antenna) return
    const key = nextKey.current++
    setDraft(previous => [...previous, { key, antennaId: antenna.id, count: '1' }])
  }

  const exactPower = result.status === 'success' ? `${exactFormat.format(result.effectivePower)} m` : undefined
  const powerStyle = { ...commNetType.result, display: 'block', color: '#a5e4d5', overflowWrap: 'anywhere' } as const
  const powerOutput = <Typography component="output" data-testid="antenna-array-power" aria-description={exactPower} tabIndex={exactPower ? 0 : undefined} aria-live="polite"
    sx={{ ...powerStyle, '&:focus-visible': { outline: `2px solid ${surfaces.focus}`, outlineOffset: 2 } }}>{result.status === 'success' ? formatPower(result.effectivePower) : '—'}</Typography>
  const warning = result.status === 'invalid' ? result.errors[0]
    : missingRelay ? 'Include at least one relay antenna to receive and forward this link.'
      : receiving?.status === 'needs-relay' ? 'Add a relay-capable antenna to receive this link.' : null

  return <>
    <DialogTitle id={headingId} sx={commNetEditorTitle}>{title}</DialogTitle>
    <DialogContent sx={commNetEditorContent}>
      {draft.length === 0 && <Typography sx={{ ...commNetType.secondary, p: commNetGap.md, color: 'text.secondary', border: '1px dashed', borderColor: 'divider', borderRadius: 1 }}>
        Add an antenna to calculate this craft's power.
      </Typography>}
      <Box component="ul" aria-label="Antenna array parts" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: commNetGap.sm }}>
        {draft.map((entry, index) => {
          const antenna = antennas.find(candidate => candidate.id === entry.antennaId)
          const invalidCount = entry.count !== '' && !validCount(entry.count)
          return <Box component="li" key={entry.key} sx={{ ...commNetPanel, p: commNetGap.sm, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px auto', gap: commNetGap.xs, alignItems: 'center' }}>
            <TextField select fullWidth size="small" label={`Antenna ${index + 1}`} value={entry.antennaId} onChange={event => update(entry.key, { antennaId: event.target.value })} sx={commNetField}>
              {!antenna && <MenuItem value={entry.antennaId} disabled sx={commNetType.body}>Unavailable antenna</MenuItem>}
              {antennas.map(option => <MenuItem key={option.id} value={option.id} disabled={draft.some(other => other.key !== entry.key && other.antennaId === option.id)} sx={commNetType.body}>{option.name}</MenuItem>)}
            </TextField>
            <TextField required size="small" type="number" label="Count" value={entry.count} error={invalidCount} onChange={event => update(entry.key, { count: event.target.value })} slotProps={{ htmlInput: { 'aria-label': `Antenna count ${index + 1}`, min: 1, max: 100, step: 1 } }} sx={{ ...commNetField, '& .MuiInputBase-input': { px: 1, py: 1 } }} />
            <IconButton size="small" aria-label={`Remove antenna ${index + 1}`} onClick={() => setDraft(previous => previous.filter(other => other.key !== entry.key))}
              sx={{ width: 36, height: 36, [phoneSheet]: { width: 44, height: 44 } }}><CloseRounded sx={{ fontSize: 18 }} /></IconButton>
            {antenna && <Typography sx={{ ...commNetType.caption, gridColumn: '1 / -1', color: 'text.secondary' }}>
              Power {formatPower(antenna.power)}
            </Typography>}
            {invalidCount && <Typography sx={{ ...commNetType.caption, gridColumn: '1 / -1', color: 'error.main' }}>Enter a whole number from 1 to 100.</Typography>}
          </Box>
        })}
      </Box>
    </DialogContent>
    <Box sx={{ px: commNetGap.lg, pb: commNetGap.xs, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: commNetGap.sm }}>
      <Button size="small" startIcon={<AddRounded sx={{ fontSize: '18px !important' }} />} onClick={add} disabled={atLimit} sx={commNetAction}>Add antenna</Button>
      <Typography sx={{ ...commNetType.caption, color: 'text.secondary' }}>Up to 100 per craft</Typography>
    </Box>
    <Box sx={{ mx: commNetGap.lg, ...commNetPanel, p: commNetGap.sm }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: commNetGap.sm, ...commNetType.secondary, color: 'text.secondary' }}>
        <span>Effective antenna power</span>
        <span><Box component="output" data-testid="antenna-array-count">{result.status === 'success' ? result.totalCount : '—'}</Box> antennas</span>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: showReceivingPower ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: commNetGap.sm, mt: commNetGap.xs }}>
        <Box>
          {showReceivingPower && <Typography sx={{ ...commNetType.caption, color: 'text.secondary' }}>Sending</Typography>}
          {exactPower ? <Tooltip describeChild disableInteractive title={<span>{exactPower}</span>}>{powerOutput}</Tooltip> : powerOutput}
        </Box>
        {showReceivingPower && <Box>
          <Typography sx={{ ...commNetType.caption, color: 'text.secondary' }}>Receiving</Typography>
          <Typography component="output" aria-label="Receiving power" sx={powerStyle}>{receiving?.status === 'success' ? formatPower(receiving.power) : '—'}</Typography>
        </Box>}
      </Box>
      {warning && <Typography role="status" sx={{ ...commNetType.caption, mt: commNetGap.xs, color: 'secondary.main' }}>{warning}</Typography>}
    </Box>
    <DialogActions sx={commNetEditorActions}>
      <Button onClick={onClose} sx={commNetAction}>Cancel</Button>
      <Button variant="contained" disabled={result.status !== 'success' || missingRelay} onClick={() => { if (result.status === 'success' && !missingRelay) onApply(parsed) }} sx={commNetAction}>Apply</Button>
    </DialogActions>
  </>
}

export default function AntennaArrayDialog({ open, role, ...props }: AntennaArrayDialogProps) {
  const id = useId().replace(/:/g, '')
  const headingId = `${id}-antenna-array-heading`
  return <Dialog open={open} onClose={props.onClose} fullWidth maxWidth="sm" aria-labelledby={headingId} sx={{ '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' } }}>
    <ArrayContent key={`${role}:${open}`} role={role} headingId={headingId} {...props} />
  </Dialog>
}
