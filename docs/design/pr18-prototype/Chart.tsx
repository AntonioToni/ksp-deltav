import { useLayoutEffect, useRef, useState } from 'react'
import AddRounded from '@mui/icons-material/AddRounded'
import BoltRounded from '@mui/icons-material/BoltRounded'
import CenterFocusStrongRounded from '@mui/icons-material/CenterFocusStrongRounded'
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import KeyboardDoubleArrowLeftRounded from '@mui/icons-material/KeyboardDoubleArrowLeftRounded'
import KeyboardDoubleArrowRightRounded from '@mui/icons-material/KeyboardDoubleArrowRightRounded'
import OpenInFullRounded from '@mui/icons-material/OpenInFullRounded'
import CloseFullscreenRounded from '@mui/icons-material/CloseFullscreenRounded'
import FilterListRounded from '@mui/icons-material/FilterListRounded'
import FilterCenterFocusRounded from '@mui/icons-material/FilterCenterFocusRounded'
import RemoveRounded from '@mui/icons-material/RemoveRounded'
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded'
import CelestialBodyImage from '../components/CelestialBodyImage'
import { KERBIN_DAY_SECONDS, KERBIN_YEAR_DAYS } from '../utils/gameTime'
import { attention, conflict, length, stamp, type Item, type Scenario } from './scenario'

export function Portrait({ data, mission }: { data: Scenario; mission: string }) {
  const body = data.lanes.find(l => l.id === mission)!.body
  const id = body.includes(':') ? body : (data.calendar === 'earth' ? 'rss:' : 'stock:') + body
  return <CelestialBodyImage packId={data.packId} body={{ id, color: '#91b0cd' }} size={28} />
}

export type WindowRange = { from: number; span: number }
export interface ChartProps {
  data: Scenario
  items: Item[]
  mission: string
  reference?: number
  prep: number
  selected?: string
  inspected?: number
  range: WindowRange
  move: (r: WindowRange) => void
  inspect: (t?: number) => void
  pick: (e: Item[]) => void
  filters: () => void
  actions: Item[]
  rail: number
  setRail: (steps: number) => void
  expanded: boolean
  toggle?: () => void
  focusPair?: Item[]
}

const pct = (v: number) => v * 100 + '%'
const clamp = (n: number) => Math.min(1, Math.max(0, n))

// Keep hit areas separate. A group opens an ordered list instead of hiding coincident points.
function clusters(row: Item[], position: (t: number) => number, width: number) {
  const groups: { at: number; events: Item[] }[] = []
  for (const e of row) {
    const at = Math.max(23, Math.min(position(e.utS!) * width, width - 23))
    const last = groups.at(-1)
    if (last && at - last.at < 46) last.events.push(e)
    else groups.push({ at, events: [e] })
  }
  return groups
}

