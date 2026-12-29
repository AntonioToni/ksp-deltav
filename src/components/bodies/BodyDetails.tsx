import { useId, useState } from 'react'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import MenuBookRounded from '@mui/icons-material/MenuBookRounded'
import PublicRounded from '@mui/icons-material/PublicRounded'
import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import type { BodyFact, BodyLibrary, BodyRecord, BodySection } from '../../data/bodyLibrary'
import { celestialBodyPortrait } from '../../data/celestialBodyImages'
import type { CelestialBody } from '../../types/planner'
import CelestialBodyImage from '../CelestialBodyImage'

interface DetailProps {
  library: BodyLibrary
  record?: BodyRecord
  unavailable?: boolean
  filtered: boolean
  compact: boolean
  stacked: boolean
  disclosures: string[]
  onToggle: (name: string) => void
  onSelect: (id: string) => void
  onFind: () => void
}

function Rows({ facts }: { facts: BodyFact[] }) {
  return <dl>
    {facts.map(({ label, value, detail }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{value}{detail && <small>{detail}</small>}</dd>
    </div>)}
  </dl>
}

const sourceNames = { physical: 'Physical sources', orbital: 'Orbital sources', local: 'Local space sources' }

function Section({ section, kind, disclosures, onToggle }: Pick<DetailProps, 'disclosures' | 'onToggle'> & {
  section: BodySection
  kind: keyof typeof sourceNames
}) {
  const { facts, sources, notes } = section
  const supporting = facts.length ? notes : notes.slice(1)
  const open = disclosures.includes(kind)
  const id = useId()
  return <section>
    <h3>
      {kind === 'physical' && <PublicRounded />}
      {kind === 'orbital' && <SatelliteAltRounded />}
      {section.title}
    </h3>
    {facts.length ? <Rows facts={facts} /> : <p>{notes[0]}</p>}
    {(sources.length > 0 || supporting.length > 0) && <div className="body-sources" data-disclosure={kind}>
      <button type="button" aria-expanded={open} aria-controls={id} aria-label={sourceNames[kind]}
        data-control={kind} onClick={() => onToggle(kind)}>
        <MenuBookRounded />
        <span>{sourceNames[kind]}{section.credit && ` · ${section.credit}`}</span>
        <ExpandMoreRounded />
      </button>
      <div id={id} hidden={!open}>{open && <>
        {sources.map(source => <a key={source.id} data-control={`${kind}:${source.id}`}
          href={source.url} target="_blank" rel="noreferrer">{source.title}</a>)}
        {supporting.map(note => <p key={note}>{note}</p>)}
      </>}</div>
    </div>}
  </section>
}

function PortraitCredit({ id }: { id: string }) {
  return <div className="credits">
    {id.startsWith('stock:') ? 'KSP Wiki and community artwork. Individual reuse terms remain unconfirmed.'
      : id.startsWith('opm:') ? 'Adapted from Outer Planets Mod contributors under CC BY-NC-SA 4.0.'
        : 'RSS imagery credits NASA and mission teams, Solar System Scope, Celestia and RSS Textures contributors.'}
    <a data-control="credits" href="https://github.com/AntonioToni/ksp-deltav/blob/main/docs/ARTWORK.md"
      target="_blank" rel="noreferrer">Image credits and terms</a>
  </div>
}

export default function BodyDetails({
  library, record, unavailable, filtered, compact, stacked, disclosures, onToggle, onSelect, onFind,
}: DetailProps) {
  const { pack } = library
  const [failed, setFailed] = useState<string>()
  const findLabel = filtered ? <><ArrowBackRounded />Results</> : <><SearchRounded />Find body</>
  const find = <button type="button" data-control="find" onClick={onFind}>{findLabel}</button>
  if (!record) return <div className="empty-reader">
    <h2 tabIndex={-1} data-control="heading">{unavailable ? 'Body unavailable' : 'Choose a body'}</h2>
    <p>{pack.bodies.length ? `Select a body from ${pack.name}.` : 'This system has no bodies.'}</p>
    {!!pack.bodies.length && find}
  </div>

  const { body, physical, orbital, local, differences } = record
  const portrait = celestialBodyPortrait(pack.id, body.id)
  const showImage = portrait && portrait !== failed
  const children = library.children(body.id)
  const moons = children.length > 0 && children.every(child => child.kind === 'moon')
  const label = moons ? children.length === 1 ? 'Moon' : 'Moons' : 'Orbiting bodies'
  function relation(item: CelestialBody, child = false) {
    return <button type="button" data-control={`relation:${item.id}`} onClick={() => onSelect(item.id)}>
      {(child || !compact) && <CelestialBodyImage packId={pack.id} body={item} size={28} lazy />}
      <span>{item.name}{library.duplicate(item.id) && <small>{item.id}</small>}</span>
      {child && <ChevronRightRounded />}
    </button>
  }
  const sourceProps = { disclosures, onToggle }
  const physicalPanel = <div className="facts" key="physical">
    <Section section={physical} kind="physical" {...sourceProps} />
  </div>
  const orbitPanel = <div className="facts" key="orbit">
    <Section section={orbital} kind="orbital" {...sourceProps} />
    {local && <Section section={local} kind="local" {...sourceProps} />}
  </div>

  return <>
    <header className="trail">
      {compact && find}
      <nav aria-label="Body path">
        {library.ancestors(body.id).map(parent => <span key={parent.id}>
          {relation(parent)}
          <ChevronRightRounded />
        </span>)}
        <span aria-current="true">{body.name}</span>
      </nav>
    </header>
    <div className="identity">
      <div className="body-name">
        {showImage && <img key={portrait} src={portrait} alt="" draggable={false} onError={() => setFailed(portrait)} />}
        <div>
          <h2 tabIndex={-1} data-control="heading">{body.name}</h2>
          {record.type}
          {library.duplicate(body.id) && <small>{body.id}</small>}
          {!showImage && <small>Portrait unavailable</small>}
        </div>
      </div>
      <div className="children">
        {label}
        {children.length ? <ul role="list">
          {children.map(child => <li key={child.id}>{relation(child, true)}</li>)}
        </ul> : <span>None</span>}
      </div>
    </div>
    <div className="fact-panels">
      {stacked ? [orbitPanel, physicalPanel] : [physicalPanel, orbitPanel]}
    </div>
    {differences.length > 0 && <section className="facts effective">
      <h3>Effective plan values</h3>
      <p>These settings differ from the reference values above.</p>
      <Rows facts={differences} />
    </section>}
    <footer>
      <span>Reference values · {pack.name}</span>
      {portrait && <PortraitCredit id={body.id} />}
    </footer>
    {compact && <button type="button" className="find-end" data-control="results-end" onClick={onFind}>{findLabel}</button>}
  </>
}
