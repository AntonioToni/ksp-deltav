import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import AddRounded from '@mui/icons-material/AddRounded'
import BoltRounded from '@mui/icons-material/BoltRounded'
import CenterFocusStrongRounded from '@mui/icons-material/CenterFocusStrongRounded'
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import CloseFullscreenRounded from '@mui/icons-material/CloseFullscreenRounded'
import FilterCenterFocusRounded from '@mui/icons-material/FilterCenterFocusRounded'
import KeyboardDoubleArrowLeftRounded from '@mui/icons-material/KeyboardDoubleArrowLeftRounded'
import KeyboardDoubleArrowRightRounded from '@mui/icons-material/KeyboardDoubleArrowRightRounded'
import OpenInFullRounded from '@mui/icons-material/OpenInFullRounded'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded'
import { Modal } from './Common'
import { bounds, length, stamp } from './clock'
import { scheduled } from './schedule'
import {
  fit, groupsFor, px, rowsFor, sharedBands, ticksFor, units, visibleRows, windowLimits, zoomRange,
  type Dated, type Group,
} from './viewport'
import type { Analysis, ChartProps, Item, WindowRange } from './types'
import './chart.css'

const pct = (n: number) => n * 100 + '%'

function Toolbar({ calendar, reference, inspected, inspect, range, move, maximized, toggleMaximize }: ChartProps) {
  const { from, span } = range
  const { day, year } = units(calendar)
  const { first, last } = bounds(calendar)
  const start = stamp(from, calendar)
  const end = stamp(from + span, calendar)
  const anchor = inspected === undefined ? undefined : stamp(inspected, calendar)
  const presets = [600, 2700, 10800, day, year]
  const zoom = (size: number) => move(windowLimits(zoomRange(range, size, inspected), calendar))
  const pan = (start: number) => move(windowLimits({ from: start, span }, calendar))
  const toggleLabel = maximized ? 'Restore chart' : 'Maximize chart'
  return <div className="chart-tools flex">
    <button aria-label="Previous window" title="Previous window" disabled={from <= first}
      onClick={() => pan(from - span / 2)}><ChevronLeftRounded /></button>
    <button aria-label="Return to manual time" title="Return to manual time" disabled={reference === undefined}
      onClick={() => { inspect(); pan(reference! - span / 9) }}><CenterFocusStrongRounded /><span>Reference</span></button>
    <button aria-label="Next window" title="Next window" disabled={from + span >= last}
      onClick={() => pan(from + span / 2)}><ChevronRightRounded /></button>
    <span className="range">{start.date} · {start.time} – {end.date !== start.date && end.date + ' '}{end.time}</span>
    {anchor && <button className="inspection" title="Clear inspected time" onClick={() => inspect()}>
      {anchor.date} · {anchor.time} ×
    </button>}
    <div className="spacer" />
    <button aria-label="Zoom out" title="Zoom out" disabled={span >= year}
      onClick={() => zoom(Math.min(span * 2, year))}><RemoveRounded /></button>
    <select aria-label="Time range" value={span} onChange={event => zoom(Number(event.target.value))}>
      {!presets.includes(span) && <option value={span}>{length(span, calendar)}</option>}
      {presets.map(size => <option key={size} value={size}>
        {size === year && calendar === 'kerbin' ? '1 year' : length(size, calendar)}
      </option>)}
    </select>
    <button aria-label="Zoom in" title="Zoom in" disabled={span <= 300}
      onClick={() => zoom(Math.max(300, span / 2))}><AddRounded /></button>
    {toggleMaximize && <button className="maximize" title={toggleLabel} aria-label={toggleLabel}
      aria-pressed={maximized} onClick={toggleMaximize}>
      {maximized ? <CloseFullscreenRounded /> : <OpenInFullRounded />}
    </button>}
  </div>
}

function Rail({ collapsed, setCollapsed, rail, setRail }: ChartProps) {
  const label = collapsed ? 'Restore mission rail' : 'Collapse mission rail'
  return <div className="rail-head">
    <button aria-label={label} title={label} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
      {collapsed ? <KeyboardDoubleArrowRightRounded /> : <KeyboardDoubleArrowLeftRounded />}
    </button>
    {!collapsed && <label><span>Rail width</span>
      <select aria-label="Mission rail width" value={rail} onChange={e => setRail(e.target.value as ChartProps['rail'])}>
        <option value="narrow">Narrow</option><option value="default">Default</option><option value="wide">Wide</option>
      </select>
    </label>}
  </div>
}

