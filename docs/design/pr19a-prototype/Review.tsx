import { Fragment, useEffect, useState } from 'react'
import { changeCampaign } from '../../../src/campaign/model'
import CelestialBodyImage from '../../../src/components/CelestialBodyImage'
import { stockPack } from '../../../src/data/stock'
import { custom, fixture, prepareCopy, review, type Campaign, type PlanSection } from './plans'
import { applyChecklist, checklist } from './route'
import { derive } from './route/checklist'
import { labels, store } from './scenario'

export type Progress = {
  source?: string
  ids?: Record<string, string>
  checklist?: boolean
  edited?: boolean
  revised?: boolean
  releases?: string[]
}
export type Publish = (next: Campaign, progress: Progress) => void
export type Target = { base: Campaign, index: number, progress: Progress, publish: Publish }
export function Path({ base, index }: Pick<Target, 'base' | 'index'>) {
  return <div className="path">{base.name} › {base.missions[index]!.title}
    <small>{base.system.requirements.identity.kind === 'custom' ? 'Duna Atlas · custom system' : 'Stock · built-in system'} · Kerbin calendar</small></div>
}

function Itinerary() {
  return <div className="route">{['Kerbin', 'Mun 1', 'Minmus', 'Mun 2', 'Duna'].map((name, i) =>
    <Fragment key={name}>{i > 0 && <i />}<span>
      <CelestialBodyImage packId="stock" body={stockPack.bodies.find(b => b.id === 'stock:' + name.split(' ')[0]!.toLowerCase())!} />
      {name}</span></Fragment>)}</div>
}

type Source = 'working' | 'named' | 'atlas' | 'missing'
const sources = { working: 'Working plan', named: 'Duna survey · saved plan', atlas: 'Atlas survey · custom plan', missing: 'Unavailable plan' }
const all: PlanSection[] = ['mission', 'relay', 'signals']
type Request = { from: Source, sections: PlanSection[], tasks: boolean }
async function prepare(base: Campaign, index: number, request: Request, include: boolean) {
  const { from, sections, tasks } = request
  const working = store.getState()
  const state = from === 'working' ? working : fixture(from === 'atlas')
  const stock = fixture()
  const pack = from === 'atlas' ? custom : stockPack
  if (from === 'missing') throw Error('This saved plan is unavailable. Choose another source.')
  if (!sections.length) throw Error('Select at least one section.')
  if (state.mission.packId !== base.system.requirements.identity.packId) throw Error('Systems differ. Choose a matching campaign or source. The planner will stay on Stock.')
  const matches = JSON.stringify(state.mission) === JSON.stringify(stock.mission)
  const route = sections.includes('mission') ? derive(state.mission, undefined, pack) : undefined
  const plan = await prepareCopy(from === 'working' ? from : 'named', sections, state)
  if (plan.inputs.relay) {
    const expected = await prepareCopy('working', ['relay'])
    if (JSON.stringify(plan.inputs.relay) !== JSON.stringify(expected.inputs.relay)
      || JSON.stringify(plan.inputs.radio) !== JSON.stringify(expected.inputs.radio)) {
      throw Error('Deployment settings changed. Use Duna survey or omit Network for this example.')
    }
  }
  const action = base.missions[index]!.snapshot ? 'replace' : 'attach'
  const proposal = await review(base, index, action, plan)
  const rows = route && (matches ? checklist : route.steps)
  const add = include && tasks && rows?.length
    ? applyChecklist(proposal.campaign, base.missions[index]!.id, undefined, rows) : undefined
  return { request, proposal, matches, rows, route, add, working }
}

