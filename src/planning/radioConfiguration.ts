import { getKerbalismHomeOrbitRadiusM } from '../data/kerbalism'
import type { PlanetarySystem } from '../data/planetarySystem'
import { getEffectiveDsnLevels, getRadioProfile, opmDsnSource, supportsOpmDsnExtension } from '../data/radioProfiles'
import { DEFAULT_KERBALISM_ANTENNA_SPEED, DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import { calibrateKerbalismDamping } from '../utils/signalStrength'
import { numericDraft, type EndpointDraft, type RadioPlanning } from './state'

/** Apply the fallback for calculation and display only. Keep the saved choice intact. */
export function effectiveDsnId(id: string, opmDsnActive: boolean) {
  return id === 'dsn4' && !opmDsnActive ? 'dsn3' : id
}

export function effectiveEndpoint(draft: EndpointDraft, opmDsnActive: boolean) {
  if (!draft.selection.startsWith('dsn:')) return draft
  const selection = `dsn:${effectiveDsnId(draft.selection.slice(4), opmDsnActive)}`
  return selection === draft.selection ? draft : { ...draft, selection }
}

export function deriveRadioConfiguration(draft: RadioPlanning, { pack, references }: PlanetarySystem) {
  const radioProfile = getRadioProfile(draft.radioId)
  const canExtendOpmDsn = references.configuration?.basePackId === 'opm' && supportsOpmDsnExtension(radioProfile)
  const opmDsnActive = canExtendOpmDsn && draft.extendOpmDsn
  const dsnModifierActive = radioProfile.pbc || opmDsnActive
  const modifier = numericDraft(draft.dsnModifier)
  const dsnLevels = getEffectiveDsnLevels(radioProfile, modifier, opmDsnActive)
  const dsnSettingsValid = dsnLevels.every(level => Number.isFinite(level.power) && level.power > 0)
  const radioSources = opmDsnActive ? [...radioProfile.sources, opmDsnSource] : radioProfile.sources
  const homeOrbitRadiusM = getKerbalismHomeOrbitRadiusM(pack, references)
  const maximumDsnPowerM = dsnLevels.at(-1)?.power ?? NaN
  const calibration = calibrateKerbalismDamping(homeOrbitRadiusM, maximumDsnPowerM)
  const dampingExponent = !radioProfile.kerbalism ? 1
    : draft.dampingMode === 'custom' ? numericDraft(draft.customExponent)
      : dsnSettingsValid ? calibration.exponent : NaN
  const antennaSpeed = numericDraft(draft.antennaSpeed)
  const minimumBitsPerSecond = numericDraft(draft.minimumBitsPerSecond)
  const modifiedDsn = dsnModifierActive && modifier !== 1
  const advancedRadioSettingsActive = Boolean(radioProfile.kerbalism && (draft.dampingMode !== 'automatic'
    || antennaSpeed !== DEFAULT_KERBALISM_ANTENNA_SPEED
    || minimumBitsPerSecond !== DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND || modifiedDsn))

  return {
    radioProfile, radioSources, canExtendOpmDsn, opmDsnActive, dsnModifierActive, modifiedDsn, dsnLevels,
    dsnSettingsValid, homeOrbitRadiusM, maximumDsnPowerM, calibration, dampingExponent, antennaSpeed,
    minimumBitsPerSecond, rangeMultiplier: numericDraft(draft.rangeMultiplier), advancedRadioSettingsActive,
  }
}
