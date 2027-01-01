import { Fragment } from 'react'
import { Box } from '@mui/material'
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded'
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded'
import type { Vector3 } from '../../types/orbital'
import type { MapLocation } from '../contextActions/model'
import { projectWorld, spatialPoint, type Projection } from './spatialRelay'

/** Resolved once, at the inspection epoch. The editor takes over the same
 * unrounded draft only when the player explicitly continues. */
export interface RelayProposal {
  readonly previewingRelay: () => () => void
  readonly parent: string
  readonly origin: Vector3
  readonly date: string
  readonly radius: string
  readonly angle: string
  readonly result: { error: string } | { point: Vector3; radiusM: number; period: string; edit: () => void }
}

type Point = Pick<Vector3, 'x' | 'y'>

export function locateRelay(svg: SVGSVGElement, client: Point, projection: Projection,
  propose: (point: Point) => RelayProposal): MapLocation | undefined {
  const point = spatialPoint(svg, client, projection)
  if (!point) return
  const { parent, origin, date, radius, angle, result, previewingRelay } = propose(point)
  const center = projectWorld(origin, projection)
  const orbit = 'point' in result ? result : undefined
  const at = projectWorld(orbit?.point ?? point, projection)
  const matrix = svg.getScreenCTM()
  const pixel = matrix && new DOMPoint(at.x, at.y).matrixTransform(matrix)
  // Precision at extreme scales must never relocate an authored point.
  if (!pixel || !(Math.hypot(pixel.x - client.x, pixel.y - client.y) <= 1)) return

  const color = orbit ? '#84e6fc' : '#ffc478'
  const facts = [
    ['Radius', radius + ' from center'], ['Angle', angle],
    ...(orbit ? [['Period', orbit.period]] : []), ['Date', date],
  ]
  const error = 'error' in result ? result.error : undefined
  return {
    guide: <g pointerEvents="none" aria-hidden="true">
      {orbit && <circle cx={center.x} cy={center.y} r={orbit.radiusM * projection.scale}
        fill="none" stroke={color} strokeWidth={1.6} strokeDasharray="5 5" />}
      <circle data-testid="proposed-relay" cx={at.x} cy={at.y} r={7} fill="#0a1221" stroke={color} strokeWidth={2}
        data-x-m={orbit?.point.x} data-y-m={orbit?.point.y} />
      {orbit ? <circle cx={at.x} cy={at.y} r={3} fill={color} />
        : <path d={`M${at.x - 3} ${at.y - 3}l6 6m0 -6l-6 6`} stroke={color} strokeWidth={2} />}
    </g>,
    page: {
      title: orbit ? 'Proposed relay' : 'Choose another point',
      detail: parent + ' · Circular prograde orbit',
      description: <>
        <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0,1fr)',
          columnGap: 1.5, rowGap: .125, my: .75, fontVariantNumeric: 'tabular-nums' }}>
          {facts.map(([label, value]) => <Fragment key={label}>
            <dt>{label}</dt>
            <Box component="dd" sx={{ color: 'text.primary', m: 0 }}>{value}</Box>
          </Fragment>)}
        </Box>
        <Box role="status" sx={{ display: 'flex', alignItems: 'start', gap: .75,
          color: error ? 'warning.light' : 'success.light', '& svg': { fontSize: 18, mt: .125 } }}>
          {error ? <ErrorOutlineRounded /> : <CheckCircleOutlineRounded />}
          <span>{error ?? 'Outside planetary spheres of influence at this date.'}
            {error?.includes('sphere of influence') && ' Try System or zoom out.'}</span>
        </Box>
        {orbit && <div ref={previewingRelay}>Switching tabs closes this preview. Continue to edit or close to cancel.</div>}
      </>,
      commands: orbit ? [{ key: 'edit', label: 'Continue to editor', run: orbit.edit }] : [],
    },
  }
}
