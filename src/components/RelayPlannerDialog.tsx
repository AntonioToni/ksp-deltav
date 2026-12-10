import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Fade, Link,
  IconButton, MenuItem, Stack, Tab, Tabs, TextField, ThemeProvider,
  ToggleButton, ToggleButtonGroup, Typography, useMediaQuery,
} from '@mui/material'
import type { Theme } from '@mui/material/styles'
import CloseRounded from '@mui/icons-material/CloseRounded'
import type { CelestialBody, PlanetPack } from '../types/planner'
import { commNetSources } from '../data/commnet'
import { createPlanetaryReferenceResolver, type RelayBodyPreset } from '../data/planetaryReferences'
import { defaultRadioProfileId, getEffectiveDsnLevels, getRadioProfile, opmDsnSource, radioProfileOptions, supportsOpmDsnExtension, type RadioProfileId } from '../data/radioProfiles'
import { getBasePackId } from '../data/planetPacks'
import { getKerbalismHomeOrbitRadiusM, getKerbalismRadioProfileId } from '../data/kerbalism'
import { calibrateKerbalismDamping } from '../utils/signalStrength'
import { calculateAntennaArray, type AntennaArrayEntry, type AntennaArrayRole } from '../utils/antennaArray'
import { calculateRelayPlan, calculateSurfaceExtremumRate, calculateSurfaceRotationExtrema, WEAK_SURFACE_SIGNAL, type RelayNetworkInput } from '../utils/relay'
import { suggestRelayAltitudeKm } from '../utils/relayDefaults'
import {
  calculateKerbalismBitrate, resolveKerbalismBaseRate,
  DEFAULT_KERBALISM_ANTENNA_SPEED, DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND, MAX_KERBALISM_RATE_BITS_PER_SECOND,
} from '../utils/kerbalismBitrate'
import { formatScienceRateBitsPerSecond } from '../utils/formatScienceRate'
import { readRelayModePreference, writeRelayModePreference, type RelayMode } from '../utils/relayMode'
import AdvancedSettingsNotice from './AdvancedSettingsNotice'
import RelayBodyReference, { RelayBodyHelp } from './RelayBodyReference'
import RelayBodyOverview from './RelayBodyOverview'
import RelayBodyCharacteristics from './RelayBodyCharacteristics'
import AntennaArrayDialog from './AntennaArrayDialog'
import { RelayOverlayScope, RelaySelect, RelayTooltip as Tooltip } from './RelayOverlays'
import RelayDiagram from './RelayDiagram'
import { relayStatusColor } from '../theme'
import { phoneSheet, phoneSheetQuery, phoneStyles, shortLandscape } from '../responsive'
import { NetworkLinkPerformance, NetworkOverview, NetworkStatus, NetworkSurfaceAtRotation } from './RelayNetworkResults'
import RelayNetworkAssumptions from './RelayNetworkAssumptions'
import { CommNetSection, CommNetTopic } from './CommNetSections'
import { AlignmentText } from './SignalAlignmentMetrics'
import { commNetAction, commNetField, commNetGap, commNetPanel, commNetToggle, commNetType } from './commNetStyles'
import DeploymentDiagram from './DeploymentDiagram'
import { DeploymentFieldGuide, DeploymentInstructions, DeploymentPlan, DeploymentValidity } from './RelayDeploymentResults'
import InterplanetaryPlanner from './InterplanetaryPlanner'
import KerbalismDampingControls, { type KerbalismDampingMode } from './KerbalismDampingControls'
import KerbalismRateControls from './KerbalismRateControls'
import UnavailableAntennaAlert from './UnavailableAntennaAlert'
import CommNetNumberField from './CommNetNumberField'
import CustomAntennaDialog from './CustomAntennaDialog'
import CommNetBodySelect from './CommNetBodySelect'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { groupCelestialBodyOptions } from '../utils/celestialBodyOptions'
import DsnModifierControls, { DsnModifierWarning, OpmDsnControl } from './DsnModifierControls'

interface RelayPlannerDialogProps {
  open: boolean
  pack: PlanetPack
  initialBodyId: string | null
  onClose: () => void
  onExited: () => void
}

interface BodyDraft {
  radius: string
  mu: string
  atmosphere: string
  soi: string
  altitude: string
  altitudeAutomatic: boolean
  edited: boolean
  adoptedPreset?: RelayBodyPreset
}

