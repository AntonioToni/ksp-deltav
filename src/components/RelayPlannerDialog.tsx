import { useMemo, useRef, useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Fade,
  IconButton, InputAdornment, Link, MenuItem, Stack, Tab, Tabs, TextField, ThemeProvider,
  ToggleButton, ToggleButtonGroup, Typography, useMediaQuery,
} from '@mui/material'
import type { Theme } from '@mui/material/styles'
import CloseRounded from '@mui/icons-material/CloseRounded'
import type { CelestialBody, PlanetPack } from '../types/planner'
import {
  commNetSources, findRelayBodyPreset,
} from '../data/commnet'
import { defaultRadioProfileId, getEffectiveDsnLevels, getRadioProfile, radioProfileOptions, type RadioProfileId } from '../data/radioProfiles'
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
import RelayBodyReference from './RelayBodyReference'
import AntennaArrayDialog from './AntennaArrayDialog'
import { RelayOverlayScope, RelaySelect, RelayTooltip as Tooltip } from './RelayOverlays'
import RelayDiagram from './RelayDiagram'
import { relayStatusColor } from '../theme'
import { phoneSheet, phoneSheetQuery, phoneStyles, shortLandscape } from '../responsive'
import { NetworkLinkPerformance, NetworkOverview, NetworkStatus, NetworkSurfaceAtRotation } from './RelayNetworkResults'
import RelayNetworkAssumptions, { NetworkDetails } from './RelayNetworkAssumptions'
import { SignalSection } from './SignalEnvelope'
import { AlignmentText } from './SignalAlignmentMetrics'
import { signalPanel } from './signalPanel'
import { signalAction, signalType } from './signalsStyles'
import DeploymentDiagram from './DeploymentDiagram'
import { DeploymentFieldGuide, DeploymentInstructions, DeploymentPlan, DeploymentValidity } from './RelayDeploymentResults'
import InterplanetaryPlanner from './InterplanetaryPlanner'
import KerbalismDampingControls, { type KerbalismDampingMode } from './KerbalismDampingControls'
import KerbalismRateControls from './KerbalismRateControls'
import UnavailableAntennaAlert from './UnavailableAntennaAlert'
import ScienceRateField from './ScienceRateField'
import DsnModifierControls, { DsnModifierWarning } from './DsnModifierControls'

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
}

