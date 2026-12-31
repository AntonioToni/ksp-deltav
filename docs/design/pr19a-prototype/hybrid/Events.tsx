import { useState } from 'react'
import { DateFields } from '../../../../src/timeline/Common'
import { dateTime, length } from '../../../../src/timeline/clock'
import { dateFields, parseDate } from '../../../../src/timeline/drafts'
import { changeCampaign } from '../../../../src/campaign/model'
import { encodeBackup } from '../../../../src/campaign/backup'
import { append } from '../plans'
import { anchorUT, applyChecklist, editedChecklist, regeneratedChecklist, regeneration, releases } from '../route'
import { Path, type Target } from '../Review'

type Props = Target & { back: () => void }

const stale = 'This mission changed. Cancel and reopen it to review the latest events.'
const example = editedChecklist.find(row => row.utS !== undefined)!
const offRoute = regeneration.filter(row => row.change === 'Removed' || row.change === 'Ambiguous')
const retained = regeneration.filter(row => !offRoute.includes(row) && !row.manual)

export function Regenerate({ base, index, progress, publish, back }: Props) {
  const mission = base.missions[index]!
  const [original] = useState({ revision: base.revision, mission: mission.id })
  const [agreed, agree] = useState(false)
  const [note, setNote] = useState(example.notes!)
  const [status, setStatus] = useState(example.status!)
  const [error, fail] = useState('')
  const edit = !progress.edited
  const { ids } = progress
  const event = mission.events.find(row => row.id === ids?.[example.id])
  const changed = !ids || !event || mission.id !== original.mission || base.revision !== original.revision
  function confirm() {
    if (changed || (!edit && !agreed)) return
    try {
      if (edit) {
        const { id, revision, ...prior } = event
        const next = changeCampaign(base, {
          type: 'edit-event', missionId: mission.id, missionRevision: mission.revision, eventId: id, eventRevision: revision,
          event: { ...prior, utS: example.utS, durationS: example.durationS, status,
            priority: example.priority, notes: note },
        })
        encodeBackup(next)
        publish(next, { ...progress, edited: true })
      } else {
        const next = applyChecklist(base, mission.id, { revision: original.revision, ids }, regeneratedChecklist)
        publish(next.campaign, { ...progress, ids: next.ids, revised: true })
      }
    } catch (e) { fail((e as Error).message) }
  }
  return <>
    <div className="scroll stack">
      <Path {...{ base, index }} />
      {changed ? <p role="alert" className="warn">{stale}</p> : edit ? <>
        <div className="box">
          <h3>Mun 1 · Orbit insertion</h3>
          <small>{event.title} · {example.cost} m/s</small>
        </div>
        <p>Only the first Mun visit changes. The second stays unscheduled.</p>
        <p>Manual time · {dateTime(example.utS!, base.system.calendar)}<small>Duration {length(example.durationS, base.system.calendar)} · {example.priority} priority</small></p>
        <label>Status<select value={status} onChange={e => setStatus(e.target.value as typeof status)}>
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
        </select></label>
        <label>Flight note<input value={note} maxLength={4096} onChange={e => setNote(e.target.value)} /></label>
      </> : <>
        <div className="box">
          <h3>Skip Mun 2 and aerobrake at Duna</h3>
          <p>{editedChecklist.length} → {regeneratedChecklist.length - offRoute.length} route items · {offRoute.length} kept separately</p>
          <small>Only the checklist changes. Your plans stay as saved.</small>
        </div>
        <section>
          <h3 className="ok">Mun 1 keeps your edits</h3>
          <p>{event.utS === undefined ? 'Unscheduled' : dateTime(event.utS, base.system.calendar)} · {length(event.durationS, base.system.calendar)} · {event.status} · {event.priority} priority</p>
          {event.notes && <small>“{event.notes}”</small>}
        </section>
        <div>
          <ul className="list">{offRoute.map(row => <li key={row.id}>
            <b className="attention">{row.change === 'Removed' ? 'Off route' : 'Uncertain'}</b>
            <div style={{ flex: 1 }}>{row.title}
              {row.change === 'Ambiguous' && <small>We can’t verify which visit this belongs to.</small>}</div>
          </li>)}</ul>
          <details>
            <summary>{['Added', 'Changed', 'Moved', 'Unchanged'].map(kind =>
              retained.filter(row => row.change === kind).length + ' ' + kind.toLowerCase()).join(' · ')}</summary>
            <ul className="list">{retained.map(row => <li key={row.id}>
              <b className={row.change === 'Changed' ? 'attention' : ''}>{row.change}</b>
              <div style={{ flex: 1 }}>{row.title}<small>{row.detail}</small></div>
            </li>)}</ul>
          </details>
        </div>
        <label className="line"><input type="checkbox" checked={agreed} onChange={e => agree(e.target.checked)} />
          <span>Keep all {offRoute.length} off-route events<small>Move them to the end of this mission. Nothing is deleted.</small></span></label>
      </>}
      {error && <p className="warn" role="alert">{error}</p>}
    </div>
    <footer><button onClick={back}>Cancel</button>
      <button className="primary" disabled={changed || (!edit && !agreed)} onClick={confirm}>
        {edit ? 'Apply note' : 'Update checklist'}
      </button></footer>
  </>
}

