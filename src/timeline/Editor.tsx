import { dateTime } from './clock'
import { useState } from 'react'
import type { Campaign, LoadedCampaign } from '../campaign'
import { DateFields } from './Common'
import { Comparison, type Presentation } from './Agenda'
import { differences, reapply, storedDraft, type Draft, type EditingEvent } from './drafts'
import type { Item } from './types'

function EventFields({ draft, base, write }: { draft: EditingEvent; base: Campaign; write: (v: Draft) => void }) {
  const { event, when, scheduled, duration, known } = draft
  const update = (patch: Partial<typeof event>) => write({ ...draft, event: { ...event, ...patch } })
  return <>
    {!event.id && <label>Mission<select value={draft.missionId} onChange={e => write({ ...draft, missionId: e.target.value })}>
      {base.missions.map((m, i) => <option key={m.id} value={m.id}>{i + 1} · {m.title}</option>)}
    </select></label>}
    <label>Event title<input value={event.title} maxLength={120} onChange={e => update({ title: e.target.value })} /></label>
    <div className="flex"><h3>{scheduled ? 'Start' : 'Unscheduled'}</h3>
      <button className="end" onClick={() => write({ ...draft, scheduled: !scheduled })}>{scheduled ? 'Remove start' : 'Schedule'}</button>
    </div>
    {scheduled && <DateFields calendar={base.system.calendar} value={when} change={when => write({ ...draft, when })} />}
    <div className="flex"><h3>Duration</h3>
      <select aria-label="Duration type" className="end" value={known ? 'known' : 'unknown'}
        onChange={e => write({ ...draft, known: e.target.value === 'known' })}>
        <option value="unknown">Unknown</option><option value="known">Set duration</option>
      </select>
    </div>
    {known && <><div className="fields duration-fields">
      {(['days', 'hours', 'minutes', 'seconds'] as const).map(key =>
        <label key={key}>{key[0]!.toUpperCase() + key.slice(1)}
          <input value={duration[key]} inputMode={key === 'seconds' ? 'decimal' : 'numeric'}
            onChange={e => write({ ...draft, duration: { ...duration, [key]: e.target.value } })} />
        </label>)}
    </div><small>Zero marks a milestone. One day is {base.system.calendar === 'earth' ? 24 : 6} hours.</small></>}
    <label className="check"><input type="checkbox" checked={event.intervention} onChange={e => update({ intervention: e.target.checked })} />
      Intervention</label>
    <small>Requires your attention in-game, such as a maneuver burn, docking or relay deployment.</small>
    <details><summary>Status, notes &amp; source</summary>
      <label>Status<select value={event.status} onChange={e => update({ status: e.target.value as typeof event.status })}>
        {['planned', 'active', 'completed', 'cancelled'].map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Priority<select value={event.priority} onChange={e => update({ priority: e.target.value as typeof event.priority })}>
        {['low', 'normal', 'high'].map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Notes<textarea maxLength={4096} rows={3} value={event.notes} onChange={e => update({ notes: e.target.value })} /></label>
      <label>Provenance<select value={event.provenance.kind} onChange={e => update({ provenance: e.target.value === 'manual'
        ? { kind: 'manual' } : { kind: 'source', text: '' } })}>
        <option value="manual">Manual</option><option value="source">Sourced</option>
      </select></label>
      {event.provenance.kind === 'source' && <label>Source text<textarea maxLength={512} value={event.provenance.text}
        onChange={e => update({ provenance: { kind: 'source', text: e.target.value } })} /></label>}
    </details>
  </>
}

export function Editor({ busy, draft: d, write, info, base, preview, error, errorField, disabled, save, cancel }: {
  draft: Draft; write: (d: Draft) => void; info: Presentation; base: Campaign; preview?: Item
  error?: string; errorField?: 'title' | 'date'; busy: boolean; disabled: boolean; save: () => void; cancel: () => void
}) {
  const [visited, touch] = useState(false)
  const showError = errorField !== 'date' && (visited || errorField !== 'title')
  return <div className="editor" onBlur={() => touch(true)} inert={busy} onFocus={e => {
    const field = e.target
    if (field.matches('input,textarea,select,summary')) requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest' }))
  }}>
    <small>{base.name} · {base.system.calendar === 'earth' ? 'Earth' : 'Kerbin'}
      {d.kind === 'event' && d.event.id && ' · ' + info.missions.get(d.missionId)}</small>
    {d.kind === 'event' ? <EventFields draft={d} base={base} write={write} /> : <>
      <label>{d.kind === 'mission' ? 'Mission title' : 'Campaign name'}
        <input value={d.title} maxLength={120} onChange={e => write({ ...d, title: e.target.value })} /></label>
      {d.kind === 'mission' && <>
        <button onClick={() => write({ ...d, timed: !d.timed })}>{d.timed ? 'Remove span' : 'Set mission span'}</button>
        {d.timed && (['start', 'end'] as const).map(key =>
          <fieldset key={key}><legend>Mission {key}</legend>
            <DateFields calendar={base.system.calendar} value={d[key]} change={value => write({ ...d, [key]: value })} /></fieldset>)}
      </>}
    </>}
    <div className="preview" aria-live="polite">
      {showError && error && <p className="warn">{error}</p>}
      {preview && <><h3>Preview · {preview.utS === undefined ? 'Unscheduled' : dateTime(preview.utS, info.calendar)}</h3>
        <Comparison item={preview} info={info} /></>}
    </div>
    <div className="commands flex"><button onClick={cancel}>Cancel</button>
      <button className="primary" disabled={disabled || !!error} onClick={save}>Save</button></div>
  </div>
}

export function Reconcile({ draft, base, fresh, resolve }: {
  draft: Draft; base: Campaign; fresh: LoadedCampaign; resolve: (draft?: Draft) => void
}) {
  const target = storedDraft(draft, fresh.campaign)
  const [selected, choose] = useState<string[]>([])
  const [owner, select] = useState('')
  const original = storedDraft(draft, base)
  const changes = original && differences(draft, original)
  return <section className="stale" role="alert">
    <strong>Updated in another tab</strong>
    {target ? <>
      <p>Review the latest copy. Choose which of your fields to keep, then save separately.</p>
      {differences(draft, target).map(({ key, local, stored }) =>
        <label key={key} className="check">
          <input type="checkbox" checked={selected.includes(key)} onChange={e =>
            choose(e.target.checked ? [...selected, key] : selected.filter(k => k !== key))} />
          <span>Keep my {key}{changes?.some(c => c.key === key) && ' (edited)'}<small>Draft · {local}</small><small>Stored · {stored}</small></span>
        </label>)}
      <button onClick={() => resolve(reapply(draft, target, selected))}>Reapply selected fields</button>
    </> : <>
      <p>The original item was deleted. Copy your draft or create a separate entry.</p>
      <textarea aria-label="Copy draft" readOnly value={JSON.stringify(draft, null, 2)} />
      {draft.kind === 'event' && <label>New owner<select value={owner} onChange={e => select(e.target.value)}>
        <option value="">Choose mission</option>{fresh.campaign.missions.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
      </select></label>}
      {draft.kind === 'event' && !!owner && <button onClick={() => resolve({ ...draft, missionId: owner,
        event: { ...draft.event, id: '', revision: '' } })}>Create as new event</button>}
      {draft.kind === 'mission' && <button onClick={() => resolve({ ...draft, id: undefined })}>Create as new mission</button>}
    </>}
    <button onClick={() => resolve()}>Discard draft</button>
  </section>
}
