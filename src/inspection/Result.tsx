import { useState } from 'react'
import { Button } from '@mui/material'
import { dateTime } from '../timeline/clock'
import { boundedPercent, distance, pathRate } from '../utils/formatPathMetrics'
import type { Hop, Inspection } from './evaluate'
import { InspectionMap } from './Map'
import { compactTime, type Point } from './session'
import './result.css'

const modes = { direct: 'Direct', forced: 'Forced chain', best: 'Best path', network: 'Automatic network' }

function condition(link: Hop) {
  if (link.unavailable) return 'Geometry unavailable'
  if (link.status === 'blocked') return 'Blocked by ' + link.blockerNames.join(', ')
  if (link.status === 'unknown') return 'Local visibility unknown'
  if (link.status === 'out-of-range') return 'Out of range'
  if (link.status === 'marginal') return 'At modeled limit'
  return 'Available'
}

function LinkDetails({ link, kerbalism }: { link: Hop; kerbalism: boolean }) {
  return <>
    <strong>{condition(link)}</strong>
    {!link.unavailable && <>
      <div>{distance(link.distanceM)} · {boundedPercent(link.strength)} signal</div>
      <div>Maximum range {distance(link.maximumRangeM)}</div>
      {kerbalism && <div>Science rate {pathRate(link.science)}</div>}
    </>}
  </>
}

function Route({ result, hop, select }: { result: Inspection; hop: number; select: (index: number) => void }) {
  const { hops, direct, mode, choice, kerbalism, weakest, bottleneck } = result
  const selected = hops[hop]
  return <section className="inspection-route" aria-label="Path details">
    <h4>{mode === 'direct' ? 'Direct link' : choice === 'none' ? 'Attempted path' : 'Selected path'}</h4>
    {!hops.length && <p>No path selected. See the direct comparison below.</p>}
    {hops.map((link, index) => <button key={link.id} aria-label={'Hop ' + (index + 1) + ' · ' + link.name}
      aria-pressed={index === hop} onClick={() => select(index)}>
      <span>{index + 1}</span><b>{link.name}</b>
      {hops.length > 1 && <span>{link.unavailable ? 'Unknown' : boundedPercent(link.strength)}</span>}
    </button>)}
    {selected && <div className="inspection-link" aria-live="polite">
      <LinkDetails link={selected} kerbalism={kerbalism} />
    </div>}
    {weakest !== null && <div>Weakest signal · Hop {weakest + 1}</div>}
    {kerbalism && bottleneck !== null && <div>Rate bottleneck · Hop {bottleneck + 1}</div>}
    {mode !== 'direct' && choice !== 'direct' && <div className="inspection-baseline">
      <h4>Direct comparison</h4>
      <div>{direct.name}</div>
      <LinkDetails link={direct} kerbalism={kerbalism} />
    </div>}
  </section>
}

export default function Result({ point, recheck, verification }: {
  point: Point; recheck: () => void; verification: 'idle' | 'pending' | 'verified'
}) {
  const [hop, select] = useState(0)
  const { mission, event, result, record: { campaign } } = point
  const { calendar } = campaign.system
  const { utS, scene, strength, distanceM, science, kerbalism, efficiency, mode } = result
  const [first] = scene.chain
  const last = scene.chain.at(-1)!
  const direction = result.hops.length
    ? [first!.label, ...result.hops.map(link => scene.chain.find(node => node.id === link.to)!.label)]
    : [first!.label, last.label]
  return <article className="inspection-result">
    <div className="inspection-source">
      <div><small>{campaign.name} › {mission.title}</small><h3>{event.title}</h3></div>
      <div><small>Saved start · {calendar === 'kerbin' ? 'Kerbin' : 'Earth'} calendar</small>
        <strong>{compactTime(utS, calendar)}</strong></div>
    </div>
    <div className="inspection-summary">
      <div className="inspection-direction">
        <small>Attached Signals · {result.systemName} · {result.profile} · {modes[mode]}</small>
        <h3>{direction.join(' → ')}</h3>
        <strong role="status" className={result.status === 'Modeled available' ? 'is-available' : 'is-caution'}>{result.status}</strong>
      </div>
      <div className="inspection-numbers">
        <div><small>Signal strength</small><strong className="inspection-strength">{strength === null ? 'Unknown' : boundedPercent(strength)}</strong></div>
        <div><small>Path distance</small><strong>{distanceM === null ? 'Unknown' : distance(distanceM)}</strong></div>
        {kerbalism && <div><small>Science rate</small><strong>{pathRate(science)}</strong></div>}
      </div>
    </div>
    {scene.circular && <strong className="is-caution">Circular reference orbits · approximate positions</strong>}
    {result.unchecked.map(message => <div key={message} className="is-caution">{message}</div>)}
    <div className="inspection-caption">Read-only estimate. The event sets the time only. A release does not add a relay.</div>
    <div className="inspection-view">
      <InspectionMap result={result} hop={hop} selectHop={select} />
      <Route result={result} hop={hop} select={select} />
    </div>
    <details className="inspection-assumptions">
      <summary>Exact time &amp; assumptions</summary>
      <div className="inspection-recheck">
        <Button variant="outlined" aria-disabled={verification === 'pending'} onClick={recheck}
          sx={{ minHeight: 44, minWidth: 110 }}>Recheck</Button>
        <span role="status">{verification === 'pending' ? 'Checking…' : verification === 'verified' ? 'Up to date.' : ''}</span>
      </div>
      <p>This estimate uses the last verified event and attached plan.</p>
      <p>{dateTime(utS, calendar)} · UT {utS} s · {event.status} event</p>
      <p>Attached plan time · UT {result.authoredUT} s. Only this inspection uses the saved event start.</p>
      {distanceM !== null && <p>Path distance · {distanceM} m</p>}
      <p>{result.overrides} orbital overrides · Range ×{result.rangeMultiplier} · Occlusion ×{result.occlusionFactor}
        {kerbalism && <> · Damping exponent {result.dampingExponent}{efficiency !== null && <> · Efficiency {boundedPercent(efficiency)}</>}</>}</p>
      {scene.chain.map((node, i) => <div key={node.id}>{node.label} · {node.role} · {result.loadouts[i]}</div>)}
      {result.unavailableEdges > 0 && <p className="is-caution">Links without available geometry · {result.unavailableEdges}</p>}
      <p>Links use 3D positions. The XY map enlarges markers and draws illustrative tracks with parents held still.
        Body endpoints cannot verify a vessel’s local horizon. This model cannot confirm deployment or in-game connectivity.</p>
    </details>
  </article>
}