export default function Chart(props: ChartProps) {
  const { data, items, mission, selected, reference, prep, range, move, pick, inspect, inspected, focusPair } = props
  const day = data.calendar === 'earth' ? 86400 : KERBIN_DAY_SECONDS
  const year = day * (data.calendar === 'earth' ? 365 : KERBIN_YEAR_DAYS)
  const { rail, setRail, toggle, expanded } = props
  const lanes = focusPair ? focusPair.map(e => data.lanes.find(l => l.id === e.missionId)!)
    : data.lanes.filter(l => !mission || mission === l.id)
  const { from, span } = range
  const position = (ut: number) => (ut - from) / span
  const within = (t?: number) => t !== undefined && t >= from && t <= from + span
  const inside = (e: Item) => e.utS !== undefined && e.utS <= from + span && e.utS + (e.durationS ?? 0) >= from
  const date = (ut: number) => stamp(ut, data.calendar)
  const ruler = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)
  useLayoutEffect(() => {
    const node = ruler.current!
    const observer = new ResizeObserver(() => setWidth(node.clientWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const divisions = Math.max(2, Math.floor(width / 76))
  const step = [60, 120, 180, 300, 600, 900, 1800, 3600, 7200, 21600, 86400, 432000, 864000, 2160000, 8640000]
    .find(v => v >= span / divisions) ?? year
  const ticks: number[] = []
  for (let t = Math.ceil(from / step) * step; t <= from + span; t += step) ticks.push(t)
  const showRef = !focusPair && reference !== undefined && within(reference) &&
    position(reference) * width >= 32 && (1 - position(reference)) * width >= 32
  const labels = showRef ? [...ticks.filter(t => Math.abs(t - reference!) * width / span > 58), reference!].sort((a, b) => a - b) : ticks
  const tickLabel = (t: number) => span > day && step >= day ? date(t).date : date(t).time
  const labelMargin = span > day ? 35 : 23
  const visibleTicks = labels.filter(t => (1 - position(t)) * width >= labelMargin && position(t) * width >= labelMargin)
  // Narrow windows may have no aligned ticks. Put boundary labels inside the track.
  const ends = width < 280 && visibleTicks.length < 2
  const hints = (focusPair || props.actions).filter(e => e.utS !== undefined && e.utS - prep <= from + span && e.utS + (e.durationS ?? 0) >= from)
  const warns = hints.flatMap((e, i) => hints.slice(i + 1).map(b => conflict(e, b, prep))).filter(c => c && c.kind !== 'uncertain' && c.to >= from && c.from <= from + span)
  function interval(a: number, b: number) {
    const start = clamp(position(a))
    return { left: pct(start), width: pct(clamp(position(b)) - start) }
  }
  function zoom(next: number) {
    const anchor = within(inspected) ? inspected! : from + span / 2
    move({ from: anchor - position(anchor) * next, span: next })
  }
  const display = span === year ? '1 year' : length(span)
  const lines = <>
    {ticks.map(t => <i key={t} className="gridline" style={{ left: pct(position(t)) }} />)}
    {warns.map((c, i) => c && <i key={i} className="collision" style={interval(c.from, c.to)} />)}
    {within(reference) && <i className="ref-line" style={{ left: pct(position(reference!)) }} />}
    {within(inspected) && <i className="inspect-line" style={{ left: pct(position(inspected!)) }} />}
  </>
  return <section className={'gantt' + (focusPair ? ' closeup' : '')} aria-label={focusPair ? 'Attention window' : 'Mission lanes'}
    data-rail={focusPair ? undefined : rail} data-start={from} data-span={span}>
    {!focusPair && <div className="chart-tools flex">
      <button title="Previous window" aria-label="Previous window" onClick={() => move({ span, from: from - span / 2 })}><ChevronLeftRounded /></button>
      <button title="Return to manual time" aria-label="Return to manual time" disabled={reference === undefined}
        onClick={() => { move({ span, from: reference! - span / 9 }); inspect() }}><CenterFocusStrongRounded />Reference</button>
      <button title="Next window" aria-label="Next window" onClick={() => move({ span, from: from + span / 2 })}><ChevronRightRounded /></button>
      <span className="range muted">{date(from).date} · {date(from).time} – {date(from + span).date !== date(from).date && date(from + span).date + ' '}{date(from + span).time}</span>
      <div className="spacer" />
      <button title="Zoom out" aria-label="Zoom out" disabled={span >= year} onClick={() => zoom(Math.min(span * 2, year))}><RemoveRounded /></button>
      <select aria-label="Time range" value={span} onChange={e => zoom(Number(e.target.value))}>
        {![600, 2700, 10800, day, year].includes(span) && <option value={span}>{display}</option>}
        <option value={600}>10 min</option><option value={2700}>45 min</option><option value={10800}>3 h</option><option value={day}>1 day</option><option value={year}>1 year</option>
      </select>
      <button title="Zoom in" aria-label="Zoom in" disabled={span <= 300} onClick={() => zoom(Math.max(300, span / 2))}><AddRounded /></button>
      {toggle && <button className="maximize" onClick={toggle} title={expanded ? 'Restore chart' : 'Maximize chart'}
        aria-label={expanded ? 'Restore chart' : 'Maximize chart'} aria-pressed={expanded}>
        {expanded ? <CloseFullscreenRounded /> : <OpenInFullRounded />}</button>}
    </div>}
    {inspected !== undefined && !focusPair && <button className="inspection" onClick={() => inspect()}>Inspecting {date(inspected).date} {date(inspected).time} · Clear</button>}
    <div className="lane-scroll" data-scroll={focusPair ? 'pair' : 'chart'} tabIndex={0} aria-label="Time-scaled missions">
      <div className="lane ruler">
        {focusPair ? <strong className="lane-name">Action</strong> :
          <div className="rail-head flex">
            <button aria-label={rail ? 'Collapse mission rail' : 'Restore mission rail'}
              title={rail ? 'Collapse mission rail' : 'Restore mission rail'} onClick={() => setRail(rail ? 0 : -1)}>
              {rail ? <KeyboardDoubleArrowLeftRounded /> : <KeyboardDoubleArrowRightRounded />}
            </button>
            {rail > 0 && <>
              <button className="mission-filter" aria-label="Filter missions and events" onClick={props.filters}>Missions<FilterListRounded /></button>
              <button className="adjust" aria-label="Narrow mission rail" title="Narrow mission rail" disabled={rail === 1} onClick={() => setRail(rail - 1)}><RemoveRounded /></button>
              <button className="adjust" aria-label="Widen mission rail" title="Widen mission rail" disabled={rail === 3} onClick={() => setRail(rail + 1)}><AddRounded /></button>
            </>}
          </div>}
        <div className="track" ref={ruler}>
          {(ends ? [from, from + span] : visibleTicks).map(t =>
            <button key={t} style={ends ? t === from ? { left: 0, transform: 'none' } : { right: 0, transform: 'none' } : { left: pct(position(t)) }} className={reference === t ? 'ref-tick' : ''}
              title={'Inspect ' + date(t).date + ' ' + date(t).time} onClick={() => inspect(t)}>{tickLabel(t)}</button>)}
        </div>
      </div>
      {lanes.map((lane, index) => {
        const all = focusPair ? [focusPair[index]!] : items.filter(e => e.missionId === lane.id)
        const row = all.filter(inside).sort((a, b) => a.utS! - b.utS!)
        const visible = row.filter(e => e.id !== 'cruise')
        const groups = clusters(visible, position, width)
        const fit = () => {
          const times = all.flatMap(e => e.utS === undefined ? [] : [e.utS, e.utS + (e.durationS ?? 0)])
          const min = lane.startUT ?? Math.min(...times)
          const max = lane.endUT ?? Math.max(...times)
          if (Number.isFinite(min) && Number.isFinite(max)) move({ from: min, span: Math.max(600, max - min) })
        }
        return <div key={focusPair?.[index]?.id ?? lane.id} className={'lane' + (all.some(e => e.id === selected) ? ' highlighted' : '')}>
          <button className="lane-name" aria-label={focusPair ? 'Select ' + all[0]!.title : 'Fit ' + lane.title} title={(focusPair ? 'Inspect ' : 'Fit ') + lane.title}
            onClick={() => focusPair ? pick(all) : fit()}>
            <Portrait data={data} mission={lane.id} />
            {!rail && !focusPair && <strong>{data.lanes.indexOf(lane) + 1}</strong>}
            <span className="mission-label">{focusPair ? all[0]?.title : lane.title}
              {!focusPair && <small>{all.some(e => e.id === 'cruise') ? '1 year in cruise' : all.length + (all.length === 1 ? ' event' : ' events')}</small>}</span>
            {!focusPair && <FilterCenterFocusRounded />}
          </button>
          <div className="track">{lines}
            {!focusPair && lane.startUT !== undefined && <i className="span" style={interval(lane.startUT, lane.endUT!)} />}
            {visible.map(e => {
              const t = e.utS!
              const alert = attention(e)
              const hit = alert && hints.some(b => conflict(e, b, prep))
              return <div key={e.id} data-selected={selected === e.id || undefined} className={'glyphs ' + (hit ? 'warn' : alert ? 'action' : e.status)}>
                {alert && prep > 0 && <i className="prepare" style={interval(t - prep, t)} />}
                {!!e.durationS && <i className="bar" style={interval(t, t + e.durationS)} />}
                {within(t) && <i className={'pin ' + (e.durationS === 0 ? 'point' : e.durationS === undefined ? 'unknown' : '')} style={{ left: pct(position(t)) }} />}
              </div>
            })}
            {groups.map(({ at, events }, index) => {
              const first = events[0]!
              const grouped = events.length > 1
              const isSelected = events.some(e => e.id === selected)
              const hit = events.some(e => attention(e) && hints.some(b => conflict(e, b, prep)))
              const space = (groups[index + 1]?.at ?? width + 1) - at - 2
              const name = grouped ? events.length + ' events' : first.title
              const short = space < 128 && !grouped
              const label = short && name === 'Course correction' ? 'Correction'
                : short && name === 'Relay release' ? 'Release' : name
              return <button key={first.id} className={'marker' + (hit ? ' warn' : '')} aria-pressed={isSelected}
                data-marker={first.id} style={{ left: at - 22 }} onClick={() => pick(events)}
                title={events.map(e => e.title + ' · ' + date(e.utS!).time).join(', ')}
                aria-label={lane.title + ', ' + name + ', ' + date(first.utS!).time}>
                {grouped && <b>{events.length}</b>}
                {!focusPair && space > (hit ? 49 : 65) && <span style={{ maxWidth: space }}>
                  {hit ? space > 82 && <WarningAmberRounded /> : attention(first) && <BoltRounded />}
                  <span>{label}</span></span>}
              </button>
            })}
          </div>
        </div>
      })}
    </div>
    {!focusPair && <div className="legend flex"><span><i className="line-key" />Reference</span><span><i className="bar-key" />Intervention</span>
      <span><i className="point-key" />Milestone</span><span><i className="open-key" />Unknown duration</span>
      {prep > 0 && <span><i className="prep-key" />Preparation</span>}<span className="warn"><WarningAmberRounded />Overlap</span></div>}
  </section>
}