type RelayTab = 'network' | 'deployment' | 'body' | 'signals'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const signalNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const bodyDisplayNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const scientificNumber = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 6 })
const signalPercent = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${signalNumber.format(value * 100)}%`
const compact = '@media (max-height: 500px)'

function useSurfaceRotationPerformance({
  radiusM, altitudeM, satelliteCount, occlusionFactor, dampingExponent, surfaceRangeM,
  kerbalism, baseRate, antennaSpeed, minimumBitsPerSecond,
}: Pick<RelayNetworkInput, 'altitudeM' | 'satelliteCount' | 'occlusionFactor'> & {
  radiusM: number; dampingExponent: number; surfaceRangeM: number | null; kerbalism: boolean
  baseRate: number | null; antennaSpeed: number; minimumBitsPerSecond: number
}) {
  return useMemo(() => {
    if (surfaceRangeM === null) return null
    const { worst, best } = calculateSurfaceRotationExtrema(radiusM,
      { altitudeM, satelliteCount, occlusionFactor, dampingExponent }, surfaceRangeM)
    const metric = (link: typeof best) => {
      const rate = kerbalism ? calculateSurfaceExtremumRate(link.signalStrength, {
        baseRateBitsPerSecond: baseRate, dampingExponent, antennaSpeed, minimumBitsPerSecond,
      }) : null
      return {
        signal: signalPercent(link.signalStrength),
        signalColor: link.status === 'available' && link.signalStrength < WEAK_SURFACE_SIGNAL ? 'warning.main' : relayStatusColor[link.status],
        ...(kerbalism && {
          efficiency: signalPercent(link.dampedStrength),
          rate: rate === null ? 'Unavailable' : formatScienceRateBitsPerSecond(rate.rateBitsPerSecond),
        }),
        rateUnavailable: kerbalism && rate === null,
        floorApplied: rate?.floorApplied ?? false,
      }
    }
    const worstMetrics = metric(worst)
    const bestMetrics = metric(best)
    return {
      worst: worstMetrics, best: bestMetrics,
      rateUnavailable: worstMetrics.rateUnavailable || bestMetrics.rateUnavailable,
      floorApplied: worstMetrics.floorApplied || bestMetrics.floorApplied,
      warning: best.signalStrength === 0 ? 'No usable surface link at any rotation.'
        : worst.signalStrength === 0 ? 'Surface communication may be interrupted during rotation.'
          : worst.signalStrength < WEAK_SURFACE_SIGNAL ? 'Weak worst-case surface signal.' : undefined,
    }
  }, [radiusM, altitudeM, satelliteCount, occlusionFactor, dampingExponent, surfaceRangeM,
    kerbalism, baseRate, antennaSpeed, minimumBitsPerSecond])
}

function numeric(text: string): number {
  return text.trim() === '' ? NaN : Number(text)
}

function automaticAltitude(draft: Pick<BodyDraft, 'radius' | 'atmosphere' | 'soi'>, marginKm: number): string {
  return suggestRelayAltitudeKm(numeric(draft.radius), numeric(draft.atmosphere), marginKm, numeric(draft.soi))
}

function profile(body: CelestialBody | undefined, preset: RelayBodyPreset | undefined, marginKm = 10): BodyDraft {
  return {
    radius: preset ? String(preset.radiusM / 1000) : '',
    mu: preset ? String(preset.gravitationalParameter) : '',
    atmosphere: preset ? String(preset.atmosphereHeightM / 1000) : body?.hasAtmosphere ? '' : '0',
    soi: preset?.sphereOfInfluenceM !== undefined ? String(preset.sphereOfInfluenceM / 1000) : '',
    altitude: preset ? suggestRelayAltitudeKm(preset.radiusM / 1000, preset.atmosphereHeightM / 1000, marginKm,
      preset.sphereOfInfluenceM === undefined ? undefined : preset.sphereOfInfluenceM / 1000) : '',
    altitudeAutomatic: true,
    edited: false,
  }
}

function duration(seconds: number): string {
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total % 3600 / 60)
  const remainder = total % 60
  return hours ? `${number.format(hours)}h ${minutes}m ${remainder}s` : minutes ? `${minutes}m ${remainder}s` : `${remainder}s`
}

function distance(value: number): string {
  return `${number.format(value / 1000)} km`
}

function range(value: number): string {
  return value >= 1e9 ? `${number.format(value / 1e9)} Gm` : value >= 1e6 ? `${number.format(value / 1e6)} Mm` : distance(value)
}

/** Read-only summaries never replace the full-precision strings in the fields. */
function bodyValueDisplay(value: string, scientific = false): string | null {
  const parsed = numeric(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  if (!scientific) return bodyDisplayNumber.format(parsed)
  const superscript: Record<string, string> = { '-': '⁻', '+': '⁺', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
  return scientificNumber.format(parsed).replace(/E([+-]?\d+)/, (_, exponent: string) => ` × 10${[...exponent].map(character => superscript[character]).join('')}`)
}

function RelayContent({ open, pack, initialBodyId, onClose }: Omit<RelayPlannerDialogProps, 'onExited'>) {
  const references = useMemo(() => createPlanetaryReferenceResolver(pack), [pack])
  const catalog = useMemo(() => getSignalOrbitalCatalog(pack, references), [pack, references])
  const bodySystems = useMemo(() => groupCelestialBodyOptions(catalog.bodies), [catalog])
  const bodyDataSystems = useMemo(() => groupCelestialBodyOptions(catalog.bodies, true), [catalog])
  const stellarReferences = useMemo(() => new Map(catalog.bodies
    .filter(candidate => candidate.kind === 'star' && candidate.sourceId).map(candidate => [candidate.id, candidate])), [catalog])
  const bodies = pack.bodies.filter(body => body.kind === 'planet' || body.kind === 'moon')
  const first = bodies.find(body => body.id === initialBodyId) ?? bodies.find(body => body.id === pack.transferHubBodyId) ?? bodies[0]
  const [bodyId, setBodyId] = useState(first?.id ?? '')
  // Only stellar browsing diverges from the shared relay body selection.
  const [viewedStarId, setViewedStarId] = useState<string>()
  const viewedBodyId = viewedStarId ?? bodyId
  const bodyOverviewHeading = useRef<HTMLHeadingElement>(null)
  const focusBodyOverview = useRef(false)
  useEffect(() => {
    if (focusBodyOverview.current) {
      focusBodyOverview.current = false
      bodyOverviewHeading.current?.focus()
    }
  }, [viewedBodyId])
  const [profiles, setProfiles] = useState(() => new Map(first ? [[first.id, profile(first, references.relayPreset(first.id))]] : []))
  const body = bodies.find(candidate => candidate.id === bodyId) ?? first
  const browsableBodies = [...bodies, ...pack.bodies.filter(candidate => stellarReferences.has(candidate.id))]
  const viewedBody = browsableBodies.find(candidate => candidate.id === viewedBodyId) ?? body
  const selectableParent = browsableBodies.find(candidate => candidate.id === viewedBody?.parentId)
  const stellarReference = stellarReferences.get(viewedBodyId)
  const stellarSource = catalog.sources.find(candidate => candidate.id === stellarReference?.sourceId)
  const builtInPreset = references.relayPreset(bodyId)
  const current = profiles.get(bodyId) ?? profile(body, builtInPreset)
  const preset = builtInPreset ?? current.adoptedPreset
  const source = commNetSources.find(candidate => candidate.id === preset?.sourceId)
  const matchingPreset = references.matchingRelayPreset(bodyId)
  const matchingSource = commNetSources.find(candidate => candidate.id === matchingPreset?.preset.sourceId)
  const usesRssBodyData = preset?.sourceId === 'commnet-rss-bodies'
  const [radioId, setRadioId] = useState<RadioProfileId>(() => defaultRadioProfileId(pack.id))
  const radioProfile = getRadioProfile(radioId)
  const { relayAntennas, clientAntennas, vesselAntennas } = radioProfile
  const [dsnModifier, setDsnModifier] = useState('1')
  const [extendOpmDsn, setExtendOpmDsn] = useState(false)
  const canExtendOpmDsn = getBasePackId(pack.id) === 'opm' && supportsOpmDsnExtension(radioProfile)
  const opmDsnActive = canExtendOpmDsn && extendOpmDsn
  const dsnModifierActive = radioProfile.pbc || opmDsnActive
  const dsnLevels = getEffectiveDsnLevels(radioProfile, numeric(dsnModifier), opmDsnActive)
  const radioSources = opmDsnActive ? [...radioProfile.sources, opmDsnSource] : radioProfile.sources
  const dsnControls = (networkStyle = false) => <>
    {canExtendOpmDsn && <OpmDsnControl checked={extendOpmDsn} onChange={setExtendOpmDsn} />}
    {dsnModifierActive && <DsnModifierControls value={dsnModifier} onChange={setDsnModifier} pbc={radioProfile.pbc === true} networkStyle={networkStyle} />}
  </>
  const dsnSettingsValid = dsnLevels.every(level => Number.isFinite(level.power) && level.power > 0)
  const [dampingMode, setDampingMode] = useState<KerbalismDampingMode>('automatic')
  const [customExponent, setCustomExponent] = useState('6')
  const homeOrbitRadiusM = getKerbalismHomeOrbitRadiusM(pack, references)
  const maximumDsnPowerM = dsnLevels.at(-1)?.power ?? NaN
  const calibration = calibrateKerbalismDamping(homeOrbitRadiusM, maximumDsnPowerM)
  const dampingExponent = radioProfile.kerbalism ? dampingMode === 'automatic' ? dsnSettingsValid ? calibration.exponent : NaN : numeric(customExponent) : 1
  const dampingSettings = { mode: dampingMode, customExponent, onModeChange: setDampingMode, onExponentChange: setCustomExponent, calibration, homeOrbitRadiusM, maximumDsnPowerM }
  const dampingControls = radioProfile.kerbalism ? <KerbalismDampingControls {...dampingSettings} /> : null
  const [antennaSpeed, setAntennaSpeed] = useState(String(DEFAULT_KERBALISM_ANTENNA_SPEED))
  const [minimumBitsPerSecond, setMinimumBitsPerSecond] = useState(String(DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND))
  const rateSettings = { antennaSpeed, minimumBitsPerSecond, onSpeedChange: setAntennaSpeed, onMinimumChange: setMinimumBitsPerSecond }
  const rateControls = radioProfile.kerbalism ? <KerbalismRateControls {...rateSettings} /> : null
  const [mode, setMode] = useState<RelayMode>(() => readRelayModePreference())
  const advanced = mode === 'advanced'
  const [tab, setTab] = useState<RelayTab>(() => !first ? 'signals' : references.relayPreset(first.id) ? 'network' : 'body')
  const [signalsOpened, setSignalsOpened] = useState(!first)
  const [satelliteCount, setSatelliteCount] = useState(3)
  const [relayId, setRelayId] = useState(relayAntennas.find(antenna => antenna.id === 'hg-5')?.id ?? relayAntennas[0]?.id ?? '')
  const [clientId, setClientId] = useState(clientAntennas.find(antenna => antenna.id === 'communotron-16')?.id ?? clientAntennas[0]?.id ?? '')
  const [selectedDsnId, setDsnId] = useState(dsnLevels.at(-1)?.id ?? '')
  const dsnId = selectedDsnId === 'dsn4' && !opmDsnActive ? 'dsn3' : selectedDsnId
  const [relayCustomPower, setRelayCustomPower] = useState('')
  const [clientCustomPower, setClientCustomPower] = useState('')
  const [dsnCustomPower, setDsnCustomPower] = useState('')
  const [relayCustomRate, setRelayCustomRate] = useState('')
  const [clientCustomRate, setClientCustomRate] = useState('')
  const [relayArray, setRelayArray] = useState<AntennaArrayEntry[] | null>(null)
  const [clientArray, setClientArray] = useState<AntennaArrayEntry[] | null>(null)
  const [customEdit, setCustomEdit] = useState<{ role: AntennaArrayRole; power: string; rate: string } | null>(null)
  const [editingArray, setEditingArray] = useState<{ role: AntennaArrayRole; entries: AntennaArrayEntry[] } | null>(null)
  if (!open) {
    if (customEdit) setCustomEdit(null)
    if (editingArray) setEditingArray(null)
  }
  const [occlusion, setOcclusion] = useState<'full' | 'normal'>('full')
  const [rangeMultiplier, setRangeMultiplier] = useState('1')
  const [safetyMargin, setSafetyMargin] = useState('10')
  const [deploymentMode, setDeploymentMode] = useState<'lower' | 'higher'>('lower')
  const [phase, setPhase] = useState(0)
  const relayArrayResult = relayArray ? calculateAntennaArray(relayArray, 'relay', vesselAntennas) : null
  const clientArrayResult = clientArray ? calculateAntennaArray(clientArray, 'client', vesselAntennas) : null
  const normalOcclusionFactor = numeric(current.atmosphere) > 0 ? radioProfile.normalOcclusion.atmospheric : radioProfile.normalOcclusion.vacuum

  function changeMode(next: RelayMode) {
    setMode(next)
    writeRelayModePreference(next)
  }

  function openAdvanced(section: RelayTab = tab) {
    if (section === 'body') setViewedStarId(undefined)
    changeMode('advanced')
    setTab(section)
  }

  function openArray(role: AntennaArrayRole) {
    const saved = role === 'relay' ? relayArray : clientArray
    const selectedId = role === 'relay' ? relayId : clientId
    const options = role === 'relay' ? relayAntennas : vesselAntennas
    const antenna = options.find(option => option.id === selectedId)
      ?? options.find(option => option.id === (role === 'relay' ? 'hg-5' : 'communotron-16')) ?? options[0]!
    setEditingArray({ role, entries: saved ?? [{ antennaId: antenna.id, count: 1 }] })
  }

  function applyArray(entries: AntennaArrayEntry[]) {
    if (editingArray?.role === 'relay') {
      setRelayArray(entries)
      setRelayId('array')
    } else if (editingArray?.role === 'client') {
      setClientArray(entries)
      setClientId('array')
    }
    setEditingArray(null)
  }

  function openCustom(role: AntennaArrayRole) {
    setCustomEdit(role === 'relay'
      ? { role, power: relayCustomPower, rate: relayCustomRate }
      : { role, power: clientCustomPower, rate: clientCustomRate })
  }

  function applyCustom() {
    if (!customEdit || !customValid) return
    if (customEdit.role === 'relay') {
      setRelayCustomPower(customEdit.power)
      setRelayCustomRate(customEdit.rate)
      setRelayId('custom')
    } else {
      setClientCustomPower(customEdit.power)
      setClientCustomRate(customEdit.rate)
      setClientId('custom')
    }
    setCustomEdit(null)
  }

  function changeProfile(changes: Partial<BodyDraft>, marginKm = numeric(safetyMargin)) {
    const next = { ...current, ...changes }
    if (next.altitudeAutomatic) next.altitude = automaticAltitude(next, marginKm)
    setProfiles(previous => new Map(previous).set(bodyId, next))
  }

  function applyMatchingPreset(preset: RelayBodyPreset) {
    const { radius, mu, atmosphere, soi } = profile(body, preset)
    changeProfile({ radius, mu, atmosphere, soi, edited: false, adoptedPreset: preset })
  }

  function changeBody(id: string) {
    const nextBody = bodies.find(candidate => candidate.id === id)
    if (!nextBody) return
    const cached = profiles.get(id)
    const next = cached?.altitudeAutomatic
      ? { ...cached, altitude: automaticAltitude(cached, numeric(safetyMargin)) }
      : cached ?? profile(nextBody, references.relayPreset(id), numeric(safetyMargin))
    setProfiles(previous => new Map(previous).set(id, next))
    setViewedStarId(undefined)
    setBodyId(id)
    setPhase(0)
    if (!Number.isFinite(numeric(next.radius)) || !Number.isFinite(numeric(next.mu))) setTab('body')
  }

  function browseBody(id: string) {
    if (stellarReferences.has(id)) setViewedStarId(id)
    else if (viewedStarId && id === bodyId) setViewedStarId(undefined)
    else changeBody(id)
  }

  function navigateBody(id: string) {
    if (id === viewedBodyId) return
    focusBodyOverview.current = true
    browseBody(id)
  }

  const input: RelayNetworkInput = {
    body: {
      radiusM: numeric(current.radius) * 1000,
      gravitationalParameter: numeric(current.mu),
      atmosphereHeightM: numeric(current.atmosphere) * 1000,
      ...(current.soi.trim() ? { sphereOfInfluenceM: numeric(current.soi) * 1000 } : {}),
    },
    hasSurface: body?.hasSurface ?? false,
    satelliteCount,
    altitudeM: numeric(current.altitude) * 1000,
    relayPower: relayId === 'array' ? relayArrayResult?.status === 'success' ? relayArrayResult.effectivePower : NaN
      : relayId === 'custom' ? numeric(relayCustomPower) : relayAntennas.find(antenna => antenna.id === relayId)?.power ?? NaN,
    clientPower: clientId === 'array' ? clientArrayResult?.status === 'success' ? clientArrayResult.effectivePower : NaN
      : clientId === 'custom' ? numeric(clientCustomPower) : clientAntennas.find(antenna => antenna.id === clientId)?.power ?? NaN,
    dsnPower: dsnId === 'custom' ? numeric(dsnCustomPower) : dsnLevels.find(level => level.id === dsnId)?.power ?? NaN,
    rangeMultiplier: numeric(rangeMultiplier),
    occlusionFactor: occlusion === 'full' ? 1 : normalOcclusionFactor,
    phaseDeg: phase,
    stationLongitudeDeg: 0,
    safetyMarginM: numeric(safetyMargin) * 1000,
    deploymentMode,
    dampingExponent,
  }
  const missingParts = (id: string, array: AntennaArrayEntry[] | null, options: readonly { id: string }[]) => id === 'array'
    ? array?.filter(entry => !options.some(antenna => antenna.id === entry.antennaId)).map(entry => entry.antennaId) ?? []
    : id !== 'custom' && !options.some(antenna => antenna.id === id) ? [id] : []
  const missingRelay = missingParts(relayId, relayArray, relayAntennas)
  const missingClient = missingParts(clientId, clientArray, vesselAntennas)
  const missingIds = [...missingRelay, ...missingClient]
  const missingNames = missingIds.map(id => radioProfileOptions.flatMap(profile => profile.vesselAntennas).find(antenna => antenna.id === id)?.name ?? id)
  const restoreProfileId = getKerbalismRadioProfileId(radioId)
  const missingArrayRole = missingRelay.length && relayId === 'array' ? 'relay' : missingClient.length && clientId === 'array' ? 'client' : null
  const result = calculateRelayPlan(input)
  const success = result.status === 'success' ? result : null
  const deploymentValues = tab === 'deployment' && success ? {
    interval: duration(success.deployment.carrierPeriodS), total: duration(success.deployment.deploymentDurationS),
    periapsis: distance(success.deployment.periapsisAltitudeM), apoapsis: distance(success.deployment.apoapsisAltitudeM),
    injection: `${number.format(success.deployment.injectionDeltaVMps)} m/s`,
    circularization: `${number.format(success.deployment.relayCircularizationDeltaVMps)} m/s`,
  } : null

  const bodyOverrides = preset
    ? numeric(current.radius) !== preset.radiusM / 1000
      || numeric(current.mu) !== preset.gravitationalParameter
      || numeric(current.atmosphere) !== preset.atmosphereHeightM / 1000
      || (preset.sphereOfInfluenceM === undefined ? current.soi.trim() !== '' : numeric(current.soi) !== preset.sphereOfInfluenceM / 1000)
    : current.edited
  const bodySettingsActive = bodyOverrides || numeric(rangeMultiplier) !== 1 || input.occlusionFactor !== 1
  const advancedRadioSettingsActive = Boolean(radioProfile.kerbalism && (dampingMode !== 'automatic'
    || numeric(antennaSpeed) !== DEFAULT_KERBALISM_ANTENNA_SPEED
    || numeric(minimumBitsPerSecond) !== DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND
    || dsnModifierActive && numeric(dsnModifier) !== 1))
  const advancedAntennaSettingsActive = opmDsnActive || Boolean(dsnModifierActive && numeric(dsnModifier) !== 1) || dsnId === 'custom'
    || dsnId !== dsnLevels.at(-1)?.id
  const clearanceSettingsActive = numeric(safetyMargin) !== 10
  const networkSettingsActive = bodySettingsActive || advancedRadioSettingsActive || advancedAntennaSettingsActive || clearanceSettingsActive
  const deploymentSettingsActive = bodyOverrides || clearanceSettingsActive
  const homeName = bodies.find(candidate => candidate.id === pack.transferHubBodyId)?.name ?? 'the home body'

  function invalidSettingsSection(fallback: RelayTab): RelayTab {
    if (result.status !== 'invalid') return fallback
    const error = result.errors[0] ?? ''
    if (/Body radius|Gravitational parameter|Atmosphere height|Sphere of influence|Range multiplier|Occlusion factor/.test(error)) return 'body'
    if (/Safety margin/.test(error) || numeric(safetyMargin) !== 10 && /Raise the relay orbit/.test(error)) return 'deployment'
    if (/antenna power|DSN power|Damping exponent/.test(error)) return 'network'
    return fallback
  }
  const relayBaseRate = radioProfile.kerbalism ? resolveKerbalismBaseRate({ selection: relayId, customPower: relayCustomPower, array: relayArray }, vesselAntennas, numeric(relayCustomRate)) : null
  const clientBaseRate = radioProfile.kerbalism ? resolveKerbalismBaseRate({ selection: clientId, customPower: clientCustomPower, array: clientArray }, vesselAntennas, numeric(clientCustomRate)) : null
  const rateFor = (base: typeof relayBaseRate, rawStrength: number | null, linkAvailable: boolean) => base?.status === 'success' && rawStrength !== null
    ? calculateKerbalismBitrate({ baseRateBitsPerSecond: base.baseRateBitsPerSecond, rawStrength, dampingExponent, antennaSpeed: numeric(antennaSpeed), minimumBitsPerSecond: numeric(minimumBitsPerSecond), linkAvailable }) : null
  const neighborRate = success ? rateFor(relayBaseRate, success.neighborSignalStrength, success.ringLinkStatus === 'available' || success.ringLinkStatus === 'marginal') : null
  const stationRate = success ? rateFor(clientBaseRate, success.bestStationSignalStrength, success.stationLinks.some(link => link.status === 'available' || link.status === 'marginal')) : null
  const rateValue = (base: typeof relayBaseRate, rate: typeof neighborRate) => rate?.status === 'success' ? formatScienceRateBitsPerSecond(rate.rateBitsPerSecond)
    : base?.status === 'needs-rate' ? 'Enter full-strength rate' : base?.status === 'success' ? 'Check rate settings' : 'Check antenna rate'
  const surfacePerformance = useSurfaceRotationPerformance({
    radiusM: input.body.radiusM, altitudeM: input.altitudeM, satelliteCount, occlusionFactor: input.occlusionFactor,
    dampingExponent, surfaceRangeM: success && input.hasSurface ? success.surfaceRangeM : null,
    kerbalism: Boolean(radioProfile.kerbalism), baseRate: clientBaseRate?.status === 'success' ? clientBaseRate.baseRateBitsPerSecond : null,
    antennaSpeed: numeric(antennaSpeed), minimumBitsPerSecond: numeric(minimumBitsPerSecond),
  })
  const rateFloorMessage = `Minimum science rate applied · ${formatScienceRateBitsPerSecond(numeric(minimumBitsPerSecond))}`
  const rateFloorApplied = surfacePerformance?.floorApplied || [neighborRate, stationRate].some(rate => rate?.status === 'success' && rate.floorApplied)
  const customPowerValid = customEdit !== null && numeric(customEdit.power) > 0 && numeric(customEdit.power) <= 1e18
  const customRateValid = !radioProfile.kerbalism || !customEdit?.rate.trim()
    || numeric(customEdit.rate) >= 0 && numeric(customEdit.rate) <= MAX_KERBALISM_RATE_BITS_PER_SECOND
  const customValid = customPowerValid && customRateValid
  const customRoleName = customEdit?.role === 'relay' ? 'Relay' : 'Surface'
  const isPhoneSheet = useMediaQuery(phoneSheetQuery)
  const tabScroll = useRef<HTMLDivElement>(null)
  const networkResults = useRef<HTMLDivElement>(null)
  const coverage = success?.equatorialCoverageFraction === null ? 'No surface' : success ? `${number.format(success.equatorialCoverageFraction! < 1 ? Math.min(99.9, success.equatorialCoverageFraction! * 100) : 100)}%` : '—'

  function antennaField(label: string, value: string, setValue: (value: string) => void, options: readonly { id: string; name: string; power: number }[], role?: AntennaArrayRole) {
    const array = role === 'relay' ? relayArray : clientArray
    const arrayResult = role === 'relay' ? relayArrayResult : clientArrayResult
    const unavailable = value !== 'array' && value !== 'custom' && !options.some(option => option.id === value)
    const unavailableName = radioProfileOptions.flatMap(profile => profile.vesselAntennas).find(antenna => antenna.id === value)?.name ?? value
    const unavailableArray = value === 'array' && array?.some(entry => !vesselAntennas.some(antenna => antenna.id === entry.antennaId))
    const summary = array?.map(entry => `${entry.count} × ${vesselAntennas.find(antenna => antenna.id === entry.antennaId)?.name ?? entry.antennaId}`).join(', ')
    const power = role === 'relay' ? input.relayPower : role === 'client' ? input.clientPower : input.dsnPower
    const selectedName = value === 'array' ? `${summary} · Effective power ${range(arrayResult?.status === 'success' ? arrayResult.effectivePower : 0)}`
      : value === 'custom' ? 'Custom antenna' : unavailable ? `${unavailableName} (unavailable)` : options.find(option => option.id === value)?.name ?? ''
    const compactName = value === 'array' ? `Array (${arrayResult?.status === 'success' ? arrayResult.totalCount : '—'})`
      : value === 'communotron-16' ? selectedName
        : selectedName.replace(/^Communotron\s*/i, '').replace(/^DSN level\s*/i, 'Level ').replace('Custom antenna', 'Custom')
    return <TextField select fullWidth size="small" label={label} value={value} error={unavailable || unavailableArray} onChange={event => { if (event.target.value !== 'array' && (!role || event.target.value !== 'custom')) setValue(event.target.value) }} helperText={<Box component="span" data-testid={`relay-${role ?? 'dsn'}-power`}>{unavailable ? 'Unavailable in this setup' : unavailableArray ? 'Edit array or restore its radio setup' : Number.isFinite(power) && power > 0 ? range(power) : 'Enter power'}</Box>} slotProps={{ select: { renderValue: () => <Tooltip describeChild title={<span>{selectedName} · {Number.isFinite(power) ? range(power) : 'Enter power'}</span>}>
      <Box component="span" aria-description={selectedName}>{compactName}</Box>
    </Tooltip> } }} sx={commNetField}>
      {unavailable && <MenuItem value={value} disabled sx={commNetType.body}>{unavailableName} (unavailable)</MenuItem>}
      {options.map(option => <MenuItem key={option.id} value={option.id} sx={commNetType.body}>{option.name}</MenuItem>)}
      {role && <MenuItem value="array" onClick={() => openArray(role)} sx={commNetType.body}>Antenna array…</MenuItem>}
      {role ? <MenuItem value="custom" onClick={() => openCustom(role)} sx={commNetType.body}>Custom antenna…</MenuItem>
        : <MenuItem value="custom" sx={commNetType.body}>Custom power</MenuItem>}
    </TextField>
  }

  const bodyField = <CommNetBodySelect packId={pack.id}
    systems={tab === 'body' ? bodyDataSystems : bodySystems} eligibleBodies={tab === 'body' ? browsableBodies : bodies}
    label={tab === 'body' ? 'Celestial body' : 'Relay body'} value={tab === 'body' ? viewedBodyId : bodyId}
    onChange={tab === 'body' ? browseBody : changeBody} />

  const networkError = missingIds.length ? <UnavailableAntennaAlert names={missingNames} restoreLabel={getRadioProfile(restoreProfileId).name} onRestore={() => setRadioId(restoreProfileId)}
    replaceLabel={missingArrayRole ? 'Edit antenna array' : missingRelay.length ? 'Use HG-5' : 'Use Communotron 16'} onReplace={() => {
      if (missingArrayRole) openArray(missingArrayRole)
      else { if (missingRelay.length) setRelayId('hg-5'); if (missingClient.length) setClientId('communotron-16') }
  }} /> : <Alert severity="info" sx={{ py: .25, ...commNetType.secondary, '& .MuiAlert-message': { minWidth: 0 } }}>
      {result.status === 'invalid' ? result.errors[0] : 'Enter the body and orbit data to calculate a network.'}
      {!advanced && <Button size="small" onClick={() => openAdvanced(invalidSettingsSection('network'))} sx={{ ...commNetAction, display: 'block', mt: commNetGap.xs }}>Edit in Advanced mode</Button>}
    </Alert>

  return <>
    <DialogTitle id="relay-planner-title-row" sx={{ px: 1.5, py: .5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: .75, fontSize: 16, lineHeight: 1.5,
      [phoneSheet]: { flexWrap: 'nowrap', flexShrink: 0, lineHeight: 1.2, gap: .5 },
      [`@media ${shortLandscape}`]: { py: .25 },
    }}>
      <Box component="span" id="relay-planner-heading" sx={{ flex: 1, minWidth: 0, ...commNetType.title,
        '@media (max-width: 359px)': { fontSize: 18 } }}>CommNet relay planner</Box>
      <Box sx={{ order: { xs: 2, sm: 1 }, flexBasis: { xs: '100%', sm: 'auto' }, display: 'flex', justifyContent: 'flex-end',
        [phoneSheet]: { order: 1, flex: '0 0 auto' } }}>
        <ToggleButtonGroup exclusive size="small" aria-label="Relay planner mode" value={mode} onChange={(_, value: RelayMode | null) => { if (value) changeMode(value) }} sx={{ '& .MuiToggleButton-root': { minHeight: 32, px: 1.25, py: .5, fontSize: 12, textTransform: 'none', [phoneStyles]: { minHeight: 44, px: .85 } } }}>
          <ToggleButton value="basic">Basic</ToggleButton><ToggleButton value="advanced">Advanced</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      <IconButton aria-label="Close relay planner" size="small" onClick={onClose} sx={{ order: { xs: 1, sm: 2 }, [phoneSheet]: { order: 2, width: 44, height: 44, flexShrink: 0 }, [`@media ${shortLandscape}`]: { height: 36 } }}><CloseRounded sx={{ fontSize: 19 }} /></IconButton>
    </DialogTitle>
    <Tabs value={tab} onChange={(_, value: typeof tab) => { setTab(value); if (isPhoneSheet) tabScroll.current?.scrollTo(0, 0); if (value === 'signals') setSignalsOpened(true) }} aria-label="Relay planner sections" variant="fullWidth" sx={{ px: 1.5, minHeight: { xs: 40, sm: 32 }, flexShrink: 0, borderBottom: '1px solid', borderColor: 'divider', '& .MuiTab-root': { minHeight: { xs: 44, sm: 32 }, [`@media ${shortLandscape}`]: { minHeight: 38 }, minWidth: 0, py: .5, px: 1, fontSize: 12, textTransform: 'none' } }}>
      <Tab id="relay-network-tab" aria-controls="relay-network-panel" value="network" label="Network" disabled={!body} />
      <Tab id="relay-deployment-tab" aria-controls="relay-deployment-panel" value="deployment" label="Deployment" disabled={!body} />
      <Tab id="relay-body-tab" aria-controls="relay-body-panel" value="body" label="Body data" disabled={!body} />
      <Tab id="relay-signals-tab" aria-controls="relay-signals-panel" value="signals" label="Signals" />
    </Tabs>
    <DialogContent ref={tabScroll} sx={{ p: 1.5, minWidth: 0, minHeight: 0, overflowY: 'auto', [compact]: { pb: 1 },
      [phoneStyles]: {
        px: 1.25, scrollPaddingBlock: 8,
        '& .MuiInputBase-root': { minHeight: 44 },
        '& summary': { minHeight: 40, alignContent: 'center' },
      },
    }}>
      <Box role="tabpanel" id="relay-signals-panel" aria-labelledby="relay-signals-tab" hidden={tab !== 'signals'} sx={{ display: tab === 'signals' ? 'block' : 'none', minWidth: 0 }}>
        {signalsOpened && <InterplanetaryPlanner plannerOpen={open} pack={pack} catalog={catalog} bodySystems={bodySystems} initialBodyId={initialBodyId} radioId={radioId} onRadioChange={setRadioId} dsnModifier={dsnModifier} dsnControls={dsnControls()} opmDsnActive={opmDsnActive} rangeMultiplier={rangeMultiplier} onRangeMultiplierChange={setRangeMultiplier} dampingExponent={dampingExponent} dampingControls={dampingControls} antennaSpeed={numeric(antennaSpeed)} minimumBitsPerSecond={numeric(minimumBitsPerSecond)} rateControls={rateControls} mode={mode} onOpenAdvanced={() => openAdvanced('signals')} advancedRadioSettingsActive={advancedRadioSettingsActive} />}
      </Box>
      {tab === 'network' && body && <Stack role="tabpanel" id="relay-network-panel" aria-labelledby="relay-network-tab" spacing={1.5} sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'grid', gap: commNetGap.lg, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)',
          '@media (min-width: 850px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.8fr)' } }}>
          <Stack spacing={1.5} sx={{ minWidth: 0 }}>
            <Stack component="section" spacing={1.5} sx={commNetPanel}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: commNetGap.xs }}>
                <CommNetSection>Constellation setup</CommNetSection>
                <Button size="small" onClick={() => {
                  networkResults.current?.focus({ preventScroll: true })
                  networkResults.current?.scrollIntoView({ block: 'start' })
                }} sx={{ ...commNetAction, display: 'inline-flex', flexShrink: 0, '@media (min-width: 850px)': { display: 'none' } }}>View results</Button>
              </Stack>
              {bodyField}
              <TextField select fullWidth size="small" label="Radio setup" value={radioId} onChange={event => setRadioId(event.target.value as RadioProfileId)} sx={commNetField}>
                {radioProfileOptions.map(option => <MenuItem key={option.id} value={option.id} sx={commNetType.body}>{option.name}</MenuItem>)}
              </TextField>
              {usesRssBodyData && <Typography sx={{ ...commNetType.caption, color: 'text.secondary' }}>RSS body data</Typography>}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: commNetGap.sm }}>
                <CommNetNumberField grouped unitSize={13} label="Orbit altitude" min={0} value={current.altitude} unit="km" onChange={value => changeProfile({ altitude: value, altitudeAutomatic: false })} />
                <TextField select fullWidth size="small" label="Relay count" value={satelliteCount} onChange={event => setSatelliteCount(Number(event.target.value))} sx={commNetField}>
                  {Array.from({ length: 11 }, (_, index) => index + 2).map(count => <MenuItem key={count} value={count} sx={commNetType.body}>{count} relays</MenuItem>)}
                </TextField>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 136px), 1fr))', gap: commNetGap.sm }}>
                {antennaField('Relay antenna', relayId, setRelayId, relayAntennas, 'relay')}
                {antennaField('Surface antenna', clientId, setClientId, clientAntennas, 'client')}
              </Box>
              {!advanced && networkSettingsActive && <AdvancedSettingsNotice onOpen={() => openAdvanced(bodySettingsActive ? 'body' : clearanceSettingsActive ? 'deployment' : 'network')} />}
            </Stack>
            {success && <NetworkOverview result={success} coverage={coverage} distance={distance(success.neighborDistanceM)}
              period={duration(success.orbitalPeriodS)} dsn={advanced ? range(success.dsnRangeM) : undefined} />}
          </Stack>
          <Stack component="section" ref={networkResults} tabIndex={-1} aria-label="Network results" spacing={1.5} sx={{ minWidth: 0, scrollMarginTop: commNetGap.sm }}>
            {!dsnSettingsValid && <DsnModifierWarning onEdit={!advanced ? () => openAdvanced('network') : undefined} />}
            {success ? <>
              <NetworkStatus result={success} />
              <NetworkLinkPerformance
                relay={{ signal: signalPercent(success.neighborSignalStrength), signalColor: relayStatusColor[success.ringLinkStatus], ...(radioProfile.kerbalism && {
                  efficiency: signalPercent(success.neighborDampedStrength), rate: rateValue(relayBaseRate, neighborRate),
                }) }}
                surface={surfacePerformance}
                note={radioProfile.kerbalism ? <>
                  {success.bestStationSignalStrength !== null && clientBaseRate?.status === 'success' && clientBaseRate.externalCount === 0
                    && <Typography sx={{ ...commNetType.caption, color: 'text.secondary' }}>Internal antennas provide control but do not transmit science.</Typography>}
                  {numeric(minimumBitsPerSecond) > 0 && <Typography data-testid={rateFloorApplied ? 'relay-rate-floor' : undefined}
                    sx={{ ...commNetType.caption, color: rateFloorApplied ? 'warning.light' : 'text.secondary' }}>
                    <AlignmentText value={rateFloorApplied ? rateFloorMessage : ''} alternatives={[rateFloorMessage]} />
                  </Typography>}
                </> : null}
              />
              <Box sx={commNetPanel}>
                <RelayDiagram showSurfaceStatus input={input} result={success} bodyName={body.name} bodyColor={body.color}
                  kerbalism={radioProfile.kerbalism} onRotate={() => setPhase(value => (value + 15) % 360)}
                  surfaceDetails={<NetworkSurfaceAtRotation values={{
                    signal: success.bestStationSignalStrength === null ? 'No surface' : signalPercent(success.bestStationSignalStrength),
                    signalColor: success.bestStationSignalStrength === null ? 'text.secondary'
                      : success.bestStationSignalStrength >= WEAK_SURFACE_SIGNAL ? 'success.main'
                        : success.bestStationSignalStrength > 0 || success.stationLinks.some(link => link.status === 'marginal') ? 'warning.main' : 'error.main',
                    ...(radioProfile.kerbalism && {
                      efficiency: success.bestStationDampedStrength === null ? undefined : signalPercent(success.bestStationDampedStrength),
                      rate: success.bestStationSignalStrength === null ? 'No surface' : rateValue(clientBaseRate, stationRate),
                    }),
                  }} />} />
                {success.warnings.map(warning => <Typography key={warning} sx={{ mt: commNetGap.sm, ...commNetType.secondary, color: 'warning.light' }}>{warning}</Typography>)}
              </Box>
            </> : networkError}
          </Stack>
        </Box>
        {advanced && <Stack component="section" spacing={1.5}>
          <CommNetSection>Advanced configuration</CommNetSection>
          <Box sx={{ display: 'grid', alignItems: 'start', gap: commNetGap.md, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            <CommNetTopic open title="Radio and DSN settings">
              <Box sx={{ display: 'grid', gap: commNetGap.md, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
                {antennaField('DSN level', dsnId, setDsnId, dsnLevels)}
                {dsnControls(true)}
                {dsnId === 'custom' && <CommNetNumberField grouped unitSize={13} label="DSN power" value={dsnCustomPower} onChange={setDsnCustomPower} unit="m" min={Number.MIN_VALUE}
                  helperText="Enter the final effective power." />}
                <CommNetNumberField label="Range multiplier" value={rangeMultiplier} min={Number.MIN_VALUE} onChange={setRangeMultiplier} />
                <TextField select fullWidth size="small" label="Occlusion" value={occlusion} onChange={event => setOcclusion(event.target.value as typeof occlusion)} sx={commNetField}>
                  <MenuItem value="full" sx={commNetType.body}>Full radius</MenuItem><MenuItem value="normal" sx={commNetType.body}>{radioProfile.normalOcclusionLabel}</MenuItem>
                </TextField>
              </Box>
            </CommNetTopic>
            {radioProfile.kerbalism && <Stack spacing={1.5}>
              <KerbalismDampingControls {...dampingSettings} networkStyle />
              <KerbalismRateControls {...rateSettings} networkStyle />
            </Stack>}
          </Box>
        </Stack>}
        <RelayNetworkAssumptions profile={radioProfile.description} bodySource={source} radioSources={radioSources} kerbalism={radioProfile.kerbalism} pbc={radioProfile.pbc} home={homeName} />
      </Stack>}
      {tab === 'deployment' && body && <Stack role="tabpanel" id="relay-deployment-panel" aria-labelledby="relay-deployment-tab" spacing={1.5} sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'grid', gap: commNetGap.lg, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)',
          gridTemplateAreas: '"configuration" "plan" "instructions"',
          '@media (min-width: 850px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.8fr)',
            gridTemplateAreas: '"configuration plan" "instructions plan"', gridTemplateRows: 'auto 1fr' } }}>
          <Stack component="section" spacing={1.5} sx={{ ...commNetPanel, gridArea: 'configuration' }}>
            <CommNetSection>Deployment setup</CommNetSection>
            {bodyField}
            {!advanced && deploymentSettingsActive && <AdvancedSettingsNotice onOpen={() => openAdvanced(bodyOverrides ? 'body' : 'deployment')} />}
            <ToggleButtonGroup exclusive fullWidth aria-label="Carrier orbit" value={deploymentMode} onChange={(_, value: typeof deploymentMode | null) => { if (value) setDeploymentMode(value) }}
              sx={commNetToggle}>
              <ToggleButton value="lower">Lower carrier</ToggleButton><ToggleButton value="higher">Higher carrier</ToggleButton>
            </ToggleButtonGroup>
            <Box sx={{ display: 'grid', gridTemplateColumns: advanced ? 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))' : 'minmax(0, 1fr)', gap: commNetGap.md }}>
              <CommNetNumberField grouped unitSize={13} label="Target orbit altitude" min={0} value={current.altitude} unit="km" onChange={value => changeProfile({ altitude: value, altitudeAutomatic: false })} />
              {advanced && <CommNetNumberField label="Clearance margin" min={0} unitSize={13} value={safetyMargin} unit="km" onChange={value => {
                setSafetyMargin(value)
                if (current.altitudeAutomatic) changeProfile({}, numeric(value))
              }} />}
            </Box>
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) fit-content(54%)', gap: commNetGap.xs, ...commNetType.secondary,
              '& dt': { color: 'text.secondary' }, '& dd': { m: 0, minWidth: 0, overflowWrap: 'anywhere', textAlign: 'right', fontWeight: 500, fontVariantNumeric: 'tabular-nums' } }}>
              <dt>Relays from Network</dt><dd data-testid="deployment-relay-count">{satelliteCount} relays</dd>
              <dt>Relay spacing</dt><dd data-testid="deployment-relay-spacing">{number.format(360 / satelliteCount)}°</dd>
              <dt>Target orbital period</dt><dd>{success ? duration(success.orbitalPeriodS) : '—'}</dd>
            </Box>
          </Stack>
          <Stack spacing={1.5} sx={{ minWidth: 0, gridArea: 'plan' }}>
            {success && deploymentValues ? <>
              <DeploymentValidity plan={success.deployment} clearance={!advanced ? distance(input.safetyMarginM) : undefined} />
              <DeploymentPlan values={deploymentValues} />
              <Box component="section" sx={commNetPanel}>
                <CommNetSection>Orbital geometry</CommNetSection>
                <DeploymentDiagram input={input} result={success} bodyName={body.name} bodyColor={body.color} />
              </Box>
            </> : <Alert severity="error" sx={{ py: .4 }}>
              <Typography data-testid="relay-deployment-status" sx={{ ...commNetType.body, fontWeight: 700 }}>Deployment blocked</Typography>
              <Typography sx={commNetType.secondary}>{result.status === 'invalid' ? result.errors[0] : 'Enter a valid orbit first.'}</Typography>
              {!advanced && <Button size="small" onClick={() => openAdvanced(invalidSettingsSection('deployment'))} sx={commNetAction}>Edit in Advanced mode</Button>}
            </Alert>}
          </Stack>
          <DeploymentInstructions plan={success?.deployment} values={deploymentValues} count={satelliteCount} altitude={distance(input.altitudeM)} />
        </Box>
        <DeploymentFieldGuide source={source} />
      </Stack>}

      {viewedBody && tab === 'body' && <Box role="tabpanel" id="relay-body-panel" aria-labelledby="relay-body-tab" sx={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateAreas: '"reference" "overview" "characteristics" "guide"',
        gap: commNetGap.lg, alignItems: 'start',
        '@media (min-width: 600px)': {
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateRows: 'auto 1fr auto',
          gridTemplateAreas: '"reference overview" "characteristics overview" "guide guide"',
        },
      }}>
        <Stack spacing={1.5} sx={{ minWidth: 0, containerType: 'inline-size', gridArea: 'reference' }}>
          {stellarReference ? <RelayBodyReference bodyName={viewedBody.name} reference values={{
            radius: String(stellarReference.radiusM / 1000), mu: String(stellarReference.gravitationalParameter ?? ''),
            atmosphere: '', soi: '',
          }}>
            {bodyField}
          </RelayBodyReference> : advanced ? <Stack component="section" spacing={1.5} sx={commNetPanel}>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: commNetGap.xs }}>
              <CommNetSection>{builtInPreset ? current.edited ? 'Edited reference body data' : 'Reference body preset' : 'Custom body data'}</CommNetSection>
              {builtInPreset && <Button size="small" onClick={() => setProfiles(previous => new Map(previous).set(bodyId, profile(body, builtInPreset, numeric(safetyMargin))))} sx={commNetAction}>Restore preset</Button>}
            </Stack>
            {bodyField}
            {matchingPreset && matchingSource && <Stack spacing={.5} sx={{ alignItems: 'flex-start' }}>
              <Typography sx={{ ...commNetType.secondary, color: 'text.secondary' }}>
                {current.adoptedPreset ? 'Preset source' : 'Available preset'} · {matchingPreset.pack.shortName ?? matchingPreset.pack.name} ·{' '}
                <Link href={matchingSource.url} target="_blank" rel="noreferrer">{matchingSource.title}</Link>
              </Typography>
              <Typography id="relay-matching-preset-help" sx={{ ...commNetType.caption, color: 'text.secondary' }}>
                Use this only if it matches your installation. Applying it replaces the four physical inputs below.
              </Typography>
              <Button size="small" aria-describedby="relay-matching-preset-help" onClick={() => applyMatchingPreset(matchingPreset.preset)} sx={commNetAction}>
                {current.adoptedPreset ? 'Restore matching built-in preset' : 'Use matching built-in preset'}
              </Button>
            </Stack>}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateAreas: '"radius atmosphere" "mu soi" "occlusion multiplier"', columnGap: commNetGap.sm, rowGap: commNetGap.md, '@container (max-width: 399px)': { gridTemplateAreas: '"radius atmosphere" "mu mu" "soi soi" "occlusion multiplier"' } }}>
              <Box sx={{ gridArea: 'radius', minWidth: 0 }}><CommNetNumberField grouped unitSize={13} label="Body radius" value={current.radius} unit="km" min={Number.MIN_VALUE} onChange={value => changeProfile({ radius: value, edited: true })} /></Box>
              <Box sx={{ gridArea: 'atmosphere', minWidth: 0 }}><CommNetNumberField grouped unitSize={13} label="Atmosphere height" min={0} value={current.atmosphere} unit="km" onChange={value => changeProfile({ atmosphere: value, edited: true })} /></Box>
              <Box sx={{ gridArea: 'mu', minWidth: 0 }}>
                <CommNetNumberField grouped unitSize={13} label="Gravitational parameter" value={current.mu} unit="m³/s²" min={Number.MIN_VALUE} onChange={value => changeProfile({ mu: value, edited: true })} />
                {bodyValueDisplay(current.mu, true) !== null && <Typography component="output" aria-label="Gravitational parameter display" data-testid="relay-gravity-display" sx={{ display: 'block', mt: commNetGap.xs, ...commNetType.caption, color: 'text.secondary', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>≈ {bodyValueDisplay(current.mu, true)} m³/s²</Typography>}
              </Box>
              <Box sx={{ gridArea: 'soi', minWidth: 0 }}>
                <CommNetNumberField grouped unitSize={13} label="Sphere of influence" min={0} value={current.soi} unit="km" placeholder="Not supplied" onChange={value => changeProfile({ soi: value, edited: true })} />
                {bodyValueDisplay(current.soi) !== null && <Typography component="output" aria-label="Sphere of influence display" data-testid="relay-soi-display" sx={{ display: 'block', mt: commNetGap.xs, ...commNetType.caption, color: 'text.secondary', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>≈ {bodyValueDisplay(current.soi)} km</Typography>}
              </Box>
              <TextField select fullWidth size="small" label="Occlusion" value={occlusion} onChange={event => setOcclusion(event.target.value as typeof occlusion)} sx={{ ...commNetField, gridArea: 'occlusion' }}>
                <MenuItem value="full" sx={commNetType.body}>Full radius</MenuItem><MenuItem value="normal" sx={commNetType.body}>{radioProfile.normalOcclusionLabel}</MenuItem>
              </TextField>
              <Box sx={{ gridArea: 'multiplier', minWidth: 0 }}><CommNetNumberField label="Range multiplier" value={rangeMultiplier} min={Number.MIN_VALUE} onChange={setRangeMultiplier} /></Box>
            </Box>
            {result.status === 'invalid' && invalidSettingsSection('network') === 'body' && <Alert severity="warning" sx={commNetType.secondary}>{result.errors[0]}</Alert>}
            {!current.soi.trim() && <Typography sx={{ ...commNetType.secondary, color: 'text.secondary' }}>Sphere of influence unknown. Outer orbit limit unchecked.</Typography>}
          </Stack> : <>
            <RelayBodyReference bodyName={viewedBody.name} values={current} reference={Boolean(builtInPreset) && !bodyOverrides} onEdit={() => openAdvanced('body')}>
              {bodyField}
            </RelayBodyReference>
            {bodySettingsActive && <AdvancedSettingsNotice onOpen={() => openAdvanced('body')} />}
          </>}
        </Stack>
        <Box sx={{ gridArea: 'overview', minWidth: 0 }}>
          <RelayBodyOverview body={viewedBody} pack={pack} parent={selectableParent}
            headingRef={bodyOverviewHeading} onSelectBody={navigateBody}
            orbitingBodies={bodyDataSystems.flatMap(({ options }) => options
              .map(({ body: candidate }) => candidate).filter(candidate => candidate.parentBodyId === viewedBody.id
                && (candidate.kind === 'moon' || viewedBody.kind === 'star'
                  && (candidate.kind === 'planet' || stellarReferences.has(candidate.id)))))} />
        </Box>
        <Box sx={{ gridArea: 'characteristics', minWidth: 0 }}>
          <RelayBodyCharacteristics body={viewedBody} pack={pack} catalog={catalog} references={references} />
        </Box>
        <Box sx={{ gridArea: 'guide', minWidth: 0 }}>
          <RelayBodyHelp source={stellarReference ? stellarSource : source} radioSources={stellarReference ? [] : radioProfile.sources} stellar={Boolean(stellarReference)}
            blockingRadius={occlusion === 'full' ? 'the full body radius' : `${normalOcclusionFactor.toFixed(2)} × the body radius (${radioProfile.normalOcclusionLabel.replace(/ \(.*\)$/, '')})`} />
        </Box>
      </Box>}
    </DialogContent>
    <DialogActions sx={{ px: 1.5, py: .5, justifyContent: 'flex-end', borderTop: '1px solid', borderColor: 'divider' }}>
      <Button size="small" variant="contained" onClick={onClose} sx={{ minHeight: 34, px: 2, fontSize: 12 }}>Close</Button>
    </DialogActions>
    {customEdit && <CustomAntennaDialog name={customRoleName} powerLabel={`${customRoleName} power`} power={customEdit.power}
      onPowerChange={power => setCustomEdit({ ...customEdit, power })}
      rate={radioProfile.kerbalism ? {
        bits: customEdit.rate, onChange: rate => setCustomEdit({ ...customEdit, rate }),
      } : undefined}
      canApply={customValid} onApply={applyCustom} onClose={() => setCustomEdit(null)} />}
    {editingArray && <AntennaArrayDialog open role={editingArray.role} entries={editingArray.entries} antennas={vesselAntennas} onApply={applyArray} onClose={() => setEditingArray(null)} />}
  </>
}

function relayPlannerTheme(theme: Theme): Theme {
  const menu = theme.components?.MuiMenu
  return {
    ...theme,
    components: {
      ...theme.components,
      MuiTextField: {
        ...theme.components?.MuiTextField,
        defaultProps: {
          ...theme.components?.MuiTextField?.defaultProps,
          slots: { ...theme.components?.MuiTextField?.defaultProps?.slots, select: RelaySelect },
        },
      },
      MuiMenu: {
        ...menu,
        defaultProps: {
          ...menu?.defaultProps,
          // Keep option hit targets stationary while planner menus open.
          slots: { ...menu?.defaultProps?.slots, transition: Fade },
          transitionDuration: 150,
        },
      },
    },
  }
}

/** Mount the editable session on its first opening, then preserve it while closed. */
export default function RelayPlannerDialog({ open, pack, initialBodyId, onClose, onExited }: RelayPlannerDialogProps) {
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  return <Dialog open={open} onClose={onClose} onTransitionExited={onExited} keepMounted fullWidth maxWidth="lg" aria-labelledby="relay-planner-heading" sx={{
    '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)', maxWidth: 1050, maxHeight: 'calc(100dvh - 16px)',
    [phoneSheet]: {
      m: 0, width: '100%', height: '100dvh', maxHeight: '100dvh', borderRadius: 0, border: 0,
      pt: 'env(safe-area-inset-top)', pb: 'env(safe-area-inset-bottom)',
      pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)',
    },
  } }}>
    {opened && <ThemeProvider theme={relayPlannerTheme}>
      <RelayOverlayScope active={open}>
        <RelayContent open={open} pack={pack} initialBodyId={initialBodyId} onClose={onClose} />
      </RelayOverlayScope>
    </ThemeProvider>}
  </Dialog>
}
