import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  Menu, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import WorkingPlanNotice from './WorkingPlanNotice'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import SaveOutlined from '@mui/icons-material/SaveOutlined'
import PublicRounded from '@mui/icons-material/PublicRounded'
import { resolveRoute } from '../build/plannerRoutes'
import SharePlanDialog, { type ShareSource } from './SharePlanDialog'
import IncomingPlanDialog from './IncomingPlanDialog'
import { actionSize, detail, heading, missionModes, panel, paper, planAction, signalSummary, systemLabel, touchActions } from './planPresentation'
import type { Incoming } from '../planning/useIncomingPlan'
import type { Preview } from '../planning/portablePlans'
import { celestialBodyImage } from '../data/celestialBodyImages'
import { observeWorkingPlan, packStorageKey, readInstalledPacks } from '../planning/browserWorkingPlan'
import { changePlan, installedPack, listPlans, openPlan } from '../planning/namedPlanDatabase'
import {
  captureNamedDraft, hasPlanChanges, MAX_PLAN_NAME, newPlan, sourceOf,
  type NamedChange, type PlanRow,
} from '../planning/namedPlans'
import type { PlanningState } from '../planning/state'
import type { PlanningStore } from '../planning/store'
import type { PlanSource } from '../planning/workingPlanDatabase'
import type { WorkingPersistence, WorkingStatus } from '../planning/workingPlanPersistence'
import { phoneStyles, shortLandscape } from '../responsive'
import { surfaces } from '../theme'
import type { PlanetPack } from '../types/planner'
import CelestialBodyImage from './CelestialBodyImage'

interface Props {
  incoming?: Incoming
  local: ReturnType<typeof readInstalledPacks>
  onImport: (file: File) => void
  store: PlanningStore
  pack: PlanetPack
  persistence: WorkingPersistence
  onClose: () => void
}

type Target = PlanSource | 'new' | { preview: Preview }
type Prompt =
  | { kind: 'replace'; target: Target }
  | { kind: 'save'; then?: Target }
  | { kind: 'rename' | 'duplicate' | 'delete'; plan: PlanSource }

const landscape = `@media ${shortLandscape}`
const rowAction = { ...actionSize, minWidth: 36, flexShrink: 0, [touchActions]: { minWidth: 44, minHeight: 44 } } as const
const menuAction = { ...actionSize, fontSize: 14 } as const
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function summary({ mission, relay, signals }: PlanningState, pack: PlanetPack) {
  const origin = pack.nodes.find(node => node.id === mission.startId)
  const destination = pack.nodes.find(node => node.id === mission.endId)
  const path = signals && signalSummary(signals, pack)
  const body = pack.bodies.find(body => body.id === (destination?.bodyId ?? relay?.bodyId ?? path?.receiver.id ?? origin?.bodyId))
  const system = systemLabel(pack)
  const mode = missionModes[mission.missionMode]
  const route = origin || destination ? `${origin?.label ?? 'No origin'} → ${destination?.label ?? 'No destination'}` : undefined
  const name = (id: string) => pack.bodies.find(body => body.id === id)?.name ?? (id || 'No body')
  const network = relay?.bodyId ? `${name(relay.bodyId)} · ${relay.satelliteCount} satellites` : undefined
  const link = signals && path && `${path.sender.name} → ${path.receiver.name}${signals.relays.length ? ` · ${signals.relays.length} relay${signals.relays.length === 1 ? '' : 's'}` : ''}`
  const portrait = body && celestialBodyImage(pack.id, body.id)
    ? <CelestialBodyImage packId={pack.id} body={body} size={28} lazy />
    : <PublicRounded sx={{ fontSize: 26, color: 'text.secondary' }} />
  return { system, mode, route, network, link, portrait }
}

function workingLabel(status: WorkingStatus, review: boolean) {
  if (review && (status.kind === 'conflict' || status.kind === 'recovery')) return 'Autosave paused.'
  if (review && status.kind === 'warning') return 'Working changes are only in this tab.'
  switch (status.kind) {
    case 'saved': return 'Working plan saved locally'
    case 'pending': return 'Saving working plan…'
    case 'ready': return 'Local autosave ready'
    case 'loading': return 'Checking local storage…'
    case 'conflict': case 'recovery': return 'Autosave paused. Close Plans to review local recovery options.'
    case 'warning': return 'Working changes are only in this tab. Close Plans to retry saving.'
  }
}

