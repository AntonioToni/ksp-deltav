import type { CelestialBody, DataSource } from '../types/planner'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS } from '../utils/gameTime'
import { bodyCharacteristics, positive, scientificValue, standardGravity } from './bodyCharacteristics'
import { kcalbelohGravitySource, kcalbelohSoiSource } from './kcalbelohPhysics'
import { kcalbelohConfigSource } from './kcalbelohReference'
import type { PlanetarySystem } from './planetarySystem'

export interface BodyFact {
  label: string
  value: string
  detail?: string
}

export interface BodySection {
  title: string
  facts: BodyFact[]
  notes: string[]
  sources: DataSource[]
  credit?: string
}

export interface BodyRecord {
  body: CelestialBody
  type: string
  physical: BodySection
  orbital: BodySection
  local?: BodySection
  differences: BodyFact[]
  summary: BodyFact[]
  summarySource: string
}

const missing = 'Unavailable'
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const precise = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 })
const rounded = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

function quantity(n: number | undefined, unit = '', format = decimal): string {
  if (n === undefined || !Number.isFinite(n)) return missing
  const magnitude = Math.abs(n)
  if (magnitude > 0 && magnitude < .0001) return scientificValue(n) + unit
  return (magnitude < .1 ? precise : format).format(n) + unit
}

const km = (metres?: number) => positive(metres) ? quantity(metres / 1000, ' km') : missing

// Only reviewed source objects reach this function. Imported metadata is plain text.
function links(...sources: (DataSource | undefined)[]) {
  const unique = new Map<string, DataSource>()
  for (const source of sources) {
    if (!source || !URL.canParse(source.url)) continue
    const url = new URL(source.url)
    if (url.protocol === 'https:' && !url.username && !url.password && !unique.has(url.href)) unique.set(url.href, source)
  }
  return [...unique.values()]
}

function physicalCredit(source?: DataSource) {
  switch (source?.id) {
    case 'stock-physical-reference': return 'KSPTOT'
    case 'rss-physical-reference': return 'RSS'
    case 'opm-official-configs': return 'OPM'
    case kcalbelohConfigSource.id: return 'Kcalbeloh'
  }
}

function orbitalSection(system: PlanetarySystem, body: CelestialBody, facts: ReturnType<typeof bodyCharacteristics>): BodySection {
  const { item, orbit, reviewed, periodS, parentMu } = facts
  const { references, catalog } = system
  const parent = body.parentId === null ? undefined : references.bodies.get(body.parentId)
  if (body.kind === 'wormhole' || !parent) return {
    title: 'Parent orbit', facts: [], sources: [],
    notes: [body.kind === 'wormhole' ? 'Not applicable · Wormholes have no modeled orbit.' : 'Not applicable · System root.'],
  }
  const earth = catalog.calendar === 'earth'
  const day = earth ? EARTH_DAY_SECONDS : KERBIN_DAY_SECONDS
  const source = (id?: string) => catalog.sources.find(s => s.id === id)
  const binary = item?.sourceId === kcalbelohConfigSource.id && (body.id === 'kcalbeloh:simetra' || body.id === 'kcalbeloh:simeht')
  const rows: BodyFact[] = [
    { label: 'Semi-major axis', value: km(orbit?.semiMajorAxisM) },
    { label: 'Orbital period', value: positive(periodS) ? quantity(periodS / day, earth ? ' Earth days' : ' Kerbin days') : missing,
      detail: positive(periodS) ? (earth ? '24 h per day' : '6 h per day') : undefined },
    { label: 'Inclination', value: quantity(orbit?.inclinationDeg, '°') },
    { label: 'Eccentricity', value: quantity(orbit?.eccentricity, '', precise) },
  ]
  const notes: string[] = []
  if (reviewed) notes.push('Stored elements use the ' + (earth ? 'Earth-equatorial B1950.0' : 'pack’s orbital') +
    ' frame. Semi-major axis a is measured from the parent’s center. Eccentricity is unitless.')
  if (positive(periodS)) {
    if (binary) notes.push(`Explicit binary period patch · ${periodS} s. This supersedes the ordinary two-body period.`)
    else notes.push(`Derived period · ${quantity(periodS, ' s')} using 2π√(a³/μ), with a in metres and ${parent.name}’s μ` +
      (positive(parentMu) ? ` of ${scientificValue(parentMu)} m³/s².` : '.'))
  }
  if (item?.periodSourceId) notes.push('RealisticStarSize patches Kerbol’s μ. The catalog recalculates this period with the patched value.')
  if (rows.some(row => row.value === missing)) notes.push('The active pack has no complete reviewed elements for the missing values in this parent orbit.')
  notes.push(...(item?.limitations ?? []))
  return {
    title: 'Orbit around ' + parent.name, facts: rows, notes,
    credit: item?.periodSourceId ? 'KSPTOT + Kcalbeloh' : physicalCredit(reviewed?.source),
    sources: links(source(item?.sourceId), source(item?.periodSourceId),
      item?.periodSourceId ? source('kcalbeloh-star-size-orbits') : undefined,
      binary ? source('kcalbeloh-orbit-periods') : undefined,
      earth ? source('signal-rss-orbital-epoch') : undefined),
  }
}

