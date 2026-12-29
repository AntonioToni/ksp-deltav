import { useMemo, type ReactNode, type Ref } from 'react'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import type { BodyLibrary } from '../../data/bodyLibrary'
import type { CelestialBody } from '../../types/planner'
import CelestialBodyImage from '../CelestialBodyImage'

interface BrowserProps {
  library: BodyLibrary
  selected: string | null
  expanded: string[]
  query: string
  compact: boolean
  listRef: Ref<HTMLDivElement>
  onQuery: (query: string) => void
  onExpand: (ids: string[]) => void
  onSelect: (id: string) => void
  onScroll: (top: number) => void
  onReveal: () => void
  onClose: () => void
}

export default function BodyBrowser({
  library, selected, expanded, query, compact, listRef, onQuery, onExpand, onSelect, onScroll, onReveal, onClose,
}: BrowserProps) {
  const { pack } = library
  const hits = useMemo(() => query.trim() ? library.search(query) : null, [library, query])
  const concealed = selected && !hits && library.ancestors(selected).some(parent => !expanded.includes(parent.id))

  function rows(bodies: CelestialBody[], depth = 0): ReactNode {
    return <ul role="list">
      {bodies.map(body => {
        const { id, name } = body
        const children = hits ? [] : library.children(id)
        const current = selected === id
        const open = expanded.includes(id)
        const path = hits && library.ancestors(id).map(parent => parent.name).join(' › ')
        return <li key={id}>
          <div className="body-row" data-current={current}
            style={{ marginInlineStart: `calc(${Math.min(depth, 4)} * min(3vw, 16px))` }}>
            {children.length ? <button type="button" className="branch" data-control={`disclosure:${id}`}
              aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`}
              onClick={() => onExpand(open ? expanded.filter(item => item !== id) : [...expanded, id])}>
              {open ? <ExpandMoreRounded /> : <ChevronRightRounded />}
            </button> : !hits && <span className="branch" />}
            <button type="button" className="body-choice" data-body-id={id} data-control={`row:${id}`}
              aria-current={current || undefined} onClick={() => onSelect(id)}>
              <CelestialBodyImage packId={pack.id} body={body} size={28} lazy />
              <span>
                {name}
                {hits && <small>{path || 'System root'}</small>}
                {library.duplicate(id) && <small>{id}</small>}
              </span>
              {current && <ChevronRightRounded />}
            </button>
          </div>
          {children.length > 0 && open && rows(children, depth + 1)}
        </li>
      })}
    </ul>
  }

  return <aside aria-label="Body browser">
    <header>
      <div className="browser-title">
        <h2>Body library</h2>
        <small>{pack.bodies.length} {pack.bodies.length === 1 ? 'body' : 'bodies'}</small>
        {compact && <button type="button" data-control="close" aria-label="Close body browser" onClick={onClose}>
          <CloseRounded />
        </button>}
      </div>
      <div className="body-search">
        <label>
          <SearchRounded />
          <input type="search" data-control="search" value={query} placeholder=" "
            onChange={event => onQuery(event.target.value)} />
          <span>Search bodies</span>
        </label>
        {query && hits?.length !== 0 && <button type="button" data-control="clear" aria-label="Clear search" onClick={() => onQuery('')}>
          <CloseRounded />
        </button>}
      </div>
      <small role="status">{hits && `${hits.length} ${hits.length === 1 ? 'result' : 'results'}`}</small>
      {concealed && <button type="button" data-control="reveal" onClick={onReveal}>Show in hierarchy</button>}
    </header>
    <div className="body-list" data-testid="body-list" ref={listRef}
      onScroll={event => onScroll(event.currentTarget.scrollTop)}>
      {hits?.length === 0 ? <div className="empty-search">
        <p>No bodies found.</p>
        <button type="button" data-control="retry" onClick={() => onQuery('')}>Clear search</button>
      </div> : rows(hits ?? library.roots)}
      {!pack.bodies.length && !hits && <p>This system has no bodies.</p>}
    </div>
  </aside>
}
