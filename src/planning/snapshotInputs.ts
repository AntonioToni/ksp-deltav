import { radioProfileOptions } from '../data/radioProfiles'
import { isPlanetPackIdentifier, planetPackCollectionLimits } from '../utils/planetPackImport'
import { isConnectionAllowanceCost } from '../utils/connectionAllowances'
import { orbitalElementFields } from '../utils/orbitalOverrides'
import { relayPlane } from '../utils/orbitalRelay'
import { MAX_SIGNAL_RELAYS } from '../utils/signalPath'
import { automaticRelayAltitude, numericDraft, type BodyDraft, type EndpointDraft, type PlanningState } from './state'

type Entry = Record<string, unknown>
type Check = (value: unknown) => boolean

export const isRecord = (value: unknown): value is Entry =>
  typeof value === 'object' && value !== null
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)

const text = (value: unknown): value is string => typeof value === 'string' && value.length <= 256
const id = isPlanetPackIdentifier
const idOrEmpty = (value: unknown) => value === '' || id(value)
const of = (...values: unknown[]): Check => value => values.includes(value)
const bool = (value: unknown) => typeof value === 'boolean'
const nullable = (check: Check): Check => value => value === null || check(value)
const number = (min: number, max: number, whole = false): Check =>
  value => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!whole || Number.isInteger(value))
const array = (check: Check, max: number): Check =>
  value => Array.isArray(value) && value.length <= max && Array.from(value).every(check)

function record(required: Record<string, Check>, optional: Record<string, Check> = {}): Check {
  return value => isRecord(value)
    && Object.entries(required).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))
    && Object.keys(value).every(key => Object.hasOwn(required, key) || Object.hasOwn(optional, key) && optional[key]!(value[key]))
}

function entries(key: Check, item: Check, max: number): Check {
  return value => Array.isArray(value)
    && array(row => Array.isArray(row) && row.length === 2 && key(row[0]) && item(row[1]), max)(value)
    && new Set(value.map(([id]) => id)).size === value.length
}

const { bodies, unpricedConnections } = planetPackCollectionLimits
const allowance = record({ connectionId: id, forward: nullable(isConnectionAllowanceCost), reverse: nullable(isConnectionAllowanceCost) })
const atmospheric = record({ bodyId: id, capture: bool, landing: bool, landingDeltaV: number(0, 1_000_000) },
  { landingPreset: of('kerbin-reentry'), landingMethod: of('atmospheric', 'custom') })
const mission = record({
  packId: id, startId: nullable(id), endId: nullable(id), waypointIds: array(id, 4), missionMode: of('one-way', 'round-trip', 'return-only'),
  redundancy: number(0, 100), atmosphericPlan: array(atmospheric, bodies), connectionPlan: array(allowance, unpricedConnections),
})
const radio = record({
  radioId: of(...radioProfileOptions.map(profile => profile.id)), dsnModifier: text, extendOpmDsn: bool, rangeMultiplier: text,
  dampingMode: of('automatic', 'custom'), customExponent: text, antennaSpeed: text, minimumBitsPerSecond: text,
})
const preset = record({
  bodyId: id, parentBodyId: id, radiusM: number(1, 1e11), gravitationalParameter: number(Number.MIN_VALUE, 1e30),
  atmosphereHeightM: number(0, 1e13), sphereOfInfluenceM: number(Number.MIN_VALUE, 1e15), sourceId: id,
})
const profileFields = { radius: text, mu: text, atmosphere: text, soi: text, edited: bool }
const automaticProfile = record({ ...profileFields, altitudeAutomatic: of(true) }, { adoptedPreset: preset })
const manualProfile = record({ ...profileFields, altitudeAutomatic: of(false), altitude: text }, { adoptedPreset: preset })
const profile: Check = value => automaticProfile(value) || manualProfile(value)
const antennas = nullable(array(record({ antennaId: id, count: number(1, 100, true) }), 100))
const endpoint = record({ selection: idOrEmpty, customPower: text, customRate: text, array: antennas })
const relay = record({
  bodyId: idOrEmpty, profiles: entries(id, profile, bodies), satelliteCount: number(2, 12, true),
  relayId: idOrEmpty, clientId: idOrEmpty, selectedDsnId: idOrEmpty, relayCustomPower: text, clientCustomPower: text,
  dsnCustomPower: text, relayCustomRate: text, clientCustomRate: text, relayArray: antennas, clientArray: antennas,
  occlusion: of('full', 'normal'), safetyMargin: text, deploymentMode: of('lower', 'higher'), phase: number(0, 360),
})
const instanceId = number(1, Number.MAX_SAFE_INTEGER - 1, true)
const orbitalDraft = record({}, Object.fromEntries(orbitalElementFields.map(({ key }) => [key, text])))
const bodyRelayV1 = record({ id: instanceId, bodyId: id })
const bodyRelayV2 = record({ kind: of('body'), id: instanceId, bodyId: id })
const orbitalRelay = record({ kind: of('orbit'), id: instanceId, orbit: record({
  systemId: id, parentId: id, plane: of(relayPlane), radiusM: number(Number.MIN_VALUE, 1e16),
  phaseRad: number(-Math.PI, Math.PI), epochS: number(-Number.MAX_VALUE, Number.MAX_VALUE),
}) })
const signalFields = {
  geometry: of('actual', 'reference', 'manual', 'manual-distance'), aId: idOrEmpty, bId: idOrEmpty,
  manual: record({ a: text, b: text, center: text, initialized: bool }), manualDistance: text, alignment: number(0, 360, true),
  relayLoadouts: entries(instanceId, endpoint, MAX_SIGNAL_RELAYS), phase: number(0, 360),
  pathPhaseAnchor: of('a', 'b'), positionMode: of('phase', 'date'), ut: text, windowUT: text, referenceUT: text,
  referenceAngle: text, positionBDraft: nullable(text), sweepBodyId: idOrEmpty, fixedAngles: entries(id, text, bodies),
  orbitalDrafts: entries(id, orbitalDraft, bodies), occlusionFactor: text, savedADraft: endpoint, savedBDraft: endpoint,
  receivingEndpoint: of('a', 'b'),
}
const optionalSignalFields = { calendarDraft: record({ year: text, day: text, time: text }) }
const signals = (relays: Check, network = false) => record({ ...signalFields, pathMode: network ? of('network') : of('best', 'forced'), relays: array(relays, MAX_SIGNAL_RELAYS) }, optionalSignalFields)
const inputsV1 = record({ mission }, { radio, relay, signals: signals(bodyRelayV1) })
const positionedRelay = (value: unknown) => bodyRelayV2(value) || orbitalRelay(value)
const inputsV2 = record({ mission, signals: signals(positionedRelay) }, { radio, relay })
const inputsV3 = record({ mission, signals: signals(positionedRelay, true) }, { radio, relay })

