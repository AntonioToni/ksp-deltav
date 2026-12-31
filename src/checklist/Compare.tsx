import { useState } from 'react'
import type { CampaignEvent } from '../campaign'
import type { ChecklistChoice, ChecklistStage } from '../campaign/checklist'
import { dateTime, length } from '../timeline/clock'
import type { CalendarKind } from '../utils/gameTime'
import { sourceText, type Comparison } from './memory'
import type { RouteTask } from './route'

function time(row: CampaignEvent, calendar: CalendarKind) {
  return row.utS === undefined ? 'Unscheduled' : dateTime(row.utS, calendar)
}

function Fields({ row, calendar }: { row: CampaignEvent; calendar: CalendarKind }) {
  return <>
    <p>{row.title}</p>
    <small>{sourceText(row) ?? 'Manual entry'}</small>
    <small>{time(row, calendar)} · {length(row.durationS, calendar)} · {row.status} · {row.priority} priority
      {row.intervention && ' · Intervention'}</small>
    {row.notes && <small className="rc-notes">{row.notes}</small>}
  </>
}

type StepProps = {
  calendar: CalendarKind
  task: RouteTask
  index: number
  model: Comparison
  choice: ChecklistChoice
  paired: Set<string>
  set: (choice: ChecklistChoice) => void
}

function Compare({ calendar, task, index, model, choice, paired, set }: StepProps) {
  const [query, search] = useState('')
  const hints = model.suggestions(task)
  const use = choice.kind === 'use' ? choice : undefined
  const current = use && model.events.get(use.eventId)
  const old = use && model.generated?.get(use.eventId)
  const n = index + 1
  const needle = query.trim().toLowerCase()
  const options = Array.from(model.events.values()).filter(({ row, position }) =>
    row.id === use?.eventId || !needle || [position, row.title, row.status, time(row, calendar), row.notes, sourceText(row)]
      .join(' ').toLowerCase().includes(needle))
  const possible = options.filter(({ row }) => hints.has(row.id))
  const others = options.filter(({ row }) => !hints.has(row.id))
  const option = ({ row, position }: typeof options[number]) => {
    const taken = row.id !== use?.eventId && paired.has(row.id)
    return <option key={row.id} value={row.id} disabled={taken}>
      {position} · {row.title} · {row.status} · {time(row, calendar)}{taken && ' · already used'}
    </option>
  }
  return <div className="rc-compare">
    <small>Pairing keeps every field. Choose any changes below. To add or skip instead, clear the pairing.</small>
    <div className="rc-columns">
      <label>Find event
        <input type="search" aria-label={'Find event for task ' + n} placeholder="Title, date, notes or position"
          value={query} onChange={e => search(e.target.value)} />
      </label>
      <label>Use existing event
        <select aria-label={'Existing event for task ' + n} value={use?.eventId ?? ''}
          onChange={e => set(e.target.value ? { kind: 'use', eventId: e.target.value, title: false, source: false } : { kind: 'skip' })}>
          <option value="">No pairing</option>
          {!!possible.length && <optgroup label="Possible matches · verify first">{possible.map(option)}</optgroup>}
          {!!others.length && <optgroup label="Other events">{others.map(option)}</optgroup>}
        </select>
      </label>
    </div>
    {!options.length && <small role="status">No events match. Try a different search.</small>}
    {hints.size > 0 && !use && <small className="ap-warn">{hints.size} possible {hints.size === 1 ? 'match' : 'matches'} · Check visits and dates before pairing.</small>}
    <div className="rc-columns">
      <div>
        <strong>Current {current && '· ' + current.position}</strong>
        {current ? <Fields row={current.row} calendar={calendar} /> : <small>No event paired.</small>}
        {old && (old.title || old.source) && <>
          <strong>Last generated here</strong>
          {old.title && <p>{old.title}</p>}
          {old.source && <small>{old.source}</small>}
        </>}
        {current && (!old?.title || !old.source) && <small className="ap-warn">Treat fields without a previous value as your own work.</small>}
      </div>
      <div>
        <strong>From the route</strong>
        <p>{task.title}</p><small>{task.source}</small>
        {use && current && <>
          {current.row.title !== task.title && <label className="ap-choice">
            <input type="checkbox" aria-label={'Update title for task ' + n} checked={use.title}
              onChange={e => set({ ...use, title: e.target.checked })} />
            Replace title{old?.title && old.title !== current.row.title && ' (edited)'}
          </label>}
          {sourceText(current.row) !== task.source && <label className="ap-choice">
            <input type="checkbox" aria-label={'Update source for task ' + n} checked={use.source}
              onChange={e => set({ ...use, source: e.target.checked })} />
            Replace source{old?.source && old.source !== sourceText(current.row) && ' (edited)'}
          </label>}
          <small>Dates, duration, priority, intervention, status and notes stay as shown.</small>
        </>}
      </div>
    </div>
  </div>
}

