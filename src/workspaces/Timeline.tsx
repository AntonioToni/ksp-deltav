import { useAttachments } from '../attachments/context'
import { download, inspectFile } from '../timeline/backup'
import { useEffect, useRef, useState } from 'react'
import { Button, Snackbar } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import UploadFileRounded from '@mui/icons-material/UploadFileRounded'
import EventNoteRounded from '@mui/icons-material/EventNoteRounded'
import { campaigns, observeCampaigns, type CampaignResult, type ImportReview, type LoadedCampaign } from '../campaign'
import { campaignDatabase } from '../campaign/database'
import type { PlanningWorkspaceProps } from '../app/PlanningLifecycle'
import { routeLink } from '../app/navigation'
import { Modal } from '../timeline/Common'
import { readGate, useLeaveGuard } from '../timeline/session'
import Workspace from '../timeline/Workspace'
import '../timeline/timeline.css'

type Props = Pick<PlanningWorkspaceProps, 'pack' | 'availablePacks'> & { suffix: string }
type Listing = Awaited<ReturnType<typeof campaigns.list>>

async function list(): Promise<Listing> {
  try {
    // Don't implicitly create an empty DB on a first visit.
    if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === campaignDatabase)) {
      return { status: 'ok', value: [] }
    }
  } catch { /* Let the repository diagnose unavailable storage. */ }
  return campaigns.list()
}

function Library({ pack, availablePacks, suffix, open }: Props & { open: (v: LoadedCampaign) => void }) {
  const [listing, show] = useState<Listing>()
  const [begin] = useState(readGate)
  const [mode, setMode] = useState<'new' | 'restore'>()
  const [name, rename] = useState('')
  const [system, configure] = useState(pack.id)
  const [review, inspect] = useState<ImportReview>()
  const [message, report] = useState('')
  const [failedId, failed] = useState('')
  const [busy, working] = useState(false)
  const lock = useRef(false)
  useLeaveGuard(!!name || busy)
  const [read] = useState(readGate)
  useEffect(() => {
    async function refresh() {
      const current = begin()
      const result = await list()
      if (current()) show(result)
    }
    void refresh()
    const stop = observeCampaigns(refresh)
    return () => { stop(); begin(); read() }
  }, [begin, read])
  useEffect(() => () => review?.cancel(), [review])

  async function load(request: () => Promise<CampaignResult<LoadedCampaign>>, id = '') {
    if (lock.current) return
    lock.current = true
    const valid = read()
    working(true)
    report('')
    failed('')
    const result = await request()
    if (!valid()) return
    if (result.status === 'ok') open(result.value)
    else {
      failed(id)
      report(result.message + (result.code === 'collision' ? ' Use a clean profile with the exact system installed.' : ''))
      inspect(undefined)
    }
    lock.current = false
    working(false)
  }
  async function select(file?: File) {
    const current = read()
    inspect(undefined)
    report('')
    if (!file) return
    working(true)
    try {
      const result = await inspectFile(file)
      if (!current()) {
        if (result.status === 'ok') result.value.cancel()
      } else if (result.status === 'ok') inspect(result.value)
      else report(result.message + (result.code === 'collision' ? ' Restore to a clean compatible profile.' : ''))
    } catch (e) { if (current()) report(e instanceof Error ? e.message : 'Cannot read this file.') }
    finally { if (current()) working(false) }
  }
  function close() {
    if (lock.current) return
    read()
    working(false)
    inspect(undefined)
    report('')
    rename('')
    setMode(undefined)
  }
  const problem = message && <p role="alert" className="warn">{message}</p>
  const recovery = (id: string) => <button onClick={async () => report(await download(id, true) ?? '')}>Recover unvalidated text</button>
  return <section className="library">
    <div className="intro"><EventNoteRounded /><h2>Mission timeline</h2>
      <p>Organize missions, schedule interventions and spot overlapping burns. Campaigns stay in this browser.</p>
      <div className="flex wrap"><button disabled={busy} className="primary" onClick={() => {
        report(''); configure(pack.id); setMode('new')
      }}><AddRounded />New campaign</button>
        <button disabled={busy} onClick={() => { report(''); setMode('restore') }}><UploadFileRounded />Restore backup</button>
      </div>
    </div>
    {!mode && problem}
    {(!listing || busy && !mode) && <p role="status">Opening campaigns…</p>}
    {listing?.status === 'error' && <p role="alert">{listing.message} <button onClick={async () => show(await list())}>Retry</button></p>}
    {listing?.status === 'ok' && !!listing.value.length && <h3>Your campaigns</h3>}
    {listing?.status === 'ok' && listing.value.map((row, i) => 'status' in row
      ? <div key={i} className="entry warn">{row.id} · {row.message}{row.id && recovery(row.id)}</div>
      : <div key={row.id} className="entry">
        <button disabled={busy} onClick={() => load(() => campaigns.load(row.id), row.id)}>
          <span>{row.name}<small>{row.packId} · {row.missions} missions · {new Date(row.updatedAt).toLocaleString()} · {row.id.slice(-8)}</small></span>
          <span className="end">Open</span>
        </button>{failedId === row.id && recovery(row.id)}
      </div>)}
    <a {...routeLink('mission', suffix)}>Open Mission</a>
    {mode && <Modal title={mode === 'new' ? 'New campaign' : 'Restore backup'} close={close}>
      {mode === 'new' ? <>
        <label>Campaign name<input maxLength={120} value={name} onChange={e => rename(e.target.value)} /></label>
        <label>Campaign system<select value={system} onChange={e => configure(e.target.value)}>
          {availablePacks.map(p => <option key={p.id} value={p.id}>{p.name} · {p.id}</option>)}</select></label>
        <p>Creating pins this configuration and its calendar. The planner system stays unchanged.</p>
      </> : <>
        <label>Campaign JSON · up to 2 MiB<input type="file" accept=".json,application/json" disabled={busy} onChange={e => {
          void select(e.target.files?.[0]); e.target.value = ''
        }} /></label>
        {review && <p><strong>{review.summary.name}</strong><br />{review.summary.packId} · {review.summary.missions} missions · {review.summary.id}
          <small>System verified. Restore as a separate campaign with the original IDs.</small></p>}
      </>}
      {busy && <p role="status">Working…</p>}{problem}
      <div className="flex"><button className="end" onClick={close}>Cancel</button>
        {mode === 'new' ? <button className="primary" disabled={busy || !name.trim()} onClick={() => load(() => campaigns.create(name, system))}>Create campaign</button>
          : review && <button className="primary" disabled={busy} onClick={() => load(review.commit)}>Confirm restore</button>}
      </div>
    </Modal>}
  </section>
}

export default function Timeline(props: Props) {
  const { arrival, arrived } = useAttachments()
  const [expired, notice] = useState(() => !!history.state?.kspSignalInspection)
  useEffect(() => {
    function traverse() { notice(!!history.state?.kspSignalInspection) }
    window.addEventListener('popstate', traverse)
    return () => window.removeEventListener('popstate', traverse)
  }, [])
  const [initial] = useState(arrival)
  const [record, open] = useState(initial?.record)
  useEffect(() => { if (arrival) arrived() }, [arrival, arrived])
  return <div className="tl timeline">{record
    ? <Workspace key={record.campaign.id} initial={record} arrival={initial?.record === record ? initial.missionId : undefined} leave={() => open(undefined)} />
    : <Library {...props} open={open} />}
    {expired && <Snackbar open message="Signals inspection expired. Select a saved event to inspect again."
      action={<Button color="inherit" onClick={() => notice(false)}>Dismiss</Button>} onClose={() => notice(false)} />}
  </div>
}
