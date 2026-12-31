import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog, IconButton } from '@mui/material'
import CloseRounded from '@mui/icons-material/CloseRounded'
import App from '../../../../src/App'
import { encodeBackup } from '../../../../src/campaign/backup'
import { validatePlanningSnapshot, type PortablePlanningPlan } from '../../../../src/planning/snapshots'
import { changeCampaign } from '../../../../src/campaign/model'
import { readClock, rememberClock } from '../../../../src/timeline/campaignClock'
import { dateTime } from '../../../../src/timeline/clock'
import { prepareCopy, review, type Campaign } from '../plans'
import { Path, type Progress } from '../Review'
import { asRecord, labels, store } from '../scenario'
import { Copy } from './Copy'
import { Regenerate, Releases } from './Events'
import { Inspection } from './Inspection'
import { Current, events, describe, usage, breakDraft, changeNamed, checkSource, eve, type Host, type Pair } from './model'

const titles = {
  detail:'Attached plans', copy:'Add to Timeline', saved:'Plan saved', remove:'Remove plan?',
  edit:'Edit first Mun visit', regen:'Review route changes', releases:'Review releases',
  inspect:'Signals at event time', blocked:'Return safely',
}
type Screen = keyof typeof titles
type Receipt = Progress & { deployment?: boolean }
type Action = { host:Host | 'inspect', mission?:string, event?:string }
const proposedDeployment = (await prepareCopy('working',['relay'])).inputs
const page = crypto.randomUUID()
const expired = 'The previous session ended. Reopen the event in Timeline.'

// Read from the portable contents even when the named source has disappeared.
function Contents({ plan }: { plan: PortablePlanningPlan }) {
  const [lines, render] = useState<string[]>()
  useEffect(()=>{
    let open = true
    validatePlanningSnapshot(plan).then(async checked=>{
      if (checked.status !== 'valid') throw Error('Review the copy before use.')
      const { summary } = await describe(checked.value)
      if (open) render(plan.sections.map(s=>summary[s]))
    }).catch(()=>{ if(open) render(['Unable to read this copy. Keep the backup.']) })
    return ()=>{open=false}
  },[plan])
  return <>{lines?.map(line=><small key={line}>{line}</small>)}</>
}

function backup(base: Campaign) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([encodeBackup(base)],{type:'application/json'}))
  a.download = 'campaign-backup.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

// The portal mounts after the parent's layout effect. Bind at the real
// dialog root, using the same unzoomed keyboard rule as useVisualViewport.
function fitDialog(root: HTMLDivElement | null) {
  const view = window.visualViewport
  if (!root || !view) return
  let frame = 0
  const resize = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(()=>{
      const shorter = view.scale === 1 && view.height < innerHeight - 1
      root.style.height = shorter ? view.height + 'px' : ''
      root.style.top = shorter ? view.offsetTop + 'px' : ''
      const field = document.activeElement
      if (field instanceof HTMLElement && root.contains(field) && field.matches('input,select,textarea')) {
        field.scrollIntoView({block:'nearest'})
      }
    })
  }
  resize()
  view.addEventListener('resize',resize)
  view.addEventListener('scroll',resize)
  return ()=>{
    cancelAnimationFrame(frame)
    view.removeEventListener('resize',resize)
    view.removeEventListener('scroll',resize)
  }
}

