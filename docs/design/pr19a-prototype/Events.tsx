import { useState } from 'react'
import { DateFields } from '../../../src/timeline/Common'
import { dateFields, parseDate } from '../../../src/timeline/drafts'
import { append } from './plans'
import { anchorUT, applyChecklist, editedChecklist, regeneratedChecklist, regeneration, releases } from './route'
import { Path, type Target } from './Review'

type Props = Target & { back: () => void }
export function Regenerate({ base, index, progress, publish, back }: Props) {
  const [agree, accept] = useState(false)
  const [stale, change] = useState(false)
  const edit = !progress.edited
  const mission = base.missions[index]!
  function confirm() {
    const next = applyChecklist(base, mission.id, { revision: base.revision, ids: progress.ids! },
      edit ? editedChecklist : regeneratedChecklist)
    publish(next.campaign, { ...progress, ids: next.ids, edited: true, revised: !edit })
  }
  return <>
    <div className="scroll stack"><Path {...{ base, index }} />
      {edit ? <>
        <h3>Mun 1 · Orbit insertion</h3>
        <p>Apply a flight note to this item only. The second Mun visit stays unscheduled.</p>
        <div className="box">Y1 D5 00:00 · 60 s · active · high priority<small>Manual time · “Check the fuel margin.”</small></div>
      </> : <>
        <div className="box">
          <h3>Revised route · demonstration</h3>
          <p>Skip the second Mun visit and aerobrake at Duna. Keep the saved copy unchanged.</p>
          <small>10 → 9 route items · 3 kept separately · no deletions</small>
        </div>
        <ul className="list">{[...regeneration].sort((a,b) => rank(a) - rank(b)).map(row =>
          <li key={row.id}><b className={row.manual || ['Removed','Ambiguous','Changed'].includes(row.change) ? 'attention' : ''}>
            {row.manual ? 'Edited' : row.change}</b>
            <div style={{ flex: 1 }}>{row.title}<small>{row.detail}</small></div></li>)}</ul>
        <label className="line"><input type="checkbox" checked={agree} onChange={e => accept(e.target.checked)} />
          Keep off-route and uncertain events separately</label>
        <button onClick={() => change(true)}>Simulate another edit</button>
      </>}
    </div>
    {stale && <div role="alert" className="error warn">Another edit made this review stale. Nothing changed here.</div>}
    <footer><button onClick={back}>Cancel</button>{stale
      ? <button onClick={() => { change(false); accept(false) }}>Retry review</button>
      : <button className="primary" disabled={!edit && !agree} onClick={confirm}>{edit ? 'Apply note' : 'Update checklist'}</button>}</footer>
  </>
}

function rank(row: typeof regeneration[number]) {
  return row.manual ? -1 : ['Removed','Ambiguous','Changed','Added','Moved','Unchanged'].indexOf(row.change)
}

export function Releases({ base, index, progress, publish, back, prep }: Props & { prep: number }) {
  const [useDate, enable] = useState(true)
  const [fields, edit] = useState(dateFields(anchorUT, 'kerbin'))
  const [selected, select] = useState([0,1,2])
  const parsed = useDate ? parseDate(fields, anchorUT, 'kerbin') : undefined
  const items = base.missions.flatMap(m => m.events.map(e => ({ ...e, missionId: m.id })))
  function schedule() {
    if (typeof parsed === 'string') return parsed
    try {
      return releases(parsed, 'kerbin', prep, undefined, items, selected)
    } catch (e) { return (e as Error).message }
  }
  const plan = schedule()
  function confirm() {
    if (typeof plan === 'string') return
    const next = append(base, index, plan.rows.filter((_, i) => selected.includes(i)).map(r => ({
      title: r.title, durationS: 0, intervention: true, ...(r.utS !== undefined && { utS: r.utS }),
      provenance: { kind: 'source', text: 'Duna · lower 2:3 · first release ' + (parsed === undefined ? 'undated' : 'UT ' + parsed) + ' · +' + r.offset + ' s' },
    })))
    publish(next, { ...progress, releases: next.missions[index]!.events.slice(-selected.length).map(e => e.id) })
  }
  return <>
    <div className="scroll stack"><Path {...{ base, index }} />
      <div className="box">
        <h3>Duna · 3 satellites · lower 2:3</h3>
        {typeof plan !== 'string' && <small>{plan.altitudeKm.toFixed(3)} km target · one carrier orbit every {plan.interval.toFixed(3)} s</small>}
      </div>
      <label className="line"><input type="checkbox" checked={useDate} onChange={e => enable(e.target.checked)} />
        Use a manual time for release 1</label>
      {useDate && <div className="tl"><DateFields value={fields} calendar="kerbin" submitted change={edit} /></div>}
      {typeof plan === 'string' ? (typeof parsed === 'string' ? null : <p role="alert" className="warn">{plan}</p>) : <>
        <div>{plan.rows.map((r, i) => <label key={i} className="row line">
          <input type="checkbox" checked={selected.includes(i)}
            onChange={e => select(e.target.checked ? [...selected, i] : selected.filter(k => k !== i))} />
          <span>{r.title} <small>{r.date}</small>
            {r.conflict && <small className="warn">{r.conflict} · review Agenda</small>}</span>
          <small>+{Number(r.offset.toFixed(3))} s</small>
        </label>)}</div>
        <small>Milestones · {prep / 60} min preparation this session. Offsets shown to 1 ms. No times will move.</small>
      </>}
    </div>
    <footer><button onClick={back}>Cancel</button>
      <button className="primary" disabled={typeof plan === 'string' || !selected.length} onClick={confirm}>Add {selected.length} {selected.length === 1 ? 'release' : 'releases'}</button></footer>
  </>
}
