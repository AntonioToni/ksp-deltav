import { Box, Stack, Typography } from '@mui/material'
import type { PlanetaryReferenceResolver } from '../data/planetaryReferences'
import type { SignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import type { CelestialBody, PlanetPack } from '../types/planner'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS } from '../utils/gameTime'
import { bodyCharacteristics, positive, standardGravity } from '../data/bodyCharacteristics'
import { CommNetSection } from './CommNetSections'
import { commNetGap, commNetPanel, commNetType } from './commNetStyles'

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

interface Fact {
  label: string
  value: string
  detail?: string
}

function Facts({ facts }: { facts: Fact[] }) {
  return <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    columnGap: commNetGap.md, rowGap: commNetGap.sm, m: 0, mt: commNetGap.sm }}>
    {facts.map(({ label, value, detail }) => <Box key={label} sx={{ minWidth: 0 }}>
      <Typography component="dt" sx={{ ...commNetType.secondary, color: 'text.secondary' }}>{label}</Typography>
      <Typography component="dd" sx={{ ...commNetType.body, m: 0, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
        {value}
        {detail && <Box component="span" sx={{ display: 'block', ...commNetType.caption, fontWeight: 400, color: 'text.secondary' }}>{detail}</Box>}
      </Typography>
    </Box>)}
  </Box>
}

export default function RelayBodyCharacteristics({ body, pack, catalog, references }: {
  body: CelestialBody; pack: PlanetPack; catalog: SignalOrbitalCatalog; references: PlanetaryReferenceResolver
}) {
  const { type, gravity, escapeKmS, lowOrbitKm, orbit, periodS } = bodyCharacteristics(body, pack, catalog, references)
  const parent = body.parentId === null ? undefined : references.bodies.get(body.parentId)
  const physical: Fact[] = [
    { label: 'Body type', value: type },
    ...(parent ? [{ label: 'Parent body', value: parent.name }] : []),
    ...(body.kind !== 'star' ? [{ label: 'Atmosphere', value: body.hasAtmosphere ? 'Yes' : 'No' }] : []),
    { label: 'Landable surface', value: body.hasSurface ? 'Yes' : 'No' },
  ]
  if (positive(gravity) && positive(escapeKmS)) {
    physical.push(
      { label: body.hasSurface ? 'Surface gravity' : 'Gravity at reference radius',
        value: `${displayNumber(gravity, fixedDecimal)} m/s² - ${displayNumber(gravity / standardGravity, fixedDecimal)} g` },
      { label: body.hasSurface ? 'Escape velocity' : 'Escape velocity at reference radius',
        value: `${displayNumber(escapeKmS, fixedDecimal)} km/s` },
    )
  }
  if (positive(lowOrbitKm)) physical.push({ label: 'Reference low orbit altitude', value: `${displayNumber(lowOrbitKm)} km` })

  const kerbin = catalog.calendar === 'kerbin'
  const orbital: Fact[] = []
  if (positive(orbit?.semiMajorAxisM)) orbital.push({ label: 'Semi-major axis', value: `${displayNumber(orbit.semiMajorAxisM / 1000, whole, 1)} km` })
  if (positive(periodS)) orbital.push({
    label: 'Orbital period',
    value: `${displayNumber(periodS / (kerbin ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS))} d`,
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
    {(orbital.length > 0 || body.kind !== 'star') && <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: commNetGap.md }}>
      <CommNetSection>Orbital characteristics</CommNetSection>
      {orbital.length > 0 ? <Facts facts={orbital} />
        : <Typography sx={{ ...commNetType.secondary, color: 'text.secondary', mt: commNetGap.sm }}>Reference orbital data unavailable</Typography>}
    </Box>}
  </Stack>
}