function localSection(system: PlanetarySystem, facts: ReturnType<typeof bodyCharacteristics>): BodySection {
  const { lowOrbitKm, reviewed, item } = facts
  const relay = reviewed?.relay
  const source = system.presetSource(relay)
  const notes = [
    positive(lowOrbitKm) ? 'Planning altitude above the reference radius, from the first positive low orbit in ' + system.pack.name + '.'
      : 'The pack has no positive low-orbit altitude for this body.',
  ]
  const floors = relay?.sourceId === 'commnet-kcalbeloh-bodies' || relay?.sourceId === 'commnet-rss-bodies'
  if (positive(relay?.sphereOfInfluenceM)) {
    notes.push('The relay preset gives sphere of influence as a radius from center. A configured radius takes precedence over ' +
      'the estimate a × (μ_body/μ_parent)^(2/5).' + (floors ? ' The estimate has lower bounds of 2R and R + 40 km.' : ''))
    if (item?.periodSourceId) notes.push('Network keeps the base relay clearance reference when Kerbol’s gravity changes.')
  } else notes.push('No reviewed relay sphere of influence is available.')
  return {
    title: 'Local space', credit: physicalCredit(reviewed?.source), notes,
    facts: [
      { label: 'Reference low orbit', value: positive(lowOrbitKm) ? quantity(lowOrbitKm, ' km') : missing },
      { label: 'Sphere of influence', value: km(relay?.sphereOfInfluenceM) },
    ],
    sources: links(source, floors ? kcalbelohSoiSource : undefined),
  }
}

export function referenceRecord(system: PlanetarySystem, body: CelestialBody, children: CelestialBody[]): Omit<BodyRecord, 'differences'> {
  const { pack, catalog, references } = system
  const facts = bodyCharacteristics(body, pack, catalog, references)
  const { item, reviewed, radiusM, mu, gravity, escapeKmS } = facts
  const parent = body.parentId === null ? undefined : references.bodies.get(body.parentId)
  const type = body.kind === 'moon' && parent ? 'Moon of ' + parent.name : facts.type
  const planet = body.kind === 'planet' || body.kind === 'moon'
  const portal = body.kind === 'wormhole'
  const center = body.kind === 'barycenter' || body.kind === 'black-hole'
  const atmosphere = reviewed?.relay?.atmosphereHeightM
  const patched = body.id === 'stock:kerbol' && item?.sourceId === kcalbelohConfigSource.id
  const source = patched ? kcalbelohConfigSource : reviewed?.source
  const credit = physicalCredit(source)
  const radius = { label: center ? 'Model radius' : 'Reference radius', value: km(radiusM) }
  const parameter = { label: 'Gravitational parameter (μ)', value: positive(mu) ? scientificValue(mu) + ' m³/s²' : missing }
  const height = { label: 'Atmosphere height', value: atmosphere !== undefined && atmosphere >= 0 ? quantity(atmosphere / 1000, ' km') : missing }
  const rows: BodyFact[] = []
  const notes: string[] = []
  if (portal) notes.push('Not applicable · A wormhole is a connection, with no modeled physical surface.')
  else {
    rows.push(radius)
    if (center) notes.push('This model center has no landable surface. Its reference radius is not terrain.')
    else {
      rows.push(
        { label: body.hasSurface ? 'Surface gravity' : 'Gravity at reference radius',
          value: positive(gravity) ? quantity(gravity, ' m/s²', rounded) + ' · ' + quantity(gravity / standardGravity, ' g', rounded) : missing },
        { label: body.hasSurface ? 'Escape velocity' : 'Escape velocity at reference radius',
          value: positive(escapeKmS) ? quantity(escapeKmS, ' km/s', rounded) : missing },
      )
      if (positive(gravity) && positive(escapeKmS)) notes.push('Derived at radius R in metres using local μ. Gravity = μ/R², 1 g = 9.80665 m/s². Escape speed = √(2μ/R).')
      if (planet) {
        rows.push({ label: 'Atmosphere', value: body.hasAtmosphere ? 'Yes' : 'No' }, height,
          { label: 'Landable surface', value: body.hasSurface ? 'Yes' : 'No' })
        notes.push(pack.name + ' supplies the surface and atmosphere flags. Numeric air height requires a reviewed relay preset.')
      }
    }
    rows.push(parameter)
    if (reviewed) notes.push(patched ? 'RealisticStarSize patches Kerbol’s radius and gravity for this configuration.'
      : 'Reference radius and gravitational parameter use the active configuration’s physical catalog.')
    if (credit === 'Kcalbeloh') notes.push('Default 1× configuration. Kopernicus converts configured mass or surface gravity to μ.')
    if (rows.some(row => row.value === missing)) notes.push('No valid reviewed constants match the missing values. Both radius and μ are required to derive gravity and escape speed.')
  }
  const physical: BodySection = {
    title: 'Physical properties', facts: rows, notes, credit,
    sources: links(source, system.presetSource(reviewed?.relay),
      credit === 'Kcalbeloh' ? kcalbelohGravitySource : undefined,
      patched ? catalog.sources.find(s => s.id === 'kcalbeloh-star-size-orbits') : undefined),
  }
  const orbital = orbitalSection(system, body, facts)
  const local = planet ? localSection(system, facts) : undefined
  const summary: BodyFact[] = []
  if (parent) summary.push({ label: 'Parent', value: parent.name })
  if (!portal) summary.push(radius)
  if (planet) summary.push(height)
  if (children.length === 1) summary.push({ label: children[0]!.kind === 'moon' ? 'Moon' : 'Orbiting body', value: children[0]!.name })
  else if (children.length) summary.push({ label: 'Orbiting bodies', value: String(children.length) })
  return { body, type, physical, orbital, local, summary, summarySource: [pack.shortName ?? pack.name, credit].filter(Boolean).join(' · ') }
}