export default function Hybrid({initial}: {initial:Campaign[]}) {
  const [catalog, list] = useState(initial)
  const latest = useRef(initial)
  const [active, activate] = useState(initial[0]?.id)
  const current = catalog.find(c=>c.id === active)
  const [selected, select] = useState<Pair>()
  const [eventId, pick] = useState('')
  const [origin, start] = useState<Host>('timeline')
  const [screen, set] = useState<Screen | undefined>(history.state?.study ? 'blocked' : undefined)
  const [issue, explain] = useState(history.state?.study ? expired : '')
  const [records, track] = useState<Record<string,Receipt>>({})
  const [library, snapshot] = useState(initial)
  const [blocked, block] = useState(false)
  const [stale, invalidate] = useState(false)
  const opener = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const failure = useRef('')
  const publishing = useRef(false)
  const publications = useRef(0)
  const historyEntry = useRef('')
  const remembered = useRef('')
  const last = useRef({x:-10,y:-10})
  const base = selected?.base
  const mission = base?.missions[selected!.index]
  const plan = mission?.snapshot?.plan
  const progress = records[mission?.id ?? ''] ?? {}
  const event = mission?.events.find(e=>e.id === eventId)
  const planner = origin !== 'timeline'
  const detail = () => go('detail')

  function go(next?: Screen) {
    set(next)
    block(false)
    explain('')
    publishing.current = false
  }
  function launch(action: Action) {
    if (document.querySelector('.editor')) {
      document.querySelector<HTMLElement>('.editor input')?.focus()
      return
    }
    const index = current?.missions.findIndex(m=>action.event ? m.events.some(e=>e.id === action.event)
      : m.id === (action.mission ?? remembered.current)) ?? -1
    select(current && current.missions.length ? {base:current,index:Math.max(index,0)} : undefined)
    start(action.host === 'inspect' ? 'timeline' : action.host)
    pick(action.event ?? '')
    snapshot(latest.current)
    opener.current = document.activeElement as HTMLElement
    invalidate(false)
    historyEntry.current = crypto.randomUUID()
    history.pushState({study:page,key:historyEntry.current,inspection:action.host === 'inspect'},'')
    go(action.host === 'inspect' ? 'inspect' : action.host === 'timeline' ? 'detail' : 'copy')
  }
  function close() {
    if (history.state?.study === page) history.back()
    else { history.replaceState(null,''); go() }
  }
  function view() {
    if (!selected) return
    activate(selected.base.id)
    history.replaceState(null,'','/timeline' + location.search)
    window.dispatchEvent(new Event('ksp:navigate'))
    history.pushState({study:page,key:historyEntry.current},'')
    opener.current = null
    start('timeline')
    detail()
  }

  useEffect(()=>{
    const entry = (e:Event) => launch((e as CustomEvent<Action>).detail)
    const blocked = () => {
      go('blocked')
      explain('This workspace uses temporary plans. Open Attached plans in Timeline to manage copies.')
    }
    const pop = () => {
      const state = history.state
      if (state?.study) {
        if (state.study === page && state.key === historyEntry.current && state.inspection && event && base &&
          latest.current.some(c=>c.revision === base.revision) && !stale) go('inspect')
        else { go('blocked'); explain('This review has expired. Reopen it from the workspace.') }
      } else {
        go()
        requestAnimationFrame(()=>{
          const back = opener.current
          if (back?.isConnected) back.focus({preventScroll:true})
          else document.querySelector<HTMLElement>('button.local-add')?.focus({preventScroll:true})
        })
      }
    }
    const outbound = (e:MouseEvent) => {
      if ((e.target as Element).closest('a[href^="http"]')) e.preventDefault()
    }
    window.addEventListener('local-copy',entry)
    window.addEventListener('library-locked',blocked)
    window.addEventListener('popstate',pop)
    window.addEventListener('click',outbound,true)
    return ()=>{
      window.removeEventListener('local-copy',entry)
      window.removeEventListener('library-locked',blocked)
      window.removeEventListener('popstate',pop)
      window.removeEventListener('click',outbound,true)
    }
  })
  useLayoutEffect(()=>{
    if (screen) {
      title.current?.focus({preventScroll:true})
      document.querySelector('.study .scroll')?.scrollTo(0,0)
    }
  },[screen])

  // Browser probes drive interruptions outside the player surface.
  useEffect(()=>{
    Object.assign(window,{study:{
      read:()=>structuredClone({catalog:latest.current,publications:publications.current,eve,working:store.getState(),records}),
      failNext:(kind:string)=>{failure.current=kind},
      changeNamed,breakDraft,
      interrupt:(kind:string)=>{
        if (kind === 'event') { invalidate(true); return }
        const c = latest.current[0]!
        const m = c.missions[0]!
        const changed = changeCampaign(c,kind === 'deleted'
          ? {type:'delete-mission',missionId:m.id,missionRevision:m.revision}
          : {type:'rename',name:'Red Horizon revised'})
        latest.current = [changed,...latest.current.slice(1)]
        list(latest.current)
        invalidate(true)
      },
    }})
  },[records])

  // Compare the reviewed parent, including when a new mission was staged.
  function publish(next:Campaign, receipt:Receipt, pair=selected, validate?:()=>void) {
    if (!pair || publishing.current) return
    const reviewed = library.find(c=>c.id === next.id)
    const actual = latest.current.find(c=>c.id === next.id)
    if (actual !== reviewed || stale) {
      block(true)
      explain('This destination changed or was removed. Cancel and reopen it to check the latest mission. Nothing was saved.')
      return
    }
    if (failure.current) {
      explain((failure.current === 'quota' ? 'Browser space is full. Free space safely and try again.'
        : 'Storage is unavailable. Restore access and try again.') + ' Nothing was saved.')
      failure.current=''
      return
    }
    validate?.()
    encodeBackup(next)
    publishing.current = true
    if (actual) rememberClock(asRecord(next),readClock(asRecord(actual)))
    const updated = actual ? latest.current.map(c=>c===actual ? next : c) : [...latest.current,next]
    if (next !== actual) publications.current++
    latest.current = updated
    list(updated)
    snapshot(updated)
    const owner = next.missions[pair.index]!
    remembered.current = owner.id
    track({...records,[owner.id]:receipt})
    select({...pair,base:next})
    if (!planner) activate(next.id)
    go(planner ? 'saved' : 'detail')
  }
  const pending = useRef(false)
  async function remove() {
    if (!selected || pending.current) return
    pending.current = true
    const key = historyEntry.current
    try {
      const p = await review(selected.base,selected.index,'remove')
      if (history.state?.key === key && document.querySelector('[data-remove]')) {
        publish(p.commit(selected.base),{...progress,source:undefined,deployment:false})
      }
    } catch (e) { explain((e as Error).message) } finally {pending.current=false}
  }

  return <Current.Provider value={current}>
    <App planningStore={store}/>
    {screen && <Dialog ref={fitDialog} open transitionDuration={0} aria-labelledby="study-title" onClose={close}
      onClickCapture={e=>{
        if (!(e.target as Element).closest('button')) return
        if (e.detail>1 && Math.hypot(last.current.x-e.clientX,last.current.y-e.clientY)<8) {
          e.preventDefault(); e.stopPropagation()
        }
        last.current={x:e.clientX,y:e.clientY}
      }}
      sx={{'& .MuiDialog-container':{alignItems:{xs:'end',sm:'center'}}}}
      slotProps={{paper:{className:'study hybrid',sx:{m:0,width:'100%',maxWidth:620,maxHeight:'calc(100% - 12px)',
        borderRadius:{xs:'18px 18px 0 0',sm:'18px'},bgcolor:'#0c1420',border:'1px solid #35485f'}}}}>
      <div className="bar"><h2 tabIndex={-1} ref={title} id="study-title">{screen==='copy' && !planner && plan ? 'Replace plan' : titles[screen]}</h2>
        <IconButton aria-label="Close" onClick={close} sx={{width:44,height:44}}><CloseRounded /></IconButton></div>
      {issue && <div role="alert" className="error warn">{issue}</div>}
      {screen === 'blocked' && <footer><button onClick={close}>Return</button></footer>}
      {screen === 'copy' && <Copy host={origin} catalog={library} blocked={blocked} fixed={planner ? undefined : selected}
        cancel={planner ? close : detail} canGenerate={id=>!records[id]?.checklist}
        commit={(pair,src,candidate)=>{
          try {
            checkSource(src)
            const m = pair.base.missions[pair.index]!
            const previous = records[m.id] ?? {}
            const inputs = candidate.next.missions[pair.index]!.snapshot!.plan.inputs
            publish(candidate.next,{
              ...previous,source:src.name,
              deployment:!!inputs.relay && JSON.stringify(inputs.relay)===JSON.stringify(proposedDeployment.relay) &&
                JSON.stringify(inputs.radio)===JSON.stringify(proposedDeployment.radio),
              ...(candidate.ids && {checklist:true,ids:src.exact ? candidate.ids : undefined}),
            },pair,()=>candidate.prepared.commit(pair.base))
          } catch(e) { block(true); explain((e as Error).message + ' Nothing was saved.') }
        }}/>}
      {base && selected && mission && <>
        {screen === 'saved' && <>
          <div className="scroll stack"><Path {...selected}/><div className="box">
            {plan?.sections.map(s=>labels[s]).join(' · ')}<small>{usage(base)} · {events(mission.events.length)} in this mission</small></div>
            <p>Your working plan is unchanged.</p></div>
          <footer><button onClick={close}>Stay here</button><button className="primary" onClick={view}>View in Timeline</button></footer>
        </>}
        {screen === 'detail' && <>
          <div className="scroll stack">
            <label>Campaign and mission<select aria-label="Campaign and mission" value={mission.id} onChange={e=>{
              const owner = library.find(c=>c.missions.some(m=>m.id===e.target.value))!
              select({base:owner,index:owner.missions.findIndex(m=>m.id===e.target.value)})
              activate(owner.id); remembered.current=e.target.value
            }}>{library.flatMap(c=>c.missions.map(m=><option key={m.id} value={m.id}>{c.name} › {m.title}</option>))}</select></label>
            <div className="path">
              {(mission.title.length+base.name.length>32) && (base.name+' › '+mission.title)}
              <small>{base.system.requirements.identity.kind==='custom'?'Duna Atlas':'Stock'} · Kerbin calendar</small>
            </div>
            <div className="box stack">
              {plan ? <>
                <div><h3>{progress.source ?? 'Saved plan'}</h3>{plan.sections.map(s=>labels[s]).join(' · ')}
                  <Contents key={mission.snapshot!.revision} plan={plan}/>
                  <small>Separate copy · {usage(base)}</small></div>
                <div className="pair"><button onClick={()=>go('copy')}>Replace plan</button>
                  <button className="quiet" onClick={()=>go('remove')}>Remove plan</button></div>
              </> : <div><h3>No plan attached</h3><small>{usage(base)} · One plan per mission</small></div>}
            </div>
            <div><h3>{events(mission.events.length)}</h3><small>{mission.events.filter(e=>e.utS===undefined).length} unscheduled</small></div>
            {progress.ids && !progress.revised && <button onClick={()=>go(progress.edited?'regen':'edit')}>
              {progress.edited?'Review route changes':'Edit first Mun visit'}</button>}
            {progress.revised && <p className="ok">Checklist up to date. No new events to add.</p>}
            {plan?.inputs.relay && !progress.releases && (progress.deployment
              ? <button onClick={()=>go('releases')}>Review releases</button>
              : <small>Review the changed deployment in Network before scheduling. Only the original Duna configuration supports this example.</small>)}
            {mission.events.slice(0,15).map(e=><div className="row" key={e.id}>{e.title}
              <small>{e.utS===undefined?'Unscheduled':dateTime(e.utS,base.system.calendar)} · {e.status} {e.notes}</small></div>)}
            {mission.events.length>15 && <small>See all events in Agenda and Checklist.</small>}
          </div>
          <footer><button onClick={close}>Done</button>{!plan && <button className="primary" onClick={()=>go('copy')}>Add plan</button>}</footer>
        </>}
        {screen === 'remove' && <>
          <div className="scroll stack"><Path {...selected}/><p>Remove {plan?.sections.map(s=>labels[s]).join(', ')} from this mission?</p>
            <p>Keeps {events(mission.events.length)}, including notes and dates. Working and saved plans stay unchanged.</p>
            <button onClick={()=>backup(base)}>Download campaign backup</button></div>
          <footer><button onClick={detail}>Cancel</button><button data-remove className="primary" onClick={remove}>Remove plan</button></footer>
        </>}
        {(screen==='edit' || screen==='regen') && <Regenerate {...selected} progress={progress} publish={publish} back={detail}/>}
        {screen==='releases' && <Releases {...selected} progress={progress} publish={publish} back={detail} prep={readClock(asRecord(base)).prep}/>}
        {screen==='inspect' && event && <>
          <div className="scroll stack"><Path {...selected}/>
            {eve.proposal || eve.playing ? <p className="warn">{eve.playing && 'Pause playback in Signals. '}{eve.proposal && 'Resolve the pending relay in Signals. '}Your draft is unchanged.</p>
              : <Inspection ut={event.utS??null} plan={plan} system={base.system} source={'Mission copy · ' + (progress.source ?? 'Saved settings')} event={event.title} stale={stale}/>}
            <small>Eve return · Unfinished edits remain in Signals. This inspection is temporary.</small></div>
          <footer><button className="primary" onClick={close}>Return to Timeline</button></footer>
        </>}
      </>}
    </Dialog>}
  </Current.Provider>
}
