import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import SatelliteAlt from '@mui/icons-material/SatelliteAlt'
import CenterFocusStrong from '@mui/icons-material/CenterFocusStrong'
import ZoomIn from '@mui/icons-material/ZoomIn'
import TouchApp from '@mui/icons-material/TouchApp'
import Keyboard from '@mui/icons-material/Keyboard'
import type { ActionPage } from '../components/contextActions/model'
import type { Vector3 } from '../types/orbital'

export const params = new URLSearchParams(location.search)
export const variant = params.get('design') === 'b' ? 'b' : params.get('design') === 'control' ? 'control' : 'a'
type XY = Pick<Vector3, 'x' | 'y'>
export interface Candidate {
  parent: string
  date: string
  radius: string
  angle: string
  problem?: string
  period?: string
  projected?: { point: Vector3; origin: Vector3; radiusM: number }
  edit(): void
}
export interface Projection {
  worldAt(p: XY): Vector3
  project(p: Vector3): XY
  scale: number
  evaluate(p: XY): Candidate
  move(p: XY, zoom: boolean): void
  numeric(): void
}
export interface LocationPage extends ActionPage {
  guide?: ReactNode
  accept?: () => void
}

export function running() {
  return !!document.querySelector('[data-testid="signal-inspection"][data-playing="true"]')
}

export function startPick(arm: () => void, numeric: () => void): LocationPage {
  return { title: 'Place orbital relay', detail: 'Circular prograde orbit',
    commands: [
      { key: 'pick-point', label: 'Pick on map', icon: TouchApp, run: arm },
      { key: 'type', label: 'Enter coordinates', icon: Keyboard, run: numeric },
    ] }
}

// Resolve once, in client CSS pixels, in the same commit as the hit test.
// No screen-space recomputation when choosing the command or editing a field.
export function locate(svg: SVGSVGElement, p: Projection, x: number, y: number): LocationPage | undefined {
  const matrix = svg.getScreenCTM()
  if (!matrix || running()) return
  const at = new DOMPoint(x, y).matrixTransform(matrix.inverse())
  const box = svg.viewBox.baseVal
  if (!(at.x >= 0 && at.y >= 0 && at.x <= box.width && at.y <= box.height && p.scale > 0)) return
  const world = p.worldAt(at)
  if (![world.x, world.y].every(Number.isFinite)) return
  const item = p.evaluate(world)
  const preview = variant === 'b'
  const { projected, problem, radius, angle, date, parent, period, edit } = item
  const showOrbit = preview && projected
  const origin = showOrbit && p.project(showOrbit.origin)
  const pin = showOrbit ? p.project(showOrbit.point) : at
  const guide = createPortal(<g aria-hidden pointerEvents="none" data-spatial-guide=""
    data-x={world.x} data-y={world.y} data-scale={p.scale}>
    {origin && showOrbit && <circle cx={origin.x} cy={origin.y} r={showOrbit.radiusM * p.scale}
      fill="none" stroke="#90d5fd" strokeWidth="1.5" strokeDasharray="5 5" />}
    <circle cx={pin.x} cy={pin.y} r={preview ? 7 : 4} stroke={problem ? '#ffae98' : '#b3e3ff'}
      strokeWidth="2" fill="#101c2c" />
    {problem && <path transform={'translate(' + pin.x + ' ' + pin.y + ')'}
      d="M-5 -5L5 5M5 -5L-5 5" stroke="#ffae98" strokeWidth={2} />}
  </g>, svg)
  const page: LocationPage = {
    guide, accept: problem ? undefined : edit,
    title: problem ? 'Choose a different point' : preview ? 'Proposed relay' : parent + ' orbit',
    detail: (preview || problem ? parent + ' · ' : '') + radius + ' Gm radius' + (preview ? ' · ' + angle + '°' : ''),
    description: problem ?? (preview ? date + '\nCircular prograde · Period ' + period + '\nClear of exclusions at this date' : date),
    commands: problem ? [{ key: 'retry', label: 'Choose another point', icon: TouchApp, run: () => {} }] :
      [{ key: 'place', label: preview ? 'Continue to editor' : 'Place orbital relay here', icon: SatelliteAlt, run: edit }],
  }
  if (params.get('tools') === '1') page.commands.push(
    { key: 'zoom', label: 'Zoom in here', icon: ZoomIn, run: () => p.move(at, true) },
    { key: 'center', label: 'Center view here', icon: CenterFocusStrong, run: () => p.move(at, false) })
  return page
}
