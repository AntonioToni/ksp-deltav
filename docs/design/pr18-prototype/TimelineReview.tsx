// Disposable archive only. No planner lifecycle, real campaigns or storage.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, useMediaQuery } from '@mui/material'
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded'
import BoltRounded from '@mui/icons-material/BoltRounded'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import ChecklistOutlined from '@mui/icons-material/ChecklistOutlined'
import CloseRounded from '@mui/icons-material/CloseRounded'
import EditOutlined from '@mui/icons-material/EditOutlined'
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import FilterListRounded from '@mui/icons-material/FilterListRounded'
import FolderOutlined from '@mui/icons-material/FolderOutlined'
import KeyboardArrowRightRounded from '@mui/icons-material/KeyboardArrowRightRounded'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined'
import TuneRounded from '@mui/icons-material/TuneRounded'
import ViewTimelineOutlined from '@mui/icons-material/ViewTimelineOutlined'
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded'
import WorkspaceNavigation from '../app/WorkspaceNavigation'
import PlanetarySystemMenu from '../app/PlanetarySystemMenu'
import { useVisualViewport } from '../app/useVisualViewport'
import WorkspaceLayout from '../components/WorkspaceLayout'
import { planetPacks } from '../data/planetPacks'
import { compactWorkspace } from '../responsive'
import { parseCalendarDateDraft, utToGameDate, type CalendarDateDraft } from '../utils/gameTime'
import Chart, { Portrait, type WindowRange } from './Chart'
import { attention, length, relative, stamp, scenario, conflict, type Item } from './scenario'
import { runProbes } from './probes'
import './review.css'

const params = new URLSearchParams(location.search)
const studyB = params.get('study') === 'b'
const example = params.get('case') || 'default'
const data = scenario(example)
const pack = planetPacks.find(p => p.id === data.packId)!
const name = (e: Item) => data.lanes.find(l => l.id === e.missionId)!.title
const calendar = data.calendar === 'earth' ? 'Earth' : 'Kerbin'
function bound(year: string, day: string, time: string) {
  const edge = parseCalendarDateDraft({ year, day, time }, data.calendar)
  if (edge.status !== 'success') throw Error('Invalid calendar boundary')
  return edge.utS
}
const firstUT = bound('1', '1', '00:00')
const lastUT = data.calendar === 'earth' ? bound('9999', '365', '23:59:59') : bound('9999', '426', '05:59:59')
const date = (ut: number) => stamp(ut, data.calendar)
const dayTime = (ut: number) => date(ut).date + ' · ' + date(ut).time
const duration = (e: Item) => e.id === 'cruise' && e.durationS === data.items[0]?.durationS ? '1 year' : length(e.durationS)
const emptyFilter = { mission: '', status: '', actions: false }
type Filters = typeof emptyFilter
type Mode = 'Agenda' | 'Lanes' | 'Checklist'
const modes = { Agenda: EventNoteOutlined, Lanes: ViewTimelineOutlined, Checklist: ChecklistOutlined }
type Draft = { event: Item; when: CalendarDateDraft; scheduled: boolean; seconds: string }
const edit = (event: Item): Draft => ({
  event, when: date(event.utS ?? data.reference), seconds: String(event.durationS ?? ''), scheduled: event.utS !== undefined,
})

function validate(draft: Draft, prep: number): Item | string {
  const { event, when, scheduled, seconds } = draft
  if (!event.title.trim() || event.title.length > 120 || /\p{Cc}/u.test(event.title)) return 'Enter a title of 1–120 characters.'
  const time = parseCalendarDateDraft(when, data.calendar)
  if (scheduled && time.status === 'invalid') return time.errors.join(' ')
  const start = scheduled && time.status === 'success' ? time.utS : undefined
  if (start !== undefined && attention(event) && start - prep < firstUT) return 'Preparation would precede the calendar.'
  const duration = seconds.trim() ? Number(seconds) : undefined
  if (duration !== undefined && (!Number.isFinite(duration) || duration < 0 || !utToGameDate((start ?? firstUT) + duration, data.calendar))) {
    return 'Use a nonnegative duration within the calendar.'
  }
  const next = { ...event }
  if (start === undefined) delete next.utS
  else if (event.utS === undefined || dayTime(event.utS) !== dayTime(start)) next.utS = start
  if (duration === undefined) delete next.durationS
  else next.durationS = duration
  return next
}

