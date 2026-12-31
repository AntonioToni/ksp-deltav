import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Dialog, IconButton, useMediaQuery } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import TimelineRounded from '@mui/icons-material/TimelineRounded'
import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import WorkspaceNavigation from '../../../src/app/WorkspaceNavigation'
import { stockPack } from '../../../src/data/stock'
import { compactWorkspace } from '../../../src/responsive'
import Mission from '../../../src/workspaces/Mission'
import Network from '../../../src/workspaces/Network'
import type { MissionMapView } from '../../../src/components/DeltaVMap'
import Workspace from '../../../src/timeline/Workspace'
import { readClock, rememberClock } from '../../../src/timeline/campaignClock'
import { dateTime } from '../../../src/timeline/clock'
import { changeCampaign } from '../../../src/campaign/model'
import { destination, review, type Campaign } from './plans'
import { Inspection } from './signals/Inspection'
import { asRecord, labels, draft, missing, params, store, variant } from './scenario'
import { Path, Review, type Progress } from './Review'
import { Regenerate, Releases } from './Events'

type Host = 'timeline' | 'mission' | 'network'
type Screen = 'pick' | 'review' | 'saved' | 'detail' | 'edit' | 'regen' | 'release' | 'event' | 'inspect' | 'remove' | 'blocked' | 'draft'
type Visit = { screen: Screen, campaign: string, event?: string }
const noop = () => {}
const start: Host = params.has('network') ? 'network' : params.has('timeline') ? 'timeline'
  : params.has('mission') || variant === 'B' ? 'mission' : 'timeline'
const names: Record<Screen, string> = {
  pick: 'Mission plans', review: 'Review independent copy', saved: 'Copy saved', detail: 'Mission plans',
  edit: 'Manual checklist edit', regen: 'Review route changes', release: 'Review releases', event: 'Event details',
  inspect: 'Signals at event time', remove: 'Remove independent copy?', blocked: 'Return safely', draft: 'Working Signals draft',
}
const page = crypto.randomUUID()
const navOptions = { mission: 'Mission', network: 'Network & Deployment', timeline: 'Timeline' }

