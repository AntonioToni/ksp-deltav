import { useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import useMediaQuery from '@mui/material/useMediaQuery'
import type { BodyView } from '../../app/bodyNavigation'
import type { BodyLibrary } from '../../data/bodyLibrary'
import type { PlanningState } from '../../planning/state'
import { compactWorkspace } from '../../responsive'
import BodyBrowser from './BodyBrowser'
import BodyDetails from './BodyDetails'
import BodyReaderLayout from './BodyReaderLayout'

interface ReaderProps {
  library: BodyLibrary
  state: PlanningState
  view: BodyView
  restore: number
  context?: boolean
  change: (next: Partial<BodyView>, push?: boolean) => void
  back: () => void
}

export default function BodyReader({ library, state, view, change, back, restore, context }: ReaderProps) {
  const compact = useMediaQuery(compactWorkspace)
  const stacked = useMediaQuery('(max-width: 760px)')
  const root = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const reader = useRef<HTMLElement>(null)
  const { query, id, pane, disclosures = [] } = view
  const filtered = Boolean(query.trim())
  const record = useMemo(() => id ? library.record(id, state) : undefined, [id, library, state])
  const layout = { library, restore, query, id, compact, stacked, pane }
  const previous = useRef<typeof layout>(undefined)
  const moveFocus = useRef(false)
  const revealRow = useRef(false)

  // Restore after React has attached the correct rows and disclosures. Don't fight
  // normal scrolling, focus changes in the shell, or a player's text selection.
  useLayoutEffect(() => {
    const last = previous.current
    previous.current = layout
    const restoreView = last?.library !== library || last.restore !== restore
    const resized = last?.compact !== compact || last.stacked !== stacked
    const showPane = restoreView || resized || (compact && last?.pane !== pane)
    if (list.current && (showPane || last?.query !== query)) {
      list.current.scrollTop = filtered ? view.hitsTop : view.treeTop
    }
    if (reader.current && (showPane || last?.id !== id || moveFocus.current)) reader.current.scrollTop = view.readerTop
    const resizeFocus = resized && (root.current?.contains(document.activeElement) || document.activeElement === document.body)
    if (moveFocus.current || restoreView || resizeFocus) {
      const target = view.focus ?? (context ? 'heading' : undefined)
      const reveal = revealRow.current
      moveFocus.current = revealRow.current = false
      if (!target || !root.current) return
      const controls = Array.from(root.current.querySelectorAll<HTMLElement>('[data-control]'))
      const element = controls.find(el => el.dataset.control === target) ??
        controls.find(el => el.dataset.control === (pane === 'list' ? 'search' : 'heading'))
      element?.focus({ preventScroll: true })
      if (reveal || (!restoreView && (resizeFocus || target === 'search' || element?.hasAttribute('aria-controls')))) {
        element?.scrollIntoView({ block: 'nearest' })
      }
    }
  })

  function move(patch: Partial<BodyView>, push = false) {
    moveFocus.current = true
    change(patch, push)
  }
  // A native scroll event may still be queued when we replace the tree
  // or push a new history entry. Save the outgoing list before either.
  function rememberList() {
    const top = list.current?.scrollTop
    if (top !== undefined && top !== (filtered ? view.hitsTop : view.treeTop)) {
      change(filtered ? { hitsTop: top } : { treeTop: top })
    }
  }
  function filter(value: string) {
    if (!filtered) rememberList()
    move({ query: value, hitId: undefined, hitsTop: 0, focus: 'search', pane: 'list' })
  }
  function find() {
    move({ pane: 'list', focus: filtered && view.hitId ? `row:${view.hitId}` : 'search' }, compact)
  }
  function reveal() {
    if (!id) return
    revealRow.current = true
    const ancestors = library.ancestors(id).map(parent => parent.id)
    move({ expanded: Array.from(new Set([...view.expanded, ...ancestors])), focus: `row:${id}`, pane: 'list' })
  }
  function select(next: string, fromList: boolean) {
    if (fromList) rememberList()
    const stay = fromList && !compact
    move({
      id: next, unavailable: false, notice: undefined, readerTop: 0, disclosures: [],
      pane: stay ? 'list' : 'reader', focus: stay ? `row:${next}` : 'heading',
      hitId: fromList && filtered ? next : view.hitId,
    }, id !== next || (compact && fromList))
  }
  function toggle(name: string) {
    const open = disclosures.includes(name)
    move({ disclosures: open ? disclosures.filter(item => item !== name) : [...disclosures, name], focus: name })
  }
  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || !(event.target instanceof Element)) return
    const disclosure = event.target.closest<HTMLElement>('[data-disclosure]')?.dataset.disclosure
    if (disclosure && disclosures.includes(disclosure)) toggle(disclosure)
    else if (event.target.closest('aside') && query) filter('')
    else if (compact && pane === 'list') back()
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  return <BodyReaderLayout ref={root} aria-label="Body library" onKeyDown={escape}
    onFocus={event => {
      const focus = event.target.dataset.control
      if (focus && focus !== view.focus) change({ focus, pane: event.target.closest('aside') ? 'list' : 'reader' })
    }}>
    {view.notice && <div role="status" className="body-notice">{view.notice}</div>}
    {!compact && <button className="jump" data-control="jump" type="button"
      onClick={() => move({ focus: 'heading', readerTop: 0, pane: 'reader' })}>Go to body details</button>}
    {(!compact || pane === 'list') && <BodyBrowser
      library={library} selected={id} expanded={view.expanded} query={query} compact={compact} listRef={list}
      onQuery={filter} onExpand={expanded => change({ expanded })} onSelect={next => select(next, true)}
      onScroll={top => change(filtered ? { hitsTop: top } : { treeTop: top })} onReveal={reveal} onClose={back}
    />}
    <span className="record-status" role="status">{record && `Showing ${record.body.name} · ${record.type}`}</span>
    {(!compact || pane === 'reader') && <article aria-label="Body details" ref={reader}
      onScroll={event => change({ readerTop: event.currentTarget.scrollTop })}>
      <BodyDetails library={library} record={record} unavailable={view.unavailable} compact={compact}
        stacked={stacked} filtered={filtered} disclosures={disclosures}
        onFind={find} onSelect={next => select(next, false)} onToggle={toggle} />
    </article>}
  </BodyReaderLayout>
}
