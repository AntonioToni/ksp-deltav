import { createPortal } from 'react-dom'
// Review entry only. Imports resolve in a disposable archive's src/study.
import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { useMediaQuery } from '@mui/material'
import Folder from '@mui/icons-material/FolderOutlined'
import More from '@mui/icons-material/MoreHorizRounded'
import Aim from '@mui/icons-material/AdsClickRounded'
import Close from '@mui/icons-material/CloseRounded'
import WorkspaceNavigation from '../app/WorkspaceNavigation'
import PlanetarySystemMenu from '../app/PlanetarySystemMenu'
import { useVisualViewport } from '../app/useVisualViewport'
import type { BodyView } from '../app/bodyNavigation'
import type { MissionMapView } from '../components/DeltaVMap'
import BodyReader from '../components/bodies/BodyReader'
import { createBodyLibrary } from '../data/bodyLibrary'
import { planetPacks } from '../data/planetPacks'
import { compactWorkspace } from '../responsive'
import { createPlanningStore } from '../planning/store'
import { defaultMission, type PlanningState } from '../planning/state'
import Mission from '../workspaces/Mission'
import Network from '../workspaces/Network'
import Signals from '../workspaces/Signals'
import { resolveMission, seedMission } from './mission'
import { resolveSignals, seedSignals } from './signals'
import { markerRect } from './placement'
import { variants, readDesign, type Action, type Point, type Resolve, type Target, type Design } from './contract'
import Popup from './Popup'
import './review.css'

const params = new URLSearchParams(location.search)
const route = (['signals', 'network', 'bodies'] as const).find(id => id === params.get('host')) ?? 'mission'
const comparing = params.get('compare') === '1'
const nameTarget = params.get('label') === 'target'
const scenario = params.get('case') ?? 'default'
const pack = planetPacks[scenario === 'outer' ? 4 : scenario === 'earth' ? 2 : 0]!
const store = createPlanningStore({ mission: defaultMission(pack, true) })
const surface = { pack, store, scenario }
if (route === 'mission') seedMission(surface)
if (route === 'signals') seedSignals(surface)
const library = createBodyLibrary(pack)
const none = () => {}
const seed = pack.bodies.find(b => b.name === (scenario === 'outer' ? 'Noira' : 'Ike')) ?? pack.bodies[0]!
const finish: Action = { label: 'Done', icon: 'info', run: none }
const marker = '[data-signal-map-body],[data-signal-map-hop],[data-node-id],[data-body-label],[data-body-id],[data-relay-body-radius],[data-relay-link],[data-maneuver]'
const supported = marker + ',[data-testid="signal-orbit-map"],[data-testid="dated-signal-chart"] svg'
const native = 'input,textarea,select,a,[contenteditable=true],[role=textbox]'
function midpoint(el: Element) {
  const b = (el.querySelector('circle') ?? el).getBoundingClientRect()
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
}
function geometry(el: Element) {
  const b = el.getBoundingClientRect()
  return [b.x, b.y, b.width, b.height, el.closest('svg')?.getAttribute('data-camera')].join(':')
}
interface Session {
  element: Element
  origin: Element
  mark: DOMRect
  invoker: DOMRect
  point: Point
  geometry: string
  plan: PlanningState
  returnTo?: string
  steps: Target[]
}

