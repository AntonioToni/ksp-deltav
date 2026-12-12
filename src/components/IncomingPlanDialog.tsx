import { Fragment, useEffect, useState } from 'react'
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import PublicRounded from '@mui/icons-material/PublicRounded'
import { celestialBodyPortrait, celestialBodyImage } from '../data/celestialBodyImages'
import { getBasePackId } from '../data/planetPacks'
import { getRadioProfile, supportsOpmDsnExtension } from '../data/radioProfiles'
import { readInstalledPacks } from '../planning/browserWorkingPlan'
import { decodeFragment, readPlanFile } from '../planning/planTransport'
import { inspectPortable, type Preview } from '../planning/portablePlans'
import { planSections } from '../planning/snapshots'
import type { PlanetPack } from '../types/planner'
import { detail, footer, heading, missionModes, panel, paper, planAction, sectionLabels, signalChain, systemLabel } from './planPresentation'

function Portrait({ pack, id, size }: { pack: PlanetPack; id: string; size: number }) {
  const src = celestialBodyPortrait(pack.id, id) ?? celestialBodyImage(pack.id, id)
  return src ? <img alt="" width={size} height={size} src={src} style={{ objectFit: 'contain' }} />
    : <PublicRounded sx={{ fontSize: size, color: 'text.secondary' }} />
}

function Constellation({ count }: { count: number }) {
  return <Box component="svg" aria-hidden="true" viewBox="0 0 64 64" sx={{ width: 64, flexShrink: 0, color: 'primary.main' }}>
    <circle cx="32" cy="32" r="13" fill="currentColor" opacity=".3" />
    <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" opacity=".6" />
    {Array.from({ length: count }, (_, i) => <circle key={i} cx="32" cy="6" r="3" fill="currentColor"
      transform={`rotate(${i * 360 / count} 32 32)`} />)}
  </Box>
}

const card = { ...panel, p: 1.25, mt: 1 }
const label = { fontSize: 14, fontWeight: 500, lineHeight: 1.35 }
function PreviewContent({ preview }: { preview: Preview }) {
  const { state: { mission, signals, relay, radio }, pack, plan: { sections } } = preview
  const body = (id: string) => pack.bodies.find(body => body.id === id)?.name ?? 'Unset'
  const node = (id: string | null) => pack.nodes.find(node => node.id === id)
  function endpoint(id: string | null, empty: string) {
    const point = node(id)
    return <Stack sx={{ flex: 1, minWidth: 0, alignItems: 'center', textAlign: 'center' }}>
      {point ? <>
        <Portrait pack={pack} id={point.bodyId} size={48} />
        <Typography sx={label}>{body(point.bodyId)}</Typography>
        <Typography sx={detail}>{point.label}</Typography>
      </> : <Typography sx={detail}>{empty}</Typography>}
    </Stack>
  }
  const altitude = relay?.profiles.get(relay.bodyId)
  const profile = radio && getRadioProfile(radio.radioId)
  const antenna = relay?.relayId === 'array' ? `Array · ${relay.relayArray?.reduce((n, entry) => n + entry.count, 0)} antennas`
    : relay?.relayId === 'custom' ? 'Custom relay' : profile?.relayAntennas.find(part => part.id === relay?.relayId)?.name
  const omitted = planSections.filter(section => !sections.includes(section))
  const dsn = [signals?.savedADraft, signals?.savedBDraft].find(draft => draft?.selection.startsWith('dsn:'))?.selection.slice(4)
  const extended = profile && supportsOpmDsnExtension(profile) && radio?.extendOpmDsn && getBasePackId(pack.id) === 'opm'
  return <>
    <Typography sx={heading}>{systemLabel(pack)}</Typography>
    <Typography sx={detail}>{sections.length} {sections.length === 1 ? 'section' : 'sections'} · <Box component="span" sx={{ color: preview.blocked ? 'warning.main' : 'success.main' }}>
      {preview.blocked ? 'Cannot load' : preview.install ? 'Installation required' : 'Compatible'}
    </Box></Typography>
    {preview.blocked && <Alert sx={{ mt: 1 }} severity="warning">{preview.blocked}</Alert>}
    {preview.install && <Alert sx={{ mt: 1 }} severity="info">This file includes a custom planet pack ({pack.id}). Loading will install it in this browser.</Alert>}
    {sections.includes('mission') && <Box sx={card}>
      <Typography sx={label}>{sectionLabels.mission}</Typography>
      <Stack direction="row" sx={{ alignItems: 'center', my: .75 }}>
        {endpoint(mission.startId, 'No origin')}
        <Typography sx={{ fontSize: 24, color: 'primary.main' }}>{{ 'one-way': '→', 'round-trip': '⇄', 'return-only': '←' }[mission.missionMode]}</Typography>
        {endpoint(mission.endId, 'No destination')}
      </Stack>
      <Typography sx={detail}>{missionModes[mission.missionMode]} · {mission.redundancy}% reserve</Typography>
      {!!mission.waypointIds.length && <Typography sx={detail}>Stops · {mission.waypointIds.map(id => node(id)?.label).join(' → ')}</Typography>}
    </Box>}
    {relay && <Box sx={card}>
      <Typography sx={label}>{sectionLabels.relay}</Typography>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', mt: .5 }}>
        <Constellation count={relay.satelliteCount} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={label}>{body(relay.bodyId)} · {relay.satelliteCount} satellites</Typography>
          <Typography sx={detail}>{altitude?.altitude ? `${altitude.altitude} km` : 'Altitude unset'} · {altitude?.altitudeAutomatic ? 'Automatic' : 'Manual'}</Typography>
          <Typography sx={detail}>{antenna} · {relay.deploymentMode === 'higher' ? 'Higher' : 'Lower'} deployment</Typography>
        </Box>
      </Stack>
    </Box>}
    {signals && <Box sx={card}>
      <Typography sx={label}>{sectionLabels.signals}</Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', my: 1 }}>
        {signalChain(signals).map((id, i) => <Fragment key={i}>
          {i > 0 && <Box sx={{ color: 'primary.main' }}>→</Box>}
          <Stack direction="row" sx={{ alignItems: 'center', gap: .5, minWidth: 0 }}>
            <Portrait pack={pack} id={id} size={24} /><Typography sx={label}>{body(id)}</Typography>
          </Stack>
        </Fragment>)}
      </Stack>
      <Typography sx={detail}>{profile?.name} · {signals.relays.length} {signals.relays.length === 1 ? 'relay' : 'relays'} · DSN {dsn ? `level ${dsn === 'dsn4' && !extended ? '3' : dsn.slice(-1)} ` : ''}×{radio?.dsnModifier}{extended && ' · OPM extension'}</Typography>
    </Box>}
    {omitted.length > 0 && <Typography sx={{ ...detail, mt: 1 }}>Not included · {omitted.map(key => sectionLabels[key]).join(', ')}</Typography>}
    <Typography sx={{ ...detail, mt: 1 }}>Loading replaces your working inputs. {omitted.length > 0 && 'Omitted sections start with defaults. '}Named plans stay unchanged.</Typography>
  </>
}

