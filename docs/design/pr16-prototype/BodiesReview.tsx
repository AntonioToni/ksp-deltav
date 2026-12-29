// Review-only renderer for a disposable copy. No planning store, writes or router calls.
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Dialog, IconButton, Popover, useMediaQuery } from '@mui/material'
import ArrowBack from '@mui/icons-material/ArrowBackRounded'
import ArrowForward from '@mui/icons-material/ArrowForwardRounded'
import Close from '@mui/icons-material/CloseRounded'
import ExpandMore from '@mui/icons-material/ExpandMoreRounded'
import Chevron from '@mui/icons-material/ChevronRightRounded'
import Search from '@mui/icons-material/SearchRounded'
import Info from '@mui/icons-material/InfoOutlined'
import Source from '@mui/icons-material/MenuBookOutlined'
import Globe from '@mui/icons-material/PublicRounded'
import Orbit from '@mui/icons-material/SatelliteAltOutlined'
import CelestialBodyImage from '../components/CelestialBodyImage'
import { referenceTypes } from '../components/RelayBodyCharacteristics'
import type { SignalOrbitScene } from '../components/signals/signalOrbitScene'
import type { CelestialBody as Body, PlanetPack } from '../types/planner'
import { createPlanetarySystem, type PlanetarySystem } from '../data/planetarySystem'
import { stockPack } from '../data/stock'
import { celestialBodyPortrait } from '../data/celestialBodyImages'
import { compactWorkspace } from '../responsive'
import './review.css'

const params = new URLSearchParams(location.search)
const absent = 'Unavailable'
const title = (s: string) => s[0]!.toUpperCase() + s.slice(1).replace('-', ' ')
function number(value?: number, suffix = '', digits = 3) {
  if (value == null || !Number.isFinite(value)) return absent
  const format = value && Math.abs(value) < .001 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: digits }
  return value.toLocaleString('en-US', format) + suffix
}
const km = (m?: number) => number(m == null ? undefined : m / 1000, ' km')
function Portrait({ pack, body }: { pack: PlanetPack; body: Body }) {
  const [failed, fail] = useState<string>()
  const src = celestialBodyPortrait(pack.id, body.id)
  if (!src) return null
  return failed === src ? <small>Portrait unavailable</small>
    : <img key={src} className="portrait" src={src} alt="" draggable={false} onError={() => fail(src)} />
}

