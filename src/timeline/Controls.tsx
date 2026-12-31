import { useLayoutEffect, useRef, useState } from 'react'
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded'
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded'
import { type Campaign, type CampaignChange, type Mission } from '../campaign'
import { type CalendarKind } from '../utils/gameTime'
import { DateFields, Modal } from './Common'
import { dateFields, parseDate, eventDraft, missionDraft, missionTarget, reordered, type Draft } from './drafts'
import { minuteSeconds, prepMinutes } from './clock'
import { validPreparation } from './campaignClock'
import type { Item } from './types'

export type Filters = { mission: string; status: string; actions: boolean }
export function FilterDialog({ value, missions, apply, close }: {
  value: Filters; missions: Mission[]; apply: (v: Filters) => void; close: () => void
}) {
  const [v, set] = useState(value)
  return <Modal title="Filter events" close={close}>
    <label>Mission<select value={v.mission} onChange={e => set({ ...v, mission: e.target.value })}>
      <option value="">All missions</option>{missions.map((m, i) => <option key={m.id} value={m.id}>{i + 1} · {m.title}</option>)}
    </select></label>
    <label>Status<select value={v.status} onChange={e => set({ ...v, status: e.target.value })}>
      <option value="">All statuses</option>
      {['planned', 'active', 'completed', 'cancelled'].map(s => <option key={s}>{s}</option>)}
    </select></label>
    <label className="check"><input type="checkbox" checked={v.actions} onChange={e => set({ ...v, actions: e.target.checked })} />
      Interventions only</label>
    <button className="primary" onClick={() => apply(v)}>Apply</button>
  </Modal>
}

export function ClockDialog({ reference, prep, calendar, savedItems, preview, apply, close }: {
  reference?: number; prep: number; calendar: CalendarKind; savedItems: Item[]; preview?: Item
  apply: (reference: number | undefined, prep: number) => void; close: () => void
}) {
  const [when, set] = useState(() => dateFields(reference, calendar))
  const [minutes, enter] = useState(String(prepMinutes(prep)))
  const [error, fail] = useState('')
  const [submitted, submitDate] = useState(false)
  const required = reference !== undefined || !!(when.year || when.day || when.time !== '00:00')
  function submit() {
    const time = required ? parseDate(when, reference, calendar) : undefined
    submitDate(required)
    if (typeof time === 'string') { fail(''); return }
    const amount = minutes === String(prepMinutes(prep)) ? prep : minuteSeconds(Number(minutes))
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(minutes.trim()) || !Number.isFinite(amount)) {
      return fail('Enter nonnegative minutes within the campaign calendar.')
    }
    // Applying a clock outlives the edit, including Cancel or Discard.
    if (!validPreparation(savedItems, calendar, amount)) {
      return fail('Preparation would start outside the calendar for a saved intervention. Shorten it or save a later start first.')
    }
    if (preview && !validPreparation([preview], calendar, amount)) {
      return fail('Preparation would start outside the calendar for the draft intervention.')
    }
    apply(time, amount)
  }
  return <Modal title="Manual reference time" close={close}>
    <p>{calendar === 'earth' ? 'Earth' : 'Kerbin'} · This campaign in this tab until reload. Time stays still.
      {reference === undefined && ' Leave year and day blank for preparation only.'}</p>
    <DateFields value={when} change={set} calendar={calendar} required={required} submitted={submitted} />
    <label>Preparation before each action (minutes)<input inputMode="decimal" value={minutes} onChange={e => { enter(e.target.value); fail('') }} /></label>
    {error && <p className="warn" role="alert">{error}</p>}
    <div className="flex"><button onClick={() => apply(undefined, prep)}>Unset clock</button>
      <button className="primary end" onClick={submit}>Apply</button></div>
  </Modal>
}