export function planningInputVersion(state: PlanningState) {
  const signals = state.signals
  if (signals?.pathMode === 'network' && signals.relays.length) return 3
  return signals?.relays.some(row => row.kind === 'orbit') ? 2 : 1
}

type DraftFields = NonNullable<PlanningState['signals']>['orbitalDrafts'] extends ReadonlyMap<string, infer T> ? T : never
type EncodedProfile = Omit<BodyDraft, 'altitude' | 'altitudeAutomatic'>
  & ({ altitudeAutomatic: true } | { altitudeAutomatic: false; altitude: string })

export interface SnapshotInputs {
  mission: PlanningState['mission']
  radio?: PlanningState['radio']
  relay?: Omit<NonNullable<PlanningState['relay']>, 'profiles'> & { profiles: [string, EncodedProfile][] }
  signals?: Omit<NonNullable<PlanningState['signals']>, 'relayLoadouts' | 'fixedAngles' | 'orbitalDrafts'> & {
    relayLoadouts: [number, EndpointDraft][]
    fixedAngles: [string, string][]
    orbitalDrafts: [string, DraftFields][]
  }
}

export function encodePlanningInputs(state: PlanningState): SnapshotInputs {
  const { mission, radio, relay, signals } = state
  const version = planningInputVersion(state)
  return structuredClone({
    mission, ...(radio && { radio }),
    ...(relay && { relay: { ...relay, profiles: [...relay.profiles].map(([id, { altitude, altitudeAutomatic, ...draft }]) => [
      id, altitudeAutomatic ? { ...draft, altitudeAutomatic } : { ...draft, altitudeAutomatic, altitude },
    ]) } }),
    ...(signals && { signals: {
      ...signals, pathMode: signals.pathMode === 'network' && version !== 3 ? 'best' : signals.pathMode, relays: signals.relays.map(row => row.kind === 'orbit' ? row
        : version > 1 ? { id: row.id, kind: 'body' as const, bodyId: row.bodyId } : { id: row.id, bodyId: row.bodyId }),
      relayLoadouts: [...signals.relayLoadouts], fixedAngles: [...signals.fixedAngles], orbitalDrafts: [...signals.orbitalDrafts],
    } }),
  })
}

export function decodePlanningInputs(value: unknown, version: 1 | 2 | 3 = 1): PlanningState | undefined {
  if (!(version === 3 ? inputsV3 : version === 2 ? inputsV2 : inputsV1)(value)) return
  const { mission, radio, relay, signals } = structuredClone(value as SnapshotInputs)
  if (version === 2 && !signals?.relays.some(row => row.kind === 'orbit') || version === 3 && !signals?.relays.length) return
  return {
    mission, ...(radio && { radio }),
    ...(relay && { relay: { ...relay, profiles: new Map(relay.profiles.map(([id, draft]) => [id, draft.altitudeAutomatic
      ? { ...draft, altitude: automaticRelayAltitude(draft, numericDraft(relay.safetyMargin)) }
      : draft])) } }),
    ...(signals && { signals: {
      ...signals, relays: signals.relays.map(row => row.kind === 'orbit' ? row : { id: row.id, bodyId: row.bodyId }),
      relayLoadouts: new Map(signals.relayLoadouts), fixedAngles: new Map(signals.fixedAngles), orbitalDrafts: new Map(signals.orbitalDrafts),
    } }),
  }
}