function Rows({ facts }: { facts: [string, ReactNode][] }) {
  return <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

function Facts({ system, body, parent }: { system: PlanetarySystem; body: Body; parent?: Body }) {
  const { references, catalog, pack } = system
  const result = references.resolve(body.id)
  const ref = result.status === 'available' ? result.reference : undefined
  const item = catalog.bodies.find(x => x.id === body.id)
  const r = item?.radiusM, mu = item?.gravitationalParameter, o = item?.orbit
  const g = r && mu && r > 0 && mu > 0 ? mu / r ** 2 : undefined
  const low = pack.nodes.find(x => x.kind === 'orbit' && x.bodyId === body.id && (x.altitudeKm ?? 0) > 0)
  const earth = catalog.calendar === 'earth'
  const source = (id?: string) => catalog.sources.find(s => s.id === id)
  const physical = source(item?.sourceId)?.id === 'kcalbeloh-config-1.1.8' ? source(item?.sourceId) : ref?.source
  const orbitSource = source(item?.sourceId)
  const special = ['barycenter', 'wormhole', 'black-hole'].includes(body.kind)
  const small = useMediaQuery('(max-width: 760px)')
  const planet = ['planet', 'moon'].includes(body.kind)
  const stock = ref?.source.id === 'stock-physical-reference'
  const stockOnly = stock && !pack.id.includes('kcalbeloh')
  const override = params.has('example') && pack.id === 'stock' && body.id === 'stock:ike'
  function provenance(orbit: boolean) {
    const list = orbit ? [orbitSource, source(item?.periodSourceId)] : [physical]
    return <details className="source">
      <summary><Source fontSize="small" />{orbit ? 'Orbital' : 'Physical'} sources{stockOnly && ' · KSPTOT'}<ExpandMore /></summary>
      {list.map(s => s && <p key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></p>)}
      {!ref ? <p>{pack.name} supplies identity and relationships. No reviewed constants match this entry.</p>
        : orbit ? <p>Elements are relative to {parent?.name}. {stockOnly
          ? 'Period is calculated from semi-major axis and the parent’s gravitational parameter.'
          : 'Period uses the parent’s gravity unless the pack specifies a period.'}</p>
        : <p>Gravity and escape speed use the reference radius and μ. {planet && pack.name + ' supplies surface flags and route altitudes. Sphere of influence uses the relay reference.'}</p>}
    </details>
  }
  const physicalSection = <section>
    <h3><Globe />Physical properties</h3>
    {special ? <p>Surface properties do not apply to this object.</p> : <Rows facts={[
      ['Reference radius', km(r)],
      [body.hasSurface ? 'Surface gravity' : 'Gravity at radius', g ? number(g, ' m/s²', 2) + ' · ' + number(g / 9.80665, ' g', 2) : absent],
      [body.hasSurface ? 'Escape velocity' : 'Escape speed at radius', r && mu ? number(Math.sqrt(2 * mu / r) / 1000, ' km/s', 2) : absent],
      ...(planet ? [
        ['Atmosphere', body.hasAtmosphere ? 'Yes' : 'No'],
        ['Atmosphere height', km(ref?.relay?.atmosphereHeightM)],
        ['Landable surface', body.hasSurface ? 'Yes' : 'No'],
      ] as [string, string][] : []),
      ['Gravitational parameter (μ)', mu ? <>{number(mu / 10 ** Math.floor(Math.log10(mu)), '', 5)} × 10<sup>{Math.floor(Math.log10(mu))}</sup> m³/s²</> : absent],
    ]} />}
    {provenance(false)}
  </section>
  const orbitSection = <section>
    <h3><Orbit />{parent ? 'Orbit around ' + parent.name : 'Parent orbit'}</h3>
    {!parent || body.kind === 'wormhole' ? <p>Not applicable · {parent ? 'Wormhole' : 'System root'}</p> : <>
      <Rows facts={[
        ['Semi-major axis', km(o?.semiMajorAxisM)],
        ['Orbital period', o?.periodS ? <>{number(o.periodS / (earth ? 86400 : 21600), earth ? ' Earth days' : ' Kerbin days')}<small>{earth ? '24 h per day' : '6 h per day'}</small></> : absent],
        ['Inclination', number(o?.inclinationDeg, '°')],
        ['Eccentricity', number(o?.eccentricity, '', 6)],
      ]} />
      {provenance(true)}
    </>}
    {planet && <><h3>Local space</h3><Rows facts={[
      ['Reference low orbit', number(low?.altitudeKm, ' km')],
      ['Sphere of influence', km(ref?.relay?.sphereOfInfluenceM)],
    ]} /></>}
  </section>
  return <>
    {override && <p className="override"><b>Network override</b> · Example<br />Ike’s reference radius is 130 km. This plan uses 135 km in Network.</p>}
    <div className="factGrid">
      {small && parent ? orbitSection : physicalSection}
      {small && parent ? physicalSection : orbitSection}
    </div>
    {item?.limitations?.map(text => <p key={text}>{text}</p>)}
    <footer>Reference values · {pack.name}
      {celestialBodyPortrait(pack.id, body.id) && <a target="_blank" rel="noreferrer"
        href="https://github.com/AntonioToni/ksp-deltav/blob/1560ed7d9b693be963251212821fd2eac2901259/docs/ARTWORK.md">Image credits</a>}
    </footer>
  </>
}

export default function BodiesReview({ pack, close }: { pack: PlanetPack; close?: () => void }) {
  const system = useMemo(() => createPlanetarySystem(pack), [pack])
  const compact = useMediaQuery(compactWorkspace)
  const family = params.get('study') === 'b'
  const { bodies } = pack
  const get = (id: string | null) => bodies.find(x => x.id === id)
  const path = (b: Body) => {
    const parts: Body[] = []
    let parent = get(b.parentId)
    while (parent && !parts.includes(parent)) {
      parts.unshift(parent)
      parent = get(parent.parentId)
    }
    return parts
  }
  const children = (id: string | null) => bodies.filter(b => b.parentId === id)
  const [id, select] = useState(pack.id === 'stock' ? 'stock:duna' : pack.transferHubBodyId ?? '')
  const body = get(id)
  const [expanded, expand] = useState(() => new Set(body ? [...path(body).map(p => p.id), id] : []))
  const [query, search] = useState('')
  const [open, show] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const reader = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const treeScroll = useRef(0)
  const split = !compact && !family
  const filtering = query.trim().length > 0
  const matches = bodies.filter(b => b.name.toLowerCase().includes(query.trim().toLowerCase()))
  if (!body) return <p>Body not in this system. Choose a body to continue.</p>
  const trail = path(body)
  const parent = get(body.parentId)
  const satellites = children(id)
  const peers = children(body.parentId).filter(x => x.id !== id)
  const kind = system.references.resolve(id).status === 'available' && Object.hasOwn(referenceTypes, id)
    ? referenceTypes[id] : title(body.kind)
  const focus = (el?: HTMLElement | null) => requestAnimationFrame(() => el?.focus({ preventScroll: true }))
  function changeQuery(value: string) {
    if (!filtering && list.current) treeScroll.current = list.current.scrollTop
    search(value)
    requestAnimationFrame(() => { if (list.current) list.current.scrollTop = value.trim() ? 0 : treeScroll.current })
  }
  function visit(next: Body, fromList = false) {
    select(next.id)
    show(split && fromList)
    if (!filtering) expand(new Set([...expanded, ...path(next).map(x => x.id)]))
    requestAnimationFrame(() => { if (reader.current) reader.current.scrollTop = 0 })
    if (!split || !fromList) focus(reader.current?.querySelector('h2'))
  }
  const thumb = (x: Body) => <CelestialBodyImage packId={pack.id} body={x} size={28} />
  const link = (x: Body, image = true) => <button key={x.id} onClick={() => visit(x)}>{image && thumb(x)}{x.name}</button>
  const row = (x: Body, level = 0): ReactNode => {
    const nested = children(x.id)
    const toggle = !filtering && nested.length > 0
    const active = expanded.has(x.id)
    return <Fragment key={x.id}>
      <div className="entry" style={{ marginInlineStart: Math.min(4, level) * 16 }} data-selected={id === x.id}>
        {toggle ? <button className="fold" aria-expanded={active} aria-label={(active ? 'Collapse ' : 'Expand ') + x.name}
          onClick={() => { const next = new Set(expanded); if (active) next.delete(x.id); else next.add(x.id); expand(next) }}>
          {active ? <ExpandMore /> : <Chevron />}</button> : !filtering && <span className="fold" />}
        <button className="pick" data-body={x.id} aria-current={x.id === id || undefined} onClick={() => visit(x, true)}>
          {thumb(x)}<span>{x.name}{filtering && <small>{path(x).map(p => p.name).join(' › ') || 'System root'}</small>}</span>
          {x.id === id && <Chevron className="marker" />}
        </button>
      </div>
      {toggle && active && nested.map(child => row(child, level + 1))}
    </Fragment>
  }
  function dismiss() {
    show(false)
    focus(launcher.current)
  }
  const heading = <div className="identity"><Portrait pack={pack} body={body} /><div>
    <h2 tabIndex={-1}>{body.name}</h2><span>{kind}{body.kind === 'moon' && parent && ' of ' + parent.name}</span>
    {!celestialBodyPortrait(pack.id, id) && <small>Portrait unavailable</small>}
  </div></div>
  const familyLinks = <div className="children">
    <strong>{satellites.length === 1 && satellites[0]?.kind === 'moon' ? 'Moon' : 'Orbiting bodies'}</strong>
    {satellites.length ? satellites.map(x => <button key={x.id} onClick={() => visit(x)}>{thumb(x)}{x.name}<Chevron /></button>) : <span>None</span>}
  </div>
  return <div className={'bl ' + (family ? 'family' : 'index')} onKeyDown={e => {
    if (e.key === 'Escape' && (e.target as HTMLElement).closest('aside')) {
      e.stopPropagation()
      if (filtering) { changeQuery(''); focus(input.current) }
      else if (open) dismiss()
    }
  }}>
    {close && <button className="return" onClick={close}><ArrowBack />Return to Signals</button>}
    <div className="workspace">
      <aside onFocusCapture={() => { if (split) show(true) }} aria-label="Body library" hidden={!split && !open}>
        <div className="tools">
          <div className="libraryTitle"><h2>Body library</h2><span>{bodies.length} bodies</span>
            {!split && <button aria-label="Close browser" onClick={dismiss}><Close /></button>}
          </div>
          <div className="search"><Search />
            <input ref={input} aria-label="Search bodies" placeholder="Search bodies" value={query} onChange={e => changeQuery(e.target.value)} />
            {query && <button aria-label="Clear query" onClick={() => { changeQuery(''); focus(input.current) }}><Close /></button>}
          </div>
          {filtering && <small role="status">{matches.length} {matches.length === 1 ? 'result' : 'results'}</small>}
        </div>
        <div className="results" ref={list}>
          {!filtering && trail.some(x => !expanded.has(x.id)) && <button onClick={() => {
            expand(new Set([...expanded, ...trail.map(x => x.id)]))
            requestAnimationFrame(() => list.current?.querySelector<HTMLButtonElement>('[aria-current]')?.focus())
          }}>Show {body.name} in hierarchy</button>}
          {filtering ? matches.map(x => row(x)) : children(null).map(x => row(x))}
          {!matches.length && <p>No bodies found. Try part of a name.<br /><button onClick={() => { changeQuery(''); focus(input.current) }}>Clear search</button></p>}
        </div>
      </aside>
      <article onFocusCapture={() => { if (split) show(false) }} ref={reader} hidden={!split && open} aria-label="Body details">
        <div className="detail">
          <div className={'bar' + (trail.length > 2 ? ' deep' : '')}>
            {!split && <button className="browse" ref={launcher} onClick={() => {
              show(true)
              focus(filtering ? list.current?.querySelector('[aria-current]') ?? input.current : input.current)
            }}>{family || !filtering ? <Search /> : <ArrowBack />}{family ? 'Browse bodies' : filtering ? 'Results' : 'Find body'}</button>}
            <nav aria-label="Ancestry">{trail.map(x => <Fragment key={x.id}>{link(x, split)}<Chevron /></Fragment>)}<span>{body.name}</span></nav>
          </div>
          {family ? <>
            <div className="chain">
              {parent && <div className="parent"><strong>Parent</strong>{link(parent)}</div>}
              {heading}{familyLinks}
            </div>
            {peers.length > 0 && <div className="peers"><strong>{parent ? 'Also orbiting ' + parent.name : 'Other roots'}</strong>{peers.map(x => link(x))}</div>}
          </> : <div className="primary">{heading}{familyLinks}</div>}
          <Facts key={id} system={system} body={body} parent={parent} />
        </div>
      </article>
    </div>
  </div>
}

// Single contextual fixture. Keep the Signals host mounted throughout the round trip.
export function BodyInfo({ scene }: { scene: SignalOrbitScene }) {
  const compact = useMediaQuery(compactWorkspace)
  const [anchor, set] = useState<HTMLElement | null>(null)
  const [full, read] = useState(false)
  const receiver = scene.chain.find(x => x.role === 'receiver')?.reference
  if (params.get('study') !== 'context' || scene.packId !== stockPack.id ||
      receiver?.kind !== 'body' || receiver.bodyId !== 'stock:duna') return null
  const body = stockPack.bodies.find(x => x.id === receiver.bodyId)!
  const duna = createPlanetarySystem(stockPack).references.resolve(body.id)
  if (duna.status !== 'available') return null
  function dismiss() {
    set(null)
    read(false)
    requestAnimationFrame(() => anchor?.focus({ preventScroll: true }))
  }
  const summary = <div className="bl summary">
    <div className="identity"><Portrait pack={stockPack} body={body} />
      <div><h2 id="body-summary">Duna</h2>Planet · Orbits Kerbol</div>
      <IconButton aria-label="Close body information" onClick={dismiss}><Close /></IconButton>
    </div>
    <Rows facts={[
      ['Reference radius', km(duna.reference.radiusM)],
      ['Atmosphere height', km(duna.reference.relay?.atmosphereHeightM)],
      ['Moon', 'Ike'],
    ]} />
    <small>Stock reference · KSPTOT</small>
    <Button fullWidth variant="contained" endIcon={<ArrowForward />} onClick={() => read(true)}>View full body details</Button>
  </div>
  return <>
    <Button aria-label="Body information for Duna" aria-haspopup="dialog" aria-expanded={!!anchor}
      startIcon={<Info />} variant="outlined" sx={{ minHeight: 44, order: 1, ml: 'auto' }}
      onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); set(e.currentTarget) }}>Duna</Button>
    {full ? <Dialog fullScreen open aria-label="Body library" onClose={dismiss}>
      <BodiesReview pack={stockPack} close={dismiss} />
    </Dialog> : compact ? <Dialog open={!!anchor} onClose={dismiss} aria-labelledby="body-summary"
      sx={{ '& .MuiDialog-container': { alignItems: 'end' }, '& .MuiDialog-paper': {
        m: 0, width: '100%', maxHeight: '85dvh', borderRadius: '16px 16px 0 0', overscrollBehavior: 'contain',
      } }}>{summary}</Dialog> : <Popover open={!!anchor} anchorEl={anchor} onClose={dismiss}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'body-summary',
        sx: { width: 340, ml: 1, backgroundColor: '#182435', boxShadow: '0 6px 24px #0007' } } }}>{summary}</Popover>}
  </>
}
