import { planetPacks } from '../data/planetPacks'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { isRecord } from '../planning/snapshotInputs'
import { validatePlanningSnapshot, type PortablePlanningPlan } from '../planning/snapshots'
import type { PlanningState } from '../planning/state'
import type { BodyKind, PlanetPack } from '../types/planner'
import { readCustomPacks } from '../utils/customPacks'
import type { CalendarKind } from '../utils/gameTime'
import { isPlanetPackIdentifier, planetPackCollectionLimits } from '../utils/planetPackImport'
import {
  checkPlanetaryCompatibility, PLANETARY_COMPATIBILITY_VERSION, preparePlanetaryCompatibility,
  type PlanetaryRequirements,
} from '../utils/planetaryCompatibility'
import { bodyFields, packFingerprintPrefix, referenceFingerprintPrefix } from '../utils/planetaryIdentity'
import { CampaignError } from './errors'

export interface CampaignSystem {
  calendar: CalendarKind
  requirements: PlanetaryRequirements
}

export type InstalledPacks = () => readonly PlanetPack[]

export function installedPacks(): readonly PlanetPack[] {
  // Resolve localStorage inside readCustomPacks' error boundary (access itself can throw).
  const { packs, warning } = readCustomPacks({ getItem: key => localStorage.getItem(key) })
  if (warning) throw new CampaignError('unavailable', warning)
  return packs
}

const kinds = new Set<unknown>(['star', 'black-hole', 'barycenter', 'wormhole', 'planet', 'moon'] satisfies BodyKind[])
const fingerprint = (value: unknown, prefix: string) => typeof value === 'string'
  && value.startsWith(prefix) && /^[0-9a-f]{64}$/.test(value.slice(prefix.length))

/** Validate the backup envelope even if its pack isn't installed on this device. */
export function isSystem(value: unknown): value is CampaignSystem {
  if (!isRecord(value) || Object.keys(value).length !== 2 || value.calendar !== 'earth' && value.calendar !== 'kerbin') return false
  const requirements = value.requirements
  if (!isRecord(requirements) || Object.keys(requirements).length !== 3 || requirements.version !== PLANETARY_COMPATIBILITY_VERSION) return false
  const { identity, bodies } = requirements
  if (!isRecord(identity) || Object.keys(identity).length !== 4 || identity.kind !== 'built-in' && identity.kind !== 'custom'
    || !isPlanetPackIdentifier(identity.packId)
    || !fingerprint(identity.planningFingerprint, packFingerprintPrefix)
    || !fingerprint(identity.referenceFingerprint, referenceFingerprintPrefix)
    || !Array.isArray(bodies) || !bodies.length || bodies.length > planetPackCollectionLimits.bodies) return false
  const seen = new Set<string>()
  for (const body of bodies) {
    if (!isRecord(body) || Object.keys(body).length !== bodyFields.length || !kinds.has(body.kind)
      || !isPlanetPackIdentifier(body.id) || seen.has(body.id)
      || body.parentId !== null && !isPlanetPackIdentifier(body.parentId)
      || typeof body.hasSurface !== 'boolean' || typeof body.hasAtmosphere !== 'boolean'
      || typeof body.atmosphericBraking !== 'boolean') return false
    seen.add(body.id)
  }
  return true
}

function installedJSON(packId: string, installed: InstalledPacks) {
  try {
    const matches = installed().filter(pack => pack.id === packId)
    if (matches.length > 1) throw new Error('Duplicate installation')
    return JSON.stringify(matches[0])
  } catch {
    throw new CampaignError('unavailable', 'Cannot verify installed custom packs. Check browser storage and try again.')
  }
}

async function prepare(packId: string, installed: InstalledPacks) {
  if (!isPlanetPackIdentifier(packId)) throw new CampaignError('invalid', 'Invalid campaign system ID.')
  const builtIn = planetPacks.find(pack => pack.id === packId)
  const json = builtIn ? undefined : installedJSON(packId, installed)
  if (!builtIn && !json) throw new CampaignError('missing-system', `Install the required system “${packId}” first.`)
  const result = await preparePlanetaryCompatibility(json ? { kind: 'custom', json } : { kind: 'built-in', packId })
  if (result.status !== 'ready') {
    if (result.issue.code === 'unsupported-configuration') throw new CampaignError('unavailable', 'Cannot verify system fingerprints in this browser.')
    throw new CampaignError('incompatible-system', 'The installed system could not be validated.')
  }
  const pack: PlanetPack = builtIn ?? JSON.parse(json!)
  // No digest work inside IndexedDB. Compare the same detached installation immediately before writing.
  const current = () => !!builtIn || installedJSON(packId, installed) === json
  return { pack, context: result.context, calendar: getSignalOrbitalCatalog(pack).calendar, current }
}

export async function captureSystem(packId: string, installed: InstalledPacks = installedPacks): Promise<CampaignSystem> {
  const { pack, calendar, context } = await prepare(packId, installed)
  return {
    calendar,
    requirements: {
      version: PLANETARY_COMPATIBILITY_VERSION, identity: context.identity,
      bodies: pack.bodies.map(body => context.body(body.id)!),
    },
  }
}

export async function checkSystem(system: CampaignSystem, plans: readonly PortablePlanningPlan[],
  installed: InstalledPacks = installedPacks): Promise<() => boolean> {
  return (await inspectSystem(system, plans, installed)).current
}

/** Use the exact decoded inputs checked against both installed and embedded
 * data. A portable section may contain encoded maps and derived draft values. */
export async function inspectSystem(system: CampaignSystem, plans: readonly PortablePlanningPlan[], installed: InstalledPacks) {
  if (!isSystem(system)) throw new CampaignError('invalid', 'Invalid campaign system evidence.')
  const { requirements } = system
  const { pack, calendar, context, current } = await prepare(requirements.identity.packId, installed)
  if (calendar !== system.calendar || requirements.bodies!.length !== pack.bodies.length
    || checkPlanetaryCompatibility(requirements, context).status !== 'compatible') {
    throw new CampaignError('incompatible-system', 'This campaign needs its original system configuration and calendar.')
  }
  const states: PlanningState[] = []
  for (const plan of plans) {
    const identity = plan?.requirements?.identity
    if (plan?.kind !== 'ksp-deltav-plan' || !isRecord(identity) || !isPlanetPackIdentifier(identity.packId)
      || identity.kind !== 'built-in' && identity.kind !== 'custom') {
      throw new CampaignError('invalid', 'A mission snapshot must contain a portable plan with system evidence.')
    }
    const { packId, kind } = identity
    if (packId !== pack.id || kind !== context.identity.kind) {
      throw new CampaignError('incompatible-system', 'A mission snapshot belongs to a different system.')
    }
    // The existing validator checks retained evidence against both the attachment and the installed copy.
    const result = await validatePlanningSnapshot(plan, kind === 'custom' ? pack : undefined)
    if (result.status === 'invalid') {
      if (result.issues.some(issue => issue.code === 'unsupported-version'
        || issue.code === 'planetary-compatibility' && issue.issue.code === 'unsupported-configuration')) {
        throw new CampaignError('unsupported', 'Unsupported mission snapshot version.')
      }
      throw new CampaignError('invalid', 'A mission snapshot failed planning validation.')
    }
    states.push(result.value)
  }
  return { pack, states, current }
}
