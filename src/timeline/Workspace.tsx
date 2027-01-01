import { enterSignalInspection } from '../app/navigation'
import InspectionDialog, { type InspectionRequest } from './InspectionDialog'
import { useAttachments } from '../attachments/context'
import { download } from './backup'
import WorkspaceLayout from '../components/WorkspaceLayout'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMediaQuery } from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import FilterListRounded from '@mui/icons-material/FilterListRounded'
import ScheduleRounded from '@mui/icons-material/ScheduleRounded'
import EventNoteRounded from '@mui/icons-material/EventNoteRounded'
import type { CampaignChange, LoadedCampaign } from '../campaign'
import { compactWorkspace } from '../responsive'
import { addSeconds, length, relative, dateTime, prepMinutes } from './clock'
import { analyze, nextAction } from './schedule'
import { Agenda, Comparison, Cue } from './Agenda'
import Chart from './Chart'
import { windowLimits } from './viewport'
import { Modal } from './Common'
import { command, dateFields, eventDraft, eventTarget, missionDraft, missionTarget, type Draft } from './drafts'
import { ClockDialog, FilterDialog, Manage, type Filters } from './Controls'
import { Editor, Reconcile } from './Editor'
import { forgetClock, readClock, rememberClock } from './campaignClock'
import { readPreferences, useLeaveGuard, useRecord, writePreferences, type Preferences } from './session'
import type { Item, Selection, View, WindowRange } from './types'

const none: Filters = { mission: '', status: '', actions: false }
type Dialog = 'add' | 'campaign' | 'clock' | 'filter' | 'manage' | 'remove' | 'delete' | 'discard'
const views: View[] = ['Timeline', 'Agenda', 'Checklist']

