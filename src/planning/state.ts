import type { SignalRelay } from '../utils/orbitalRelay'
import type { CelestialBody, PlanetPack } from '../types/planner'
import type { OrbitalBody, OrbitalPositionMode } from '../types/orbital'
import type { RelayBodyData } from '../types/relay'
import type { RelayBodyPreset } from '../data/planetaryReferences'
import { defaultRadioProfileId, getEffectiveDsnLevels, getRadioProfile, type RadioProfileId } from '../data/radioProfiles'
import { getDefaultAtmosphericPlan, type AtmosphericPlan } from '../utils/atmosphericAssistance'
import type { ConnectionPlan } from '../utils/connectionAllowances'
import type { MissionMode } from '../utils/mission'
import type { AntennaArrayEntry } from '../utils/antennaArray'
import type { OrbitalOverrideDrafts } from '../utils/orbitalOverrides'
import type { PathSelectionMode } from '../utils/signalPath'
import { DEFAULT_KERBALISM_ANTENNA_SPEED, DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import { suggestRelayAltitudeKm } from '../utils/relayDefaults'
import type { CalendarDateDraft } from '../utils/gameTime'

export interface MissionPlanning {
  packId: string
  startId: string | null
  endId: string | null
  waypointIds: string[]
  missionMode: MissionMode
  redundancy: number
  atmosphericPlan: AtmosphericPlan
  connectionPlan: ConnectionPlan
}

export interface RadioPlanning {
  radioId: RadioProfileId
  dsnModifier: string
  extendOpmDsn: boolean
  rangeMultiplier: string
  dampingMode: 'automatic' | 'custom'
  customExponent: string
  antennaSpeed: string
  minimumBitsPerSecond: string
}

export interface BodyDraft {
  radius: string
  mu: string
  atmosphere: string
  soi: string
  altitude: string
  altitudeAutomatic: boolean
  edited: boolean
  adoptedPreset?: RelayBodyPreset
}

export interface RelayPlanning {
  bodyId: string
  profiles: ReadonlyMap<string, BodyDraft>
  satelliteCount: number
  relayId: string
  clientId: string
  selectedDsnId: string
  relayCustomPower: string
  clientCustomPower: string
  dsnCustomPower: string
  relayCustomRate: string
  clientCustomRate: string
  relayArray: AntennaArrayEntry[] | null
  clientArray: AntennaArrayEntry[] | null
  occlusion: 'full' | 'normal'
  safetyMargin: string
  deploymentMode: 'lower' | 'higher'
  phase: number
}

export interface EndpointDraft {
  selection: string
  customPower: string
  customRate: string
  array: AntennaArrayEntry[] | null
}

export interface SignalPlanning {
  geometry: 'actual' | 'reference' | 'manual' | 'manual-distance'
  aId: string
  bId: string
  manual: { a: string; b: string; center: string; initialized: boolean }
  manualDistance: string
  alignment: number
  relays: SignalRelay[]
  relayLoadouts: ReadonlyMap<number, EndpointDraft>
  pathMode: PathSelectionMode
  phase: number
  pathPhaseAnchor: 'a' | 'b'
  positionMode: OrbitalPositionMode
  ut: string
  calendarDraft?: CalendarDateDraft
  windowUT: string
  referenceUT: string
  referenceAngle: string
  positionBDraft: string | null
  sweepBodyId: string
  fixedAngles: ReadonlyMap<string, string>
  orbitalDrafts: OrbitalOverrideDrafts
  occlusionFactor: string
  savedADraft: EndpointDraft
  savedBDraft: EndpointDraft
  receivingEndpoint: 'a' | 'b'
}

export interface PlanningState {
  mission: MissionPlanning
  radio?: RadioPlanning
  relay?: RelayPlanning
  signals?: SignalPlanning
}

export function usesSignalDate(geometry: SignalPlanning['geometry'], positionMode: OrbitalPositionMode): boolean {
  return positionMode === 'date' && (geometry === 'actual' || geometry === 'reference')
}

export function defaultMission(pack: PlanetPack, builtIn: boolean): MissionPlanning {
  return {
    packId: pack.id, startId: null, endId: null, waypointIds: [], missionMode: 'one-way',
    redundancy: 0, atmosphericPlan: getDefaultAtmosphericPlan(pack, builtIn), connectionPlan: [],
  }
}

export function defaultRadio(packId: string): RadioPlanning {
  return {
    radioId: defaultRadioProfileId(packId), dsnModifier: '1', extendOpmDsn: false, rangeMultiplier: '1',
    dampingMode: 'automatic', customExponent: '6', antennaSpeed: String(DEFAULT_KERBALISM_ANTENNA_SPEED),
    minimumBitsPerSecond: String(DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND),
  }
}

export function numericDraft(text: string): number {
  return text.trim() === '' ? NaN : Number(text)
}

/** The calculation and snapshot coverage use the same conversion from the original draft text. */
export function relayBodyInput(draft: BodyDraft): RelayBodyData {
  return {
    radiusM: numericDraft(draft.radius) * 1000,
    gravitationalParameter: numericDraft(draft.mu),
    atmosphereHeightM: numericDraft(draft.atmosphere) * 1000,
    ...(draft.soi.trim() ? { sphereOfInfluenceM: numericDraft(draft.soi) * 1000 } : {}),
  }
}

export function automaticRelayAltitude(draft: Pick<BodyDraft, 'radius' | 'atmosphere' | 'soi'>, marginKm: number): string {
  return suggestRelayAltitudeKm(numericDraft(draft.radius), numericDraft(draft.atmosphere), marginKm, numericDraft(draft.soi))
}

export function defaultBodyDraft(body: CelestialBody | undefined, preset: RelayBodyPreset | undefined, marginKm = 10): BodyDraft {
  return {
    radius: preset ? String(preset.radiusM / 1000) : '',
    mu: preset ? String(preset.gravitationalParameter) : '',
    atmosphere: preset ? String(preset.atmosphereHeightM / 1000) : body?.hasAtmosphere ? '' : '0',
    soi: preset?.sphereOfInfluenceM !== undefined ? String(preset.sphereOfInfluenceM / 1000) : '',
    altitude: preset ? suggestRelayAltitudeKm(preset.radiusM / 1000, preset.atmosphereHeightM / 1000, marginKm,
      preset.sphereOfInfluenceM === undefined ? undefined : preset.sphereOfInfluenceM / 1000) : '',
    altitudeAutomatic: true, edited: false,
  }
}

export function initialRelayBody(bodies: readonly CelestialBody[], initialId: string | null, homeId?: string) {
  return bodies.find(body => body.id === initialId) ?? bodies.find(body => body.id === homeId) ?? bodies[0]
}

export function defaultRelay(body: CelestialBody | undefined, preset: RelayBodyPreset | undefined, radio: RadioPlanning, extendOpmDsn = false): RelayPlanning {
  const profile = getRadioProfile(radio.radioId)
  return {
    bodyId: body?.id ?? '', profiles: new Map(body ? [[body.id, defaultBodyDraft(body, preset)]] : []), satelliteCount: 3,
    relayId: profile.relayAntennas.find(antenna => antenna.id === 'hg-5')?.id ?? profile.relayAntennas[0]?.id ?? '',
    clientId: profile.clientAntennas.find(antenna => antenna.id === 'communotron-16')?.id ?? profile.clientAntennas[0]?.id ?? '',
    selectedDsnId: getEffectiveDsnLevels(profile, numericDraft(radio.dsnModifier), extendOpmDsn).at(-1)?.id ?? '',
    relayCustomPower: '', clientCustomPower: '', dsnCustomPower: '', relayCustomRate: '', clientCustomRate: '', relayArray: null,
    clientArray: null, occlusion: 'full', safetyMargin: '10', deploymentMode: 'lower', phase: 0,
  }
}

export const defaultSignalLoadout: EndpointDraft = { selection: 'ra-100', customPower: '', customRate: '', array: null }

export function defaultSignals(candidates: readonly OrbitalBody[], homeId: string | undefined, initialBodyId: string | null,
  positionMode: OrbitalPositionMode = 'phase'): SignalPlanning {
  const firstA = candidates.find(body => body.id === homeId) ?? candidates[0]
  const firstB = candidates.find(body => body.id === initialBodyId && body.id !== firstA?.id)
    ?? candidates.find(body => ['stock:duna', 'rss:mars'].includes(body.id))
    ?? candidates.find(body => body.id !== firstA?.id)
  return {
    geometry: candidates.some(body => body.orbit?.semiMajorAxisM) ? 'actual' : 'manual',
    aId: firstA?.id ?? '', bId: firstB?.id ?? '',
    manual: { a: '', b: '', center: '', initialized: false }, manualDistance: '', alignment: 0, relays: [], relayLoadouts: new Map(),
    pathMode: 'best', phase: 90, pathPhaseAnchor: 'a', positionMode, ut: '0', windowUT: '0', referenceUT: '0',
    referenceAngle: '0', positionBDraft: null, sweepBodyId: '', fixedAngles: new Map(), orbitalDrafts: new Map(), occlusionFactor: '1',
    savedADraft: { ...defaultSignalLoadout }, savedBDraft: { ...defaultSignalLoadout }, receivingEndpoint: 'b',
  }
}
