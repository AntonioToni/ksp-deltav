import { relayElements, relayRegion } from '../utils/orbitalRelay'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { commNetSources } from '../data/commnet'
import { getEffectiveDsnLevels, getRadioProfile, MAX_DSN_MODIFIER, radioProfileOptions, supportsOpmDsnExtension } from '../data/radioProfiles'
import { getBasePackId } from '../data/planetPacks'
import type { PlanetPack } from '../types/planner'
import { calculateAntennaArray, type AntennaArrayEntry } from '../utils/antennaArray'
import { getAtmosphericCapabilities, getDefaultAtmosphericPlan } from '../utils/atmosphericAssistance'
import { MAX_KERBALISM_ANTENNA_SPEED, MAX_KERBALISM_RATE_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import { MAX_DAMPING_EXPONENT } from '../utils/signalStrength'
import { orbitalElementFields, validOrbitalDraft } from '../utils/orbitalOverrides'
import { isPhysicalRequirementValues } from '../utils/planetaryCompatibility'
import { parseCalendarDateDraft, utToGameDate } from '../utils/gameTime'
import { effectiveDsnId } from './radioConfiguration'
import { numericDraft, relayBodyInput, usesSignalDate, type EndpointDraft, type PlanningState } from './state'

export interface ConsumerIssue {
  code: 'invalid-input'
  path: string
  id?: string
}

/** Working snapshots preserve invalid numeric text, but must be safe to mount and edit. */
export function validatePlanningConsumers(state: PlanningState, pack: PlanetPack, builtIn: boolean, portable: boolean): ConsumerIssue[] {
  const issues: ConsumerIssue[] = []
  const invalid = (path: string, id?: string) => { issues.push({ code: 'invalid-input', path, ...(id !== undefined && { id }) }) }
  const number = (path: string, raw: string, min: number, max: number, allowBlank = false) => {
    if (!portable || allowBlank && raw.trim() === '') return
    const value = numericDraft(raw)
    if (!Number.isFinite(value) || value < min || value > max) invalid(path)
  }
  const bodyById = new Map(pack.bodies.map(body => [body.id, body]))
  const selectable = (id: string) => {
    const kind = bodyById.get(id)?.kind
    return kind === 'planet' || kind === 'moon'
  }
  const caps = new Map(getAtmosphericCapabilities(pack).map(row => [row.body.id, row]))
  const atmosphereSeen = new Set<string>()
  for (const row of state.mission.atmosphericPlan) {
    const cap = caps.get(row.bodyId)
    const preset = row.landingPreset
    if (!cap || atmosphereSeen.has(row.bodyId) || row.capture && !cap.capture || row.landing && !cap.landing
      || preset && (!row.landing || row.landingDeltaV !== 0 || row.landingMethod === 'custom'
        || !getDefaultAtmosphericPlan(pack, builtIn).some(option => option.bodyId === row.bodyId))
      || row.landingMethod === 'atmospheric' && row.landingDeltaV !== 0
      || row.landingMethod && !row.landing) invalid('mission.atmosphericPlan', row.bodyId)
    atmosphereSeen.add(row.bodyId)
  }
  const allowanceIds = state.mission.connectionPlan.map(row => row.connectionId)
  if (new Set(allowanceIds).size !== allowanceIds.length) invalid('mission.connectionPlan')
  const { radio, relay, signals } = state
  if (!radio && (relay || signals)) invalid('radio')
  const profile = radio && getRadioProfile(radio.radioId)
  const knownAntennas = [...new Map(radioProfileOptions.flatMap(option => option.vesselAntennas).map(antenna => [antenna.id, antenna])).values()]
  const knownIds = new Set(knownAntennas.map(antenna => antenna.id))
  const extend = Boolean(radio?.extendOpmDsn && getBasePackId(pack.id) === 'opm' && profile && supportsOpmDsnExtension(profile))
  const dsn = profile && radio ? getEffectiveDsnLevels(profile, numericDraft(radio.dsnModifier), extend) : []
  const knownDsn = (id: string) => ['dsn1', 'dsn2', 'dsn3', 'dsn4'].includes(id)
  if (radio && profile) {
    number('radio.rangeMultiplier', radio.rangeMultiplier, Number.MIN_VALUE, 100)
    number('radio.dsnModifier', radio.dsnModifier, Number.MIN_VALUE, MAX_DSN_MODIFIER)
    number('radio.customExponent', radio.customExponent, Number.MIN_VALUE, MAX_DAMPING_EXPONENT)
    number('radio.antennaSpeed', radio.antennaSpeed, 0, MAX_KERBALISM_ANTENNA_SPEED)
    number('radio.minimumBitsPerSecond', radio.minimumBitsPerSecond, 0, MAX_KERBALISM_RATE_BITS_PER_SECOND)
  }
  function loadout(path: string, draft: EndpointDraft, role: 'relay' | 'client' | 'surface', dsnAllowed = false, receiving = false) {
    const { selection, array } = draft
    if (selection.startsWith('dsn:')) {
      const level = selection.slice(4)
      if (!dsnAllowed || !knownDsn(level) || portable && !dsn.some(candidate => candidate.id === effectiveDsnId(level, extend))) invalid(path)
    } else if (selection === 'array') {
      if (!array) invalid(path)
    } else if (selection !== 'custom') {
      const catalog = role === 'relay' ? profile?.relayAntennas : role === 'surface' ? profile?.clientAntennas : profile?.vesselAntennas
      const part = catalog?.find(candidate => candidate.id === selection)
      if (!knownIds.has(selection) || portable && (!part || receiving && !part.relay)) invalid(path)
    }
    if (array) validateArray(path, array, role === 'relay' ? 'relay' : 'client', portable && selection === 'array', receiving)
    number(`${path}.customPower`, draft.customPower, Number.MIN_VALUE, 1e18, selection !== 'custom')
    number(`${path}.customRate`, draft.customRate, 0, MAX_KERBALISM_RATE_BITS_PER_SECOND, true)
  }
  function validateArray(path: string, array: AntennaArrayEntry[], role: 'relay' | 'client', active: boolean, receiving: boolean) {
    // When dormant, a loadout can belong to a different supported radio profile.
    const distinct = new Set(array.map(row => row.antennaId))
    if (array.length === 0 || distinct.size !== array.length || array.some(row => !knownIds.has(row.antennaId))
      || array.reduce((sum, row) => sum + row.count, 0) > 100) invalid(path)
    if (active && profile && (calculateAntennaArray(array, role, profile.vesselAntennas).status !== 'success'
      || receiving && !array.some(row => profile.vesselAntennas.some(part => part.id === row.antennaId && part.relay)))) invalid(path)
  }

  if (relay) {
    if (relay.bodyId ? !selectable(relay.bodyId) || !relay.profiles.has(relay.bodyId) : pack.bodies.some(body => selectable(body.id))) invalid('relay.bodyId')
    for (const [id, draft] of relay.profiles) {
      if (!selectable(id)) invalid('relay.profiles', id)
      const baseline = draft.adoptedPreset
      if (baseline && (builtIn || baseline.bodyId !== id || bodyById.get(id)?.parentId !== baseline.parentBodyId
        || !isPhysicalRequirementValues(baseline) || !commNetSources.some(source => source.id === baseline.sourceId))) invalid('relay.adoptedPreset', id)
      if (portable && !isPhysicalRequirementValues(relayBodyInput(draft))
        && (draft.edited || baseline || [draft.radius, draft.mu, draft.soi].some(value => value.trim()))) invalid('relay.profiles', id)
      if (!draft.altitudeAutomatic) number('relay.altitude', draft.altitude, Number.MIN_VALUE, 1e10)
    }
    if (relay.selectedDsnId === 'custom') number('relay.dsnCustomPower', relay.dsnCustomPower, Number.MIN_VALUE, 1e18)
    else if (!knownDsn(relay.selectedDsnId) || portable && !dsn.some(level => level.id === effectiveDsnId(relay.selectedDsnId, extend))) invalid('relay.selectedDsnId')
    loadout('relay.relayLoadout', { selection: relay.relayId, customPower: relay.relayCustomPower, customRate: relay.relayCustomRate, array: relay.relayArray }, 'relay')
    loadout('relay.clientLoadout', { selection: relay.clientId, customPower: relay.clientCustomPower, customRate: relay.clientCustomRate, array: relay.clientArray }, 'surface')
    number('relay.safetyMargin', relay.safetyMargin, 0, 1e10)
  }
  if (signals) {
    const { aId, bId, geometry, receivingEndpoint } = signals
    const candidates = pack.bodies.filter(body => selectable(body.id)).length
    if (aId ? !selectable(aId) : candidates > 0) invalid('signals.aId', aId)
    if (bId ? !selectable(bId) || aId === bId : candidates > 1) invalid('signals.bId', bId)
    const reference = geometry === 'actual' || geometry === 'reference'
    loadout('signals.a', signals.savedADraft, 'client', !reference || aId === pack.transferHubBodyId, receivingEndpoint === 'a')
    loadout('signals.b', signals.savedBDraft, 'client', !reference || bId === pack.transferHubBodyId, receivingEndpoint === 'b')
    const relayIds = new Set(signals.relays.map(row => row.id))
    if (relayIds.size !== signals.relays.length || [...signals.relayLoadouts.keys()].some(id => !relayIds.has(id))) invalid('signals.relays')
    for (const row of signals.relays) {
      if (row.kind === 'orbit') {
        const region = relayRegion(getSignalOrbitalCatalog(pack).bodies, [row.orbit.parentId])
        if (row.orbit.systemId !== pack.id || 'error' in region || row.orbit.radiusM > region.outerRadiusM
          || !relayElements(row.orbit, region.parent)) invalid('signals.orbit', row.orbit.parentId)
      } else if (!selectable(row.bodyId)) invalid('signals.relays', row.bodyId)
      const draft = signals.relayLoadouts.get(row.id)
      if (draft) loadout(`signals.relayLoadouts[${row.id}]`, draft, 'client', false, true)
    }
    number('signals.occlusionFactor', signals.occlusionFactor, Number.MIN_VALUE, 1)
    number('signals.manualDistance', signals.manualDistance, 0, 1e7, true)
    for (const [key, value] of Object.entries(signals.manual)) {
      if (typeof value === 'string') number(`signals.manual.${key}`, value, Number.MIN_VALUE, key === 'center' ? 1e9 : 1e7, true)
    }
    const calendar = builtIn && getBasePackId(pack.id) === 'rss' ? 'earth' : 'kerbin'
    const dateMode = usesSignalDate(geometry, signals.positionMode)
    if (signals.calendarDraft) {
      if (portable || signals.ut !== '' || parseCalendarDateDraft(signals.calendarDraft, calendar).status === 'success') invalid('signals.calendarDraft')
    } else if (portable && dateMode) {
      if (!utToGameDate(numericDraft(signals.ut), calendar)) invalid('signals.ut')
    } else {
      number('signals.ut', signals.ut, -Number.MAX_VALUE, Number.MAX_VALUE, true)
    }
    // Orbital phase and sweep-window anchors accept signed UT independently
    // of the calendar. Manual-distance calculations use neither anchor.
    number('signals.referenceUT', signals.referenceUT, -Number.MAX_VALUE, Number.MAX_VALUE, dateMode || geometry === 'manual-distance')
    number('signals.windowUT', signals.windowUT, -Number.MAX_VALUE, Number.MAX_VALUE, !dateMode)
    number('signals.referenceAngle', signals.referenceAngle, -Number.MAX_VALUE, Number.MAX_VALUE, true)
    if (signals.positionBDraft !== null) number('signals.positionBDraft', signals.positionBDraft, -Number.MAX_VALUE, Number.MAX_VALUE)
    for (const [id, angle] of signals.fixedAngles) number(`signals.fixedAngles[${id}]`, angle, -Number.MAX_VALUE, Number.MAX_VALUE, true)
    for (const [id, draft] of signals.orbitalDrafts) {
      if (portable && orbitalElementFields.some(({ key }) => draft[key] !== undefined && !validOrbitalDraft(key, draft[key]!))) invalid('signals.orbitalDrafts', id)
    }
  }
  return issues
}