export default function Workspace({ initial, arrival, leave }: { initial: LoadedCampaign; arrival?: string; leave: () => void }) {
  const [inspection, showInspection] = useState<InspectionRequest>()
  const { base, latest, accept, save, busy, error, fail } = useRecord(initial, () => {
    forgetClock(initial.campaign.id)
    leave()
  }, !!inspection)
  const campaign = base.campaign
  const { calendar, requirements } = campaign.system
  const compact = useMediaQuery(compactWorkspace)
  const [prefs, setPrefs] = useState(readPreferences)
  const layout = compact ? 'compact' : 'wide'
  const [mode, setView] = useState<View>(() => prefs[layout] ?? (compact ? 'Agenda' : 'Timeline'))
  const [dialog, show] = useState<Dialog>()
  const [selection, select] = useState<Selection>()
  const [open, disclose] = useState(false)
  const [draft, write] = useState<Draft>()
  const [filters, filter] = useState(none)
  const [{ reference, prep, notice }, setClock] = useState(() => readClock(initial))
  const [reveal, setReveal] = useState<{ id: string }>()
  const chooser = useMediaQuery('(max-width:1199px)') || compact
  const locked = busy || !!latest
  const actionsBlocked = !!draft || locked
  const noMissions = !campaign.missions.length
  useLayoutEffect(() => {
    rememberClock(base, { reference, prep })
  }, [base, reference, prep])
  const reload = useCallback((record: LoadedCampaign) => {
    // A generation we didn't write may be a restore with the same portable ID.
    setClock(readClock(record))
    accept(record)
  }, [accept])
  const [inspected, inspect] = useState<number>()
  const [maximized, maximize] = useState(false)
  const [expanded, compare] = useState(false)
  const [status, announce] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const previous = useRef<{ selection?: Selection } | null>(null)
  const scroll = useRef<Record<string, number>>({})
  const [agendaPage, paginateAgenda] = useState<{ limit: number; last: boolean; reveal?: string }>({ limit: 24, last: false })
  const [taskPage, paginateTasks] = useState<{ limit: number; last: boolean; reveal?: string }>({ limit: 24, last: false })
  const [scrollTop, setTop] = useState(0)
  const short = mode === 'Timeline' && !compact
  // The compact keyboard layout can hide the previously focused view switch.
  // Keep Escape and Tab inside the editor after a declined history traversal.
  const resumeEditing = useCallback(() => {
    panel.current?.querySelector<HTMLElement>('.editor input')?.focus()
  }, [])
  const inEditor = !!draft
  useLeaveGuard(inEditor || busy, resumeEditing)
  useLayoutEffect(() => {
    if (!inEditor || dialog) return
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) resumeEditing()
    })
    return () => cancelAnimationFrame(frame)
  }, [compact, dialog, inEditor, resumeEditing])

  const result = useMemo(() => draft && command(draft, campaign, prep), [draft, campaign, prep])
  const preview = result && 'preview' in result ? result.preview : undefined
  const savedItems = useMemo(() => campaign.missions.flatMap(m =>
    m.events.map(e => ({ ...e, missionId: m.id }))), [campaign])
  const items = useMemo(() => {
    if (!preview) return savedItems
    const index = savedItems.findIndex(e => e.id === preview.id)
    return index >= 0 ? savedItems.with(index, preview) : [...savedItems, preview]
  }, [savedItems, preview])
  const [range, setRange] = useState(() => {
    const first = nextAction(items)?.utS ?? items.find(e => e.utS !== undefined)?.utS ?? campaign.missions[0]?.span?.startUT ?? 0
    return windowLimits({ from: first - 900, span: 2700 }, calendar)
  })
  const move = useCallback((v: WindowRange) => setRange(windowLimits(v, calendar)), [calendar])
  const analysis = useMemo(() => analyze(items, prep), [items, prep])
  const next = useMemo(() => nextAction(items, reference), [items, reference])
  const missions = useMemo(() => new Map(campaign.missions.map(m => [m.id, m.title])), [campaign])
  const lanes = useMemo(() => campaign.missions.filter(m => !filters.mission || m.id === filters.mission), [campaign, filters.mission])
  const filtered = useMemo(() => items.filter(e => (!filters.mission || filters.mission === e.missionId)
    && (!filters.status || filters.status === e.status) && (!filters.actions || e.intervention)), [items, filters])
  const info = useMemo(() => ({ calendar, analysis, reference, prep, missions, visible: new Set(filtered.map(e => e.id)) }),
    [calendar, analysis, reference, prep, missions, filtered])
  const dated = useMemo(() => filtered.filter(e => e.utS !== undefined).sort((a, b) => a.utS! - b.utS!), [filtered])
  const tasks = useMemo(() => filtered.filter(e => e.utS === undefined), [filtered])
  const labels = [filters.mission && (missions.get(filters.mission) ?? 'Missing mission'), filters.status, filters.actions && 'Interventions'].filter(Boolean)
  const selected = selection?.eventId
  const current = open ? items.find(e => e.id === selected) : undefined
  const owner = campaign.missions.find(m => m.id === selection?.missionId)
  const siblings = current?.utS === undefined ? tasks : dated
  const index = siblings.findIndex(e => e.id === selected)
  const editing = draft?.kind
  const inline = filtered.length > 0 && mode === 'Agenda' && !compact && !current && !draft && next && analysis.summary(next.id).count > 0

  const prefer = useCallback((change: Partial<Preferences>) => {
    const value = { ...prefs, ...change }
    setPrefs(value)
    writePreferences(value)
  }, [prefs])
  function switchTo(view: View, remember = true) {
    if (remember) prefer({ [layout]: view })
    if (mode === view) return
    scroll.current[mode] = root.current?.querySelector('.queue')?.scrollTop ?? 0
    setTop(scroll.current['chart' + view] ?? 0)
    setView(view)
    compare(false)
  }
  useLayoutEffect(() => {
    const queue = root.current?.querySelector('.queue')
    if (queue) queue.scrollTop = scroll.current[mode] ?? 0
  }, [mode])
  const pick = useCallback((item: Item) => {
    if (draft) { fail('Save or cancel the current draft first.'); return }
    if (document.activeElement instanceof HTMLElement && !panel.current?.contains(document.activeElement)) {
      trigger.current = document.activeElement
      previous.current = null
    }
    select({ missionId: item.missionId, eventId: item.id })
    disclose(true)
    compare(false)
    fail('')
  }, [draft, fail])
  function partner(item: Item) {
    if (inline && expanded) {
      trigger.current = root.current?.querySelector<HTMLElement>('.cue') ?? null
      trigger.current?.focus({ preventScroll: true })
    }
    if (!info.visible.has(item.id)) filter(none)
    pick(item)
  }
  function review() {
    if (!next || draft || busy) return
    if (current?.id === next.id) {
      trigger.current = root.current?.querySelector<HTMLElement>('.cue') ?? null
      close()
      return
    }
    if (inline) { compare(!expanded); return }
    pick(next)
    if (!draft) previous.current = { selection }
  }
  function restore() {
    requestAnimationFrame(() => {
      const origin = trigger.current
      const fallback = root.current?.querySelector<HTMLElement>('[data-mode][aria-pressed=true]')
      const dest = origin?.isConnected && origin.offsetWidth && origin !== document.body ? origin : fallback
      dest?.focus({ preventScroll: true })
      const rect = dest?.getBoundingClientRect()
      if (rect && (rect.top < 0 || rect.bottom > innerHeight - 44)) dest?.scrollIntoView({ block: 'nearest' })
    })
  }
  function close() {
    if (busy) return
    if (draft) { show('discard'); return }
    disclose(false)
    if (previous.current) {
      select(previous.current.selection)
      previous.current = null
    }
    restore()
  }
  function edit(value: Draft) {
    if (actionsBlocked) return
    if (!current && !dialog) trigger.current = document.activeElement as HTMLElement
    show(undefined)
    compare(false)
    fail('')
    write(value)
  }
  function cancel() {
    if (busy) return
    write(undefined)
    fail('')
    show(undefined)
    if (!current) restore()
  }
  useLayoutEffect(() => {
    if (!editing && !open) return
    const node = panel.current
    if (!node) return
    node.scrollTop = 0
    const target = editing ? node.querySelector<HTMLInputElement>('.editor input') : root.current?.querySelector<HTMLButtonElement>('[aria-label="Close event details"]')
    target?.focus({ preventScroll: true })
  }, [editing, open, selected])
  const staleToken = latest?.status === 'ok' ? latest.value.token : latest?.code
  useLayoutEffect(() => {
    if (staleToken && panel.current) panel.current.scrollTop = 0
  }, [staleToken])
  function locate(id: string, ut: number) {
    if (ut < range.from || ut > range.from + range.span) move({ span: range.span, from: ut - range.span / 3 })
    setReveal({ id })
  }
  async function commit() {
    if (!result || !('change' in result) || busy) return
    const record = await save(result.change)
    if (!record) return
    const change = result.change
    if (change.type === 'add-event' || change.type === 'edit-event') {
      const mission = record.campaign.missions.find(m => m.id === change.missionId)!
      const eventId = change.type === 'edit-event' ? change.eventId : mission.events.at(-1)!.id
      select({ missionId: mission.id, eventId })
      if (change.event.utS === undefined) switchTo('Checklist', false)
      else if (mode === 'Checklist') switchTo('Agenda', false)
      if (change.event.utS !== undefined) locate(eventId, change.event.utS)
    } else if (change.type === 'add-mission') {
      select({ missionId: record.campaign.missions.at(-1)!.id })
    }
    previous.current = null
    write(undefined)
    disclose(false)
    announce('Saved ' + (change.type === 'rename' ? change.name : 'event' in change ? change.event.title : 'title' in change ? change.title : 'campaign'))
    restore()
  }
  async function manage(change: CampaignChange, message: string) {
    if (await save(change)) {
      announce(message)
      if (change.type === 'delete-mission' && change.missionId === selection?.missionId) select(undefined)
    }
  }
  async function erase() {
    if (dialog === 'delete') await save('delete')
    else if (owner && current && await save({ type: 'delete-event', ...missionTarget(owner), ...eventTarget(current) })) {
      select({ missionId: owner.id })
      disclose(false)
      restore()
      announce('Event deleted.')
    }
    show(undefined)
  }
  function dismiss() { if (!busy) show(undefined) }
  const toggle = useCallback(() => {
    maximize(!maximized)
    if (maximized) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('.maximize')?.focus())
  }, [maximized])
  const saveScroll = useCallback((top: number) => { scroll.current['chart' + mode] = top }, [mode])
  const rail = useCallback((rail: Preferences['rail']) => prefer({ rail }), [prefer])
  const collapse = useCallback((collapsed: boolean) => prefer({ collapsed }), [prefer])
  const hasDetails = current !== undefined
  const selectedMission = selection && missions.has(selection.missionId) ? selection.missionId : undefined
  const defaultMission = filters.mission || selectedMission || campaign.missions[0]?.id
  const attachments = useAttachments()
  const delivered = useRef(false)
  function openPlans(missionId: string) {
    if (actionsBlocked) return
    show(undefined)
    attachments.open({
      host: 'timeline', record: base, missionId, saved: accept, refreshed: reload,
      hidesReleases: id => !!((filters.mission && filters.mission !== id) || (filters.status && filters.status !== 'planned')),
      viewReleases(id, eventId, dated) {
        previous.current = null
        disclose(false)
        filter({
          ...filters, mission: filters.mission === id ? id : '',
          status: filters.status === 'planned' ? 'planned' : '',
        })
        select({ missionId: id, eventId })
        switchTo(dated ? 'Agenda' : 'Checklist', false)
        const paginate = dated ? paginateAgenda : paginateTasks
        paginate({ last: !dated, limit: 24, reveal: eventId })
        // Run after the attachment host has restored its invoker on Back.
        window.addEventListener('popstate', () => requestAnimationFrame(() => {
          const row = root.current?.querySelector<HTMLElement>('.queue [aria-pressed=true]')
          if (row?.dataset.event !== eventId) return
          row.focus({ preventScroll: true })
          row.scrollIntoView({ block: 'center' })
        }), { once: true })
      },
      viewChecklist(id, eventId, page) {
        previous.current = null
        disclose(false)
        filter({ ...none, mission: id })
        select({ missionId: id })
        scroll.current.Checklist = 0
        switchTo('Checklist')
        // Reveal newly added tasks even after a long, paginated checklist.
        paginateTasks(page)
        requestAnimationFrame(() => {
          const queue = root.current?.querySelector<HTMLElement>('.queue')
          if (!queue) return
          queue.scrollTop = 0
          const row = Array.from(queue.querySelectorAll<HTMLElement>('[data-event]'))
            .find(item => item.dataset.event === eventId)
          row?.scrollIntoView({ block: 'nearest' })
        })
      },
    })
  }
  const deliverPlans = useEffectEvent(openPlans)
  useEffect(() => {
    if (!delivered.current && arrival) {
      delivered.current = true
      deliverPlans(arrival)
    }
  }, [arrival])
  function entry(id = defaultMission) {
    if (!id || actionsBlocked) return null
    return <button className="attached-entry" aria-haspopup="dialog" onClick={() => openPlans(id)}>Attached plans</button>
  }
  const addAt = useCallback((missionId: string | undefined, ut: number) => {
    const id = missionId ?? defaultMission
    if (actionsBlocked || !id || !campaign.missions.some(m => m.id === id)) return
    if (!hasDetails) trigger.current = document.activeElement as HTMLElement
    const d = eventDraft(id, calendar)
    write({ ...d, scheduled: true, when: dateFields(ut, calendar) })
    compare(false)
    fail('')
  }, [actionsBlocked, campaign, defaultMission, calendar, hasDetails, fail])
  const editItem = useCallback((item: Item) => {
    const event = campaign.missions.find(m => m.id === item.missionId)?.events.find(e => e.id === item.id)
    if (actionsBlocked || !event || event.revision !== item.revision) return
    if (!hasDetails) trigger.current = document.activeElement as HTMLElement
    write(eventDraft(item.missionId, calendar, event))
    compare(false)
    fail('')
  }, [actionsBlocked, campaign, calendar, hasDetails, fail])
  const chart = <Chart {...{ lanes, items: filtered, analysis, calendar, prep, reference, inspected, selected,
    range, move, inspect, pick, locked: actionsBlocked, generation: base.token, addAt, editItem, reveal, rail: prefs.rail, collapsed: prefs.collapsed, setRail: rail, setCollapsed: collapse,
    maximized: short && maximized, toggleMaximize: short ? toggle : undefined, scrollTop, onScrollTop: saveScroll }} />
  const cue = <Cue info={info} next={next} expanded={!draft && !!(inline ? expanded : current && current.id === next?.id)} disabled={!!draft || busy} review={review} />
  const agenda = <Agenda key={mode} items={mode === 'Checklist' ? tasks : dated} info={info} selected={selected}
    page={mode === 'Checklist' ? taskPage : agendaPage} paginate={mode === 'Checklist' ? paginateTasks : paginateAgenda}
    plans={entry()} pick={pick} short={short} checklist={mode === 'Checklist'} />
  const today = reference === undefined ? 'Set reference' : dateTime(reference, calendar)
  const alert = error && <p className="warn pad" role="alert">{error}</p>
  const conflict = latest && (latest.status === 'ok' && draft ?
    <Reconcile key={latest.value.token} draft={draft} fresh={latest.value} base={campaign} resolve={d => {
      reload(latest.value); write(d); disclose(false)
    }} /> : <div className="stale" role="alert">
      {latest.status === 'ok' ? <>Campaign changed in another tab.
        <button onClick={() => { reload(latest.value); disclose(false); show(undefined) }}>Load latest</button></>
        : <>{latest.message} {draft && <textarea readOnly aria-label="Copy draft" value={JSON.stringify(draft, null, 2)} />}
          <button onClick={async () => fail(await download(campaign.id, true) ?? '')}>Recover unvalidated text</button>
          <button onClick={() => { if (!draft || window.confirm('Discard draft and leave?')) leave() }}>Campaigns</button></>}
    </div>)
  const restoreInspection = useRef<HTMLButtonElement | null>(null)
  const finishInspection = useCallback((accepted?: LoadedCampaign, obsolete?: boolean) => {
    if (accepted) reload(accepted)
    if (obsolete) {
      previous.current = null
      select(undefined)
      disclose(false)
    }
    restoreInspection.current = inspection?.trigger ?? null
    showInspection(undefined)
  }, [inspection, reload])
  // A read can finish immediately before a frame. Wait for React to remove
  // the dialog before returning focus, and cancel on rapid re-entry.
  useLayoutEffect(() => {
    const target = restoreInspection.current
    if (inspection || !target) return
    const frame = requestAnimationFrame(() => {
      restoreInspection.current = null
      // The player may already have moved to another control since dismissal.
      if (document.activeElement && document.activeElement !== document.body) return
      const fallback = root.current?.querySelector<HTMLElement>('[aria-label="Close event details"], [data-mode][aria-pressed=true]')
      const focus = target.isConnected && !target.disabled ? target : fallback
      focus?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [inspection])
  const unavailable = current?.utS === undefined ? 'Save a start time with Schedule before inspecting Signals.'
    : !owner?.snapshot?.plan.sections.includes('signals') ? 'Attach Signals to this mission in Attached plans.'
    : locked ? 'Review the latest campaign before inspecting Signals.' : undefined
  const context = current && <div className="detail">
    <small>{missions.get(current.missionId)}</small>
    <h2>{current.title}</h2>
    <div className="flex wrap event-tools">
      {entry(current.missionId)}
      <button className="inspect-signals" disabled={!!unavailable} aria-haspopup="dialog"
        aria-describedby={unavailable ? 'signals-reason' : undefined}
        onClick={e => {
          if (actionsBlocked || inspection || unavailable) return
          enterSignalInspection()
          showInspection({ trigger: e.currentTarget, missionId: current.missionId, eventId: current.id })
        }}>Inspect Signals</button>
    </div>
    {unavailable && <small id="signals-reason">{unavailable}</small>}
    <p>{current.status} · {current.priority} priority{current.intervention && ' · Intervention'}</p>
    <Comparison key={current.id} item={current} info={info} pick={partner} />
    {!info.visible.has(current.id) && <button onClick={() => filter(none)}>Reveal selected event</button>}
    <dl>{current.utS !== undefined && <>
      <dt>Start</dt><dd>{dateTime(current.utS, calendar)}<small>{relative(current.utS, reference, calendar)}</small></dd>
      {current.intervention && <><dt>Prepare</dt><dd>{dateTime(addSeconds(current.utS, -prep), calendar)}<small>{relative(addSeconds(current.utS, -prep), reference, calendar)}</small></dd></>}
    </>}
    <dt>Duration</dt><dd>{length(current.durationS, calendar)}</dd>
    <dt>Source</dt><dd>{current.provenance.kind === 'manual' ? 'Manual entry' : current.provenance.text}</dd></dl>
    <p>{current.notes}</p>
    <div className="flex wrap">
      <button disabled={index <= 0} onClick={() => pick(siblings[index - 1]!)}>Previous event</button>
      <button disabled={index < 0 || index >= siblings.length - 1} onClick={() => pick(siblings[index + 1]!)}>Next event</button>
      <button disabled={locked} className="warn" onClick={() => show('remove')}>Delete event</button>
    </div>
    <div className="commands flex">
      {current.utS !== undefined && <button onClick={() => {
        if (!info.visible.has(current.id)) filter(none)
        locate(current.id, current.utS!); inspect(current.utS); switchTo('Timeline')
      }}>Locate</button>}
      <button className="primary" disabled={locked} onClick={() => {
        const d = eventDraft(current.missionId, calendar, current)
        if (!d.scheduled) d.scheduled = true
        edit(d)
      }}>{current.utS === undefined ? 'Schedule' : 'Edit event'}</button>
    </div>
  </div>
  const addEvent = () => {
    if (defaultMission && missions.has(defaultMission)) edit(eventDraft(defaultMission, calendar))
  }
  const hiddenSelection = selection && (selected ? !info.visible.has(selected) : filters.mission && selection.missionId !== filters.mission)
  const saved = reveal?.id === selected && selected ? items.find(e => e.id === selected) : undefined
  const createMission = () => edit(missionDraft(calendar))
  const heading = draft ? draft.kind === 'mission' ? draft.id ? 'Edit mission' : 'Add mission'
    : draft.kind === 'rename' ? 'Rename campaign' : draft.event.id ? 'Edit event' : 'Add event' : 'Event details'
  const exportCampaign = async () => fail(await download(campaign.id) ?? '')
  return <div ref={root} className="career" onKeyDownCapture={e => {
    if (e.key !== 'Escape' || dialog || e.defaultPrevented || (e.target as Element).closest('[role=dialog],[role=menu]')) return
    e.stopPropagation()
    if (draft || current) close()
    else if (expanded) { compare(false); root.current?.querySelector<HTMLElement>('.cue')?.focus() }
    else if (short && maximized) toggle()
  }}>
    <h2 className="sr">Mission timeline</h2>
    <button className="skip" onClick={() => {
      switchTo('Agenda')
      requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('.queue, .empty button')?.focus())
    }}>Skip to agenda</button>
    <div className="workbar flex">
      <button className="campaign" disabled={!!draft || busy} onClick={() => show('campaign')}>
        <span>{campaign.name}<small>{requirements.identity.packId} · {calendar === 'earth' ? 'Earth' : 'Kerbin'}</small></span><ExpandMoreRounded />
      </button>
      <button className="clock" aria-label="Manual reference time" onClick={() => show('clock')}>
        <ScheduleRounded /><span><small>Manual</small>{today}</span></button>
      <button className="buffer" onClick={() => show('clock')}>Prep {prepMinutes(prep)} min</button>
      <div className="switch flex" role="group" aria-label="Campaign views">
        {views.map(v => <button key={v} data-mode={v} aria-pressed={mode === v} onClick={() => switchTo(v)}>
          {v}{v === 'Checklist' && ' (' + tasks.length + ')'}</button>)}
      </div>
      <button className="filter" aria-label="Filters" onClick={() => show('filter')}><FilterListRounded /><span>Filters</span></button>
      {!noMissions && (chooser ? <button className="add" aria-label="Add" aria-haspopup="dialog" disabled={actionsBlocked}
        onClick={e => { trigger.current = e.currentTarget; show('add') }}><AddRounded />Add</button> : <>
        <button className="mission-add" aria-label="Add mission" disabled={actionsBlocked} onClick={createMission}>
          <AddRounded />Mission</button>
        <button className="add" aria-label="Add event" disabled={actionsBlocked} onClick={addEvent}>
          <AddRounded />Event</button>
      </>)}
    </div>
    <div className="sr" role="status">{status}</div>
    {!!labels.length && <div role="status" className="filters flex"><span>{labels.join(' · ')}</span>
      {hiddenSelection && !draft && <button onClick={() => {
        filter(none)
        if (saved?.utS !== undefined) { locate(saved.id, saved.utS); switchTo('Timeline') }
        if (!selected) switchTo('Timeline')
      }}>{selected ? 'Reveal event' : 'Reveal mission'}</button>}
      <button className="end" onClick={() => filter(none)}>Clear filters</button></div>}
    {notice && <p role="alert" className="warn pad">{notice}</p>}
    {!draft && !current && !dialog && <>{alert}{conflict}</>}
    <WorkspaceLayout resultsScrollRef={panel} results={draft || current ? { open: true, title: heading, label: 'event details', triggerInDock: true,
      onChange: close, content: <>
        {alert}{conflict}
        {draft ? <Editor {...{ draft, write, info, base: campaign, preview, busy, disabled: locked, save: commit, cancel }}
          error={result && 'error' in result ? result.error : undefined}
          errorField={result && 'error' in result ? result.field : undefined} /> : context}
      </> } : undefined}>
      <div className={'body ' + (short ? 'wide-chart' : mode === 'Agenda' ? 'priority' : 'list') + (mode === 'Checklist' ? ' todo' : '')}
        data-folded={prefs.folded} data-expanded={short && maximized}>
        {noMissions || (!filtered.length && !!labels.length) ? <div className="empty">
          <EventNoteRounded /><h3>{noMissions ? 'No missions yet' : 'No matches'}</h3>
          {noMissions ? <>
            <p>Add a mission to start a checklist. You can set dates later.</p>
            <button disabled={actionsBlocked} className="primary" onClick={createMission}>Add mission</button>
          </> : <>{cue}{entry()}<button onClick={() => filter(none)}>Show all events</button></>}
        </div> : mode === 'Timeline' ? <>
          {chart}
          {short && !maximized && <section className="upcoming" aria-label="Upcoming events">
            <div className="lower-head flex">
              <button onClick={() => prefer({ folded: !prefs.folded })} aria-expanded={!prefs.folded}
                aria-label={(prefs.folded ? 'Expand' : 'Collapse') + ' upcoming events'}><ExpandMoreRounded />Upcoming events</button>
              {cue}{entry()}<button onClick={() => switchTo('Agenda')}>Full agenda</button>
            </div>
            {!prefs.folded && agenda}
          </section>}
        </> : mode === 'Agenda' ? <>
          {compact && cue}
          {agenda}
          {!compact && <div className="right">{cue}
            {expanded && inline && next && <Comparison inline key={next.id} item={next} info={info} pick={partner} />}
            {chart}</div>}
        </> : agenda}
      </div>
    </WorkspaceLayout>
    {inspection && <InspectionDialog base={base} target={inspection} onReturn={finishInspection} />}
    {dialog === 'add' && <Modal title="Add to campaign" close={dismiss}>
      <button disabled={actionsBlocked} onClick={createMission}>Add mission</button>
      <button className="primary" disabled={actionsBlocked} onClick={addEvent}>Add event</button>
    </Modal>}
    {dialog === 'campaign' && <Modal title={campaign.name} close={dismiss}>
      <small>{requirements.identity.packId} · {calendar} · {campaign.id.slice(-8)}</small>
      <button onClick={leave}>All campaigns</button>
      <button disabled={locked} onClick={createMission}>Add mission</button>
      <button disabled={locked} onClick={() => { announce(''); show('manage') }}>Manage missions &amp; order</button>
      <button disabled={locked} onClick={() => edit({ kind: 'rename', title: campaign.name })}>Rename campaign</button>
      <button onClick={exportCampaign}>Export backup</button>
      <button disabled={locked} className="warn" onClick={() => show('delete')}>Delete campaign</button>
      {alert}
    </Modal>}
    {dialog === 'manage' && <Manage plans={openPlans} base={campaign} edit={edit} close={dismiss} busy={locked} error={latest ? 'Campaign changed. Close this dialog to review.' : error} save={manage} status={status} />}
    {dialog === 'filter' && <FilterDialog close={dismiss} value={filters} missions={campaign.missions} apply={v => { filter(v); dismiss() }} />}
    {dialog === 'clock' && <ClockDialog {...{ calendar, reference, prep, savedItems, preview, close: dismiss }} apply={(ut, seconds) => {
      setClock({ reference: ut, prep: seconds }); dismiss()
    }} />}
    {dialog === 'discard' && <Modal title="Discard unsaved changes?" close={dismiss}>
      <button onClick={dismiss}>Keep editing</button><button className="warn" onClick={cancel}>Discard draft</button>
    </Modal>}
    {(dialog === 'remove' || dialog === 'delete') && <Modal title={dialog === 'remove' ? 'Delete event' : 'Delete campaign'} close={dismiss}>
      {dialog === 'remove' ? <p>Delete {current?.title} from {owner?.title} in {campaign.name}?<br />
        {current?.utS === undefined ? 'Unscheduled' : dateTime(current.utS, calendar)}
        {' · Stored position '}{(owner?.events.findIndex(e => e.id === current?.id) ?? -1) + 1}
        {' · '}{current?.id.slice(-8)}. This removes one event.</p> : <>
        <p>Delete {campaign.name} · {campaign.id.slice(-8)}, including {campaign.missions.length} missions, {items.length} events and {campaign.missions.filter(m => m.snapshot).length} plan copies?</p>
        <button onClick={exportCampaign}>Export backup</button></>}
      {alert}
      <button className="warn" disabled={locked} onClick={erase}>Confirm deletion</button><button onClick={dismiss}>Cancel</button>
    </Modal>}
  </div>
}
