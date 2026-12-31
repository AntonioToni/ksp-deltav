import { useEffect, useMemo, useRef, useState } from 'react'
import { planSections } from '../../../../src/planning/snapshots'
import { byteLength, destination, type Campaign, type PlanSection } from '../plans'
import { labels } from '../scenario'
import { asNew, defaults, events, usage, findSource, loadSource, proposal, size, sources,
  type Host, type Loaded, type Pair, type Source } from './model'

type Candidate = Awaited<ReturnType<typeof proposal>>
type Props = {
  host: Host
  catalog: Campaign[]
  fixed?: Pair
  blocked: boolean
  canGenerate: (mission: string) => boolean
  cancel: () => void
  commit: (pair: Pair, src: Loaded, staged: Candidate) => void
}
const kib = (bytes: number) => (bytes/1024).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}) + ' KiB'
function reason(e: Error) {
  return /byte limit/i.test(e.message) ? 'Campaign exceeds 2 MiB. Choose fewer sections, another compatible campaign or a smaller replacement. Back up before removing a plan.'
    : /system|pack|fingerprint/i.test(e.message) ? 'The systems don’t match. Restore the original pack or choose a compatible campaign or plan.'
      : e.message
}

export function Copy({host,catalog,fixed,cancel,commit,blocked,canGenerate}: Props) {
  const [chosen, choose] = useState(fixed)
  const [changing, unlock] = useState(!fixed)
  const [request, reset] = useState(() => ({ key:'working' as Source, token:findSource('working') }))
  const [src, load] = useState<Loaded>()
  const [problem, warn] = useState('')
  const [sections, include] = useState<PlanSection[]>([])
  const [tasks, generate] = useState(false)
  const [creation, create] = useState<Campaign | 'new'>()
  const [title, name] = useState('Duna expedition')
  const [career, rename] = useState('Duna programme')
  const [creating, wait] = useState(false)
  const active = useRef(true)
  const options = useMemo(() => catalog.flatMap(base => base.missions.map((_,index)=>({base,index}))),[catalog])
  const mission = chosen?.base.missions[chosen.index]
  const replace = mission?.snapshot
  const allowed = !!src?.rows.length && !replace && (!mission || canGenerate(mission.id))
  const withTasks = tasks && allowed && sections.includes('mission')
  const input = useMemo(() => ({ chosen, src, sections, withTasks }),[chosen, src, sections, withTasks])
  const [response, receive] = useState<{ input: typeof input, candidate?: Candidate, error?: string }>()
  const current = response?.input === input ? response : undefined
  const candidate = current?.candidate
  useEffect(() => {
    active.current = true
    return () => {active.current = false}
  },[])
  useEffect(() => {
    let open = true
    loadSource(request.key,request.token).then(s=>{
      if (open) { load(s); include(defaults(host,s.valid)) }
    }).catch(e=>{ if(open) warn(e.message) })
    return () => { open=false }
  },[request,host])
  useEffect(() => {
    let open = true
    if (chosen && src && sections.length) {
      proposal(chosen,src,sections,withTasks).then(c=>{
        if (open) receive({input,candidate:c})
      }).catch(e=>{ if (open) receive({input,error:reason(e)}) })
    }
    return () => { open=false }
  },[input,chosen,src,sections,withTasks])
  function target(next?: Pair) {
    choose(next)
    if (chosen || creation) generate(false)
    if ((chosen || creation) && src) include(defaults(host,src.valid))
  }
  async function stage() {
    if (!creation || creating) return
    wait(true)
    try {
      const c = creation === 'new' ? await destination(career.trim(),[],src?.atlas ? 'duna-atlas' : 'stock') : creation
      if (active.current) { target(asNew(c,title.trim())); create(undefined); unlock(false); warn('') }
    } catch (e) { warn((e as Error).message) } finally { wait(false) }
  }
  const proposed = chosen && !catalog.includes(chosen.base)
  const label = replace ? 'Replace plan' : withTasks ? 'Add plan & checklist' : 'Add plan'
  return <>
    <div className="scroll stack">
      <div>
        {changing ? <label>Campaign and mission
          <select aria-label="Campaign and mission" value={creation ? creation === 'new' ? 'new' : creation.id : mission?.id ?? ''}
            onChange={e=>{
              const value = e.target.value
              create(value === 'new' ? 'new' : catalog.find(c=>c.id === value))
              target(options.find(o=>o.base.missions[o.index]!.id === value))
            }}>
            <option value="">Choose a destination</option>
            {options.map(({base,index})=>{
              const m = base.missions[index]!
              return <option key={m.id} value={m.id}>{base.name} › {m.title}{m.snapshot ? ' · replace' : ''}</option>
            })}
            {catalog.map(c=><option key={c.id} value={c.id}>{c.name} › New mission…</option>)}
            <option value="new">New campaign and mission…</option>
          </select>
        </label> : null}
        {chosen && mission && <div className="pair">
          <div className="path">{(!changing || chosen.base.name.length + mission.title.length > 32) && (chosen.base.name + " › " + mission.title)}
            <small>{chosen.base.system.requirements.identity.kind === 'custom' ? 'Duna Atlas' : 'Stock'} · Kerbin calendar{proposed && ' · created only when you save'}</small></div>
          {!changing && <button className="quiet" onClick={()=>{target();unlock(true)}}>Change</button>}
        </div>}
        {replace && mission && <p className="warn">Replaces the whole copy ({replace.plan.sections.map(s=>labels[s]).join(', ')} · {kib(byteLength(JSON.stringify(replace.plan)))}). Keeps {events(mission.events.length)}, including dates and notes.</p>}
        {!catalog.length && !chosen && !creation && <small>No campaigns yet. Choose New campaign and mission to start.</small>}
        {creation && <div className="stack box">
          {creation === 'new' && <label>New campaign<input value={career} onChange={e=>rename(e.target.value)} /></label>}
          <label>New mission<input value={title} onChange={e=>name(e.target.value)} /></label>
          <button disabled={creating || !title.trim() || !career.trim()} onClick={stage}>Preview destination</button>
        </div>}
      </div>
      <label>Plan source
        <select aria-label="Plan source" value={request.key} onChange={e=>{
          const key = e.target.value as Source
          load(undefined); warn(''); include([]); generate(false)
          reset({key,token:findSource(key)})
        }}>
          {Object.entries(sources).map(([k,name])=><option key={k} value={k}>{name}</option>)}
        </select>
        {src && src.name.length > 30 && <small>{src.name}</small>}
        {src && <small>{src.atlas ? 'Duna Atlas · required custom pack included' : 'Stock · built in'} · Kerbin calendar</small>}
      </label>
      {src && <div>
        <h3>What to copy</h3>
        <small>This saves a separate copy. Later edits won’t sync.</small>
        {planSections.map(s=><label key={s} className="line choice">
          <input type="checkbox" aria-label={labels[s]} checked={sections.includes(s)} disabled={!src.valid.includes(s)}
            onChange={e=>{
              include(e.target.checked ? [...sections,s] : sections.filter(k=>k!==s))
              if (s === 'mission') generate(false)
            }} />
          <span>{labels[s]}<small>{src.summary[s]}</small></span>
        </label>)}
        {!sections.length && <small className="warn">Choose at least one available section.</small>}
      </div>}
      {src && sections.includes('mission') && allowed && <div className="box">
        <label className="line"><input type="checkbox" checked={tasks} onChange={e=>generate(e.target.checked)} />
          Add {src.rows.length} unscheduled maneuvers</label>
        <details><summary>Review route order</summary>
          <ol>{src.rows.map(row=><li key={row.id}>{row.title} · {row.cost} m/s</li>)}</ol>
          <small>No dates or durations. Allowances and reserve stay out of the checklist.</small>
        </details>
      </div>}
      {chosen && mission && <div className="stack">
        <div><p>{withTasks ? src!.rows.length + ' new checklist items · no dates' : replace ? '' : 'No events change.'}
          {sections.includes('relay') && ' Review releases separately.'}</p>
          <small>Now · {usage(chosen.base)} · {kib(size(chosen.base))} of 2 MiB</small>
          {candidate && <small className="ok">After saving · {usage(candidate.next)} · {kib(candidate.total)} of 2 MiB
            <br/>This copy · {kib(candidate.bytes)} of 512 KiB</small>}</div>
      </div>}
    </div>
    {(problem || current?.error) && <div className="error warn" role="alert">{problem || current?.error}</div>}
    <footer><button onClick={cancel}>Cancel</button>
      <button className="primary" disabled={!candidate || blocked} onClick={()=>{
        if (candidate && chosen && src) commit(chosen,src,candidate)
      }}>{label}</button></footer>
  </>
}