type RelayTab = 'network' | 'deployment' | 'body' | 'signals'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const signalNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const bodyDisplayNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const scientificNumber = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 6 })
const signalPercent = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${signalNumber.format(value * 100)}%`
const fieldStyles = {
  minWidth: 0,
  '& .MuiInputBase-root': { fontSize: 13, minHeight: 40 },
  '& .MuiInputLabel-root': { fontSize: 16 },
  '& .MuiOutlinedInput-notchedOutline legend': { fontSize: 12 },
  '& .MuiSelect-select': { py: 1, pr: '28px !important' },
  '& .MuiFormHelperText-root': { mx: 0, fontSize: 12 },
} as const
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

function profile(body: CelestialBody | undefined, marginKm = 10): BodyDraft {
  const preset = body ? findRelayBodyPreset(body) : undefined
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

function NumericField({ label, value, onChange, unit, min = 0, max, optional = false, helperText }: { label: string; value: string; onChange: (value: string) => void; unit?: string; min?: number; max?: number; optional?: boolean; helperText?: string }) {
  const parsed = numeric(value)
  const invalid = value !== '' && (!Number.isFinite(parsed) || parsed < min || max !== undefined && parsed > max)
  return <TextField fullWidth size="small" type="number" label={label} value={value} error={invalid} onChange={event => onChange(event.target.value)}
    helperText={helperText} placeholder={optional ? 'Not supplied' : undefined} slotProps={{ htmlInput: { 'aria-label': label, min, max, step: 'any' }, input: unit ? { endAdornment: <InputAdornment position="end"><Typography sx={{ fontSize: 13 }}>{unit}</Typography></InputAdornment> } : undefined }} sx={fieldStyles} />
}

function RelayContent({ open, pack, initialBodyId, onClose }: Omit<RelayPlannerDialogProps, 'onExited'>) {
  const bodies = pack.bodies.filter(body => body.kind === 'planet' || body.kind === 'moon')
  const first = bodies.find(body => body.id === initialBodyId) ?? bodies.find(body => body.id === pack.transferHubBodyId) ?? bodies[0]
  const [bodyId, setBodyId] = useState(first?.id ?? '')
  const [profiles, setProfiles] = useState(() => new Map(first ? [[first.id, profile(first)]] : []))
  const body = bodies.find(candidate => candidate.id === bodyId) ?? first
  const current = profiles.get(bodyId) ?? profile(body)
  const preset = body ? findRelayBodyPreset(body) : undefined
  const source = commNetSources.find(candidate => candidate.id === preset?.sourceId)
  const usesRssBodyData = preset?.sourceId === 'commnet-rss-bodies'
  const [radioId, setRadioId] = useState<RadioProfileId>(() => defaultRadioProfileId(pack.id))
  const radioProfile = getRadioProfile(radioId)
  const { relayAntennas, clientAntennas, vesselAntennas } = radioProfile
  const [dsnModifier, setDsnModifier] = useState('1')
  const dsnLevels = getEffectiveDsnLevels(radioProfile, numeric(dsnModifier))
  const dsnSettingsValid = dsnLevels.every(level => Number.isFinite(level.power) && level.power > 0)
  const [dampingMode, setDampingMode] = useState<KerbalismDampingMode>('automatic')
  const [customExponent, setCustomExponent] = useState('6')
  const homeOrbitRadiusM = getKerbalismHomeOrbitRadiusM(pack)
  const maximumDsnPowerM = dsnLevels.at(-1)?.power ?? NaN
  const calibration = calibrateKerbalismDamping(homeOrbitRadiusM, maximumDsnPowerM)
  const dampingExponent = radioProfile.kerbalism ? dampingMode === 'automatic' ? dsnSettingsValid ? calibration.exponent : NaN : numeric(customExponent) : 1
  const dampingControls = radioProfile.kerbalism ? <KerbalismDampingControls mode={dampingMode} customExponent={customExponent} onModeChange={setDampingMode} onExponentChange={setCustomExponent} calibration={calibration} homeOrbitRadiusM={homeOrbitRadiusM} maximumDsnPowerM={maximumDsnPowerM} /> : null
  const [antennaSpeed, setAntennaSpeed] = useState(String(DEFAULT_KERBALISM_ANTENNA_SPEED))
  const [minimumBitsPerSecond, setMinimumBitsPerSecond] = useState(String(DEFAULT_KERBALISM_MINIMUM_BITS_PER_SECOND))
  const rateControls = radioProfile.kerbalism ? <KerbalismRateControls antennaSpeed={antennaSpeed} minimumBitsPerSecond={minimumBitsPerSecond} onSpeedChange={setAntennaSpeed} onMinimumChange={setMinimumBitsPerSecond} /> : null
  const [mode, setMode] = useState<RelayMode>(() => readRelayModePreference())
  const advanced = mode === 'advanced'
  const [tab, setTab] = useState<RelayTab>(() => !first ? 'signals' : findRelayBodyPreset(first) ? 'network' : 'body')
  const [signalsOpened, setSignalsOpened] = useState(!first)
  const [satelliteCount, setSatelliteCount] = useState(3)
  const [relayId, setRelayId] = useState(relayAntennas.find(antenna => antenna.id === 'hg-5')?.id ?? relayAntennas[0]?.id ?? '')
  const [clientId, setClientId] = useState(clientAntennas.find(antenna => antenna.id === 'communotron-16')?.id ?? clientAntennas[0]?.id ?? '')
  const [dsnId, setDsnId] = useState(dsnLevels.at(-1)?.id ?? '')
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

  function changeBody(id: string) {
    const nextBody = bodies.find(candidate => candidate.id === id)
    if (!nextBody) return
    const cached = profiles.get(id)
    const next = cached?.altitudeAutomatic
      ? { ...cached, altitude: automaticAltitude(cached, numeric(safetyMargin)) }
      : cached ?? profile(nextBody, numeric(safetyMargin))
    setProfiles(previous => new Map(previous).set(id, next))
    setBodyId(id)
    setPhase(0)
    if (!Number.isFinite(numeric(next.radius)) || !Number.isFinite(numeric(next.mu))) setTab('body')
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
    || radioProfile.pbc && numeric(dsnModifier) !== 1))
  const advancedAntennaSettingsActive = Boolean(radioProfile.pbc && numeric(dsnModifier) !== 1) || dsnId === 'custom'
    || dsnId !== dsnLevels.at(-1)?.id
  const clearanceSettingsActive = numeric(safetyMargin) !== 10
  const networkSettingsActive = bodySettingsActive || advancedRadioSettingsActive || advancedAntennaSettingsActive || clearanceSettingsActive
  const deploymentSettingsActive = bodyOverrides || clearanceSettingsActive
  const homeName = bodies.find(candidate => candidate.id === pack.transferHubBodyId)?.name ?? 'home'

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
    </Tooltip> } }} sx={fieldStyles}>
      {unavailable && <MenuItem value={value} disabled sx={{ fontSize: 13 }}>{unavailableName} (unavailable)</MenuItem>}
      {options.map(option => <MenuItem key={option.id} value={option.id} sx={{ fontSize: 13 }}>{option.name}</MenuItem>)}
      {role && <MenuItem value="array" onClick={() => openArray(role)} sx={{ fontSize: 13 }}>Antenna array…</MenuItem>}
      {role ? <MenuItem value="custom" onClick={() => openCustom(role)} sx={{ fontSize: 13 }}>Custom antenna…</MenuItem>
        : <MenuItem value="custom" sx={{ fontSize: 13 }}>Custom power</MenuItem>}
    </TextField>
  }

  const bodyField = <TextField select fullWidth size="small" label="Relay body" value={bodyId} onChange={event => changeBody(event.target.value)} sx={{ ...fieldStyles, maxWidth: tab === 'network' ? undefined : 380 }}>
    {bodies.map(candidate => <MenuItem key={candidate.id} value={candidate.id} sx={{ fontSize: 13 }}>{candidate.name}</MenuItem>)}
  </TextField>

  const bodyContext = <Typography sx={{ fontSize: 12, lineHeight: 1.35, color: 'text.secondary', overflowWrap: 'anywhere' }}>
    {usesRssBodyData ? 'RSS body data' : pack.shortName ?? pack.name} · {radioProfile.name}
  </Typography>

  const networkError = missingIds.length ? <UnavailableAntennaAlert names={missingNames} restoreLabel={getRadioProfile(restoreProfileId).name} onRestore={() => setRadioId(restoreProfileId)}
    replaceLabel={missingArrayRole ? 'Edit antenna array' : missingRelay.length ? 'Use HG-5' : 'Use Communotron 16'} onReplace={() => {
      if (missingArrayRole) openArray(missingArrayRole)
      else { if (missingRelay.length) setRelayId('hg-5'); if (missingClient.length) setClientId('communotron-16') }
    }} /> : <Alert severity="info" sx={{ py: .25, fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>
      {result.status === 'invalid' ? result.errors[0] : 'Enter the body and orbit data to calculate a network.'}
      {!advanced && <Button size="small" onClick={() => openAdvanced(invalidSettingsSection('network'))} sx={{ display: 'block', minHeight: 32, mt: .5, fontSize: 12 }}>Edit in Advanced mode</Button>}
    </Alert>

  return <>
    <DialogTitle id="relay-planner-title-row" sx={{ px: 1.5, py: .5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: .75, fontSize: 16, lineHeight: 1.5,
      [phoneSheet]: { flexWrap: 'nowrap', flexShrink: 0, lineHeight: 1.2, gap: .5 },
      [`@media ${shortLandscape}`]: { py: .25 },
    }}>
      <Box component="span" id="relay-planner-heading" sx={{ flex: 1, minWidth: 0, ...(tab === 'signals' ? signalType.title : {}),
        ...(tab === 'signals' && { '@media (max-width: 359px)': { fontSize: 18 } }) }}>CommNet relay planner</Box>
      <Box sx={{ order: { xs: 2, sm: 1 }, flexBasis: { xs: '100%', sm: 'auto' }, display: 'flex', justifyContent: 'flex-end',
        [phoneSheet]: { order: 1, flex: '0 0 auto' } }}>
        <ToggleButtonGroup exclusive size="small" aria-label="Relay planner mode" value={mode} onChange={(_, value: RelayMode | null) => { if (value) changeMode(value) }} sx={{ '& .MuiToggleButton-root': { minHeight: 32, px: 1.25, py: .5, fontSize: 12, textTransform: 'none', [phoneStyles]: { minHeight: tab === 'signals' ? 44 : 40, px: .85 } } }}>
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
        {signalsOpened && <InterplanetaryPlanner plannerOpen={open} pack={pack} initialBodyId={initialBodyId} radioId={radioId} onRadioChange={setRadioId} dsnModifier={dsnModifier} onDsnModifierChange={setDsnModifier} rangeMultiplier={rangeMultiplier} onRangeMultiplierChange={setRangeMultiplier} dampingExponent={dampingExponent} dampingControls={dampingControls} antennaSpeed={numeric(antennaSpeed)} minimumBitsPerSecond={numeric(minimumBitsPerSecond)} rateControls={rateControls} mode={mode} onOpenAdvanced={() => openAdvanced('signals')} advancedRadioSettingsActive={advancedRadioSettingsActive} />}
      </Box>
      {tab === 'network' && body && <Stack role="tabpanel" id="relay-network-panel" aria-labelledby="relay-network-tab" spacing={1.5} sx={{ minWidth: 0 }}>
        <Box>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .5 }}>
            <Typography component="h3" sx={{ fontSize: 17, fontWeight: 650 }}>Relay network</Typography>
            <Button size="small" onClick={() => {
              networkResults.current?.focus({ preventScroll: true })
              networkResults.current?.scrollIntoView({ block: 'start' })
            }}
              sx={{ display: 'none', [phoneStyles]: { display: 'inline-flex', fontSize: 12 } }}>View results</Button>
          </Stack>
          <Typography sx={{ mt: .25, fontSize: 13, color: 'text.secondary' }}>Design an equatorial relay constellation around a body.</Typography>
        </Box>
        <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)',
          '@media (min-width: 850px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.75fr)' } }}>
          <Stack spacing={1.25} sx={{ minWidth: 0 }}>
            <Stack component="section" spacing={1.05} sx={signalPanel}>
              <SignalSection number={1}>Constellation setup</SignalSection>
              {bodyField}
              <TextField select fullWidth size="small" label="Radio setup" value={radioId} onChange={event => setRadioId(event.target.value as RadioProfileId)} sx={fieldStyles}>
                {radioProfileOptions.map(option => <MenuItem key={option.id} value={option.id} sx={{ fontSize: 13 }}>{option.name}</MenuItem>)}
              </TextField>
              {usesRssBodyData && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>RSS body data · {radioProfile.name}</Typography>}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
                <NumericField label="Orbit altitude" value={current.altitude} unit="km" onChange={value => changeProfile({ altitude: value, altitudeAutomatic: false })} />
                <TextField select fullWidth size="small" label="Relay count" value={satelliteCount} onChange={event => setSatelliteCount(Number(event.target.value))} sx={fieldStyles}>
                  {Array.from({ length: 11 }, (_, index) => index + 2).map(count => <MenuItem key={count} value={count} sx={{ fontSize: 13 }}>{count} relays</MenuItem>)}
                </TextField>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: .75 }}>
                {antennaField('Relay antenna', relayId, setRelayId, relayAntennas, 'relay')}
                {antennaField('Surface antenna', clientId, setClientId, clientAntennas, 'client')}
              </Box>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Each relay uses the selected relay antenna setup.</Typography>
              {!advanced && networkSettingsActive && <AdvancedSettingsNotice onOpen={() => openAdvanced(bodySettingsActive ? 'body' : clearanceSettingsActive ? 'deployment' : 'network')} />}
            </Stack>
            <NetworkOverview result={success} coverage={coverage} distance={success ? distance(success.neighborDistanceM) : ''}
              period={success ? duration(success.orbitalPeriodS) : ''} dsn={advanced && success ? range(success.dsnRangeM) : undefined} home={homeName} />
          </Stack>
          <Stack component="section" ref={networkResults} tabIndex={-1} aria-label="Network results" spacing={1.1} sx={{ minWidth: 0 }}>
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
                    && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Internal antennas provide control but do not transmit science.</Typography>}
                  {numeric(minimumBitsPerSecond) > 0 && <Typography data-testid={rateFloorApplied ? 'relay-rate-floor' : undefined}
                    sx={{ fontSize: 12, lineHeight: 1.4, color: rateFloorApplied ? 'warning.light' : 'text.secondary' }}>
                    <AlignmentText value={rateFloorApplied ? rateFloorMessage : 'Rates estimate science throughput for each hop.'}
                      alternatives={[rateFloorMessage, 'Rates estimate science throughput for each hop.']} />
                  </Typography>}
                </> : null}
              />
              <Box sx={signalPanel}>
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
                {success.warnings.map(warning => <Typography key={warning} sx={{ mt: .75, fontSize: 12, color: 'warning.light' }}>{warning}</Typography>)}
              </Box>
            </> : networkError}
          </Stack>
        </Box>
        {advanced && <Stack component="section" spacing={.85}>
          <SignalSection number={4}>Advanced configuration</SignalSection>
          <Box sx={{ display: 'grid', alignItems: 'start', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            <NetworkDetails open summary="Radio and DSN settings">
              <Stack spacing={1.35} sx={{ pt: .75, pb: 1 }}>
                <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
                  {antennaField('DSN level', dsnId, setDsnId, dsnLevels)}
                  {radioProfile.pbc && <DsnModifierControls value={dsnModifier} onChange={setDsnModifier} />}
                  {dsnId === 'custom' && <NumericField label="DSN power" value={dsnCustomPower} onChange={setDsnCustomPower} unit="m" min={Number.MIN_VALUE}
                    helperText="Enter the final power in metres. The radio setup does not multiply custom values again." />}
                  <NumericField label="Range multiplier" value={rangeMultiplier} min={Number.MIN_VALUE} onChange={setRangeMultiplier} />
                  <TextField select fullWidth size="small" label="Occlusion" value={occlusion} onChange={event => setOcclusion(event.target.value as typeof occlusion)} sx={fieldStyles}>
                    <MenuItem value="full" sx={{ fontSize: 13 }}>Full radius</MenuItem><MenuItem value="normal" sx={{ fontSize: 13 }}>{radioProfile.normalOcclusionLabel}</MenuItem>
                  </TextField>
                </Box>
              </Stack>
            </NetworkDetails>
            {radioProfile.kerbalism && <Stack spacing={.75}>{dampingControls}{rateControls}</Stack>}
          </Box>
        </Stack>}
        <RelayNetworkAssumptions profile={radioProfile.description} bodySource={source} radioSources={radioProfile.sources} kerbalism={radioProfile.kerbalism} />
      </Stack>}
      {tab === 'deployment' && body && <Stack role="tabpanel" id="relay-deployment-panel" aria-labelledby="relay-deployment-tab" spacing={1.5} sx={{ minWidth: 0 }}>
        <Box>
          <Typography component="h3" sx={{ fontSize: 17, fontWeight: 650 }}>Carrier deployment</Typography>
          <Typography sx={{ mt: .25, fontSize: 13, color: 'text.secondary' }}>Place evenly spaced relays around {body.name} with a resonant carrier orbit.</Typography>
        </Box>
        <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)',
          gridTemplateAreas: '"configuration" "plan" "instructions"',
          '@media (min-width: 850px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.75fr)',
            gridTemplateAreas: '"configuration plan" "instructions plan"', gridTemplateRows: 'auto 1fr' } }}>
          <Stack component="section" spacing={1.1} sx={{ ...signalPanel, gridArea: 'configuration' }}>
            <SignalSection number={1}>Deployment configuration</SignalSection>
            <Stack spacing={.45} sx={{ pt: .5 }}>{bodyField}{bodyContext}</Stack>
            {!advanced && deploymentSettingsActive && <AdvancedSettingsNotice onOpen={() => openAdvanced(bodyOverrides ? 'body' : 'deployment')} />}
            <ToggleButtonGroup exclusive fullWidth aria-label="Carrier orbit" value={deploymentMode} onChange={(_, value: typeof deploymentMode | null) => { if (value) setDeploymentMode(value) }}
              sx={{ '& .MuiToggleButton-root': { flex: 1, minHeight: 40, py: .5, px: .5, fontSize: 12 } }}>
              <ToggleButton value="lower">Lower carrier</ToggleButton><ToggleButton value="higher">Higher carrier</ToggleButton>
            </ToggleButtonGroup>
            <Box sx={{ display: 'grid', gridTemplateColumns: advanced ? 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))' : 'minmax(0, 1fr)', gap: .85, pt: .5 }}>
              <NumericField label="Target orbit altitude" value={current.altitude} unit="km" onChange={value => changeProfile({ altitude: value, altitudeAutomatic: false })} />
              {advanced && <NumericField label="Clearance margin" value={safetyMargin} unit="km" onChange={value => {
                setSafetyMargin(value)
                if (current.altitudeAutomatic) changeProfile({}, numeric(value))
              }} />}
            </Box>
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) fit-content(54%)', gap: .6, fontSize: 13,
              '& dt': { color: 'text.secondary' }, '& dd': { m: 0, minWidth: 0, overflowWrap: 'anywhere', textAlign: 'right', fontWeight: 550, fontVariantNumeric: 'tabular-nums' } }}>
              <dt>Relay count (from Network)</dt><dd data-testid="deployment-relay-count">{satelliteCount} relays</dd>
              <dt>Relay spacing</dt><dd data-testid="deployment-relay-spacing">{number.format(360 / satelliteCount)}°</dd>
              <dt>Target orbital period</dt><dd>{success ? duration(success.orbitalPeriodS) : '—'}</dd>
            </Box>
          </Stack>
          <Stack spacing={1.1} sx={{ minWidth: 0, gridArea: 'plan' }}>
            {success && deploymentValues ? <>
              <DeploymentValidity plan={success.deployment} clearance={!advanced ? distance(input.safetyMarginM) : undefined} />
              <DeploymentPlan values={deploymentValues} />
              <Box component="section" sx={signalPanel}>
                <Typography component="h4" sx={{ fontSize: 14, fontWeight: 650 }}>Orbital geometry</Typography>
                <DeploymentDiagram input={input} result={success} bodyName={body.name} bodyColor={body.color} />
              </Box>
            </> : <Alert severity="error" sx={{ py: .4 }}>
              <Typography data-testid="relay-deployment-status" sx={{ fontSize: 14, fontWeight: 650 }}>Deployment blocked</Typography>
              <Typography sx={{ fontSize: 12 }}>{result.status === 'invalid' ? result.errors[0] : 'Enter a valid orbit first.'}</Typography>
              {!advanced && <Button size="small" onClick={() => openAdvanced(invalidSettingsSection('deployment'))} sx={{ mt: .4, fontSize: 12 }}>Edit in Advanced mode</Button>}
            </Alert>}
          </Stack>
          <DeploymentInstructions plan={success?.deployment} values={deploymentValues} count={satelliteCount} altitude={distance(input.altitudeM)} />
        </Box>
        <DeploymentFieldGuide source={source} />
      </Stack>}

      {body && tab === 'body' && <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1.5, alignItems: 'start', '@media (min-width: 600px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' } }}>
        <Box role="tabpanel" id="relay-body-panel" aria-labelledby="relay-body-tab" sx={{ minWidth: 0, containerType: 'inline-size' }}>
          <Stack spacing={1}>
            <Stack spacing={.45} sx={{ ...signalPanel, pt: 1.65 }}>{bodyField}{bodyContext}</Stack>
            {advanced ? <>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .5 }}>
              <Typography component="h3" sx={{ fontSize: 14, fontWeight: 500, lineHeight: 1.4 }}>{preset ? current.edited ? 'Edited reference body data' : 'Reference body preset' : 'Enter body data for this system'}</Typography>
              {preset && <Button size="small" onClick={() => setProfiles(previous => new Map(previous).set(bodyId, profile(body, numeric(safetyMargin))))} sx={{ minHeight: 32, fontSize: 12, minWidth: 0, flexShrink: 0, whiteSpace: 'nowrap' }}>Restore preset</Button>}
            </Stack>
            <Box sx={{ pt: .5, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateAreas: '"radius atmosphere" "mu soi" "occlusion multiplier"', columnGap: .75, rowGap: 1.5, '@container (max-width: 399px)': { gridTemplateAreas: '"radius atmosphere" "mu mu" "soi soi" "occlusion multiplier"' } }}>
              <Box sx={{ gridArea: 'radius', minWidth: 0 }}><NumericField label="Body radius" value={current.radius} unit="km" min={Number.MIN_VALUE} onChange={value => changeProfile({ radius: value, edited: true })} /></Box>
              <Box sx={{ gridArea: 'atmosphere', minWidth: 0 }}><NumericField label="Atmosphere height" value={current.atmosphere} unit="km" onChange={value => changeProfile({ atmosphere: value, edited: true })} /></Box>
              <Box sx={{ gridArea: 'mu', minWidth: 0 }}>
                <NumericField label="Gravitational parameter" value={current.mu} unit="m³/s²" min={Number.MIN_VALUE} onChange={value => changeProfile({ mu: value, edited: true })} />
                {bodyValueDisplay(current.mu, true) !== null && <Typography component="output" aria-label="Gravitational parameter display" data-testid="relay-gravity-display" sx={{ display: 'block', mt: .5, fontSize: 11, lineHeight: 1.4, color: 'text.secondary', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>≈ {bodyValueDisplay(current.mu, true)} m³/s²</Typography>}
              </Box>
              <Box sx={{ gridArea: 'soi', minWidth: 0 }}>
                <NumericField label="Sphere of influence" value={current.soi} unit="km" optional onChange={value => changeProfile({ soi: value, edited: true })} />
                {bodyValueDisplay(current.soi) !== null && <Typography component="output" aria-label="Sphere of influence display" data-testid="relay-soi-display" sx={{ display: 'block', mt: .5, fontSize: 11, lineHeight: 1.4, color: 'text.secondary', fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>≈ {bodyValueDisplay(current.soi)} km</Typography>}
              </Box>
              <TextField select fullWidth size="small" label="Occlusion" value={occlusion} onChange={event => setOcclusion(event.target.value as typeof occlusion)} sx={{ ...fieldStyles, gridArea: 'occlusion' }}>
                <MenuItem value="full" sx={{ fontSize: 13 }}>Full radius</MenuItem><MenuItem value="normal" sx={{ fontSize: 13 }}>{radioProfile.normalOcclusionLabel}</MenuItem>
              </TextField>
              <Box sx={{ gridArea: 'multiplier', minWidth: 0 }}><NumericField label="Range multiplier" value={rangeMultiplier} min={Number.MIN_VALUE} onChange={setRangeMultiplier} /></Box>
            </Box>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>Signal blocking uses {occlusion === 'full' ? 'the full body radius' : `${normalOcclusionFactor.toFixed(2)} × the body radius (${radioProfile.normalOcclusionLabel.replace(/ \(.*\)$/, '')})`}. Surface craft stay on the actual surface. Without a sphere-of-influence value, the outer orbit limit is not checked.</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{usesRssBodyData ? 'RSS presets provide this body’s size, atmosphere and gravity.' : 'Edit these values only if they differ in your installation.'} Choose antenna rules under Radio setup on Network. Terrain, gravity from other bodies, RealAntennas and RemoteTech are not simulated.</Typography>
            </> : <>
              <RelayBodyReference bodyName={body?.name ?? 'Selected body'} values={current} reference={Boolean(preset) && !bodyOverrides} onEdit={() => openAdvanced('body')} />
              {bodySettingsActive && <AdvancedSettingsNotice onOpen={() => openAdvanced('body')} />}
            </>}
            <NetworkDetails summary="Body field guide">
              <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.4 }}>Body radius is the distance from the center to the surface. Atmosphere height is measured above that surface. Gravitational parameter (GM) describes the body's gravity for orbit calculations. It uses m³/s², not the surface-gravity value in m/s².</Typography>
              <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.4 }}>Sphere of influence is the radius of the region where KSP uses this body's gravity, measured from its center. Leave it blank if unknown. Occlusion chooses the radius used to block radio signals; it does not resize the body or atmosphere. Range multiplier scales antenna link distances to match your CommNet settings.</Typography>
              <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>The approximate summaries make long values easier to read. The fields keep every entered digit, and calculations use those full values.</Typography>
            </NetworkDetails>
            <NetworkDetails summary="Body data and radio sources">
              <Stack spacing={.75} sx={{ mt: .5 }}>
                {source && <Link href={source.url} target="_blank" rel="noreferrer" sx={{ fontSize: 12, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{source.title}</Link>}
                {radioProfile.sources.filter(reference => reference.id.startsWith('commnet-rss-') || reference.id.startsWith('commnet-kerbalism-') || reference.id.startsWith('commnet-pbc-')).map(reference => <Link key={reference.id} href={reference.url} target="_blank" rel="noreferrer" sx={{ fontSize: 12, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{reference.title}</Link>)}
                {!source && <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>No built-in body source is available. These body values are supplied by you.</Typography>}
              </Stack>
            </NetworkDetails>
          </Stack>
        </Box>

        <Box sx={signalPanel}>
          {success
            ? <RelayDiagram input={input} result={success} bodyName={body.name} bodyColor={body.color} kerbalism={radioProfile.kerbalism} onRotate={() => setPhase(value => (value + 15) % 360)} />
            : <Box sx={{ minHeight: 130, height: '100%', display: 'flex', flexDirection: 'column', gap: .75, alignItems: 'center', justifyContent: 'center', px: 2, border: '1px dashed', borderColor: 'divider', borderRadius: 1 }}><Typography sx={{ textAlign: 'center', color: 'text.secondary', fontSize: 12 }}>{result.status === 'invalid' ? result.errors[0] : 'Enter valid body and orbit data to preview the relay positions.'}</Typography>{!advanced && invalidSettingsSection('body') !== 'body' && <Button size="small" onClick={() => openAdvanced(invalidSettingsSection('body'))} sx={{ minHeight: 32, fontSize: 12 }}>Fix radio settings in Advanced mode</Button>}</Box>}
          {success && !body.hasSurface && <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.45 }}>{advanced ? 'This body has no landable surface, so only relay links and the DSN distance limit are shown.' : 'This body has no landable surface, so only relay links are shown.'}</Typography>}
          {success?.warnings.map((warning, index) => <Typography key={index} sx={{ mt: .5, fontSize: 12, lineHeight: 1.45, color: 'secondary.main' }}>{warning}</Typography>)}
        </Box>
      </Box>}
    </DialogContent>
    <DialogActions sx={{ px: 1.5, py: .5, justifyContent: 'space-between', borderTop: '1px solid', borderColor: 'divider' }}>
      {tab === 'signals' ? <Button size="small" sx={signalAction} onClick={() => {
        const help = tabScroll.current?.querySelector<HTMLDetailsElement>('#signals-help')
        if (!help) return
        help.open = true
        const summary = help.querySelector('summary')
        summary?.focus({ preventScroll: true })
        summary?.scrollIntoView({ block: 'start' })
      }}>Help &amp; sources</Button> : <Link href="https://github.com/AntonioToni/ksp-deltav/blob/main/docs/RELAYS.md" target="_blank" rel="noreferrer" sx={{ fontSize: 13 }}>Relay guide</Link>}
      <Button size="small" variant="contained" onClick={onClose} sx={{ minHeight: 34, px: 2, fontSize: 12 }}>Close</Button>
    </DialogActions>
    {customEdit && <Dialog open fullWidth maxWidth="xs" aria-labelledby="network-custom-antenna-title" onClose={() => setCustomEdit(null)}>
      <DialogTitle id="network-custom-antenna-title">Custom antenna · {customRoleName}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.65} sx={{ pt: .85 }}>
          <NumericField label={`${customRoleName} power`} value={customEdit.power} onChange={power => setCustomEdit({ ...customEdit, power })}
            unit="m" min={Number.MIN_VALUE} max={1e18} helperText={customPowerValid ? 'Enter the final combined rating in metres. The radio setup does not multiply custom values again.' : 'Enter a power greater than 0 and up to 10¹⁸ m.'} />
          {radioProfile.kerbalism && <ScienceRateField label={`${customRoleName} full-strength rate`}
            valueBitsPerSecond={customEdit.rate} onChangeBitsPerSecond={rate => setCustomEdit({ ...customEdit, rate })}
            helperText="Before Antenna speed and damping. Leave blank if the rate is unknown." />}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 1.5 }}>
        <Button onClick={() => setCustomEdit(null)}>Cancel</Button>
        <Button variant="contained" disabled={!customValid} onClick={applyCustom}>Apply</Button>
      </DialogActions>
    </Dialog>}
    {editingArray && <AntennaArrayDialog open role={editingArray.role} entries={editingArray.entries} antennas={vesselAntennas} radioLabel={radioProfile.name} onApply={applyArray} onClose={() => setEditingArray(null)} />}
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
    '@media (min-width: 850px) and (min-height: 501px)': {
      // Sampling and warning transitions change the Signals panel's height.
      // Keep the header and its controls in place while those results change.
      '& .MuiDialog-container:has(#relay-signals-tab[aria-selected="true"])': {
        '--signals-dialog-top': 'clamp(8px, (100dvh - 840px) / 2, 80px)',
        alignItems: 'flex-start',
        '& .MuiDialog-paper': { mt: 'var(--signals-dialog-top)', maxHeight: 'calc(100dvh - var(--signals-dialog-top) - 8px)' },
      },
    },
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