function DateFields({ value, change }: { value: CalendarDateDraft; change: (v: CalendarDateDraft) => void }) {
  return <div className="fields">{(['year', 'day', 'time'] as const).map(field =>
    <label key={field}>{field === 'time' ? 'Time' : field === 'day' ? 'Day' : 'Year'}
      <input inputMode={field === 'time' ? 'text' : 'numeric'} value={value[field]} onChange={e => change({ ...value, [field]: e.target.value })} />
    </label>)}</div>
}

function overlapText(c: NonNullable<ReturnType<typeof conflict>>) {
  if (c.kind === 'uncertain') return 'Duration unknown · check end time'
  const what = c.kind === 'prep' ? 'prep overlap' : 'overlap'
  return c.to === c.from ? (c.kind === 'prep' ? 'Prep meets action' : 'Same instant') : length(c.to - c.from) + ' ' + what
}

function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  return <Dialog open onClose={close} aria-labelledby="modal-heading" transitionDuration={0} slotProps={{ paper: {
    className: 'tl modal', sx: { width: '26rem', m: 1, maxWidth: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)' },
  } }}>
    <div className="flex"><h2 id="modal-heading">{title}</h2><button className="end" aria-label="Close dialog" onClick={close}><CloseRounded /></button></div>
    {children}
  </Dialog>
}