function Order({ list, index, move, disabled }: {
  list: { id: string; title: string }[]; index: number; move: (ids: string[], position: number) => void; disabled: boolean
}) {
  const current = list[index]!
  const [value, enter] = useState<string>()
  const focus = useRef<HTMLDivElement>(null)
  const pending = useRef(false)
  useLayoutEffect(() => {
    if (!disabled && pending.current) {
      pending.current = false
      focus.current?.querySelector('input')?.focus()
    }
  }, [index, disabled])
  if (list.length < 2) return null
  function go(position: number) {
    const ids = reordered(list, current.id, position)
    if (ids && !disabled) {
      pending.current = true
      move(ids, position)
      enter(undefined)
    }
  }
  return <div ref={focus} className="flex wrap order">
    <button aria-disabled={disabled || index === 0} aria-label={'Move up ' + current.title} onClick={() => go(index)}><ArrowUpwardRounded /></button>
    <button aria-disabled={disabled || index === list.length - 1} aria-label={'Move down ' + current.title} onClick={() => go(index + 2)}><ArrowDownwardRounded /></button>
    <input type="number" aria-label={'Position for ' + current.title} min={1} max={list.length}
      value={value ?? index + 1} onChange={e => enter(e.target.value)} />
    <button disabled={disabled || !value || Number(value) === index + 1 || !Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > list.length}
      onClick={() => go(Number(value))}>Move to position</button>
  </div>
}

export function Manage({ base, edit, close, save, busy, error, status, plans }: {
  plans: (missionId: string) => void
  base: Campaign; edit: (d: Draft) => void; close: () => void; busy: boolean; error: string; status: string
  save: (change: CampaignChange, notice: string) => void
}) {
  const [id, open] = useState('')
  const m = base.missions.find(m => m.id === id)
  const [limit, setLimit] = useState(20)
  const cal = base.system.calendar
  const list = m ? m.events : base.missions
  const [deleting, remove] = useState<Mission>()
  return <Modal title={m ? m.title : 'Manage missions'} close={close}>
    {error && <p role="alert" className="warn">{error}</p>}
    <div role="status">{status}</div>
    {deleting ? <>
      <p>Delete {deleting.title} from {base.name}, including {deleting.events.length} events and {deleting.snapshot ? 1 : 0} plan copies?</p>
      <button disabled={busy} onClick={() => remove(undefined)}>Cancel</button>
      <button disabled={busy} className="warn" onClick={() => {
        save({ type: 'delete-mission', ...missionTarget(deleting) }, 'Mission deleted.')
        remove(undefined)
      }}>Confirm deletion</button>
    </> : <>
      {m && <button onClick={() => open('')}>All missions</button>}
      {m && <button disabled={busy} onClick={() => plans(m.id)}>Attached plans</button>}
      <button className="primary" disabled={busy} onClick={() => edit(m ? eventDraft(m.id, cal) : missionDraft(cal))}>
        {m ? 'Add event' : 'Add mission'}</button>
      <small>Full stored order · {list.length} {m ? 'events' : 'missions'}. Filters do not apply here.</small>
      {list.slice(0, limit).map((entry, i) => <div key={entry.id} className="entry">
        <div className="flex wrap">
          <button disabled={busy} onClick={() => m ? edit(eventDraft(m.id, cal, m.events[i]!)) : open(entry.id)}>
            {i + 1} · {entry.title}</button>
          {!m && <>
            <button disabled={busy} onClick={() => edit(missionDraft(cal, base.missions[i]))}>Edit mission</button>
            <button disabled={busy} className="warn" onClick={() => remove(base.missions[i])}>Delete</button>
          </>}
        </div>
        <Order list={list} index={i} disabled={busy} move={(ids, n) => {
          setLimit(Math.max(n, limit))
          save(m ? { type: 'reorder-events', ids, ...missionTarget(m) }
            : { type: 'reorder-missions', ids }, entry.title + ' moved to position ' + n + '.')
        }} />
      </div>)}
      {list.length > limit && <button onClick={() => setLimit(limit + 40)}>Show more</button>}
    </>}
  </Modal>
}
