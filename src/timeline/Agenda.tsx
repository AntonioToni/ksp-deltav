import { memo, useMemo, useState, type ReactNode } from 'react'
import BoltRounded from '@mui/icons-material/BoltRounded'
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded'
import KeyboardArrowRightRounded from '@mui/icons-material/KeyboardArrowRightRounded'
import type { CalendarKind } from '../utils/gameTime'
import { stamp, length, relative, dateTime } from './clock'
import { scheduled } from './schedule'
import { addSeconds, endsAfter } from './precision'
import type { Analysis, Contact, Item } from './types'

export type Presentation = {
  calendar: CalendarKind
  prep: number
  reference?: number
  missions: Map<string, string>
  analysis: Analysis
  visible: Set<string>
}

function interval(from: number, to: number | undefined, calendar: CalendarKind) {
  const start = stamp(from, calendar)
  if (to === undefined) return start.time + ' · Duration unknown'
  if (from === to) return start.time
  const end = stamp(to, calendar)
  return start.time + '–' + (end.date === start.date ? end.time : dateTime(to, calendar))
}
function preparation(e: Item, seconds: number, calendar: CalendarKind) {
  const start = addSeconds(e.utS!, -seconds)
  const prefix = stamp(start, calendar).date === stamp(e.utS!, calendar).date ? '' : stamp(start, calendar).date + ' '
  return prefix + interval(start, e.utS, calendar)
}
const span = (e: Item, c: CalendarKind) => interval(e.utS!, e.durationS === undefined ? undefined : addSeconds(e.utS!, e.durationS), c)

function warning(c: Contact, calendar: CalendarKind) {
  if (c.kind === 'uncertain') return 'Duration unknown · check end time'
  const duration = c.durationS ?? addSeconds(c.to, -c.from)
  if (duration === 0) return c.kind === 'prep' ? 'Prep meets action' : 'Same instant'
  return length(duration, calendar, true) + (c.kind === 'prep' ? ' prep overlap' : ' overlap')
}
const Summary = memo(function Summary({ item, info }: { item: Item; info: Presentation }) {
  const { count, kind } = info.analysis.summary(item.id)
  if (!count) return null
  return <span className="warn"><WarningAmberRounded />
    {count === 1 ? warning(info.analysis.partners(item.id)[0]!.contact, info.calendar)
      : count + (kind === 'uncertain' ? ' uncertain' : kind === 'prep' ? ' to review · prep' : ' to review · direct')}</span>
})

export function Cue({ next, info, expanded, review, disabled }: {
  next?: Item; info: Presentation; expanded: boolean; review: () => void; disabled?: boolean
}) {
  if (!next) return <div className="cue muted">No upcoming interventions</div>
  const { missions, reference, calendar, prep, visible } = info
  const ongoing = reference !== undefined && next.utS! < reference
  return <button className="cue" disabled={disabled} aria-expanded={expanded} onClick={review}>
    <span className="cue-label"><BoltRounded />{reference === undefined ? 'First intervention' : ongoing ? 'In progress' : 'Next intervention'}</span>
    <strong className="cue-mission">{missions.get(next.missionId)} · {next.title}{!visible.has(next.id) && ' (filtered)'}</strong>
    <span className="cue-time">{span(next, calendar)}</span>
    <span className="countdown">{relative(next.utS!, reference, calendar)}{prep > 0 && ' · Prep ' + stamp(addSeconds(next.utS!, -prep), calendar).time}</span>
    <Summary item={next} info={info} />
    <span className="cue-link">{expanded ? 'Collapse' : 'Review'}<KeyboardArrowRightRounded /></span>
  </button>
}

export function Comparison({ item, info, pick, inline }: { item: Item; info: Presentation; inline?: boolean; pick?: (item: Item) => void }) {
  const { analysis, calendar, prep, visible, missions } = info
  const pairs = useMemo(() => analysis.partners(item.id), [analysis, item.id])
  const [offset, setOffset] = useState(0)
  const [number, jump] = useState<string>()
  if (!scheduled(item)) return null
  if (!pairs.length) return <div className="verdict safe">{item.durationS === undefined ? 'End time unknown' : 'No overlap'}
    {prep > 0 && <small>Preparation starts at {dateTime(addSeconds(item.utS, -prep), calendar)}</small>}</div>
  const first = offset < pairs.length ? offset : 0
  return <div className="pairs">
    {pairs.length > 1 && <div className="flex">
      <button disabled={!first} onClick={() => { jump(undefined); setOffset(first - 1) }}>Previous pair</button>
      {first + 1} of {pairs.length}
      <button disabled={first + 1 === pairs.length} onClick={() => { jump(undefined); setOffset(first + 1) }}>Next pair</button>
    </div>}
    {pairs.length > 5 && <label>Partner number<input type="number" min={1} max={pairs.length} value={number ?? first + 1}
      onBlur={() => jump(undefined)} onChange={e => {
        jump(e.target.value)
        if (e.target.validity.valid && e.target.value) setOffset(Number(e.target.value) - 1)
      }} /></label>}
    {pairs.slice(first, first + 1).map(({ other, contact }) => {
      const both = [item, other]
      const start = addSeconds(Math.min(item.utS, other.utS!), -prep)
      const end = Math.max(...both.map(e => addSeconds(e.utS!, e.durationS ?? 0)))
      const pct = (s: number) => 100 * s / (end - start || 1) + '%'
      return <section key={other.id} className="verdict warn" aria-label="Intervention comparison">
        <strong><WarningAmberRounded />{warning(contact, calendar)}</strong>
        <span>{contact.kind === 'uncertain' ? 'Check against ' : interval(contact.from, contact.to, calendar) + ' with '}
          {other.title} · {missions.get(other.missionId)}</span>
        {contact.durationS !== undefined && <small>Exact overlap · {length(contact.durationS, calendar)}</small>}
        {pick && both.map(e => <div key={e.id} className="pair-line">
          <strong>{missions.get(e.missionId)} · {e.title}</strong>
          <div>{stamp(e.utS!, calendar).date} · {span(e, calendar)}
            {prep > 0 && ' · Prep ' + preparation(e, prep, calendar)}</div>
          <div className="pair-track" aria-hidden="true">
            {!!prep && <i style={{ left: pct(addSeconds(e.utS!, -prep) - start), width: pct(prep) }} />}
            <b style={{ left: pct(e.utS! - start), width: pct(e.durationS ?? 0) }} />
            {contact.kind !== 'uncertain' && <em style={{ left: pct(contact.from - start), width: pct(contact.durationS ?? (contact.to - contact.from)) }} />}
          </div>
        </div>)}
        {!visible.has(other.id) && <span>Hidden by your filters.</span>}
        {pick && inline && <button onClick={() => pick(item)}>Inspect {item.title}</button>}
        {pick && <button onClick={() => pick(other)}>{visible.has(other.id) ? 'Inspect ' + other.title : 'Reveal hidden event'}<KeyboardArrowRightRounded /></button>}
      </section>
    })}
  </div>
}