// Keep the number of drawing nodes independent of the number of coincident
// events. One SVG path per colour and shape, with separate HTML hit targets.
const Glyphs = memo(function Glyphs({ groups, analysis, width, range, prep, selected }: {
  groups: Group[]; analysis: Analysis; width: number; range: WindowRange; prep: number; selected?: string
}) {
  const pattern = useId()
  // Exact duplicates (hundreds at one instant) still have independent hits
  // in the group. Paint their identical paths only once.
  const paths = { muted: new Set<string>(), passive: new Set<string>(), action: new Set<string>(), warning: new Set<string>() }
  const rings = new Set<string>(), alertRings = new Set<string>(), preparation = new Set<string>()
  let highlight = ''
  for (const { members } of groups) {
    for (const item of members) {
      const t = item.utS
      const x = px(t, range, width)
      const right = px(t + (item.durationS ?? 0), range, width)
      const inactive = item.status === 'completed' || item.status === 'cancelled'
      const intervention = scheduled(item)
      const warning = analysis.summary(item.id).count > 0
      const style = warning ? 'warning' : intervention ? 'action' : inactive ? 'muted' : 'passive'
      if (intervention && prep > 0) {
        const left = px(t - prep, range, width)
        preparation.add('M' + left + ' 6H' + x + 'v10H' + left + 'Z')
      }
      const visible = t >= range.from && t <= range.from + range.span
      let glyph = ''
      if (item.durationS === undefined) {
        if (visible) {
          glyph = 'M' + (x - 5) + ' 11a5 5 0 1 1 10 0a5 5 0 1 1 -10 0'
          if (warning) alertRings.add(glyph)
          else rings.add(glyph)
        }
      } else {
        if (item.durationS > 0) {
          glyph = 'M' + x + ' 6H' + right + 'v10H' + x + 'Z'
          if (visible) glyph += 'M' + (x - 1.5) + ' 3h3v16h-3Z'
        } else if (visible) glyph = 'M' + x + ' 4l7 7-7 7-7-7Z'
        paths[style].add(glyph)
      }
      if (item.id === selected) highlight = glyph
    }
  }
  return <svg className="lane-glyphs" viewBox={'0 0 ' + width + ' 22'} preserveAspectRatio="none" aria-hidden="true">
    {preparation.size > 0 && <>
      <defs><pattern id={pattern} patternUnits="userSpaceOnUse" width="6" height="10">
        <path d="M-3 10L3 0 M3 10L9 0" stroke="#f0c482" strokeWidth="2" />
      </pattern></defs>
      <path d={[...preparation].join('')} fill={'url(#' + pattern + ')'} />
    </>}
    {Object.entries(paths).map(([name, path]) => path.size > 0 && <path key={name} className={name} d={[...path].join('')} />)}
    {rings.size > 0 && <path d={[...rings].join('')} fill="none" stroke="#a1b0c5" strokeWidth="2" />}
    {alertRings.size > 0 && <path d={[...alertRings].join('')} fill="none" stroke="#f0c482" strokeWidth="2" />}
    {highlight && <path d={highlight} fill="none" stroke="#e6edf5" strokeWidth="2" />}
  </svg>
})

function EventGroup({ members, calendar, pick, close }: {
  members: Dated[]; calendar: ChartProps['calendar']; pick: ChartProps['pick']; close: () => void
}) {
  const list = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const pageSize = 25
  const first = Math.min(offset, Math.floor(Math.max(0, members.length - 1) / pageSize) * pageSize)
  const last = Math.min(first + pageSize, members.length)
  function jump(index: number) {
    const row = Math.min(members.length - 1, Math.max(0, index))
    flushSync(() => setOffset(Math.floor(row / pageSize) * pageSize))
    list.current?.querySelectorAll('button')[row % pageSize]?.focus()
  }
  function navigate(event: KeyboardEvent, index: number) {
    const keys: Record<string, number> = {
      ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: members.length - 1,
      PageDown: index + pageSize, PageUp: index - pageSize,
    }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    jump(keys[event.key]!)
  }
  return <Modal title="Events in this group" close={close}>
    <div className="flex">
      <span role="status">{members.length ? (first + 1) + '–' + last + ' of ' + members.length : 'Events no longer available'}</span>
      {members.length > pageSize && <>
        <button className="end" disabled={first === 0} onClick={() => jump(first - pageSize)}>Previous</button>
        <button disabled={last === members.length} onClick={() => jump(last)}>Next</button>
      </>}
    </div>
    <div ref={list} className="group-events">
      {members.slice(first, last).map((item, index) => {
        const date = stamp(item.utS, calendar)
        return <button key={item.id} autoFocus={index === 0} onClick={() => pick(item)} onKeyDown={event => navigate(event, first + index)}>
          <span>{date.date} · {date.time}</span>{item.title}
        </button>
      })}
    </div>
  </Modal>
}