type Prepared = Awaited<ReturnType<typeof prepare>>
export function Review({ base, index, progress, publish, back, created }: Target & { back: () => void, created: string }) {
  const mission = base.missions[index]!
  const replace = !!mission.snapshot
  const include = !progress.checklist && !replace
  const [request, set] = useState<Request>({ from: base.system.requirements.identity.kind === 'custom' ? 'atlas' : 'working',
    sections: base.system.requirements.identity.kind === 'custom' ? ['mission'] : all, tasks: true })
  const { from, sections, tasks } = request
  const [response, receive] = useState<Prepared | { request: Request, error: string }>()
  const [failure, inject] = useState('')
  const result = response?.request === request ? response : undefined
  const ready = result && 'proposal' in result ? result : undefined
  useEffect(() => {
    let closed = false
    prepare(base, index, request, include).then(value => {
      if (!closed) receive(value)
    }).catch(e => { if (!closed) receive({ request, error: e.message }) })
    return () => { closed = true }
  }, [base, index, request, include])
  const [issue, report] = useState('')
  function confirm() {
    if (!ready) return
    try {
      if (failure === 'draft' || (from === 'working' && ready.working !== store.getState())) throw Error('Your working draft changed. Review the source again.')
      const latest = failure === 'conflict' ? changeCampaign(base, { type: 'rename', name: 'Another tab' }) : base
      const next = ready.proposal.commit(latest, failure === 'quota' || failure === 'unavailable' ? failure : undefined)
      publish(ready.add?.campaign ?? next, { ...progress, source: sources[from], checklist: !!ready.add || progress.checklist,
        ids: ready.matches && ready.add ? ready.add.ids : progress.ids })
    } catch (e) {
      report((e as Error).message + ' Nothing was saved.')
      inject('')
    }
  }
  return <>
    <div className="scroll stack">
      <Path {...{ base, index }} />
      {created && <p className="warn">{created} on confirmation.</p>}
      <label>Copy from<select value={from} onChange={e => set({ from: e.target.value as Source,
        sections: e.target.value === 'atlas' ? ['mission'] : all, tasks })}>
        {Object.entries(sources).map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
      <div>
        {all.map(id => <label className="line" key={id}>
          <input type="checkbox" checked={sections.includes(id)} disabled={from === 'atlas' && id !== 'mission'}
            onChange={e => set({ ...request, sections: e.target.checked ? [...sections, id] : sections.filter(k => k !== id) })} />
          <span>{labels[id]}</span>
          {sections.includes(id) && <small>{id === 'mission' ? (ready?.route && ready.route.budget.totalDeltaV.toLocaleString('en-US') + ' m/s')
            : id === 'relay' ? '3 relays' : 'Duna → Kerbin'}</small>}
        </label>)}
      </div>
      {!result ? <p role="status">Checking copy…</p> : 'error' in result ? <p className="warn" role="alert">{result.error}</p> : <>
        {include && result.rows && <div className="box">
          <label className="line"><input type="checkbox" checked={tasks && !!result.rows.length} disabled={!result.rows.length}
            onChange={e => set({ ...request, tasks: e.target.checked })} />
            <span>Add {result.rows.length} checklist items<small>Unscheduled · durations unknown</small></span></label>
          {result.matches && <Itinerary />}
          <details><summary>Review ordered maneuvers</summary>
            <ol className="list">{result.rows.map((row, i) => <li key={row.id}><span className="step">{i + 1}</span>
              <span>{row.title}<small>{row.source}</small></span><span className="cost">{row.cost} m/s</span></li>)}</ol>
            <small>Reserve and connection allowances stay in the budget. No dates come from delta-v.</small>
          </details>
        </div>}
        {(replace || progress.ids) && <p className="warn">{replace && 'Replace ' + progress.source + ' (' + mission.snapshot!.plan.sections.map(s => labels[s]).join(', ') + '). '}
          All {mission.events.length} events, times and notes stay unchanged.</p>}
        <p>Later edits to either copy won’t affect the other.<small>{from === 'atlas' ? 'Custom pack included' : 'Built-in data'} · {8 - result.proposal.campaign.missions.filter(m => m.snapshot).length} of 8 copy spaces left after saving</small></p>
      </>}
      <details><summary>Try a failed save</summary>
        <label style={{display:"block"}}>Study condition<select value={failure} onChange={e => inject(e.target.value)}>
          <option value="">Normal</option><option value="draft">Stale draft</option><option value="conflict">Campaign changed</option>
          <option value="quota">Storage full</option><option value="unavailable">Storage unavailable</option></select></label>
      </details>
    </div>
    {issue && <div role="alert" className="error warn">{issue}</div>}
    <footer><button onClick={back}>Back</button>
      {issue ? <button className="primary" onClick={() => { report(''); set({ ...request }) }}>Review again</button>
        : <button className="primary" disabled={!ready} onClick={confirm}>{replace ? 'Replace copy' : ready?.add ? 'Save copy & checklist' : 'Save copy'}</button>}</footer>
  </>
}