export default function TimelineReview() {
  const compact = useMediaQuery(compactWorkspace)
  const shell = useVisualViewport()
  const nav = <WorkspaceNavigation route="timeline" suffix="" navigationRef={null} />
  const [dialog, show] = useState('')
  const [items, update] = useState(data.items)
  const [reference, clock] = useState<number | undefined>(example === 'unset' ? undefined : data.reference)
  const [prep, buffer] = useState(params.get('prep') === '2' || example === 'stale' ? 120 : 0)
  const [when, setWhen] = useState<CalendarDateDraft>(date(data.reference))
  const [minutes, setMinutes] = useState('0')
  const [problem, error] = useState('')
  const [range, setRange] = useState<WindowRange>({ from: data.reference - 300, span: 2700 })
  const [inspected, inspect] = useState<number>()
  const [filter, filterBy] = useState(emptyFilter)
  const [pending, setPending] = useState<Filters>(emptyFilter)
  const [view, setView] = useState<Mode>()
  const [selected, select] = useState<string>()
  const [open, disclose] = useState(false)
  const [group, setGroup] = useState<Item[]>([])
  const [draft, write] = useState<Draft>()
  const [stale, simulate] = useState(example === 'stale')
  const [notice, inform] = useState('')
  const trigger = useRef<HTMLElement | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const last = useRef<Record<string, number>>({})
  const mode: Mode = view ?? (example === 'checklist' ? 'Checklist' : studyB || compact ? 'Agenda' : 'Lanes')
  const candidate = draft && validate(draft, prep)
  const preview = typeof candidate === 'object' ? candidate : undefined
  const all = items.map(item => preview?.id === item.id ? preview : item)
  const current = open ? all.find(e => e.id === selected) : undefined
  const pass = (e: Item) => (!filter.mission || e.missionId === filter.mission) &&
    (!filter.status || e.status === filter.status) && (!filter.actions || e.intervention)
  const filtered = all.filter(pass)
  const unscheduled = filtered.filter(e => e.utS === undefined)
  const dated = filtered.filter(e => e.utS !== undefined).sort((a, b) => a.utS! - b.utS!)
  const upcoming = dated.filter(e => reference === undefined || e.utS! >= reference)
  const earlier = dated.slice(0, dated.length - upcoming.length)
  const nextAction = upcoming.find(attention)
  const focus = current && attention(current) && current.utS !== undefined && pass(current) ? current : nextAction
  const actions = all.filter(attention)
  const contacts = (e: Item) => actions.flatMap(other => {
    const c = conflict(e, other, prep)
    return c ? [{ other, c }] : []
  })
  const activeFilters = [data.lanes.find(l => l.id === filter.mission)?.title, filter.status, filter.actions && 'Interventions'].filter(Boolean)
  const reset = () => filterBy(emptyFilter)
  function modal(key: string) {
    error('')
    setWhen(date(reference ?? data.reference))
    setMinutes(String(prep / 60))
    setPending(filter)
    show(key)
  }
  function remember() {
    shell.current?.querySelectorAll<HTMLElement>('[data-scroll],.lane-scroll').forEach(el => {
      last.current[mode + (el.dataset.scroll || 'chart')] = el.scrollTop
    })
  }
  function switchTo(next: Mode) {
    remember()
    setView(next)
  }
  useLayoutEffect(() => {
    shell.current?.querySelectorAll<HTMLElement>('[data-scroll],.lane-scroll').forEach(el => {
      el.scrollTop = last.current[mode + (el.dataset.scroll || 'chart')] ?? 0
    })
  }, [mode, shell])
  function pick(events: Item[]) {
    if (draft) { inform('Save or cancel the current draft first.'); return }
    if (events.length > 1) { setGroup(events); show('group'); return }
    const e = events[0]!
    select(e.id)
    disclose(true)
    inform('')
    show('')
  }
  function close() {
    write(undefined)
    disclose(false)
    requestAnimationFrame(() => {
      const row = trigger.current
      const fallback = shell.current?.querySelector<HTMLElement>('[data-mode][aria-pressed=true]')
      const dest = row?.isConnected && row.offsetWidth ? row : fallback
      dest?.focus({ preventScroll: true })
      const bounds = dest?.getBoundingClientRect()
      if (bounds && (bounds.bottom > innerHeight - 48 || bounds.top < 0)) dest?.scrollIntoView({ block: 'nearest' })
    })
  }
  const editing = !!draft
  useLayoutEffect(() => {
    if (!open) return
    if (panel.current) panel.current.scrollTop = 0
    const action = editing ? '.editor input' : '[aria-label="Close event details"]'
    shell.current?.querySelector<HTMLElement>(action)?.focus({ preventScroll: true })
  }, [selected, open, editing, shell])
  function save() {
    if (!preview || stale) return
    update(items.map(e => e.id === preview.id ? preview : e))
    inform(preview.title + (preview.utS === undefined ? ' · Unscheduled' : ' · Saved for ' + date(preview.utS).time))
    if (draft!.event.utS === undefined && preview.utS !== undefined) switchTo('Agenda')
    if (draft!.event.utS !== undefined && preview.utS === undefined) switchTo('Checklist')
    close()
  }
  function reorder(index: number, by: number) {
    const own = unscheduled[index]!
    const sibling = unscheduled[index + by]!
    const next = items.slice()
    const a = items.findIndex(e => e.id === own.id)
    const b = items.findIndex(e => e.id === sibling.id)
    ;[next[a], next[b]] = [next[b]!, next[a]!]
    update(next)
  }
  function move({ from, span }: WindowRange) {
    setRange({ span, from: Math.max(firstUT, Math.min(lastUT - span, from)) })
  }
  function timeSettings() {
    const next = parseCalendarDateDraft(when, data.calendar)
    if (next.status === 'invalid') return error(next.errors[0]!)
    const amount = Number(minutes) * 60
    if (!minutes.trim() || !Number.isFinite(amount) || amount < 0) return error('Enter zero or more minutes.')
    if (actions.some(e => e.utS !== undefined && e.utS - amount < firstUT)) return error('Preparation would precede the calendar.')
    clock(next.utS)
    buffer(amount)
    show('')
  }
  function verdict(e: Item, editing = false) {
    if (e.utS === undefined || !attention(e)) return null
    const issues = contacts(e)
    if (!issues.length) return <div className="verdict safe"><strong><CheckCircleOutlineRounded />{e.durationS === undefined ? 'End time unknown' : 'No overlap'}</strong>
      {prep > 0 && <span>Preparation starts at {date(e.utS - prep).time}.</span>}</div>
    return issues.map(({ c, other }) => <div key={other.id} className="verdict warn">
      <strong><WarningAmberRounded />{overlapText(c)}</strong>
      <span>{c.kind === 'uncertain' ? 'Check against ' : date(c.from).time + (c.from === c.to ? '' : '–' + date(c.to).time) + ' with '}
        {other.title} · {name(other)}</span>
      {!pass(other) && <span>Hidden by your filters.</span>}
      {!editing && <button onClick={() => { if (!pass(other)) reset(); pick([other]) }}>
        {pass(other) ? 'Inspect ' + other.title : 'Reveal hidden event'}<ArrowForwardRounded /></button>}
    </div>)
  }
  const chart = { data, items: filtered, mission: filter.mission, reference, prep, selected, range,
    move, inspected, inspect, pick, filters: () => modal('filter') }
  const compactTime = (ut: number) => reference !== undefined && date(ut).date === date(reference).date ? date(ut).time : dayTime(ut)
  function row(e: Item, i: number) {
    const issue = contacts(e)[0]
    const due = e.status === 'planned' && e.utS !== undefined && reference !== undefined && e.utS < reference
    const next = e.id === nextAction?.id
    const inList = e.utS === undefined
    const cls = issue ? 'warn' : attention(e) ? 'action' : ''
    return <div className="event-line flex" key={e.id}>
      <button className="event" aria-pressed={selected === e.id} data-event={e.id} data-next={next || undefined} onClick={() => pick([e])}>
        <span className="time">{inList ? 'Unscheduled' : compactTime(e.utS!)}
          {!inList && <small>{relative(e.utS!, reference)}</small>}</span>
        <span className={'identity ' + cls}><Portrait data={data} mission={e.missionId} />
          <span><strong>{e.title}</strong>{next && <span className="next">{reference === undefined ? 'First action' : 'Next action'}</span>}<small>{name(e)}</small></span></span>
        <span className="duration">{duration(e)}</span>
        <span className={'status ' + cls}>{issue ? <WarningAmberRounded /> : attention(e) ? <BoltRounded /> : null}
          {issue ? overlapText(issue.c) : due ? 'Past due · planned' : attention(e) ? 'Intervention' : e.status}</span>
        <KeyboardArrowRightRounded />
      </button>
      {inList && [-1, 1].map(n => <button key={n} aria-label={(n < 0 ? 'Move up ' : 'Move down ') + e.title}
        onClick={() => reorder(i, n)} disabled={unscheduled[i + n]?.missionId !== e.missionId || !!draft}>
        {n < 0 ? <ArrowUpwardRounded /> : <ArrowDownwardRounded />}</button>)}
    </div>
  }
  function empty() {
    return <div className="empty"><EventNoteOutlined /><h2>{!data.lanes.length ? 'No missions yet' : activeFilters.length ? 'No matches' : 'No scheduled events'}</h2>
      <p>{!data.lanes.length ? 'Create a mission to start an ordered checklist. Dates can come later.' : 'Try a different filter or visit the checklist.'}</p>
      {!data.lanes.length && <button onClick={() => modal('career')}>Choose campaign</button>}
      {!!unscheduled.length && <button onClick={() => switchTo('Checklist')}>Open checklist</button>}</div>
  }
  function agenda(short = false) {
    return <section className={'queue' + (short ? ' short' : '')} aria-label="Chronological agenda" data-scroll="queue" tabIndex={0}>
      <div className="section-title flex"><h2>{mode === 'Checklist' ? 'Unscheduled' : reference === undefined ? 'Scheduled events' : 'Upcoming events'}</h2>
        {short && <button className="end" onClick={() => switchTo('Agenda')}>Full agenda<ArrowForwardRounded /></button>}
        {!short && mode !== 'Checklist' && <span className="end muted">{date(reference ?? data.reference).date}</span>}</div>
      {mode === 'Checklist' ? unscheduled.length ? unscheduled.map(row) : <p className="pad">No unscheduled events in this view.</p>
        : !dated.length ? empty() : <>
          {(short ? upcoming.slice(0, 5) : upcoming).map(row)}
          {!upcoming.length && <p className="pad">No future events.</p>}
          {!short && !!earlier.length && <><h3 className="past">Earlier starts</h3>{earlier.map(row)}</>}
        </>}
    </section>
  }
  function spotlight(e: Item) {
    const pair = contacts(e)[0]
    const other = pair?.other ?? upcoming.find(o => attention(o) && o.id !== e.id && Math.abs(o.utS! - e.utS!) < 900)
    const shown = [e, ...(other && pass(other) ? [other] : [])]
    const center = e.utS!
    const start = Math.max(firstUT, Math.min(...shown.map(p => p.utS!)) - prep - 120)
    const end = Math.min(lastUT, Math.max(...shown.map(p => p.utS! + (p.durationS ?? 0))) + 120)
    return <section className="spot" aria-label="Next intervention">
      <div className="leader">
        <div className="flex"><h2><BoltRounded />{selected === e.id ? 'Selected intervention' : reference === undefined ? 'First intervention' : 'Next intervention'}</h2>
          <strong className="end action">{relative(center, reference)}</strong></div>
        <button className="lead" data-lead={e.id} onClick={() => pick([e])}>
          <Portrait data={data} mission={e.missionId} />
          <span><strong>{e.title}</strong><small>{name(e)}</small></span><KeyboardArrowRightRounded /></button>
        <div className="flex due"><strong>{date(center).time}{!!e.durationS && '–' + date(center + e.durationS).time}</strong>
          <span>{duration(e)}</span>{prep > 0 && <span>Prep {date(center - prep).time}</span>}</div>
      </div>
      <Chart {...chart} items={shown} mission="" focusPair={shown} range={{ from: start, span: end - start }} />
      {pair && <button className="summary-warn warn" data-partner={pair.other.id} onClick={() => {
        if (!pass(pair.other)) reset()
        pick([pair.other])
      }}><WarningAmberRounded /><span><strong>{overlapText(pair.c)} · {date(pair.c.from).time}{pair.c.to !== pair.c.from && '–' + date(pair.c.to).time}</strong>
        <small>{!pass(pair.other) && 'Reveal hidden event · '}{pair.other.title} · {name(pair.other)}</small></span><span className="end">Review</span><ArrowForwardRounded /></button>}
      {!pair && <div className="safe pad">{e.durationS === undefined ? 'End time unknown' : 'No overlap in this window'}</div>}
    </section>
  }
  function editor(d: Draft) {
    const event = d.event
    const updateEvent = (patch: Partial<Item>) => write({ ...d, event: { ...event, ...patch } })
    return <div className="editor" onFocus={e => {
      if (e.target.closest('.commands')) return
      e.target.scrollIntoView({ block: 'nearest' })
    }}>
      <div className="flex"><Portrait data={data} mission={event.missionId} /><strong>{name(event)}</strong></div>
      <label>Event title<input value={event.title} onChange={e => updateEvent({ title: e.target.value })} /></label>
      <div className="flex"><h3>{d.scheduled ? calendar + ' start' : 'Unscheduled'}</h3>
        <button className="end" onClick={() => write({ ...d, scheduled: !d.scheduled })}>{d.scheduled ? 'Remove start' : 'Set start'}</button></div>
      {d.scheduled && <DateFields value={d.when} change={when => write({ ...d, when })} />}
      <label>Duration (seconds)<input inputMode="decimal" placeholder="Unknown" value={d.seconds} onChange={e => write({ ...d, seconds: e.target.value })} /></label>
      <small>Blank means unknown. Zero marks an instant.</small>
      <div className="preview" aria-live="polite">
        {typeof candidate === 'string' ? <p className="warn">{candidate}</p> : preview && <>
          <div className="flex"><strong>Preview</strong><span className="end">{preview.utS === undefined ? 'Unscheduled' : dayTime(preview.utS)}</span></div>
          {verdict(preview, true)}</>}
      </div>
      <details><summary>Status, notes &amp; source</summary>
        <label>Status<select value={event.status} onChange={e => updateEvent({ status: e.target.value as Item['status'] })}>
          {['planned', 'active', 'completed', 'cancelled'].map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Priority<select value={event.priority} onChange={e => updateEvent({ priority: e.target.value as Item['priority'] })}>
          {['low', 'normal', 'high'].map(k => <option key={k}>{k}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={event.intervention} onChange={e => updateEvent({ intervention: e.target.checked })} />Requires intervention</label>
        <label>Notes<textarea value={event.notes} onChange={e => updateEvent({ notes: e.target.value })} /></label>
        <p>Source · {event.provenance.kind === 'manual' ? 'Manual entry' : event.provenance.text}</p>
      </details>
      {stale && <div className="stale"><h3>Updated in another tab</h3><p>Your draft · {d.when.time}</p><p>Newer revision · 03:09</p>
        <p>Compare the times before saving a new revision.</p>
        <button onClick={() => { simulate(false); update(items.map(x => x.id === event.id ? { ...x, utS: data.reference + 1140 } : x)) }}>Reapply my draft</button>
        <button onClick={() => { simulate(false); update(items.map(x => x.id === event.id ? { ...x, utS: data.reference + 1140 } : x)); write(undefined) }}>Discard draft</button></div>}
      <div className="commands flex"><button onClick={() => write(undefined)}>Cancel</button>
        <button className="primary" disabled={!preview || stale} onClick={save}>Save</button></div>
    </div>
  }
  function detail(e: Item) {
    const t = e.utS
    return <div className="detail">
      <div className="flex"><Portrait data={data} mission={e.missionId} />{name(e)}</div>
      <h2>{e.title}</h2>
      <p className="muted">{e.status} · {e.priority} priority{e.intervention && ' · Intervention'}</p>
      {verdict(e)}
      <dl>
        <dt>Start</dt><dd>{t === undefined ? 'Unscheduled' : dayTime(t)}
          {t !== undefined && reference !== undefined && <small>{relative(t, reference)}</small>}</dd>
        {t !== undefined && e.intervention && <><dt>Prepare</dt><dd>{dayTime(t - prep)}{reference !== undefined && <small>{relative(t - prep, reference)}</small>}</dd></>}
        <dt>Duration</dt><dd>{duration(e)}</dd>
        <dt>Source</dt><dd>{e.provenance.kind === 'manual' ? 'Manual entry' : e.provenance.text}</dd>
      </dl>
      {e.notes && <p>{e.notes}</p>}
      <div className="commands flex">
        {t !== undefined && <button onClick={() => { move({ span: 2700, from: t - 900 }); inspect(t); switchTo('Lanes') }}>Locate</button>}
        <button className="primary" onClick={() => write({ ...edit(e), scheduled: true })}><EditOutlined />{t === undefined ? 'Schedule' : 'Edit event'}</button>
      </div>
    </div>
  }
  const short = mode === 'Lanes' && !compact
  const queueFirst = studyB && mode === 'Agenda' && !!focus
  const clockLabel = reference !== undefined ? dayTime(reference) : 'Set reference'
  const controls = <div className="switch flex">
    {(Object.keys(modes) as Mode[]).map(label => {
      const Icon = modes[label]
      return <button key={label} data-mode={label} aria-pressed={mode === label} onClick={() => switchTo(label)}>
        <Icon />{label}{label === 'Checklist' && !!unscheduled.length && ' (' + unscheduled.length + ')'}</button>
    })}
  </div>
  const inactive = () => show('shell')
  return <div className="tl frame" ref={shell} data-study={studyB ? 'b' : 'a'} data-probes={params.has('probe') ? runProbes().length : undefined}
    onClickCapture={e => {
      const source = (e.target as HTMLElement).closest<HTMLElement>('.body button')
      if (source && !draft) trigger.current = source
      if ((e.target as HTMLElement).closest('nav a')) { e.preventDefault(); e.stopPropagation(); inactive() }
    }} onKeyDownCapture={e => {
      if (e.key !== 'Escape' || dialog || !current) return
      e.stopPropagation()
      if (draft) write(undefined)
      else close()
    }}>
    <header className="mast flex">
      <h1 className="flex"><img src="/favicon.svg" alt="" width="22" height="22" />KSP Mission Planner</h1>
      {!compact && nav}
      <div className="flex globals">
        <PlanetarySystemMenu pack={pack} availablePacks={planetPacks} onSelect={inactive} onManage={inactive} />
        <button onClick={inactive}><FolderOutlined />Plans</button>
        <button aria-label="More options" onClick={inactive}><MoreVertRounded /></button>
      </div>
    </header>
    <main>
      <div className="workbar flex">
        <button className="campaign" onClick={() => modal('career')}>{data.name}<ExpandMoreRounded /></button>
        <button className="clock" aria-label="Manual reference time" onClick={() => modal('time')}><ScheduleOutlined />
          <span><small>{calendar} · Manual</small><strong>{clockLabel}</strong></span></button>
        <button className="buffer" onClick={() => modal('time')}><TuneRounded />Prep {prep / 60} min</button>
        {controls}
        <button className="filter" aria-label="Filters" onClick={() => modal('filter')}><FilterListRounded /><span>Filters</span></button>
      </div>
      {!!activeFilters.length && <div className="filters flex"><span>{activeFilters.join(' · ')}</span><button className="end" onClick={reset}>Clear filters</button></div>}
      {notice && <div role="status"><button className="notice" onClick={() => inform('')}>{notice}<CloseRounded /></button></div>}
      <WorkspaceLayout resultsScrollRef={panel} results={{
        label: 'event details', title: draft ? 'Edit event' : 'Event details', open: !!current, triggerInDock: true,
        onChange: () => draft ? write(undefined) : close(), content: draft ? editor(draft) : current && detail(current),
      }}>
        <div className={'body ' + (short ? 'wide-chart' : queueFirst ? 'priority' : 'list') + (mode === 'Checklist' ? ' todo' : '')} data-scroll="body">
          {!data.lanes.length || (!filtered.length && !!activeFilters.length) ? empty()
            : mode === 'Lanes' ? <><Chart {...chart} />{short && agenda(true)}</>
              : queueFirst ? <>
                {compact && spotlight(focus)}
                {agenda()}
                {!compact && <div className="right" data-scroll="right">
                  {spotlight(focus)}
                  <div className="section-title flex"><h2>Mission overview</h2><button className="end" onClick={() => switchTo('Lanes')}>Open lanes<ArrowForwardRounded /></button></div>
                  <Chart {...chart} />
                </div>}
              </> : agenda()}
        </div>
      </WorkspaceLayout>
    </main>
    {compact && nav}
    {dialog && <Modal title={({ career: 'Campaigns', time: 'Manual reference time', filter: 'Filter events', group: 'Events in this group', shell: 'Timeline study' } as Record<string, string>)[dialog]!} close={() => show('')}>
      {dialog === 'time' ? <>
        <h3>{calendar} calendar</h3><DateFields value={when} change={setWhen} />
        <label>Preparation before each action (minutes)<input inputMode="decimal" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
        <p className="muted">This session only. Changing the reference leaves events and the chart in place.</p>
        {problem && <p role="alert" className="warn">{problem}</p>}
        <div className="flex"><button onClick={() => { clock(undefined); show('') }}>Unset clock</button><button className="primary end" onClick={timeSettings}>Apply</button></div>
      </> : dialog === 'filter' ? <>
        <label>Mission<select value={pending.mission} onChange={e => setPending({ ...pending, mission: e.target.value })}>
          <option value="">All missions</option>{data.lanes.map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
        <label>Status<select value={pending.status} onChange={e => setPending({ ...pending, status: e.target.value })}>
          <option value="">All statuses</option>{['planned', 'active', 'completed', 'cancelled'].map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={pending.actions} onChange={e => setPending({ ...pending, actions: e.target.checked })} />Interventions only</label>
        <div className="flex"><button onClick={() => { reset(); show('') }}>Clear filters</button><button className="primary end" onClick={() => { filterBy(pending); show('') }}>Apply</button></div>
      </> : dialog === 'group' ? group.map(e => <button key={e.id} className="choice" onClick={() => pick([e])}>{compactTime(e.utS!)} · {e.title}</button>)
        : dialog === 'career' ? <>
          <p>Simulated campaigns. Changing examples resets local edits.</p>
          {Object.entries({ default: 'Kerbalism career · Stock', dense: 'Outer systems · OPM + Kcalbeloh', rss: 'Lunar programme · RSS', empty: 'New campaign · Stock', checklist: 'Checklist · Stock' })
            .map(([id, title]) => <button className="choice" key={id} onClick={() => { location.search = '?study=' + (studyB ? 'b' : 'a') + '&case=' + id }}>{title}</button>)}
          <button className="primary" onClick={() => location.reload()}>Reset example</button></> :
          <p>Only Timeline interactions are available in this local study. Plans and planetary systems stay unchanged.</p>}
    </Modal>}
  </div>
}