// Cache geometry at pointer-down. Animation frames only update the camera.
// Vertical touch scrolling remains native, and wheel events are never trapped.
function usePan({ calendar, move, range }: ChartProps, width: number) {
  const drag = useRef<{ x: number; pointer: number; range: WindowRange; width: number }>(undefined)
  // Keep the high-frequency preview local. The workspace only needs the
  // committed camera on release. No subscriptions or agenda updates per frame.
  const [preview, show] = useState<WindowRange>()
  const frame = useRef<number>(undefined)
  function project(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    const { from, span } = current.range
    const offset = (current.x - event.clientX) * span / current.width
    return windowLimits({ from: from + offset, span }, calendar)
  }
  function stop() {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    drag.current = undefined
  }
  useLayoutEffect(() => stop, [])
  return {
    range: preview ?? range,
    handlers: {
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (!event.isPrimary || event.button !== 0 || !(event.target as Element).matches('.track')) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, pointer: event.pointerId, range, width }
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const next = project(event)
        if (!next) return
        if (frame.current !== undefined) cancelAnimationFrame(frame.current)
        frame.current = requestAnimationFrame(() => show(next))
      },
      onPointerUp(event: PointerEvent<HTMLDivElement>) {
        const next = project(event)
        if (!next) return
        stop()
        show(undefined)
        move(next)
      },
      onPointerCancel() { stop(); show(undefined) },
    },
  }
}