interface Props {
  input: File | string
  local: ReturnType<typeof readInstalledPacks>
  disabled: boolean
  error: string
  onCancel: () => void
  onLoad: (preview: Preview) => void
}

export default function IncomingPlanDialog({ input, local, disabled, error, onCancel, onLoad }: Props) {
  const [preview, setPreview] = useState<Preview>()
  const [failure, setFailure] = useState('')
  useEffect(() => {
    let current = true
    async function inspect() {
      const data = typeof input === 'string' ? await decodeFragment(input) : await readPlanFile(input)
      const result = await inspectPortable(data, typeof input === 'string', local, readInstalledPacks())
      if (current) setPreview(result)
    }
    void inspect().catch(error => {
      if (current) setFailure(error instanceof Error ? error.message.slice(0, 180) : 'Could not read the plan.')
    })
    return () => { current = false }
  }, [input, local])
  return <Dialog open fullWidth maxWidth="xs" onClose={onCancel} aria-labelledby="preview-title" sx={paper}>
    <DialogTitle id="preview-title" sx={{ px: 2, py: 1.25 }}>{typeof input === 'string' ? 'Shared plan' : 'Imported plan'}</DialogTitle>
    <DialogContent sx={{ px: 2, pb: 1.5 }}>
      {failure ? <Alert severity="error">{failure}</Alert> : preview ? <PreviewContent preview={preview} /> : <Typography role="status">Checking plan…</Typography>}
      {error && <Alert sx={{ mt: 1 }} severity="error">{error}</Alert>}
    </DialogContent>
    <DialogActions disableSpacing sx={footer}>
      <Button size="small" sx={planAction} onClick={onCancel}>Cancel</Button>
      <Button size="small" sx={planAction} variant="contained" disabled={disabled || !preview || !!preview.blocked}
        onClick={() => preview && onLoad(preview)}>{preview?.install ? 'Install and load' : 'Load plan'}</Button>
    </DialogActions>
  </Dialog>
}