function failure(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') return 'Browser storage is full. Free space and try again.'
    if (error.name === 'AbortError') return 'Storage was interrupted. Try again.'
    return 'Saved plans are unavailable. Check browser storage and try again.'
  }
  return error instanceof Error ? error.message : 'Could not access saved plans.'
}

export default function SavedPlansDialog({ store, pack, persistence, onClose, incoming, local, onImport }: Props) {
  const state = useSyncExternalStore(store.subscribe, store.getState)
  const status = useSyncExternalStore(persistence.subscribe, persistence.getStatus)
  const source = useSyncExternalStore(persistence.subscribe, persistence.getSource)
  const [review, setReview] = useState(false)
  const [validation, setValidation] = useState(0)
  const needsReview = status.kind === 'conflict' || status.kind === 'recovery'
  const [share, setShare] = useState<ShareSource>()
  const file = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<PlanRow[]>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [listError, setListError] = useState('')
  const [prompt, setPrompt] = useState<Prompt>()
  const [menu, setMenu] = useState<{ anchor: HTMLElement; plan: PlanSource }>()
  const [name, setName] = useState('')
  const requests = useRef(0)
  const observer = useRef<ReturnType<typeof observeWorkingPlan> | null>(null)
  const refresh = useCallback(async () => {
    const request = ++requests.current
    try {
      const plans = await listPlans()
      if (request === requests.current) { setRows(plans); setListError('') }
    } catch (error) {
      if (request === requests.current) setListError(failure(error))
    }
  }, [])

  useEffect(() => {
    const check = () => { void refresh() }
    const subscription = observeWorkingPlan({ check, flush() {}, packsChanged() {} }, 'named')
    observer.current = subscription
    check()
    return () => { observer.current = null; subscription.close() }
  }, [refresh])

  // Remount the validator and retire any confirmation tied to its old result.
  useEffect(() => {
    if (incoming?.key === undefined) return
    let installed = readInstalledPacks()
    function recheck() {
      const next = readInstalledPacks()
      if (next === installed || next.warning && next.warning === installed.warning && !next.packs.length && !installed.packs.length) return
      installed = next
      setValidation(value => value + 1)
      setPrompt(undefined)
      setProblem('')
    }
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key === packStorageKey) recheck()
    }
    window.addEventListener('focus', recheck)
    window.addEventListener('storage', storage)
    return () => {
      window.removeEventListener('focus', recheck)
      window.removeEventListener('storage', storage)
    }
  }, [incoming?.key])

  const selected = source && rows?.find(row => row.record?.id === source.id)
  const associated = source && selected?.record?.revision === source.revision ? selected.state : undefined
  const changed = useMemo(() => hasPlanChanges(state, pack, associated), [state, pack, associated])
  const stale = Boolean(source && rows && !associated && !busy)
  const current = summary(state, pack)
  const available = !!rows && !listError
  const cancel = () => { setPrompt(undefined); setProblem('') }
  function ask(next: Prompt) {
    setMenu(undefined)
    setName(next.kind === 'rename' ? next.plan.name : next.kind === 'duplicate' ? `${next.plan.name} copy` : '')
    setProblem('')
    setPrompt(next)
  }

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setProblem('')
    try {
      await work()
      setPrompt(undefined)
    } catch (error) {
      setProblem(failure(error))
      void refresh()
    } finally { setBusy(false) }
  }

  async function replace(target: Target) {
    if (target !== 'new' && 'preview' in target) {
      if (!incoming || state !== store.getState()) throw new Error('The working plan changed. Try again.')
      await incoming.accept(target.preview)
      requestAnimationFrame(() => document.getElementById(resolveRoute(location.pathname) === 'commnet' ? 'relay-plans' : 'map-plans')?.focus())
      return
    }
    const loaded = target === 'new' ? undefined : await openPlan(target)
    if (!observer.current || state !== store.getState()) throw new Error('The working plan changed. Try again.')
    persistence.replace(loaded?.state ?? newPlan(pack), loaded?.custom, loaded && sourceOf(loaded.record))
    // Replacement remounts the workspace, including the original dialog trigger.
    requestAnimationFrame(() => document.getElementById(resolveRoute(location.pathname) === 'commnet' ? 'relay-plans' : 'map-plans')?.focus())
  }

  function requestReplacement(target: Target) {
    if (changed || (source && !associated) || (!source && target !== 'new' && pack.id !== 'stock'
      && ('preview' in target ? target.preview.pack : rows?.find(row => row.record?.id === target.id)?.pack) !== pack)) ask({ kind: 'replace', target })
    else void run(() => replace(target))
  }

  async function commit(change: NamedChange) {
    const saved = await changePlan(change)
    observer.current?.notify(saved?.revision ?? crypto.randomUUID())
    if (!observer.current || state !== store.getState()) return
    if (saved && (change.kind === 'create' || change.kind === 'update'
      || change.kind === 'rename' && source?.id === saved.id && source.revision === change.expected.revision)) {
      persistence.associate(sourceOf(saved))
    } else if (change.kind === 'delete' && source?.id === change.expected.id) persistence.associate()
    await refresh()
  }

  async function submit(action: Prompt) {
    if (action.kind === 'replace') return replace(action.target)
    if (action.kind === 'save') {
      const draft = await captureNamedDraft(state, pack, installedPack)
      await commit({ kind: 'create', draft, name })
      if (action.then) {
        setPrompt(undefined)
        await replace(action.then)
      }
    } else if (action.kind === 'delete') await commit({ kind: 'delete', expected: action.plan })
    else await commit({ kind: action.kind, name, expected: action.plan })
  }

  const title = prompt && { save: 'Save as', rename: 'Rename plan', duplicate: 'Duplicate plan', delete: 'Delete plan?', replace: 'Save this working plan?' }[prompt.kind]
  return <>
    {incoming && !review ? <IncomingPlanDialog key={validation} input={incoming.input} local={local}
      disabled={busy || (!rows && !listError) || needsReview}
      onReview={needsReview ? () => { setProblem(''); setReview(true) } : undefined}
      error={problem}
      onCancel={() => {
        incoming.dismiss()
        if (typeof incoming.input !== 'string') requestAnimationFrame(() => document.getElementById('plan-import')?.focus())
      }} onLoad={preview => requestReplacement({ preview })} />
    : <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : review ? () => setReview(false) : onClose} aria-labelledby="plans-heading" sx={paper}>
    <DialogTitle id="plans-heading" sx={{ px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: .75, fontSize: { xs: 18, sm: 20 }, [landscape]: { py: .75 } }}>
      <FolderOutlined sx={{ fontSize: 21, color: 'primary.main' }} />{review ? 'Review local plan' : 'Manage & Share plans'}
    </DialogTitle>
    <DialogContent sx={{ px: 2, pb: 1.5, [phoneStyles]: { px: 1.5 } }}>
      <Typography component="h3" sx={{ ...heading, mb: .75 }}>Current working plan</Typography>
      <Box sx={{ ...panel, p: 1.25 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25 }}>
          {current.portrait}
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{source?.name ?? 'Unnamed working plan'}</Typography>
            {current.route && <Typography sx={{ fontSize: 14 }}>{current.route}</Typography>}
            <Typography sx={detail}>{current.system} · {current.mode}</Typography>
          </Box>
        </Stack>
        {current.network && <Typography sx={{ ...detail, mt: .75 }}>Network · {current.network} · {state.relay?.deploymentMode === 'higher' ? 'Higher' : 'Lower'} deployment</Typography>}
        {current.link && <Typography sx={detail}>Signals · {current.link}</Typography>}
        <Box role="status" sx={{ mt: 1 }}>
          {busy && !prompt && <Typography sx={detail}>Checking saved plans…</Typography>}
          <Typography sx={{ ...detail, color: status.kind === 'saved' ? 'success.main' : 'text.secondary' }}>{workingLabel(status, review)}</Typography>
          {associated && available && <Typography sx={{ ...detail, color: changed ? 'warning.main' : 'text.secondary' }}>{changed ? 'Changes since named save' : 'Named plan up to date'}</Typography>}
          {stale && <Typography sx={{ ...detail, color: 'warning.main' }}>
            {selected ? 'The named plan changed or is incompatible. Open the latest copy or use Save as.' : 'The named plan was deleted or is unreadable. Use Save as to keep a separate copy.'}
          </Typography>}
        </Box>
        <Stack direction="row" sx={{ gap: .75, mt: 1, flexWrap: 'wrap' }}>
          <Button size="small" variant="contained" disabled={busy || !available} onClick={() => ask({ kind: 'save' })}
            startIcon={<SaveOutlined />} sx={{ ...planAction, '@media (max-width: 359px)': { '& .MuiButton-startIcon': { display: 'none' } } }}>Save as</Button>
          {!review && source && associated && changed && <Button size="small" variant="outlined" sx={planAction} disabled={busy || !available} onClick={() => void run(async () => {
            await commit({ kind: 'update', expected: source, draft: await captureNamedDraft(state, pack, installedPack) })
          })}>Update</Button>}
          {!review && <Button size="small" sx={planAction} variant="outlined" disabled={busy} onClick={() => setShare({ state: structuredClone(state), pack })}>Share / Export</Button>}
          {!review && <Button size="small" sx={{ ...planAction, ml: 'auto' }} disabled={busy || (!rows && !listError)} onClick={() => requestReplacement('new')}>New plan</Button>}
        </Stack>
      </Box>
      {review ? <Stack sx={{ mt: 1, gap: 1, '& .MuiAlert-root button': planAction }}>
        {needsReview && <Typography sx={detail}>Save as keeps a separate copy. Loading the saved working plan discards this tab’s edits. Replacing it overwrites the browser’s working plan.</Typography>}
        {!busy && <WorkingPlanNotice status={status} onLoad={() => void run(persistence.load)}
          onKeep={() => void run(async () => {
            persistence.keep()
            if (!await persistence.settled()) throw new Error('Could not replace the saved working plan. Your edits are still in this tab.')
          })}
          onRetry={() => void run(async () => { await persistence.retry() })} />}
      </Stack> : <>
      <Stack direction="row" sx={{ gap: 1, alignItems: 'center', mt: 1, mb: .5, [landscape]: { mt: 1 } }}>
        <Typography component="h3" sx={heading}>Your plans</Typography>
        {rows && <Typography sx={detail}>{rows.length} {rows.length === 1 ? 'plan' : 'plans'}</Typography>}
        <input hidden ref={file} type="file" accept=".json,application/json" aria-label="Import plan file" onChange={event => {
          const selected = event.target.files?.[0]
          event.target.value = ''
          if (selected) onImport(selected)
        }} />
        <Button id="plan-import" size="small" sx={{ ...planAction, ml: 'auto' }} disabled={busy} onClick={() => file.current?.click()}>Import</Button>
      </Stack>
      {listError && <Alert severity="warning" action={<Button size="small" sx={planAction} onClick={() => void refresh()}>Retry</Button>}>{listError}</Alert>}
      {!listError && !rows?.length && <Typography sx={{ ...panel, ...detail, py: 2, [landscape]: { py: 1 }, textAlign: 'center' }}>{rows ? 'No saved plans yet.' : 'Checking saved plans…'}</Typography>}
      <Box component="ul" aria-label="Your plans" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: .75 }}>
        {rows?.map((row, i) => {
          const record = row.record
          const info = row.state && summary(row.state, row.pack)
          const active = record && record.id === source?.id && source.revision === record.revision
          return <Box component="li" key={record?.id ?? i} aria-current={active || undefined} sx={{
            ...panel, px: 1, py: .875, display: 'flex', alignItems: 'center', gap: 1,
            ...(active && { borderColor: 'primary.main', bgcolor: surfaces.selected }),
            [phoneStyles]: { gap: .5, px: .75 },
          }}>
            {info && <Box sx={{ display: 'flex', '@media (max-width: 359px)': { display: 'none' } }}>{info.portrait}</Box>}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{record?.name ?? 'Unreadable plan'}
                {active && <Box component="span" sx={{ color: 'primary.main', fontSize: 12 }}> · Current</Box>}
              </Typography>
              {info && <>
                {info.route && <Typography sx={detail}>{info.route} · {info.mode}</Typography>}
                <Typography sx={detail}>{info.system}</Typography>
                {info.network && <Typography sx={detail}>Network · {info.network}</Typography>}
                {info.link && <Typography sx={detail}>Signals · {info.link}</Typography>}
              </>}
              {row.problem && <Typography sx={{ ...detail, color: 'warning.main' }}>{row.problem}</Typography>}
              {record && <Typography sx={{ ...detail, fontSize: 12 }}>{date.format(record.updatedAt)}</Typography>}
            </Box>
            {record && <>
              <Button size="small" sx={{ ...rowAction, px: .75 }} disabled={busy || !available || !info} aria-label={`Open ${record.name}`} onClick={() => requestReplacement(sourceOf(record))}>Open</Button>
              <IconButton size="small" aria-label={`More actions for ${record.name}`} aria-haspopup="menu" disabled={busy || !available} sx={{ ...rowAction, p: 0 }}
                onClick={event => setMenu({ anchor: event.currentTarget, plan: sourceOf(record) })}><MoreVertRounded fontSize="small" /></IconButton>
            </>}
          </Box>
        })}
      </Box>
      </>}
    </DialogContent>
    {problem && !prompt && <Alert severity="error">{problem}</Alert>}
    <DialogActions disableSpacing sx={{ px: 2, py: 1, gap: 1, flexShrink: 0, borderTop: '1px solid', borderColor: 'divider' }}>
      <Typography sx={{ ...detail, flex: 1, fontSize: 12 }}>Plans are stored in this browser. Clearing site data removes them.</Typography>
      <Button size="small" variant="contained" sx={planAction} disabled={busy} onClick={review ? () => setReview(false) : onClose}>{review ? 'Back to preview' : 'Done'}</Button>
    </DialogActions>
    {menu && <Menu open anchorEl={menu.anchor} onClose={() => setMenu(undefined)}>
      <MenuItem sx={menuAction} onClick={() => {
        setMenu(undefined)
        void run(async () => {
          const row = await openPlan(menu.plan)
          setShare({ name: row.record.name, state: row.state, pack: row.pack })
        })
      }}>Share / Export</MenuItem>
      <MenuItem sx={menuAction} onClick={() => ask({ kind: 'rename', plan: menu.plan })}>Rename</MenuItem>
      <MenuItem sx={menuAction} onClick={() => ask({ kind: 'duplicate', plan: menu.plan })}>Duplicate</MenuItem>
      <MenuItem sx={{ ...menuAction, color: 'error.main' }} onClick={() => ask({ kind: 'delete', plan: menu.plan })}>Delete</MenuItem>
    </Menu>}
    {share && <SharePlanDialog source={share} onClose={() => setShare(undefined)} />}
    </Dialog>}
    {prompt && <Dialog key={prompt.kind} open fullWidth maxWidth="xs" aria-labelledby="plan-action" onClose={busy ? undefined : cancel} sx={paper}>
      <DialogTitle id="plan-action" sx={{ pb: 1.25 }}>{title}</DialogTitle>
      <Box component="form" sx={{ overflowY: 'auto' }} onSubmit={event => { event.preventDefault(); if (!busy) void run(() => submit(prompt)) }}>
        <DialogContent sx={{ pt: 1 }}>
          {prompt.kind === 'replace' ? <Typography sx={{ fontSize: 14 }}>
            {prompt.target === 'new' ? 'Starting a new plan resets the inputs for this planetary system.' : 'preview' in prompt.target ? 'Loading the incoming plan replaces your working inputs.' : `Opening “${prompt.target.name}” replaces your working inputs.`} Continue without saving to discard these changes.
          </Typography> : prompt.kind === 'delete' ? <Typography sx={{ fontSize: 14 }}>Delete “{prompt.plan.name}” from this browser? Your working inputs will stay intact.</Typography>
            : <TextField autoFocus fullWidth label="Plan name" value={name} onChange={event => setName(event.target.value)} helperText={`${name.length}/${MAX_PLAN_NAME}`} />}
          {problem && <Alert sx={{ mt: 1 }} severity="error">{problem}</Alert>}
        </DialogContent>
        <DialogActions disableSpacing sx={{ px: 2, pb: 1.5, flexWrap: 'wrap', gap: .5 }}>
          <Button size="small" sx={planAction} onClick={cancel} disabled={busy}>Cancel</Button>
          {prompt.kind === 'replace' && <Button size="small" sx={planAction} type="submit" disabled={busy}>Continue without saving</Button>}
          {prompt.kind === 'replace'
            ? <Button size="small" sx={planAction} variant="contained" disabled={busy || !available} onClick={() => ask({ kind: 'save', then: prompt.target })}>Save as</Button>
            : <Button size="small" sx={planAction} type="submit" variant="contained" disabled={busy} color={prompt.kind === 'delete' ? 'error' : 'primary'}>
              {busy ? 'Working…' : { save: 'Save', rename: 'Rename', duplicate: 'Duplicate', delete: 'Delete' }[prompt.kind]}
            </Button>}
        </DialogActions>
      </Box>
    </Dialog>}
  </>
}