function Chart(props: ChartProps) {
  const { lanes, items, selected, analysis, calendar, prep, reference, inspected, inspect, move,
    pick, collapsed, rail, maximized, scrollTop, onScrollTop } = props
  const rows = useMemo(() => rowsFor(lanes, items).map(row => ({ ...row, extent: fit(row.lane, row.events) })), [lanes, items])
  const shared = useMemo(() => sharedBands(items, prep), [items, prep])
  const [cursor, setCursor] = useState<{ lane: string; event?: string }>()
  const [opened, open] = useState<{ ids: Set<string>; trigger: HTMLButtonElement }>()
  const scroll = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const hint = useId()
  const [top, setTop] = useState(scrollTop)
  const [size, setSize] = useState({ width: 0, height: 0, row: 64 })
  const { width, height } = size
  const rowHeight = Math.max(size.row, height / Math.max(1, rows.length))
  const { range, handlers } = usePan(props, width)
  const { times, dates, ends } = ticksFor(range, calendar, width, reference)
  const { from, span } = range
  const x = (ut: number) => pct((ut - from) / span)
  const visible = (ut: number) => ut >= from && ut <= from + span

  useLayoutEffect(() => {
    const track = ruler.current!
    const scroller = scroll.current!
    const observer = new ResizeObserver(() => {
      const row = Math.max(64, Math.ceil(parseFloat(getComputedStyle(scroller).fontSize) * 4))
      const width = track.clientWidth
      const height = scroller.clientHeight - track.parentElement!.offsetHeight
      setSize(old => old.width === width && old.height === height && old.row === row ? old : { width, height, row })
    })
    observer.observe(scroller)
    observer.observe(track)
    return () => observer.disconnect()
  }, [])

  const normalScroll = useRef(scrollTop)
  const wasMaximized = useRef(maximized)
  useLayoutEffect(() => {
    if (!maximized) {
      scroll.current!.scrollTop = normalScroll.current
      if (wasMaximized.current) {
        scroll.current?.closest('.gantt')?.querySelector<HTMLButtonElement>('.maximize')?.focus({ preventScroll: true })
      }
    }
    wasMaximized.current = maximized
  }, [maximized])

  const selectedItem = useMemo(() => selected && items.find(item => item.id === selected), [items, selected])
  const selectedIndex = selectedItem ? rows.findIndex(row => row.lane.id === selectedItem.missionId) : -1
  // Locate sets the inspected UT to the selected event's start. Reveal that
  // lane without stealing focus from the inspector or scrolling the page.
  const locateIndex = selectedItem && inspected !== undefined && selectedItem.utS === inspected
    && visible(inspected) ? selectedIndex : -1
  useLayoutEffect(() => {
    const node = scroll.current
    if (!node || locateIndex < 0 || height <= 0) return
    const rowStart = locateIndex * rowHeight
    const rowEnd = rowStart + rowHeight
    if (rowStart < node.scrollTop) node.scrollTop = rowStart
    else if (rowEnd > node.scrollTop + height) node.scrollTop = rowEnd - height
  }, [locateIndex, inspected, selected, height, rowHeight])

  const cursorIndex = rows.findIndex(row => row.lane.id === cursor?.lane)
  const active = cursorIndex >= 0 ? cursorIndex : Math.max(0, selectedIndex)
  const activeId = cursorIndex >= 0 ? cursor?.event : selected
  const inView = visibleRows(rows.length, top, height, rowHeight, [])
  const extraCursor = inView.includes(active) ? -1 : active
  const extraSelection = inView.includes(selectedIndex) ? -1 : selectedIndex
  // Keep selection and roving focus out of the expensive projection unless
  // the user is moving to a lane outside the virtual window.
  const shown = useMemo(() => visibleRows(rows.length, top, height, rowHeight, [extraCursor, extraSelection])
    .map(index => {
      const row = rows[index]!
      return { index, ...row, groups: groupsFor(row.events, range, width, prep) }
    }), [rows, top, height, rowHeight, extraCursor, extraSelection, range, width, prep])

  // Only one stop in the entire plot. Keep the active lane mounted even when
  // scrolled off screen, and mount the destination before transferring focus.
  function navigate(event: KeyboardEvent, row: number, column: number) {
    const page = Math.max(1, Math.floor(height / rowHeight))
    let i = row, j = column
    switch (event.key) {
      case 'ArrowLeft': j--; break
      case 'ArrowRight': j++; break
      case 'ArrowUp': i--; break
      case 'ArrowDown': i++; break
      case 'PageUp': i -= page; break
      case 'PageDown': i += page; break
      case 'Home': if (event.ctrlKey) i = 0; j = 0; break
      case 'End': if (event.ctrlKey) i = rows.length - 1; j = Infinity; break
      default: return
    }
    event.preventDefault()
    i = Math.max(0, Math.min(rows.length - 1, i))
    const target = rows[i]!
    const groups = groupsFor(target.events, range, width, prep)
    const member = groups[Math.min(j, groups.length) - 1]?.members[0]
    flushSync(() => setCursor({ lane: target.lane.id, event: member?.id }))
    scroll.current?.querySelector<HTMLButtonElement>('.lane-stack button[tabindex="0"]')?.focus()
  }

  function showGroup(event: MouseEvent<HTMLButtonElement>, group: Group) {
    if (group.members.length === 1) pick(group.members[0]!)
    else open({ ids: new Set(group.members.map(e => e.id)), trigger: event.currentTarget })
  }

  function closeGroup(item?: Item) {
    flushSync(() => open(undefined))
    const fallback = scroll.current?.querySelector<HTMLButtonElement>('.lane-stack button[tabindex="0"]')
    const target = opened?.trigger.isConnected ? opened.trigger : fallback
    target?.focus({ preventScroll: true })
    if (item) pick(item)
  }

  return <section className="gantt" aria-label="Mission lanes" data-start={from} data-span={span}
    data-rail={collapsed ? 'collapsed' : rail}>
    <Toolbar {...props} range={range} />
    <span id={hint} hidden>Use arrows to move between missions and events. Control and End reaches the final row.</span>
    <div className="lane-scroll" ref={scroll} onScroll={event => {
      const value = event.currentTarget.scrollTop
      if (!maximized) normalScroll.current = value
      setTop(value)
      onScrollTop(value)
    }}>
      <div className="lane ruler">
        <Rail {...props} />
        <div className="track" ref={ruler}>
          {times.map((ut, index) => {
            const date = stamp(ut, calendar)
            const label = 'Inspect ' + date.date + ' ' + date.time
            const position = ends ? (index ? { right: 0 } : { left: 0 }) : { left: x(ut), transform: 'translateX(-50%)' }
            return <button key={ut} style={position} className={ut === reference ? 'ref-tick' : ''}
              aria-label={label} aria-pressed={ut === inspected} title={label}
              onClick={() => inspect(ut === inspected ? undefined : ut)}>
              {dates ? date.date : date.time.slice(0, 5)}
            </button>
          })}
        </div>
      </div>
      <div className="lane-stack" style={{ height: rows.length * rowHeight }} {...handlers}>
        <div className="lane gridlines" aria-hidden="true"><div /><div className="track">
          {times.map(t => <i key={t} style={{ left: x(t) }} />)}
          {shared.filter(b => b.end >= from && b.start <= from + span).map(b =>
            <i key={b.start} className="collision" style={{ left: px(b.start, range, width), width: px(b.end, range, width) - px(b.start, range, width) }} />)}
          {reference !== undefined && visible(reference) && <i className="ref-line" style={{ left: x(reference) }} />}
          {inspected !== undefined && visible(inspected) && <i className="inspect-line" style={{ left: x(inspected) }} />}
        </div></div>
        {width > 0 && shown.map(({ index, lane, groups, count, extent }) => {
          const focused = index === active ? groups.findIndex(g => g.members.some(e => e.id === activeId)) : -2
          const label = extent ? 'Fit ' + lane.title : lane.title + ' · No scheduled time'
          const start = lane.span ? px(lane.span.startUT, range, width) : 0
          const missionVisible = lane.span && lane.span.startUT <= from + span && lane.span.endUT >= from
          const highlighted = selectedIndex === index
          return <div key={lane.id} className={'lane plot-row' + (highlighted ? ' highlighted' : '')}
            style={{ top: index * rowHeight, height: rowHeight }}>
            <button className="lane-name" tabIndex={focused === -1 ? 0 : -1} aria-describedby={hint}
              aria-disabled={!extent} aria-label={label} title={label} onKeyDown={e => navigate(e, index, 0)}
              onFocus={() => setCursor({ lane: lane.id })} onClick={() => extent && move(windowLimits(extent, calendar))}>
              <span className="ordinal">{index + 1}</span>
              {!collapsed && <><span className="mission-label"><span>{lane.title}</span>
                <small>{count} {count === 1 ? 'event' : 'events'}</small></span>
                {extent && <FilterCenterFocusRounded />}</>}
            </button>
            <div className="track">
              {missionVisible && lane.span && <i className="mission-span"
                style={{ left: start, width: px(lane.span.endUT, range, width) - start }} />}
              <Glyphs analysis={analysis} width={width} range={range} groups={groups} prep={prep}
                selected={highlighted ? selected : undefined} />
              {groups.map((group, i) => {
                const { members, at } = group
                const first = members[0]!
                const grouped = members.length > 1
                const warning = members.some(e => analysis.summary(e.id).count)
                const chosen = highlighted && members.some(item => item.id === selected)
                const date = stamp(first.utS, calendar)
                const name = grouped ? members.length + ' events' : first.title
                const title = lane.title + ', ' + name + ', ' + date.date + ' ' + date.time
                  + (grouped ? '' : ', ' + length(first.durationS, calendar)) + (warning ? ', review timing' : '')
                const maxWidth = (groups[i + 1]?.at ?? width) - at
                return <button className={'marker' + (warning ? ' warn' : '')} key={first.id}
                  data-marker={first.id} aria-pressed={chosen} title={title} aria-label={title} aria-describedby={hint}
                  aria-haspopup={grouped ? 'dialog' : undefined} style={{ left: at - 22 }} tabIndex={focused === i ? 0 : -1}
                  onKeyDown={e => navigate(e, index, i + 1)} onClick={e => showGroup(e, group)}
                  onFocus={() => setCursor({ lane: lane.id, event: first.id })}>
                  {grouped && <b>{members.length}</b>}
                  {maxWidth > 35 && <span style={{ maxWidth }}>
                    {warning ? <WarningAmberRounded /> : scheduled(first) && maxWidth > 82 && <BoltRounded />}
                    <span>{name}</span>
                  </span>}
                </button>
              })}
            </div>
          </div>
        })}
      </div>
    </div>
    <div className="legend flex">
      <span><i className="line-key" />Reference</span><span><i className="bar-key" />Intervention</span>
      <span><i className="point-key" />Milestone</span><span><i className="open-key" />Unknown duration</span>
      {prep > 0 && <span><i className="prep-key" />Preparation</span>}
      <span className="warn"><WarningAmberRounded />Review timing</span>
    </div>
    {opened && <EventGroup members={rows.flatMap(row => row.events.filter(item => opened.ids.has(item.id)))}
      calendar={calendar} pick={closeGroup} close={() => closeGroup()} />}
  </section>
}

export default memo(Chart)