export default function Study() {
  const shell = useVisualViewport()
  const [design, changeDesign] = useState(() => readDesign(params.get('design')))
  const [modified, lockComparison] = useState(false)
  const plus = design === 'bplus'
  const panel = design === 'b'
  // Comparison changes only the presentation. Keep edits in their original variant.
  useLayoutEffect(() => {
    if (!comparing) return
    return store.subscribe(why => { if (why !== 'visit') lockComparison(true) })
  }, [])
  const map = useRef<MissionMapView | null>(null)
  const actions = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState<BodyView>({ id: seed.id, treeTop: 0, hitsTop: 0, readerTop: 0,
    pane: 'reader', query: scenario === 'outer' ? 'noi' : '', expanded: library.ancestors(seed.id).map(a => a.id) })
  const [session, show] = useState<Session>()
  const [pick, arm] = useState(false)
  const prior = useRef(new WeakMap<Target, string>())
  const press = useRef<{ source: Element; rect: string; x: number; y: number }>(undefined)
  const [undo, remember] = useState<{ previous: PlanningState; applied: PlanningState; label: string }>()
  const [notice, say] = useState('')
  const [allowances, allow] = useState(false)
  const [atmosphere, assist] = useState(false)
  const compact = useMediaQuery(compactWorkspace)
  const current = session?.steps.at(-1)
  const [quick, setQuick] = useState<Element>()
  const selected = () => {
    if (route === 'bodies') return document.querySelector('.body-choice[aria-current=true]') ?? document.querySelector('[data-control=heading]')
    if (route === 'network') return document.querySelector('[data-relay-body-radius]')
    if (route === 'mission') return document.querySelector('[data-node-id="' + store.getState().mission.endId + '"]') ?? document.querySelector('[data-node-id]')
    return document.querySelector('[data-signal-map-body][aria-pressed=true]') ?? document.querySelector('[data-chain-node="relay:1"]') ?? document.querySelector('[data-chain-node]')
  }
  useLayoutEffect(() => {
    const update = () => setQuick(selected() ?? undefined)
    const observer = new MutationObserver(update)
    observer.observe(shell.current!, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed','aria-current'] })
    const frame = requestAnimationFrame(update)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [shell])

  function browse(id: string) {
    setView(v => ({ ...v, id, pane: 'reader', readerTop: 0, disclosures: [], focus: 'heading' }))
  }
  const reference: Resolve = el => {
    const link = el.closest('[data-relay-link]')
    if (link) {
      const id = 'Relay ' + (Number(link.getAttribute('data-from-index')) + 1) + ' ↔ ' + (Number(link.getAttribute('data-to-index')) + 1)
      const summary = link.getAttribute('aria-description')!
      return { id, title: id, kind: 'Neighbour link', summary, actions: [
        { label: 'Inspect link', icon: 'antenna', run: () => ({ id, title: id, kind: 'Link budget', summary, actions: [finish] }) },
      ] }
    }
    const network = el.closest('[data-relay-body-radius]')
    const id = network ? store.getState().relay?.bodyId : el.closest('[data-body-id]')?.getAttribute('data-body-id')
      ?? (el.matches('[data-control=heading]') ? view.id : undefined)
    const record = id && library.record(id)
    if (!record || !id) return
    const { body, type, physical } = record
    const radius = physical.facts.find(f => f.label === 'Reference radius')
    const parent = library.byId.get(body.parentId ?? '')
    const title = body.name
    const kind = parent ? type + ' · ' + parent.name : type
    const preview = (value: string): Target => ({ id, title: 'Copy preview', kind: 'Clipboard simulation', summary: value, actions: [finish] })
    const summary = physical.facts.slice(0, 3).map(f => f.label + ' ' + f.value).join(' · ')
    const actions: Action[] = []
    if (network) {
      actions.push({ label: 'View body information', icon: 'info', run: () => ({ id, title, kind, summary, actions: [finish] }) },
        { label: 'Inspect coverage', icon: 'antenna', run: () => ({ id, title, kind: 'Equatorial coverage',
          summary: network.closest('svg')?.querySelector('desc')?.textContent ?? '', actions: [finish] }) })
    } else {
      if (view.id !== id) actions.push({ label: 'View body', icon: 'info', run: () => browse(id) })
      if (parent) actions.push({ label: 'View parent · ' + parent.name, icon: 'move', run: () => browse(parent.id) })
      actions.push({ label: 'Copy name', icon: 'copy', run: () => preview(title) })
      if (radius && radius.value !== 'Unavailable') actions.push({ label: 'Copy reference radius', icon: 'copy',
        run: () => preview([title, radius.label, radius.value, pack.name, ...physical.sources.map(s => s.id)].join(' · ')) })
    }
    return { id, title, kind, summary, actions }
  }
  const resolve = route === 'mission' ? resolveMission : route === 'signals' ? resolveSignals : reference
  const dismiss = useCallback(() => {
    show(undefined)
    const origin = session?.origin
    const control = origin?.isConnected && origin.getClientRects().length && origin.matches('button,[tabindex]') ? origin : actions.current
    if (control instanceof HTMLElement || control instanceof SVGElement) control.focus({ preventScroll: true })
  }, [session])
  function open(el: Element, at?: Point, from?: Element) {
    if (el.closest(native) || !shell.current?.contains(el) || document.querySelector('.MuiModal-root')) return false
    const element = el.closest(supported) ?? el
    const point = at ?? midpoint(el)
    const item = resolve(element, point, surface)
    if (!item) return false
    say('')
    arm(false)
    const mark = markerRect(element, point)
    // Keep the domain hit and return focus separate from the presentation anchor.
    const invoker = at ? new DOMRect(at.x, at.y, 0, 0) : from?.getBoundingClientRect() ?? mark
    show({ element, mark, invoker, origin: from ?? element, point, geometry: geometry(element), plan: store.getState(), steps: [item] })
    return true
  }
  function context(e: MouseEvent, behind = false) {
    if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.button !== 2 || window.getSelection()?.toString()) {
      if (behind) dismiss()
      return
    }
    const el = behind ? document.elementsFromPoint(e.clientX, e.clientY).find(n => !n.closest('.act-layer')) : e.target as Element
    if (el && open(el, { x: e.clientX, y: e.clientY })) {
      e.preventDefault()
      e.stopPropagation()
    } else if (behind) dismiss()
  }
  function choose(action: Action) {
    if (!session) return
    const { element, plan } = session
    if (!element.isConnected || geometry(element) !== session.geometry || store.getState() !== plan) {
      dismiss()
      say('Target changed. Choose it again.')
      return
    }
    const step = action.run()
    if (step) {
      prior.current.set(session.steps.at(-1)!, action.label)
      show({ ...session, returnTo: undefined, steps: [...session.steps, step] })
    }
    else {
      const applied = store.getState()
      if (applied !== plan) remember({ applied, previous: plan, label: action.label })
      dismiss()
    }
  }
  useLayoutEffect(() => {
    if (!session) return
    const stale = () => {
      if (!session.element.isConnected || session.geometry !== geometry(session.element)) dismiss()
    }
    const scroll = (e: Event) => { if (!(e.target instanceof Element && e.target.closest('.actions-pop'))) dismiss() }
    const observer = new ResizeObserver(stale)
    observer.observe(session.element.closest('svg') ?? session.element)
    const end = store.subscribe(dismiss)
    const changes = new MutationObserver(() => { if (!session.element.isConnected) dismiss() })
    changes.observe(document.querySelector('.act-host')!, { childList: true, subtree: true })
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('popstate', dismiss)
    window.addEventListener('resize', dismiss)
    window.visualViewport?.addEventListener('resize', dismiss)
    document.addEventListener('visibilitychange', dismiss)
    return () => {
      changes.disconnect()
      end()
      observer.disconnect()
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('popstate', dismiss)
      window.removeEventListener('resize', dismiss)
      window.visualViewport?.removeEventListener('resize', dismiss)
      document.removeEventListener('visibilitychange', dismiss)
    }
  }, [session, dismiss])
  const nav = <WorkspaceNavigation route={route} suffix="" navigationRef={null} />
  const offline = () => say('Study only · Reload to reset the fixture.')
  const toolbar = quick?.closest('[data-map-viewport],[data-testid="signal-orbit-card"],.act-host')
  const quickLabel = route === 'bodies' && view.id ? library.byId.get(view.id)?.name : quick?.getAttribute('aria-label')?.replace(/^Inspect (relay [0-9]+ · )?/, '') ?? (route === 'network' ? 'Coverage' : quick?.textContent?.trim())
  const known = route === 'signals' ? quick?.matches('[aria-pressed=true]') : route === 'mission'
    ? quick?.getAttribute('data-node-id') === store.getState().mission.endId : !!quick
  const label = nameTarget ? current?.title ?? (known ? quickLabel : undefined) : undefined
  function switchTo(next: Design) {
    if (modified || pick || (session && session.steps.length > 1)
      || document.querySelector('.MuiModal-root, [aria-label="Orbital relay placement"]')) return
    changeDesign(next)
  }
  return <div ref={shell} className="act-shell" data-design={design} data-host={route}
    onInputCapture={comparing ? () => lockComparison(true) : undefined}
    onKeyDownCapture={e => {
      if (comparing && e.altKey && ['1','2','3'].includes(e.key)) {
        e.preventDefault()
        switchTo(e.key === '1' ? 'a' : e.key === '2' ? 'b' : 'bplus')
        return
      }
      if (e.key === 'Escape' && pick) { arm(false); return }
      const el = e.target as Element
      const choosing = pick && (e.key === 'Enter' || e.key === ' ') && el.closest(supported)
      if (session || !(choosing || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return
      if (open(el)) { e.stopPropagation(); e.preventDefault() }
    }}>
    {comparing && <div role="group" aria-label="Review designs" className="compare-tools">
      {(Object.keys(variants) as Design[]).map(id => <button key={id} disabled={modified || pick || (session && session.steps.length > 1)}
        onClick={() => switchTo(id)} aria-pressed={design === id}>{variants[id].label}</button>)}
      <button onClick={() => store.replace(structuredClone(store.getState()))}>Replace fixture</button>
      {modified && <span>Reload to compare</span>}
    </div>}
    <header className="act-mast" onClickCapture={e => {
      if ((e.target as Element).closest('a')) { e.preventDefault(); e.stopPropagation(); offline() }
    }}>
      <h1><img src="/favicon.svg" width="22" height="22" alt="" />KSP Mission Planner</h1>
      {!compact && nav}
      <div><PlanetarySystemMenu pack={pack} availablePacks={planetPacks} onSelect={offline} onManage={offline} />
        <button className="act-plans" onClick={offline}><Folder />Plans</button>
      </div>
    </header>
    <div className="act-host" onContextMenuCapture={e => context(e)}
      onPointerDownCapture={e => {
        if (!pick || !(e.target as Element).closest(supported)) return
        e.stopPropagation()
        const source = (e.target as Element).closest(supported)!
        press.current = e.isPrimary ? { source, rect: geometry(source), x: e.clientX, y: e.clientY } : undefined
      }}
      onPointerCancelCapture={() => { press.current = undefined }}
      onClickCapture={e => {
        const p = press.current
        if (!pick || !(e.target as Element).closest(supported)) return
        e.preventDefault()
        e.stopPropagation()
        press.current = undefined
        const target = (e.target as Element).closest(supported)!
        if (e.detail === 0) open(target)
        else if (p && p.source === (e.target as Element).closest(supported) && geometry(p.source) === p.rect
          && Math.hypot(p.x - e.clientX, p.y - e.clientY) < 6) open(p.source, { x: e.clientX, y: e.clientY })
      }}>
      {route === 'mission' ? <Mission store={store} pack={pack} mapViewRef={map} replacement={0} isCustomPack={false}
        showPacks={false} showRelays={false} showAllowances={allowances} setShowAllowances={allow}
        showAtmosphere={atmosphere} setShowAtmosphere={assist} about={false} closeAbout={none} onAboutExited={none} />
      : route === 'signals' ? <Signals pack={pack} store={store} initialBodyId={null} />
      : route === 'network' ? <Network pack={pack} store={store} initialBodyId="stock:kerbin" />
      : <BodyReader library={library} state={store.getState()} view={view} restore={0} back={() => setView({ ...view, pane: 'reader' })}
        change={patch => setView(old => ({ ...old, ...patch }))} />}
      {quick && toolbar && createPortal(<div className="act-tools" data-action-picker=""
        onPointerDown={e => e.stopPropagation()}>
        <button aria-pressed={pick} aria-label={pick ? "Cancel pick a target" : "Pick target"} title="Pick target" onClick={() => arm(!pick)}>
          {pick ? <Close /> : <Aim />}{pick && 'Pick a target'}
        </button>
        {plus && !pick ? <button className="plus-trigger" ref={actions}
          aria-label={label ? 'Actions for ' + label : 'Actions'} aria-haspopup="dialog"
          aria-expanded={!!session} onClick={e => {
            if (!known || !open(quick, undefined, e.currentTarget)) arm(true)
          }}>
          <More /><span>{label || 'Actions'}</span>
        </button> : !pick && <button aria-label={quickLabel ? 'Actions for ' + quickLabel : 'Actions'} ref={actions} onClick={e => open(quick, undefined, e.currentTarget)}>
          {panel && <span>{route === 'mission' ? 'To · ' : ''}{quickLabel}</span>}<More />{!panel && 'Actions'}
        </button>}
      </div>, toolbar)}
      {(notice || undo) && <div role="status" className="act-toast">
        {notice || 'Updated · ' + undo?.label}
        {undo && !notice && <button onClick={() => {
          if (store.getState() === undo.applied) store.replace(undo.previous)
          else say('Plan changed. Undo no longer applies.')
          remember(undefined)
        }}>Undo</button>}
        <button aria-label="Dismiss" onClick={() => { say(''); remember(undefined) }}><Close /></button>
      </div>}
    </div>
    {compact && <div onClickCapture={e => { e.preventDefault(); e.stopPropagation(); offline() }}>{nav}</div>}
    {session && current && <div className="act-layer">
      <div className="act-back" onContextMenu={e => context(e, true)} onClick={dismiss} />
      <div className="act-guide" style={{ left: session.point.x, top: session.point.y }}>
        {plus && <span style={{ top: session.mark.top - session.point.y - 5 }} />}
      </div>
      {plus && <div className="act-target" data-subject={current.id} aria-hidden="true"
        style={{ left: session.mark.x - 4, top: session.mark.y - 4, width: session.mark.width + 8, height: session.mark.height + 8 }} />}
      <Popup item={current} design={design} source={session.element} sheet={variants[design].sheet && compact} anchor={session.point} invoker={session.invoker} choose={choose}
        returnTo={session.returnTo}
        back={session.steps.length > 1 ? () => show({ ...session, returnTo: prior.current.get(session.steps.at(-2)!), steps: session.steps.slice(0, -1) }) : undefined}
        close={dismiss} />
    </div>}
  </div>
}