export function Releases({ base, index, progress, publish, back, prep }: Props & { prep: number }) {
  const mission = base.missions[index]!
  const { calendar } = base.system
  const [original] = useState({ revision: base.revision, mission: mission.id })
  const [dated, toggle] = useState(true)
  const [fields, edit] = useState(dateFields(anchorUT, calendar))
  const [selected, select] = useState([0, 1, 2])
  const [error, fail] = useState('')
  const parsed = dated ? parseDate(fields, anchorUT, calendar) : undefined
  function schedule() {
    if (mission.id !== original.mission || base.revision !== original.revision) return stale
    if (!mission.snapshot?.plan.sections.includes('relay') || progress.releases) return 'Review the deployment copy first.'
    if (typeof parsed === 'string') return parsed
    const items = base.missions.flatMap(m => m.events.map(e => ({ ...e, missionId: m.id })))
    try {
      return releases(parsed, calendar, prep, undefined, items, selected)
    } catch (e) { return (e as Error).message }
  }
  const plan = schedule()
  function confirm() {
    if (typeof plan === 'string' || !selected.length) return
    try {
      const first = parsed === undefined ? 'undated' : 'UT ' + parsed
      const next = append(base, index, plan.rows.filter((_, i) => selected.includes(i)).map(r => ({
        title: r.title, durationS: 0, intervention: true, ...(r.utS !== undefined && { utS: r.utS }),
        provenance: { kind: 'source', text: 'Duna · lower 2:3 · first release ' + first + ' · +' + r.offset + ' s' },
      })))
      publish(next, { ...progress, releases: next.missions[index]!.events.slice(-selected.length).map(e => e.id) })
    } catch (e) { fail((e as Error).message) }
  }
  return <>
    <div className="scroll stack">
      <Path {...{ base, index }} />
      <div className="box">
        <h3>Duna · 3 satellites · lower 2:3 carrier</h3>
        <small>Network &amp; Deployment · mission copy</small>
        {typeof plan !== 'string' && <p>{plan.altitudeKm.toFixed(3)} km target · {plan.interval.toFixed(3)} s between releases</p>}
      </div>
      <div>
        <label className="line"><input type="checkbox" checked={dated} onChange={e => toggle(e.target.checked)} />
          Use a manual time for release 1</label>
        {dated ? <div className="tl"><DateFields value={fields} calendar={calendar} submitted change={edit} /></div>
          : <small>No dates will be added. Offsets start at the first separation.</small>}
      </div>
      {typeof plan === 'string' ? typeof parsed === 'string' ? null : <p className="warn" role="alert">{plan}</p> : <>
        <div>{plan.rows.map((row, i) => <label key={row.title} className="row line">
          <input type="checkbox" checked={selected.includes(i)}
            onChange={e => select(e.target.checked ? [...selected, i] : selected.filter(k => k !== i))} />
          <span>
            <span className="pair">{row.title}<small>+{Number(row.offset.toFixed(3))} s</small></span>
            <small>{row.date}</small>
            {row.conflict && <small className="warn">{row.conflict} · review Agenda</small>}
          </span>
        </label>)}</div>
        <small role="status">{!selected.length ? 'Choose at least one release.' : !dated ? 'Selected milestones stay unscheduled.'
          : plan.rows.some(row => row.conflict) ? 'Adding milestones keeps existing times fixed.' : 'No overlap with selected milestones.'}
          {' '}{prep / 60} min preparation this session. Offsets shown to 1 ms.</small>
      </>}
      {error && <p className="warn" role="alert">{error}</p>}
    </div>
    <footer><button onClick={back}>Cancel</button>
      <button className="primary" disabled={typeof plan === 'string' || !selected.length}
        onClick={confirm}>Add {selected.length} {selected.length === 1 ? 'release' : 'releases'}</button>
    </footer>
  </>
}
