import { useId, type ReactElement, type ReactNode } from 'react'
import { Box, Button, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material'
import RotateRightRounded from '@mui/icons-material/RotateRightRounded'
import { SignalSection } from './SignalEnvelope'
import type { LinkStatus, RelayNetworkInput, RelayResult } from '../utils/relay'
import { WEAK_SURFACE_SIGNAL } from '../utils/relay'

interface RelayDiagramProps {
  input: RelayNetworkInput
  result: Extract<RelayResult, { status: 'success' }>
  bodyName: string
  bodyColor: string
  kerbalism?: boolean
  network?: boolean
  surfaceDetails?: ReactNode
  onRotate: () => void
}

const tau = Math.PI * 2
const linkColors: Record<LinkStatus, string> = {
  available: '#8fcdbd', marginal: '#e7bd7b', blocked: '#c1808c', 'out-of-range': '#c1808c',
}
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const signalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const signalPercent = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${signalFormat.format(value * 100)}%`
const linkNames: Record<LinkStatus, string> = {
  available: 'available', marginal: 'at a blocking or range limit', blocked: 'blocked by the body', 'out-of-range': 'beyond antenna range',
}

/** Merge footprint intervals so overlapping caps do not hide narrow gaps. */
function coverageIntervals(angles: readonly number[], halfAngle: number): [number, number][] {
  if (halfAngle <= 0) return []
  if (halfAngle >= Math.PI) return [[0, tau]]
  const intervals: [number, number][] = []
  for (const angle of angles) {
    const center = ((angle % tau) + tau) % tau
    const start = center - halfAngle
    const end = center + halfAngle
    if (start < 0) intervals.push([0, end], [start + tau, tau])
    else if (end > tau) intervals.push([start, tau], [0, end - tau])
    else intervals.push([start, end])
  }
  intervals.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const interval of intervals) {
    const last = merged.at(-1)
    if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1])
    else merged.push([...interval])
  }
  return merged
}

export default function RelayDiagram({ input, result, bodyName, bodyColor, kerbalism = false, network = false, surfaceDetails, onRotate }: RelayDiagramProps) {
  const compact = useMediaQuery(network ? '(max-height: 500px)' : '(max-width: 599px), (max-height: 500px)')
  const prefix = useId().replace(/:/g, '')
  const width = compact ? 320 : network ? 330 : 480
  const height = compact ? 118 : 270
  const centerX = width / 2
  const centerY = compact ? 52 : 128
  const orbitRadius = compact ? 42 : 107
  const scale = orbitRadius / result.orbitRadiusM
  const bodyRadius = input.body.radiusM * scale
  const occlusionRadius = bodyRadius * input.occlusionFactor
  const stationAngle = input.stationLongitudeDeg * Math.PI / 180
  const station = {
    x: centerX + bodyRadius * Math.cos(stationAngle),
    y: centerY - bodyRadius * Math.sin(stationAngle),
  }
  const satellites = result.satellites.map(satellite => ({
    x: centerX + satellite.x * scale,
    y: centerY - satellite.y * scale,
  }))
  const footprints = input.hasSurface && result.surfaceHalfAngleRad !== null
    ? coverageIntervals(result.satellites.map(satellite => satellite.angleRad), result.surfaceHalfAngleRad)
    : []
  const strokeWidth = compact ? 1.5 : 2
  const markerRadius = compact ? 5.5 : 7.5
  const pointOnBody = (angle: number) => ({
    x: centerX + bodyRadius * Math.cos(angle),
    y: centerY - bodyRadius * Math.sin(angle),
  })
  const signalDetails = (raw: number, damped: number) => `Signal strength ${signalPercent(raw)} (raw CommNet).${kerbalism ? ` Transmission efficiency ${signalPercent(damped)} (Kerbalism science-rate factor).` : ''}`

  const hint = (description: string, marker: ReactElement, key: string | number) =>
    network ? <Tooltip key={key} describeChild title={<span>{description}</span>}>{marker}</Tooltip> : marker
  const rotate = <Button size="small" aria-label="Rotate relays" onClick={onRotate} startIcon={<RotateRightRounded sx={{ fontSize: '15px !important' }} />}
    sx={{ minHeight: 34, px: .5, py: .25, fontSize: 12, textTransform: 'none', whiteSpace: 'nowrap', '& .MuiButton-startIcon': { mr: .25 } }}>Rotate relays</Button>
  const surfaceStatus = !input.hasSurface ? 'No surface'
    : result.stationLinks.some(link => link.status === 'available') ? (result.bestStationSignalStrength ?? 0) < WEAK_SURFACE_SIGNAL ? 'Weak' : 'Available'
      : result.stationLinks.some(link => link.status === 'marginal') ? 'At limit' : 'Unavailable'

  return <Box component={network ? "section" : "div"} sx={{ m: 0, minWidth: 0, width: '100%', ...(network ? { display: 'grid', gap: .75, containerType: 'inline-size' } : {}) }}>
    {network && <Box>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .5 }}>
        <SignalSection number={3}>Relay geometry</SignalSection>
        {rotate}
      </Stack>
      <Typography sx={{ color: 'text.secondary', fontSize: 12 }}>View through the equator</Typography>
    </Box>}
    <Box component="figure" sx={network ? { m: 0, display: 'grid', alignItems: 'center', gap: .75, gridTemplateColumns: 'minmax(0, 1fr)',
      '@container (min-width: 440px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(140px, .55fr)' } } : { m: 0 }}>
    <Box component="svg" role="img" aria-label={`${bodyName} equatorial relay diagram`} aria-describedby={`${prefix}-description`}
      viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet"
      sx={{ display: 'block', width: '100%', height: compact ? 100 : network ? { xs: 195, sm: 227 } : 250, minHeight: 100, maxHeight: 260, overflow: 'hidden' }}>
      {!network && <title>{`${bodyName} circular relay constellation`}</title>}
      <desc id={`${prefix}-description`}>{input.satelliteCount} equally spaced relays in a circular orbit above {bodyName}'s equator, {format.format(input.altitudeM / 1000)} km above the surface. Body and orbit sizes use the same scale. Lines show which nearby relays can communicate. Green surface arcs mark the parts of the equator that can reach a relay; they do not show whole-surface coverage or a route home.{input.occlusionFactor < 1 ? ` The dashed inner circle is the radio-blocking radius, ${input.occlusionFactor} times the body's radius.` : ''}</desc>
      <circle cx={centerX} cy={centerY} r={orbitRadius} fill="none" stroke="#647e9d" strokeOpacity={.5} strokeDasharray="3 5" strokeWidth={1} />
      {result.neighborLinks.map(link => {
        const from = satellites[link.fromIndex]
        const to = satellites[link.toIndex]
        if (!from || !to) return null
        const detail = `Relay ${link.fromIndex + 1} ↔ ${link.toIndex + 1}: ${linkNames[link.status]}; ${format.format(link.distanceM / 1000)} km apart. Radio path clearance from the blocking radius: ${format.format(link.clearanceM / 1000)} km (negative is inside). ${signalDetails(link.signalStrength, link.dampedStrength)}`
        const key = `${link.fromIndex}-${link.toIndex}`
        return hint(detail, <line key={key} aria-description={network ? detail : undefined} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
          stroke={linkColors[link.status]} strokeWidth={strokeWidth} strokeOpacity={link.status === 'available' || link.status === 'marginal' ? .9 : .65}
          strokeDasharray={link.status === 'blocked' ? '5 4' : link.status === 'out-of-range' ? '2 4' : undefined}
          data-relay-link="neighbor" data-from-index={link.fromIndex} data-to-index={link.toIndex} data-link-status={link.status} data-raw-signal={link.signalStrength} data-damped-signal={link.dampedStrength}>
          {!network && <title>{detail}</title>}
        </line>, key)
      })}
      <circle cx={centerX} cy={centerY} r={bodyRadius} fill="#101b2f" fillOpacity={.85} />
      <circle cx={centerX} cy={centerY} r={bodyRadius} fill={bodyColor} fillOpacity={.18} stroke={bodyColor} strokeWidth={1.25} strokeOpacity={.8} data-relay-body-radius={input.body.radiusM} />
      {input.occlusionFactor < 1 && <circle cx={centerX} cy={centerY} r={occlusionRadius} fill="none" stroke="#b7c6d9" strokeWidth={1} strokeDasharray="3 3" strokeOpacity={.8} data-relay-occlusion-factor={input.occlusionFactor} />}
      {bodyRadius > (compact ? 24 : 34) && <text x={centerX} y={centerY + 3} textAnchor="middle" fill="#c9d5e5" fontSize={compact ? 9 : 12}
        textLength={bodyName.length * (compact ? 5 : 6.5) > bodyRadius * 1.6 ? bodyRadius * 1.6 : undefined} lengthAdjust="spacingAndGlyphs">{bodyName}</text>}
      {footprints.map(([start, end], index) => {
        const fullCircle = end - start >= tau
        const startPoint = pointOnBody(start)
        const endPoint = pointOnBody(end)
        const coverageStroke = Math.min(compact ? 2.5 : 3.5, Math.max(.5, bodyRadius * .1))
        return fullCircle
          ? <circle key={index} cx={centerX} cy={centerY} r={bodyRadius} fill="none" stroke="#8fcdbd" strokeWidth={coverageStroke} data-relay-coverage="true" />
          : <path key={index} d={`M ${startPoint.x} ${startPoint.y} A ${bodyRadius} ${bodyRadius} 0 ${end - start > Math.PI ? 1 : 0} 0 ${endPoint.x} ${endPoint.y}`} fill="none" stroke="#8fcdbd" strokeWidth={coverageStroke} strokeLinecap="butt" data-relay-coverage="true" />
      })}
      {input.hasSurface && result.stationLinks.filter(link => link.status === 'available' || link.status === 'marginal').map(link => {
        const satellite = satellites[link.satelliteIndex]
        if (!satellite) return null
        const detail = `Surface craft → relay ${link.satelliteIndex + 1}: ${linkNames[link.status]}; ${format.format(link.distanceM / 1000)} km apart. ${signalDetails(link.signalStrength, link.dampedStrength)}`
        return hint(detail, <line key={link.satelliteIndex} aria-description={network ? detail : undefined} x1={station.x} y1={station.y} x2={satellite.x} y2={satellite.y}
          stroke={link.status === 'marginal' ? '#e7bd7b' : '#73c8fa'} strokeWidth={strokeWidth} strokeDasharray="2 3" strokeOpacity={.9}
          data-relay-station-link={link.satelliteIndex} data-link-status={link.status} data-raw-signal={link.signalStrength} data-damped-signal={link.dampedStrength}>
          {!network && <title>{detail}</title>}
        </line>, link.satelliteIndex)
      })}
      {input.hasSurface && <g transform={`translate(${station.x} ${station.y})`} data-relay-station="true">
        <path d="M 0 -4.5 L 4.5 0 L 0 4.5 L -4.5 0 Z" fill="#73c8fa" stroke="#101b2f" strokeWidth={1} />
        {!network && <title>{`Example surface craft on the equator at longitude ${format.format(input.stationLongitudeDeg)}°`}</title>}
      </g>}
      {satellites.map((satellite, index) => <g key={index} transform={`translate(${satellite.x} ${satellite.y})`} data-relay-satellite={index}>
        <circle r={markerRadius} fill="#172d42" stroke="#b3e3ff" strokeWidth={1.2} />
        <text y={.5} dominantBaseline="central" textAnchor="middle" fill="#e9f5ff" fontSize={compact ? 8 : 10} fontWeight={500}>{index + 1}</text>
        {!network && <title>{`Relay ${index + 1}`}</title>}
      </g>)}
    </Box>
    <Box component="figcaption" sx={network ? { minWidth: 0 } : { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', columnGap: .5, rowGap: .25, minWidth: 0 }}>
      {network ? <Typography sx={{ fontSize: 12, mb: .5 }}>Link legend</Typography> : <>
        <Typography sx={{ fontSize: 12, lineHeight: 1.35, color: 'text.secondary' }}>View through the equator</Typography>
        {rotate}
      </>}
      <Stack direction="row" sx={{ gridColumn: '1 / -1', flexWrap: 'wrap', gap: { xs: .75, sm: 1.25 }, alignItems: 'center',
        ...(network ? { '@container (min-width: 440px)': { flexDirection: 'column', alignItems: 'flex-start', gap: .65 } } : {}) }}>
        {[
          ['#8fcdbd', 'Available', false], ['#e7bd7b', 'At limit', false], ['#c1808c', 'Blocked / too far', true],
          ...(input.hasSurface ? [['#73c8fa', 'Surface craft', true]] : []),
        ].map(([color, label, dashed]) => <Stack key={String(label)} direction="row" sx={{ alignItems: 'center', gap: .4 }}>
          <Box component="span" aria-hidden="true" sx={{ width: 10, height: 0, borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${String(color)}`, flexShrink: 0 }} />
          <Typography sx={{ fontSize: 11, lineHeight: 1.35, color: 'text.secondary', whiteSpace: 'nowrap' }}>{label}</Typography>
        </Stack>)}
      </Stack>
      {input.occlusionFactor < 1 && <Typography sx={{ gridColumn: '1 / -1', mt: .25, fontSize: 11.5, lineHeight: 1.35, color: 'text.secondary' }}>Dashed boundary: {input.occlusionFactor}× body radius</Typography>}
      {network && <Box sx={{ mt: 1, px: 1, py: .65, bgcolor: '#73c8fa0b', border: '1px solid', borderColor: 'divider', borderRadius: .75 }}>
        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>Surface link at this rotation</Typography>
        <Typography component="output" data-testid="relay-rotation-status" sx={{ fontSize: 15, fontWeight: 650, color: surfaceStatus === 'Available' ? 'success.light' : surfaceStatus === 'No surface' ? 'text.secondary' : 'warning.light' }}>{surfaceStatus}</Typography>
        {surfaceDetails}
      </Box>}
    </Box>
    </Box>
  </Box>
}