type RowProps = { item: Item; info: Presentation; selected: boolean; pick: (item: Item) => void }
const Row = memo(function Row({ item: e, info, selected, pick }: RowProps) {
  const { calendar, reference, missions } = info
  const t = e.utS
  const past = t !== undefined && reference !== undefined && t < reference
  const ongoing = past && endsAfter(t, e.durationS ?? 0, reference)
  const issue = info.analysis.summary(e.id).count
  const d = t === undefined ? undefined : stamp(t, calendar)
  return <button className="event" data-event={e.id} aria-pressed={selected} onClick={() => pick(e)}>
    {d && <span className="event-time">{d.time}<small>{reference !== undefined && stamp(reference, calendar).date === d.date
      ? relative(t!, reference, calendar) : d.date}</small></span>}
    <span className="identity"><strong>{e.title || 'New event'}</strong><small>{missions.get(e.missionId)}</small></span>
    <span className="duration">{length(e.durationS, calendar)}</span>
    <span className="event-status">{!!issue && <Summary item={e} info={info} />}
      {ongoing && (e.status === 'planned' || e.status === 'active') ? 'In progress · ' + e.status
        : past && e.status === 'planned' ? 'Past due · planned'
        : issue && e.status === 'planned' ? '' : (e.intervention && e.status === 'planned' ? 'Intervention' : e.status)}</span>
    <KeyboardArrowRightRounded />
  </button>
})

export const Agenda = memo(function Agenda({ page, paginate, items, info, selected, pick, short, checklist, plans }: {
  plans?: ReactNode
  page: { limit: number; last: boolean; reveal?: string }; paginate: (page: { limit: number; last: boolean }) => void
  items: Item[]; info: Presentation; selected?: string; pick: RowProps['pick']; short?: boolean; checklist?: boolean
}) {
  const { last, reveal } = page
  const { reference } = info
  const earlier = (e: Item) => e.utS! < reference! && (!scheduled(e) || !endsAfter(e.utS, e.durationS ?? 0, reference!))
  const before = reference === undefined || checklist ? [] : items.filter(earlier)
  const after = before.length ? items.filter(e => !earlier(e)) : items
  const row = (item: Item) => <Row key={item.id} item={item} info={info} pick={pick} selected={selected === item.id} />
  // An explicit receipt jump must reach the selected row even among earlier
  // starts. Ordinary pagination still uses the original page size.
  const index = reveal ? after.findIndex(e => e.id === reveal) : -1
  const prior = reveal && index < 0 ? before.findIndex(e => e.id === reveal) : -1
  const limit = Math.max(page.limit, index < 0 ? 0 : last ? after.length - index : index + 1,
    prior < 0 ? 0 : before.length - prior)
  const count = short ? 5 : limit
  return <div className={'queue' + (short ? ' short' : '')} role="region" aria-label={checklist ? 'Checklist' : 'Event list'} tabIndex={0}>
    {!short && <div className="section-title flex"><h3>{checklist ? 'Unscheduled' : reference === undefined ? 'Dated events' : 'Upcoming events'}</h3>
      {plans}</div>}
    {!after.length && <p className="pad">{checklist ? 'No unscheduled events in this view. Review a route in Attached plans or find dated events in Agenda.' : 'No upcoming events.'}</p>}
    {(last && checklist && after.length > limit ? after.slice(-limit) : after.slice(0, count)).map(row)}
    {!short && after.length > limit && <div className="flex"><button onClick={() => paginate({ limit: limit + 40, last })}>Show more events</button>
      {checklist && <button onClick={() => paginate({ limit, last: !last })}>{last ? 'First tasks' : 'Last tasks'}</button>}</div>}
    {!short && !!before.length && <><h3 className="pad">Earlier starts</h3>{before.slice(-limit).map(row)}
      {before.length > limit && <button onClick={() => paginate({ limit: limit + 40, last })}>Show earlier events</button>}</>}
  </div>
})
