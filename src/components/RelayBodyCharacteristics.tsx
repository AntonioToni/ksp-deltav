import { Box, ButtonBase, Stack, Typography } from '@mui/material'
import { planetPacks } from '../data/planetPacks'
import type { SignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import type { BodyKind, CelestialBody, PlanetPack } from '../types/planner'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS } from '../utils/gameTime'
import { deriveOrbitalPeriod } from '../utils/orbitalGeometry'
import { CommNetSection } from './CommNetSections'
import { commNetBodyNavigation, commNetGap, commNetPanel, commNetType } from './commNetStyles'

const bodyKinds: Record<BodyKind, string> = {
  star: 'Star', 'black-hole': 'Black hole', barycenter: 'Barycenter',
  wormhole: 'Wormhole', planet: 'Planet', moon: 'Moon',
}

// The orbital category in the pack does not always describe the body's composition.
const referenceTypes: Record<string, string | undefined> = {
  'stock:moho': 'Terrestrial planet', 'stock:eve': 'Terrestrial planet',
  'stock:kerbin': 'Terrestrial planet', 'stock:duna': 'Terrestrial planet',
  'stock:jool': 'Gas giant', 'opm:sarnus': 'Gas giant',
  'rss:mercury': 'Terrestrial planet', 'rss:venus': 'Terrestrial planet',
  'rss:earth': 'Terrestrial planet', 'rss:mars': 'Terrestrial planet',
  'rss:jupiter': 'Gas giant', 'rss:saturn': 'Gas giant',
  'rss:uranus': 'Ice giant', 'rss:neptune': 'Ice giant',
  'rss:ceres': 'Dwarf planet', 'rss:pluto': 'Dwarf planet', 'rss:vesta': 'Asteroid',
}

const standardGravity = 9.80665
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const fixedDecimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const eccentricity = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const small = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 })
const tiny = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 3 })

// Keep small nonzero values legible even when the ordinary display would round to zero.
function displayNumber(value: number, format = decimal, smallThreshold = .1) {
  const magnitude = Math.abs(value)
  if (magnitude > 0 && magnitude < smallThreshold) return (magnitude < .0001 ? tiny : small).format(value)
  return format.format(value)
}
const positive = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value > 0

interface Fact {
  label: string
  value: string
  detail?: string
  onSelect?: () => void
}

function Facts({ facts }: { facts: Fact[] }) {
  return <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    columnGap: commNetGap.md, rowGap: commNetGap.sm, m: 0, mt: commNetGap.sm }}>
    {facts.map(({ label, value, detail, onSelect }) => <Box key={label} sx={{ minWidth: 0 }}>
      <Typography component="dt" sx={{ ...commNetType.secondary, color: 'text.secondary' }}>{label}</Typography>
      <Typography component="dd" sx={{ ...commNetType.body, m: 0, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
        {onSelect ? <ButtonBase type="button" aria-label={`Select ${value}`} onClick={onSelect}
          sx={{ ...commNetBodyNavigation, mx: '-4px', alignItems: 'flex-start', fontWeight: 500, color: 'primary.light', maxWidth: '100%', overflowWrap: 'anywhere' }}>
          {value}
        </ButtonBase> : value}
        {detail && <Box component="span" sx={{ display: 'block', ...commNetType.caption, fontWeight: 400, color: 'text.secondary' }}>{detail}</Box>}
      </Typography>
    </Box>)}
  </Box>
}

export default function RelayBodyCharacteristics({ body, pack, catalog, onSelectParent }: {
  body: CelestialBody; pack: PlanetPack; catalog: SignalOrbitalCatalog; onSelectParent?: () => void
}) {
  const reference = catalog.bodies.find(candidate => candidate.id === body.id)
  const parent = pack.bodies.find(candidate => candidate.id === body.parentId)
  const referenceType = planetPacks.some(candidate => candidate.id === pack.id) ? referenceTypes[body.id] : undefined
  const lowOrbit = pack.nodes.find(node => node.bodyId === body.id && node.kind === 'orbit' && positive(node.altitudeKm))?.altitudeKm
  const physical: Fact[] = [
    { label: 'Body type', value: referenceType ?? bodyKinds[body.kind] },
    ...(parent ? [{ label: 'Parent body', value: parent.name, onSelect: onSelectParent }] : []),
    { label: 'Atmosphere', value: body.hasAtmosphere ? 'Yes' : 'No' },
    { label: 'Landable surface', value: body.hasSurface ? 'Yes' : 'No' },
  ]
  if (positive(reference?.radiusM) && positive(reference.gravitationalParameter)) {
    const radius = reference.radiusM
    const mu = reference.gravitationalParameter
    const gravity = mu / radius ** 2
    physical.push(
      { label: body.hasSurface ? 'Surface gravity' : 'Gravity at reference radius',
        value: `${displayNumber(gravity, fixedDecimal)} m/s² - ${displayNumber(gravity / standardGravity, fixedDecimal)} g` },
      { label: body.hasSurface ? 'Escape velocity' : 'Escape velocity at reference radius',
        value: `${displayNumber(Math.sqrt(2 * mu / radius) / 1000, fixedDecimal)} km/s` },
    )
  }
  if (positive(lowOrbit)) physical.push({ label: 'Reference low orbit altitude', value: `${displayNumber(lowOrbit)} km` })

  const orbit = reference?.orbit
  const period = positive(orbit?.periodS) ? orbit.periodS
    : deriveOrbitalPeriod(orbit?.semiMajorAxisM ?? NaN, catalog.bodies.find(candidate => candidate.id === body.parentId)?.gravitationalParameter ?? NaN)
  const kerbin = catalog.calendar === 'kerbin'
  const orbital: Fact[] = []
  if (positive(orbit?.semiMajorAxisM)) orbital.push({ label: 'Semi-major axis', value: `${displayNumber(orbit.semiMajorAxisM / 1000, whole, 1)} km` })
  if (positive(period)) orbital.push({
    label: 'Orbital period',
    value: `${displayNumber(period / (kerbin ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS))} d`,
    detail: kerbin ? 'Kerbin days · 6 h each' : 'Earth days · 24 h each',
  })
  if (orbit?.inclinationDeg !== undefined && Number.isFinite(orbit.inclinationDeg)) orbital.push({ label: 'Orbital inclination', value: `${displayNumber(orbit.inclinationDeg)}°` })
  if (orbit?.eccentricity !== undefined && Number.isFinite(orbit.eccentricity)) orbital.push({ label: 'Orbital eccentricity', value: displayNumber(orbit.eccentricity, eccentricity, .01) })

  return <Stack component="section" aria-label="Reference characteristics" sx={{ ...commNetPanel, gap: commNetGap.md }}>
    <Box>
      <CommNetSection>Physical characteristics</CommNetSection>
      <Typography sx={{ ...commNetType.caption, color: 'text.secondary', mt: commNetGap.xs }}>Pack reference values</Typography>
      <Facts facts={physical} />
    </Box>
    <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: commNetGap.md }}>
      <CommNetSection>Orbital characteristics</CommNetSection>
      {orbital.length > 0 ? <Facts facts={orbital} />
        : <Typography sx={{ ...commNetType.secondary, color: 'text.secondary', mt: commNetGap.sm }}>Reference orbital data unavailable</Typography>}
    </Box>
  </Stack>
}