export default function Study({ initial }: { initial: Campaign[] }) {
  const compact = useMediaQuery(compactWorkspace)
  const [host, show] = useState(start)
  const [publications, count] = useState(0)
  const [catalog, setCatalog] = useState(missing ? [] as Campaign[] : initial)
  const [active, activate] = useState(initial[0]!)
  const [base, stage] = useState(active)
  const [index, select] = useState(0)
  const [records, track] = useState<Record<string, Progress>>({})
  const [screen, set] = useState<Screen>()
  const [eventId, pick] = useState('')
  const [notice, explain] = useState(history.state?.page ? "Study restarted. Session edits and inspection expired." : "")
  const [created, create] = useState('')
  const [campaignName, rename] = useState('Duna programme')
  const [missionName, title] = useState('Duna expedition')
  const [newCampaign, fresh] = useState(missing)
  const [newMission, add] = useState(missing)
  const [atmosphere, setAtmosphere] = useState(false)
  const [allowances, setAllowances] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const map = useRef<MissionMapView>(null)
  const nav = useRef<HTMLElement>(null)
  const [stale, invalidate] = useState(false)
  const [origin, remember] = useState<Host>(start)
  const writing = useRef(false)
  const lastClick = useRef<{ x: number, y: number } | null>(null)
  function stopRepeat(e: MouseEvent) {
    if (!(e.target as Element).closest('button')) return
    const prior = lastClick.current
    lastClick.current = { x: e.clientX, y: e.clientY }
    if (e.detail > 1 && prior && Math.hypot(prior.x - e.clientX, prior.y - e.clientY) < 8) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
  const journey = useRef(new Map<string, Visit>())
  const opener = useRef<HTMLElement>(null)
  const mission = base.missions[index]
  const progress = records[mission?.id ?? ''] ?? {}
  const event = mission?.events.find(e => e.id === eventId)
  const fromPlanner = host !== 'timeline'
  const canLaunch = fromPlanner ? variant !== 'A' : variant !== 'B' || !!Object.keys(records).length
  const label = fromPlanner ? 'Add to Timeline' : 'Mission plans'
  const target = { base, index, progress, publish }
  const prep = readClock(asRecord(base)).prep

  function go(next: Screen) {
    set(next)
    explain('')
  }
  function open(next: Screen, c = active, id?: string) {
    if (document.querySelector('.editor')) {
      explain('Save or cancel the Timeline edit first.')
      document.querySelector<HTMLElement>('.editor input')?.focus()
      return
    }
    const key = crypto.randomUUID()
    journey.current.clear()
    journey.current.set(key, { screen: next, campaign: c.revision, event: id })
    history.pushState({ page, key }, '')
    opener.current = document.activeElement as HTMLElement
    go(next)
  }
  function close() {
    if (history.state?.page === page) history.back()
    else set(undefined)
  }
  function choose(c: Campaign, i: number) {
    stage(c)
    select(i)
    create('')
    fresh(false)
    add(!c.missions.length)
  }
  function launch() {
    const selectedId = document.querySelector<HTMLElement>('.queue [data-event][aria-pressed=true]')?.dataset.event
    const owner = !fromPlanner && selectedId ? active.missions.findIndex(m => m.events.some(e => e.id === selectedId)) : -1
    const i = owner >= 0 ? owner : active.missions[index] ? index : 0
    choose(active, i)
    remember(host)
    if (!catalog.length) { fresh(true); add(true) }
    open(!fromPlanner && records[active.missions[i]?.id ?? ''] ? 'detail' : 'pick')
  }
  function navigate(next: Host) {
    if (document.querySelector('.editor')) {
      explain('Cancel the Timeline edit before leaving.')
      return
    }
    explain('')
    show(next)
  }
  function onLink(e: MouseEvent) {
    const link = (e.target as Element).closest<HTMLElement>('[data-workspace]')
    if (!link) return
    e.preventDefault()
    const to = link.dataset.workspace!
    if (to === 'signals') open('draft')
    else if (to in navOptions) navigate(to as Host)
    else explain('Bodies is outside this study.')
  }
  function view() {
    activate(base)
    show('timeline')
    go('detail')
  }
  function publish(next: Campaign, data: Progress) {
    if (writing.current) return
    writing.current = true
    count(n => n + 1)
    rememberClock(asRecord(next), readClock(asRecord(base)))
    setCatalog(rows => rows.some(c => c.id === next.id) ? rows.map(c => c.id === next.id ? next : c) : [...rows, next])
    track(old => ({ ...old, [next.missions[index]!.id]: data }))
    stage(next)
    if (!fromPlanner || next.id === active.id || !catalog.length) activate(next)
    create('')
    go(fromPlanner ? 'saved' : 'detail')
  }

  useLayoutEffect(() => {
    writing.current = false
    if (!screen) return
    heading.current?.focus({ preventScroll: true })
    const body = document.querySelector('.study .scroll')
    if (body) body.scrollTop = 0
  }, [screen])
  useEffect(() => {
    function inspect(e: Event) {
      const id = (e as CustomEvent<string>).detail
      const i = active.missions.findIndex(m => m.events.some(ev => ev.id === id))
      if (i < 0) return
      choose(active, i)
      pick(id)
      invalidate(false)
      open(draft.proposal ? 'blocked' : 'inspect', active, id)
    }
    function traverse() {
      const state = history.state
      if (state?.page !== page) {
        set(undefined)
        requestAnimationFrame(() => {
          if (opener.current?.isConnected) opener.current.focus({ preventScroll: true })
        })
        return
      }
      const visit = journey.current.get(state.key)
      if (visit?.screen === 'event' && visit.campaign === active.revision && visit.event && !stale && !document.querySelector('.editor')) {
        pick(visit.event)
        set('event')
        requestAnimationFrame(() => document.querySelector<HTMLElement>('.study footer .primary')?.focus())
        return
      }
      const valid = visit && host === 'timeline' && visit.campaign === active.revision && !stale && !document.querySelector('.editor')
      if (!valid || visit.screen !== 'inspect' || !visit.event) {
        explain('This review expired. Start again from the current workspace.')
        set(undefined)
        return
      }
      pick(visit.event)
      set('inspect')
    }
    window.addEventListener('study-event', inspect)
    window.addEventListener('popstate', traverse)
    return () => {
      window.removeEventListener('study-event', inspect)
      window.removeEventListener('popstate', traverse)
    }
  })
  useLayoutEffect(() => {
    Object.assign(window, { studyState: () => structuredClone({ catalog, draft, plan: store.getState(), active, host, records, publications }) })
    if (history.state?.page && history.state.page !== page) {
      history.replaceState(null, '')
    }
  }, [catalog, active, host, records, publications])

  async function prepareTarget() {
    if (writing.current) return
    const key = history.state?.key
    writing.current = true
    try {
      if (newCampaign || newMission) {
        const c = newCampaign ? await destination(campaignName, [missionName])
          : changeCampaign(base, { type: 'add-mission', title: missionName })
        if (history.state?.key !== key) return
        stage(c)
        select(c.missions.length - 1)
        create(newCampaign ? 'Create this campaign and mission' : 'Create this mission')
      }
      if (!newCampaign && !newMission && mission?.snapshot) view()
      else go('review')
    } catch (e) { explain((e as Error).message) }
    finally { writing.current = false }
  }
  function backToPick() {
    if (created) {
      stage(catalog.find(c => c.id === base.id) ?? active)
      select(0)
      create('')
    }
    go('pick')
  }
  const detail = () => go('detail')
  const navigation = <WorkspaceNavigation route={host} suffix="" navigationRef={nav} />
  const currentTitle = screen === 'pick' && fromPlanner ? 'Add to Timeline' : screen ? names[screen] : ''
  return <>
    <div className="shell" onClickCapture={onLink}>
      <header>
        <div className="brand"><img src="/favicon.svg" alt="" width="22" />KSP Mission Planner <small>· {variant}</small></div>
        {!compact && navigation}
        {canLaunch ? <button className="entry19" onClick={launch}><TimelineRounded fontSize="small" />{label}</button>
          : <button className="entry19" onClick={() => navigate(fromPlanner ? 'timeline' : 'mission')}>{fromPlanner ? 'Timeline' : 'Mission planner'}</button>}
      </header>
      {!screen && notice && <div role="alert" className="tl pad">{notice}</div>}
      <div className="hosts">
        <div className="layer mission19" inert={host !== "mission"}>
          <Mission store={store} pack={stockPack} mapViewRef={map} replacement={0} isCustomPack={false} showRelays={false}
            showPacks={false} showAllowances={allowances} setShowAllowances={setAllowances} showAtmosphere={atmosphere}
            setShowAtmosphere={setAtmosphere} about={false} closeAbout={noop} onAboutExited={noop} />
        </div>
        <div className="layer" inert={host !== 'network'}>
          <Network pack={stockPack} store={store} initialBodyId={null} />
        </div>
        <div className="layer tl timeline" inert={host !== 'timeline'}>
          {catalog.length ? <Workspace key={active.id} initial={asRecord(active)} leave={launch} />
            : <div className="empty"><h2>No campaigns yet</h2><button onClick={launch}>Start a campaign</button></div>}
        </div>
      </div>
      {compact && navigation}
    </div>
    {screen && <Dialog open onClickCapture={stopRepeat} onClose={close} transitionDuration={0} aria-labelledby="study-title"
      sx={{ '& .MuiDialog-container': { alignItems: { xs: 'end', sm: 'center' } } }}
      slotProps={{ paper: { className: 'study', sx: { m: 0, width: '100%', maxWidth: 660, maxHeight: 'calc(100dvh - 12px)',
        borderRadius: { xs: '16px 16px 0 0', sm: '16px' } } } }}>
      <div className="bar"><h2 id="study-title" tabIndex={-1} ref={heading}>
        {screen === 'inspect' ? <SatelliteAltRounded /> : <TimelineRounded />}{currentTitle}</h2>
        <IconButton aria-label="Close" onClick={close} sx={{ width: 44, height: 44 }}><CloseRounded /></IconButton></div>
      {screen === 'pick' && <>
        <div className="scroll stack">
          {fromPlanner && <div className="box">From {navOptions[host]}<small>Working plan · Stock · Kerbin calendar</small><small>{host === "mission" ? "Review the route and choose whether to add a checklist." : "Copy the setup, then choose a first release time."}</small></div>}
          {!catalog.length ? <p>No campaign yet. Create one when you save the copy.</p> :
            <label>Campaign<select value={newCampaign ? '' : base.id} onChange={e => {
              const c = catalog.find(c => c.id === e.target.value)
              if (c) choose(c, 0)
              else { fresh(true); add(true) }
            }}>{catalog.map(c => <option key={c.id} value={c.id}>{c.name} · {c.system.requirements.identity.kind === 'custom' ? 'Duna Atlas' : 'Stock'}</option>)}
              <option value="">New campaign…</option></select></label>}
          {newCampaign && <label>New Stock campaign<input maxLength={120} value={campaignName} onChange={e => rename(e.target.value)} /></label>}
          {!newCampaign && (base.missions.length ? <label>Campaign mission<select value={newMission ? '' : index} onChange={e => {
            add(!e.target.value)
            if (e.target.value) select(Number(e.target.value))
          }}>{base.missions.map((m,i) => <option key={m.id} value={i}>{i+1} · {m.title} · {m.events.length} {m.events.length === 1 ? "event" : "events"}</option>)}
            <option value="">New mission…</option></select></label> : <p>This campaign has no missions yet.</p>)}
          {newMission && <label>New mission<input maxLength={120} value={missionName} onChange={e => title(e.target.value)} /></label>}
          {!newMission && mission && <div className="box">{mission.title}<small>{mission.snapshot ? 'One independent copy' : "No plan attached"} · {mission.events.length} {mission.events.length === 1 ? "event" : "events"}</small>{!fromPlanner && mission.events[0] && <div className="row" style={{marginTop:10}}>First event · {mission.events[0].title}<small>{mission.events[0].utS === undefined ? "Unscheduled" : dateTime(mission.events[0].utS,base.system.calendar)}</small></div>}</div>}
          <p className="sub">Choose a working or saved plan next. Nothing changes until you confirm.</p>
          {notice && <p className="warn" role="alert">{notice}</p>}
        </div>
        <footer><button onClick={close}>Cancel</button><button className="primary" onClick={prepareTarget}>
          {!newMission && mission?.snapshot ? 'View mission' : 'Choose plan'}</button></footer>
      </>}
      {screen === 'review' && <Review {...target} created={created} back={mission?.snapshot ? detail : backToPick} />}
      {screen === 'saved' && <>
        <div className="scroll stack"><Path {...target} /><p>Your {navOptions[host]} inputs are unchanged.</p></div>
        <footer><button onClick={close}>Stay here</button><button className="primary" onClick={view}>View in Timeline</button></footer>
      </>}
      {screen === 'detail' && mission && <>
        <div className="scroll stack"><Path {...target} />
          <div className="box"><h3>{mission.snapshot ? progress.source + ' · independent copy' : 'No copy attached'}</h3>
            <small>{mission.snapshot?.plan.sections.map(s => labels[s]).join(' · ')}</small>
            <div className="pair" style={{ marginTop: 10 }}>
              <button onClick={() => go('review')}>{mission.snapshot ? 'Replace copy' : 'Attach copy'}</button>
              {mission.snapshot && <button className="quiet" onClick={() => go('remove')}>Remove copy</button>}</div>
          </div>
          {progress.ids && <div className="pair row"><div>Route checklist<small>{progress.revised ? '9 on route · 3 kept separately' : progress.edited ? 'Mun 1 · flight note saved' : '10 unscheduled items'}</small></div>
            {!progress.revised && <button onClick={() => go(progress.edited ? 'regen' : 'edit')}>{progress.edited ? 'Review changes' : 'Edit Mun 1'}</button>}</div>}
          {mission.snapshot?.plan.sections.includes('relay') && !progress.releases &&
            <button className="primary" onClick={() => go('release')}>Schedule releases</button>}
          {progress.releases && <h3>Deployment · Duna</h3>}
          {mission.events.filter(e => progress.releases?.includes(e.id)).map(e =>
            <button key={e.id} className="pair" onClick={() => { pick(e.id); go('event') }}>{e.title}
              <small>{e.utS === undefined ? 'Unscheduled' : dateTime(e.utS, 'kerbin')}</small></button>)}
          <details><summary>All {mission.events.length} events in saved order</summary>
            {mission.events.map(e => <div key={e.id} className="row">{e.title}<small>{e.utS === undefined ? 'Unscheduled' : dateTime(e.utS, 'kerbin')} · {e.notes || e.status}</small></div>)}</details>
        </div>
        <footer><button onClick={backToPick}>Other mission</button>
          {origin !== 'timeline' && <button onClick={() => { show(origin); close() }}>Return to {origin === 'mission' ? 'Mission' : 'Network'}</button>}
          <button className="primary" onClick={close}>Done</button></footer>
      </>}
      {screen === 'remove' && mission && <>
        <div className="scroll stack"><Path {...target} /><p>Remove {progress.source} from this mission only. All {mission.events.length} events, times, notes and the original source stay intact.</p></div>
        <footer><button onClick={detail}>Cancel</button>
          <button className="warn" onClick={async () => {
            const key = history.state?.key
            const proposal = await review(base, index, 'remove')
            if (history.state?.key !== key) return
            publish(proposal.commit(base), { ...progress, source: undefined })
          }}>Remove copy</button></footer>
      </>}
      {(screen === 'edit' || screen === 'regen') && <Regenerate {...target} back={detail} />}
      {screen === 'release' && <Releases {...target} prep={prep} back={detail} />}
      {screen === 'event' && event && <>
        <div className="scroll stack"><Path {...target} /><h3>{event.title}</h3>
          <p>{event.utS === undefined ? 'Unscheduled' : dateTime(event.utS, 'kerbin')} · Milestone</p>
          <p>{event.provenance.kind === 'source' && event.provenance.text}</p>
          <small>Inspect the mission copy. Your working Signals draft stays open separately.</small></div>
        <footer><button onClick={detail}>Back</button><button className="primary" onClick={() => {
          journey.current.set(history.state.key, { screen: 'event', campaign: base.revision, event: event.id })
          const key = crypto.randomUUID()
          journey.current.set(key, { screen: draft.proposal ? 'blocked' : 'inspect', campaign: base.revision, event: event.id })
          history.pushState({ page, key }, '')
          invalidate(false)
          go(draft.proposal ? 'blocked' : 'inspect')
        }}>Inspect Signals</button></footer>
      </>}
      {screen === 'inspect' && event && <>
        <div className="scroll stack"><Path {...target} />
          <Inspection ut={event.utS ?? null} event={event.title} plan={mission?.snapshot?.plan} system={base.system} source="Mission copy" stale={stale} />
          <small>Read only · Eve link draft and playback kept separately.</small>
          {!stale && <button onClick={() => invalidate(true)}>Simulate event change</button>}
        </div><footer><button className="primary" onClick={close}>Return to Timeline</button></footer>
      </>}
      {(screen === 'blocked' || screen === 'draft') && <>
        <div className="scroll stack">{draft.proposal && <p className="warn">Finish or cancel the pending relay placement in Signals before inspecting.</p>}
          <h3>{draft.title} · unsaved example</h3><p>Angle “{draft.draft}” · UT {draft.inspectionUT} · hop {draft.selectedHop} · playback active</p>
          <small>This draft is separate from the Duna plan. Close to keep it intact.</small></div>
        <footer><button onClick={close}>Keep editing</button></footer>
      </>}
    </Dialog>}
  </>
}