export function Step(props: StepProps & { open: boolean; toggle: () => void }) {
  const { model, choice, calendar, task, index, set, open, toggle } = props
  const n = index + 1
  const current = choice.kind === 'use' && model.events.get(choice.eventId)
  const changed = choice.kind === 'use' && (choice.title || choice.source)
  const add = choice.kind === 'add'
  return <div className="rc-step" data-step={n}>
    <div className="rc-line">
      <label className="ap-choice">
        <input type="checkbox" aria-label={'Add task ' + n} checked={add} disabled={!!current}
          onChange={e => set({ kind: e.target.checked ? 'add' : 'skip' })} />
        <span>
          <span className="rc-title">{task.title}</span>
          <small>{task.from} → {task.to} · Visit {task.visit}</small>
          {current ? <small className="ap-good">{changed ? 'Update' : 'Keep'} event {current.position} · {current.row.title}
            {' · '}{time(current.row, calendar)} · {current.row.status}</small>
            : <small className={add ? 'ap-good' : ''}>{add ? 'Add as new' : model.removed.has(index) ? 'Skip · event removed' : 'Skip'}</small>}
        </span>
      </label>
      <div className="rc-cost">{task.cost.toLocaleString('en-US')} m/s
        {task.reference !== task.cost && <small>Ref. {task.reference.toLocaleString('en-US')} m/s</small>}</div>
      {model.events.size > 0
        ? <button aria-expanded={open} aria-label={'Compare task ' + n} onClick={toggle}>{open ? 'Collapse' : 'Compare'}</button>
        : <button aria-expanded={open} aria-label={'Source for task ' + n} onClick={toggle}>{open ? 'Hide' : 'Source'}</button>}
    </div>
    {open && (model.events.size ? <Compare {...props} /> : <small>{task.source}</small>)}
  </div>
}

export function Sequence({ stage, model, calendar }: { stage: ChecklistStage; model: Comparison; calendar: CalendarKind }) {
  const [page, jump] = useState(0)
  const start = Math.min(page, Math.max(0, Math.ceil(stage.events.length / 25) - 1)) * 25
  const paired = new Set(stage.eventIds)
  return <details className="rc-sequence">
    <summary>Preview stored order · {stage.events.length} events</summary>
    <small>Agenda sorts dated events by time. Equal times follow this order. Checklist shows only unscheduled events.</small>
    <ol start={start + 1}>
      {stage.events.slice(start, start + 25).map(row => {
        const previous = model.events.get(row.id)
        return <li key={row.id}>
          <strong>{previous ? (stage.updatedIds.includes(row.id) ? 'Update' : 'Keep') +
            (paired.has(row.id) ? ' · paired' : ' · unpaired') + (stage.movedIds.includes(row.id) ? ' · move' : '') +
            ' · was ' + previous.position : 'Add'}</strong>
          <Fields row={row} calendar={calendar} />
        </li>
      })}
    </ol>
    {stage.events.length > 25 && <div className="ap-row">
      <button disabled={!start} onClick={() => jump(start / 25 - 1)}>Previous 25</button>
      <button disabled={start + 25 >= stage.events.length} onClick={() => jump(start / 25 + 1)}>Next 25</button>
    </div>}
  </details>
}
