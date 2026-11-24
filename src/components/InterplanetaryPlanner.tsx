import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, Link, ListSubheader, MenuItem,
  IconButton, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material'
import AddRounded from '@mui/icons-material/AddRounded'
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded'
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded'
import type { PlanetPack } from '../types/planner'
import { interplanetarySources } from '../data/interplanetary'
import { getSignalOrbitalCatalog } from '../data/signalOrbitalCatalog'
import { getEffectiveDsnLevels, getRadioProfile, radioProfileOptions, type RadioProfileId } from '../data/radioProfiles'
import { getKerbalismRadioProfileId } from '../data/kerbalism'
import { calculateAntennaArray, type AntennaArrayEntry } from '../utils/antennaArray'
import { calculateOrbitalSignal, sampleOrbitalSignals } from '../utils/orbitalSignals'
import { applyOrbitalOverrides, type OrbitalOverrideDrafts } from '../utils/orbitalOverrides'
import { utToGameDate } from '../utils/gameTime'
import { normalizeDegrees } from '../utils/orbitalGeometry'
import type { OrbitalBody, OrbitalPositionMode, OrbitalSignalInput, OrbitalSignalResult, OrbitalSignalSample } from '../types/orbital'
import { resolveSignalEndpointPower } from '../utils/signalEndpoint'
import { calculateKerbalismBitrate, resolveKerbalismBaseRate } from '../utils/kerbalismBitrate'
import { formatScienceRateBitsPerSecond } from '../utils/formatScienceRate'
import type { RelayMode } from '../utils/relayMode'
import AdvancedSettingsNotice from './AdvancedSettingsNotice'
import AntennaArrayDialog from './AntennaArrayDialog'
import OrbitalSignalDiagram from './OrbitalSignalDiagram'
import SignalPositionControls from './SignalPositionControls'
import OrbitalElementsEditor from './OrbitalElementsEditor'
import ScienceRateField from './ScienceRateField'
import UnavailableAntennaAlert from './UnavailableAntennaAlert'
import SignalEnvelope, { SignalSection } from './SignalEnvelope'
import { signalPanel } from './signalPanel'
import { scheduleOrbitalEnvelope, scheduleOrbitalSampling, type OrbitalEnvelope } from '../utils/orbitalEnvelope'
import { MAX_KERBALISM_RATE_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import DsnModifierControls, { DsnModifierWarning } from './DsnModifierControls'
import SignalPathEnvelope, { PathHopRanges } from './SignalPathEnvelope'
import SignalPathSimulation from './SignalPathSimulation'
import { buildPathEnvelope, preparePathEnvelope, type PathEnvelope } from '../utils/orbitalPathEnvelope'
import { MAX_SIGNAL_RELAYS, preparePathRadio, type PathSelectionMode } from '../utils/signalPath'

interface InterplanetaryPlannerProps {
  mode: RelayMode
  onOpenAdvanced: () => void
  advancedRadioSettingsActive: boolean
  pack: PlanetPack
  initialBodyId: string | null
  radioId: RadioProfileId
  onRadioChange: (id: RadioProfileId) => void
  dsnModifier: string
  onDsnModifierChange: (value: string) => void
  rangeMultiplier: string
  onRangeMultiplierChange: (value: string) => void
  dampingExponent: number
  dampingControls: ReactNode
  antennaSpeed: number
  minimumBitsPerSecond: number
  rateControls: ReactNode
}

interface EndpointDraft {
  selection: string
  customPower: string
  customRate: string
  array: AntennaArrayEntry[] | null
}

type Endpoint = 'a' | 'b' | number

const defaultLoadout: EndpointDraft = { selection: 'ra-100', customPower: '', customRate: '', array: null }

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const fieldStyles = {
  minWidth: 0,
  '& .MuiInputBase-root': { fontSize: 13, minHeight: 40 },
  '& .MuiInputLabel-root': { fontSize: 16 },
  '& .MuiOutlinedInput-notchedOutline > legend': { fontSize: 12 },
  '& .MuiSelect-select': { py: 1, pr: '28px !important', overflow: 'hidden', textOverflow: 'ellipsis' },
  '& .MuiFormHelperText-root': { mx: 0, fontSize: 12, lineHeight: 1.4 },
} as const
const numeric = (value: string) => value.trim() === '' ? NaN : Number(value)
const distance = (value: number): string => {
  const [scale, unit] = value >= 1e12 ? [1e12, 'Tm'] : value >= 1e9 ? [1e9, 'Gm']
    : value >= 1e6 ? [1e6, 'Mm'] : value >= 1000 ? [1000, 'km'] : [1, 'm']
  return `${format.format(value / scale)} ${unit}`
}
const strength = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${percent.format(value * 100)}%`

function NumberField({ label, value, onChange, unit, min = 0, max, helperText }: {
  label: string; value: string; onChange: (value: string) => void; unit?: string; min?: number; max?: number; helperText?: string
}) {
  const parsed = numeric(value)
  return <TextField fullWidth size="small" type="number" label={label} value={value}
    error={value !== '' && (!Number.isFinite(parsed) || parsed < min || max !== undefined && parsed > max)}
    onChange={event => onChange(event.target.value)} helperText={helperText} sx={fieldStyles}
    slotProps={{ htmlInput: { 'aria-label': label, min, max, step: 'any' }, input: unit ? { endAdornment: <InputAdornment position="end"><Typography sx={{ fontSize: 12 }}>{unit}</Typography></InputAdornment> } : undefined }} />
}

function Metric({ label, value, testId, color, secondary, description, rateText, rateTestId, availabilityText }: { label: string; value: string; testId: string; color?: string; secondary?: { label: string; value: string; testId: string }; description?: string; rateText?: string; rateTestId?: string; availabilityText?: string }) {
  return <Box title={description} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 1, py: .75, minWidth: 0, bgcolor: '#080f2145' }}>
    <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.3 }}>{label}</Typography>
    <Typography component="output" data-testid={testId} aria-description={description} sx={{ display: 'block', mt: .25, fontSize: 16, lineHeight: 1.3, fontWeight: 500, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', color: color ?? 'text.primary' }}>{value}</Typography>
    {secondary && <Typography title="Kerbalism transmission efficiency is S^k for the same positions and blocking assumptions as the raw signal value." sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.3 }}>{secondary.label} <Box component="output" data-testid={secondary.testId} aria-description="Kerbalism factor applied to science rate, separate from raw CommNet signal strength." sx={{ color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}>{secondary.value}</Box></Typography>}
    {rateText !== undefined && <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>Potential science rate <Box component="output" data-testid={rateTestId} sx={{ color: 'primary.light', fontVariantNumeric: 'tabular-nums' }}>{rateText}</Box></Typography>}
    {availabilityText && <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{availabilityText}</Typography>}
  </Box>
}

export default function InterplanetaryPlanner({ mode, onOpenAdvanced, advancedRadioSettingsActive, pack, initialBodyId, radioId, onRadioChange, dsnModifier, onDsnModifierChange, rangeMultiplier, onRangeMultiplierChange, dampingExponent, dampingControls, antennaSpeed, minimumBitsPerSecond, rateControls }: InterplanetaryPlannerProps) {
  const advanced = mode === 'advanced'
  const catalog = useMemo(() => getSignalOrbitalCatalog(pack), [pack])
  const candidates = catalog.bodies.filter(body => catalog.selectableBodyIds.includes(body.id))
  const firstA = candidates.find(body => body.id === pack.transferHubBodyId) ?? candidates[0]
  const firstB = candidates.find(body => body.id === initialBodyId && body.id !== firstA?.id)
    ?? candidates.find(body => ['stock:duna', 'rss:mars'].includes(body.id))
    ?? candidates.find(body => body.id !== firstA?.id)
  const [geometry, setGeometry] = useState<'actual' | 'reference' | 'manual' | 'manual-distance'>(firstA?.orbit?.semiMajorAxisM && firstB?.orbit?.semiMajorAxisM ? 'actual' : 'manual')
  const [aId, setAId] = useState(firstA?.id ?? '')
  const [bId, setBId] = useState(firstB?.id ?? '')
  const [manual, setManual] = useState({ a: '', b: '', center: '', initialized: false })
  const [manualDistance, setManualDistance] = useState('')
  const [alignment, setAlignment] = useState(0)
  const [simulate, setSimulate] = useState(false)
  const [customEdit, setCustomEdit] = useState<{ endpoint: Endpoint; power: string; rate: string } | null>(null)
  const [relays, setRelays] = useState<{ id: number; bodyId: string }[]>([])
  const [relayLoadouts, setRelayLoadouts] = useState<Record<number, EndpointDraft>>({})
  const [scope, setScope] = useState(-1)
  const [pathMode, setPathMode] = useState<PathSelectionMode>('best')
  const nextRelayId = useRef(1)
  const hasRelays = relays.length > 0
  const [phase, setPhase] = useState(90)
  const [positionMode, setPositionMode] = useState<OrbitalPositionMode>('phase')
  const [ut, setUT] = useState('0')
  const [windowUT, setWindowUT] = useState('0')
  const [referenceAngle, setReferenceAngle] = useState('0')
  const [orbitalDrafts, setOrbitalDrafts] = useState<OrbitalOverrideDrafts>({})
  const [orbitalEditorSelection, setOrbitalEditorSelection] = useState('a')
  const [occlusionFactor, setOcclusionFactor] = useState('1')
  const [aDraft, setADraft] = useState<EndpointDraft>(defaultLoadout)
  const [bDraft, setBDraft] = useState<EndpointDraft>(defaultLoadout)
  const [receivingEndpoint, setReceivingEndpoint] = useState<'a' | 'b'>('b')
  const [editingArray, setEditingArray] = useState<Endpoint | null>(null)
  const radio = getRadioProfile(radioId)
  const dsnLevels = useMemo(() => getEffectiveDsnLevels(radio, numeric(dsnModifier)), [radio, dsnModifier])
  const dsnSettingsValid = dsnLevels.every(level => Number.isFinite(level.power) && level.power > 0)
  const overridden = useMemo(() => applyOrbitalOverrides(catalog.bodies, orbitalDrafts), [catalog.bodies, orbitalDrafts])
  const orbitA = overridden.bodies.find(body => body.id === aId) ?? firstA
  const bOptions = candidates.filter(body => body.id !== orbitA?.id && (geometry !== 'reference' || body.parentBodyId === orbitA?.parentBodyId))
  const orbitB = overridden.bodies.find(body => body.id === bId && bOptions.some(option => option.id === body.id))
    ?? overridden.bodies.find(body => body.id === bOptions[0]?.id)
  const reference = geometry === 'actual' || geometry === 'reference'
  const manualLink = geometry === 'manual-distance'
  const effectivePositionMode = geometry === 'manual' || geometry === 'manual-distance' ? 'phase' : positionMode
  const arrayA = aDraft.array ? calculateAntennaArray(aDraft.array, 'client', radio.vesselAntennas) : null
  const arrayB = bDraft.array ? calculateAntennaArray(bDraft.array, 'client', radio.vesselAntennas) : null
  const endpointA = resolveSignalEndpointPower(aDraft, receivingEndpoint === 'a' ? 'receiver' : 'sender', radio.vesselAntennas, dsnLevels)
  const endpointB = resolveSignalEndpointPower(bDraft, receivingEndpoint === 'b' ? 'receiver' : 'sender', radio.vesselAntennas, dsnLevels)
  const receiver = receivingEndpoint === 'a' ? endpointA : endpointB
  const receiverNeedsRelay = receiver.status === 'needs-relay'
  const syntheticBodies = useMemo<OrbitalBody[]>(() => [
    { id: 'manual:center', name: 'Manual central body', parentBodyId: null, radiusM: numeric(manual.center) * 1000 },
    { id: 'manual:a', name: 'Endpoint A', parentBodyId: 'manual:center', radiusM: 0, orbit: { semiMajorAxisM: numeric(manual.a) * 1e9 } },
    { id: 'manual:b', name: 'Endpoint B', parentBodyId: 'manual:center', radiusM: 0, orbit: { semiMajorAxisM: numeric(manual.b) * 1e9 } },
  ], [manual.a, manual.b, manual.center])
  const bodies = geometry === 'manual' ? syntheticBodies : overridden.bodies
  // Snapshot primitives from catalog/resolver records so React Compiler can
  // preserve the sweep memo independently of later calculation-helper calls.
  const selectedAId = geometry === 'manual' ? 'manual:a' : String(orbitA?.id ?? '')
  const selectedBId = geometry === 'manual' ? 'manual:b' : String(orbitB?.id ?? '')
  const powerA = endpointA.status === 'success' ? Number(endpointA.power) : NaN
  const powerB = endpointB.status === 'success' ? Number(endpointB.power) : NaN
  const numericRange = numeric(rangeMultiplier)
  const numericOcclusion = numeric(occlusionFactor)
  const numericReference = geometry === 'actual' ? numeric(referenceAngle) : 0
  const numericDistance = numeric(manualDistance) * 1e9
  const exponent = radio.kerbalism ? dampingExponent : 1
  const baseInput = useMemo(() => ({
    bodies, bodyAId: selectedAId, bodyBId: selectedBId,
    geometry: geometry === 'reference' || geometry === 'manual' ? 'circular' as const : geometry,
    referenceTrueAnomalyDeg: numericReference, distanceM: numericDistance,
    powerA, powerB, rangeMultiplier: numericRange, occlusionFactor: geometry === 'manual-distance' ? 1 : numericOcclusion, dampingExponent: exponent,
  }), [bodies, selectedAId, selectedBId, geometry, numericReference, numericDistance, powerA, powerB, numericRange, numericOcclusion, exponent])
  const input: OrbitalSignalInput = { ...baseInput, positionMode: effectivePositionMode, phaseDeg: phase, utS: numeric(ut) }
  const sweepUT = effectivePositionMode === 'date' ? numeric(windowUT) : numeric(ut)
  const sweepInput = useMemo<OrbitalSignalInput>(() => ({ ...baseInput, positionMode: effectivePositionMode, phaseDeg: 0, utS: sweepUT }), [baseInput, effectivePositionMode, sweepUT])
  // A drag or extrema navigation changes the selected marker, not the sweep.
  const showSimulation = advanced && simulate && !manualLink && !hasRelays
  const sweepResult = useMemo(() => showSimulation ? sampleOrbitalSignals(sweepInput) : null, [sweepInput, showSimulation])
  const calculated = showSimulation || manualLink && !hasRelays ? calculateOrbitalSignal(input) : null
  const radioCheck = calculateOrbitalSignal({ ...input, geometry: 'manual-distance', distanceM: 0 })
  const circularEnvelope = geometry === 'reference' || geometry === 'manual'
  const envelopeInputs = useMemo(() => manualLink || hasRelays ? null : [bodies, selectedAId, selectedBId, circularEnvelope] as const,
    [bodies, selectedAId, selectedBId, circularEnvelope, manualLink, hasRelays])
  const [envelopeResult, setEnvelopeResult] = useState<{ inputs: typeof envelopeInputs; value: OrbitalEnvelope } | null>(null)
  useEffect(() => {
    if (!envelopeInputs) return
    return scheduleOrbitalEnvelope([...envelopeInputs], value => setEnvelopeResult({ inputs: envelopeInputs, value }))
  }, [envelopeInputs])
  const envelope = envelopeResult?.inputs === envelopeInputs ? envelopeResult?.value ?? null : null
  const sweep = sweepResult?.status === 'success' && calculated?.status === 'success' ? { ...sweepResult, current: calculated } : null
  const manualErrors = geometry === 'manual' ? [
    ...([[manual.a, 'Orbit radius A', 1e7], [manual.b, 'Orbit radius B', 1e7], [manual.center, 'Central body radius', 1e9]] as const)
      .filter(([value, , maximum]) => !Number.isFinite(numeric(value)) || numeric(value) <= 0 || numeric(value) > maximum)
      .map(([, label]) => `${label}: enter a finite positive value within the supported range.`),
    ...(numeric(manual.a) * 1e9 <= numeric(manual.center) * 1000 || numeric(manual.b) * 1e9 <= numeric(manual.center) * 1000
      ? ['Each orbit radius must be larger than the central body’s radius.'] : []),
  ] : []
  const geometryErrors = geometry === 'actual' ? overridden.errors : manualErrors
  const calendarErrors = effectivePositionMode === 'date' && ut.trim() !== '' && Number.isFinite(Number(ut)) && !utToGameDate(Number(ut), catalog.calendar)
    ? ['This universal time is outside the supported calendar years (1–9,999). Enter a valid in-game date or UT.'] : []
  const result: OrbitalSignalResult | null = geometryErrors.length || showSimulation && calendarErrors.length ? { status: 'invalid', errors: [...geometryErrors, ...calendarErrors] } : calculated
  const success = result?.status === 'success' ? result : null
  const center = catalog.bodies.find(body => body.id === success?.centerId)
  const senderDraft = receivingEndpoint === 'a' ? bDraft : aDraft
  const senderBaseRate = radio.kerbalism ? resolveKerbalismBaseRate(senderDraft, radio.vesselAntennas, numeric(senderDraft.customRate)) : null
  const baseRateBitsPerSecond = senderBaseRate?.status === 'success' ? Number(senderBaseRate.baseRateBitsPerSecond) : null
  const scienceSettings = useMemo(() => baseRateBitsPerSecond === null ? undefined : {
    baseRateBitsPerSecond, dampingExponent, antennaSpeed, minimumBitsPerSecond,
  }, [baseRateBitsPerSecond, dampingExponent, antennaSpeed, minimumBitsPerSecond])
  const scienceRate = success && scienceSettings ? calculateKerbalismBitrate({
    ...scienceSettings, rawStrength: success.signalStrength,
    linkAvailable: success.linkStatus === 'available' || success.linkStatus === 'marginal',
  }) : null
  const fullRate = scienceSettings ? calculateKerbalismBitrate({ ...scienceSettings, rawStrength: 1, linkAvailable: true }) : null
  const rate = scienceRate?.status === 'success' ? scienceRate : null
  const ratePlaceholder = senderBaseRate?.status === 'dsn' ? 'Not applicable'
    : senderBaseRate?.status === 'needs-rate' ? 'Enter sender rate'
      : senderBaseRate?.status === 'success' ? 'Check rate settings'
        : senderDraft.selection === 'custom' ? 'Check sender rate' : 'Check sender antenna'
  const scienceDirection = receivingEndpoint === 'a' ? 'B → A' : 'A → B'
  const names = { a: reference ? orbitA?.name ?? 'Planet A' : 'Endpoint A', b: reference ? orbitB?.name ?? 'Planet B' : 'Endpoint B', center: reference ? center?.name ?? 'Common reference' : 'Manual central body' }
  const endpointName = (endpoint: 'a' | 'b') => `${names[endpoint]} ${(endpoint === 'a' ? aDraft : bDraft).selection.startsWith('dsn:') ? 'ground station' : 'spacecraft'}`
  const directionSummary = `${endpointName(receivingEndpoint === 'a' ? 'b' : 'a')} → ${endpointName(receivingEndpoint)}`
  const nameFor = (id: string) => bodies.find(body => body.id === id)?.name ?? id
  const draftFor = (endpoint: Endpoint) => endpoint === 'a' ? aDraft : endpoint === 'b' ? bDraft : relayLoadouts[endpoint] ?? defaultLoadout
  const labelFor = (endpoint: Endpoint) => typeof endpoint === 'number' ? `Relay ${relays.findIndex(relay => relay.id === endpoint) + 1}` : `Endpoint ${endpoint.toUpperCase()}`
  const setDraft = (endpoint: Endpoint, changes: Partial<EndpointDraft>) => {
    if (typeof endpoint === 'number') {
      setRelayLoadouts(previous => ({ ...previous, [endpoint]: { ...(previous[endpoint] ?? defaultLoadout), ...changes } }))
      return
    }
    if (changes.selection?.startsWith('dsn:')) setReceivingEndpoint(endpoint)
    ;(endpoint === 'a' ? setADraft : setBDraft)(previous => ({ ...previous, ...changes }))
  }
  const allowDsn = (endpoint: 'a' | 'b') => !reference || (endpoint === 'a' ? orbitA?.id : orbitB?.id) === pack.transferHubBodyId
  const allAntennas = radioProfileOptions.flatMap(profile => profile.vesselAntennas)
  const missingEndpoints = ([['a', aDraft], ['b', bDraft]] as const).flatMap(([endpoint, draft]) => {
    const ids = draft.selection === 'array' ? draft.array?.map(entry => entry.antennaId) ?? []
      : draft.selection === 'custom' || draft.selection.startsWith('dsn:') ? [] : [draft.selection]
    const missing = ids.filter(id => !radio.vesselAntennas.some(antenna => antenna.id === id))
    return missing.length ? [{ endpoint, draft, names: missing.map(id => allAntennas.find(antenna => antenna.id === id)?.name ?? id) }] : []
  })
  const firstMissing = missingEndpoints[0]
  const restoreRadio = getRadioProfile(getKerbalismRadioProfileId(radioId))
  const manualRequired = !firstA?.orbit || !firstB?.orbit
  const advancedSettingsActive = geometry !== 'actual' || Object.keys(orbitalDrafts).length > 0 || numeric(referenceAngle) !== 0
    || effectivePositionMode === 'phase' && numeric(ut) !== 0 || numeric(rangeMultiplier) !== 1 || numeric(occlusionFactor) !== 1
    || radio.pbc === true && numeric(dsnModifier) !== 1 && [aDraft.selection, bDraft.selection].some(selection => selection.startsWith('dsn:'))
    || radio.kerbalism === true && advancedRadioSettingsActive

  function editArray(endpoint: Endpoint) {
    setEditingArray(endpoint)
  }

  function changeGeometry(next: typeof geometry) {
    if (next === 'manual' && !manual.initialized) {
      const parent = catalog.bodies.find(body => body.id === orbitA?.parentBodyId)
      setManual({ a: orbitA?.orbit?.semiMajorAxisM ? String(orbitA.orbit.semiMajorAxisM / 1e9) : '', b: orbitB?.orbit?.semiMajorAxisM ? String(orbitB.orbit.semiMajorAxisM / 1e9) : '', center: parent?.radiusM ? String(parent.radiusM / 1000) : '', initialized: true })
    }
    if (next === 'manual-distance' && manualDistance === '') {
      const priorPosition = success ?? calculateOrbitalSignal(input)
      const initialDistance = priorPosition.status === 'success' ? priorPosition.distanceM
        : envelope?.status === 'success' ? envelope.slices[alignment]?.closest.distanceM : undefined
      if (initialDistance !== undefined) setManualDistance(String(initialDistance / 1e9))
    }
    if (next === 'reference' && orbitB?.parentBodyId !== orbitA?.parentBodyId) {
      const sibling = candidates.find(body => body.id !== orbitA?.id && body.parentBodyId === orbitA?.parentBodyId)
      if (sibling) setBId(sibling.id)
    }
    if (next === 'actual' || next === 'reference') {
      if (orbitA?.id !== pack.transferHubBodyId && aDraft.selection.startsWith('dsn:')) setDraft('a', { selection: 'ra-100' })
      if (orbitB?.id !== pack.transferHubBodyId && bDraft.selection.startsWith('dsn:')) setDraft('b', { selection: 'ra-100' })
    }
    setGeometry(next)
  }

  function changePlanet(endpoint: 'a' | 'b', id: string) {
    if (endpoint === 'a') {
      const next = candidates.find(body => body.id === id)!
      const other = candidates.find(body => body.id === bId && body.id !== id && (geometry !== 'reference' || body.parentBodyId === next.parentBodyId))
        ?? candidates.find(body => body.id !== id && (geometry !== 'reference' || body.parentBodyId === next.parentBodyId))
      setAId(id)
      setBId(other?.id ?? '')
      if (id !== pack.transferHubBodyId && aDraft.selection.startsWith('dsn:')) setDraft('a', { selection: 'ra-100' })
      if (other?.id !== pack.transferHubBodyId && bDraft.selection.startsWith('dsn:')) setDraft('b', { selection: 'ra-100' })
    } else {
      setBId(id)
      if (id !== pack.transferHubBodyId && bDraft.selection.startsWith('dsn:')) setDraft('b', { selection: 'ra-100' })
    }
  }

  function swap() {
    setAId(orbitB?.id ?? ''); setBId(orbitA?.id ?? '')
    setADraft(bDraft); setBDraft(aDraft)
    setReceivingEndpoint(previous => previous === 'a' ? 'b' : 'a')
    setManual(previous => ({ ...previous, a: previous.b, b: previous.a }))
    if (geometry === 'actual') setReferenceAngle(String(normalizeDegrees(numeric(referenceAngle) + phase)))
    setPhase(value => (360 - value) % 360)
    setAlignment(value => (360 - value) % 360)
  }

  function endpointFields(endpoint: Endpoint) {
    const draft = draftFor(endpoint)
    const relay = typeof endpoint === 'number'
    const array = endpoint === 'a' ? arrayA : endpoint === 'b' ? arrayB : draft.array ? calculateAntennaArray(draft.array, 'client', radio.vesselAntennas) : null
    const resolved = endpoint === 'a' ? endpointA : endpoint === 'b' ? endpointB : resolveSignalEndpointPower(draft, 'receiver', radio.vesselAntennas, dsnLevels)
    const value = resolved.status === 'success' ? resolved.power : NaN
    const send = relay ? resolveSignalEndpointPower(draft, 'sender', radio.vesselAntennas, dsnLevels) : null
    const isReceiver = relay || receivingEndpoint === endpoint
    const label = relay ? labelFor(endpoint) : endpoint.toUpperCase()
    const unavailable = !['array', 'custom'].includes(draft.selection) && !draft.selection.startsWith('dsn:')
      && !radio.vesselAntennas.some(antenna => antenna.id === draft.selection)
    const unavailableName = radioProfileOptions.flatMap(profile => profile.vesselAntennas).find(antenna => antenna.id === draft.selection)?.name ?? draft.selection
    const unavailableArray = draft.selection === 'array' && draft.array?.some(entry => !radio.vesselAntennas.some(antenna => antenna.id === entry.antennaId))
    const antennaLabel = relay ? `${label} antenna` : `${names[endpoint]} antenna${names.a === names.b ? ` (${label})` : ''}`
    return <Stack data-signal-endpoint-config={endpoint} spacing={1.25} sx={{ minWidth: 0 }}>
      <TextField data-signal-antenna={endpoint} select fullWidth size="small" label={antennaLabel} value={draft.selection} error={unavailable || unavailableArray || resolved.status === 'needs-relay'}
        onChange={event => { if (!['array', 'custom'].includes(event.target.value)) setDraft(endpoint, { selection: event.target.value }) }} sx={fieldStyles}
        helperText={<Box component="span" data-testid={`signal-power-${endpoint}`}>{unavailable ? 'Unavailable in this setup' : unavailableArray ? 'Edit array or restore its radio setup' : resolved.status === 'needs-relay' ? 'Relay receiver required' : Number.isFinite(value) && value > 0 ? send?.status === 'success' && send.power !== value ? `Receive ${distance(value)} · Send ${distance(send.power)}` : `Effective power ${distance(value)}` : 'Enter effective power'}</Box>}
        slotProps={{ select: { renderValue: () => unavailable ? `${unavailableName} (unavailable)` : draft.selection === 'array' ? `Array (${array?.status === 'success' ? array.totalCount : '—'})`
          : draft.selection === 'custom' ? 'Custom antenna' : draft.selection.startsWith('dsn:') ? dsnLevels.find(level => level.id === draft.selection.slice(4))?.name
            : radio.vesselAntennas.find(antenna => antenna.id === draft.selection)?.name } }}>
        {unavailable && <MenuItem value={draft.selection} disabled sx={{ fontSize: 12 }}>{unavailableName} (unavailable)</MenuItem>}
        {radio.vesselAntennas.filter(antenna => !relay || antenna.relay).map(antenna => <MenuItem key={antenna.id} value={antenna.id} sx={{ fontSize: 12 }}>{antenna.name}</MenuItem>)}
        {!relay && allowDsn(endpoint) && <ListSubheader sx={{ fontSize: 12, lineHeight: '24px' }}>DSN station power</ListSubheader>}
        {!relay && allowDsn(endpoint) && dsnLevels.map(level => <MenuItem key={level.id} value={`dsn:${level.id}`} sx={{ fontSize: 12 }}>{level.name}</MenuItem>)}
        <MenuItem value="array" onClick={() => editArray(endpoint)} sx={{ fontSize: 13 }}>Antenna array…</MenuItem>
        <MenuItem value="custom" onClick={() => setCustomEdit({ endpoint, power: draft.customPower || (Number.isFinite(value) ? String(value) : ''), rate: draft.customRate })} sx={{ fontSize: 13 }}>Custom antenna…</MenuItem>
      </TextField>
      {isReceiver && resolved.status === 'success' && resolved.ignoredDirectCount > 0 && <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{resolved.ignoredDirectCount} direct antenna{resolved.ignoredDirectCount === 1 ? '' : 's'} retained for sending; only relay antennas help receive this link.</Typography>}
      {isReceiver && draft.selection === 'custom' && <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>This custom value assumes the receiving craft has a working relay antenna.</Typography>}
    </Stack>
  }

  const sources = [...new Map([
    ...catalog.sources, ...interplanetarySources.filter(source => source.id === 'commnet-signal-strength'), ...radio.sources,
  ].map(source => [source.id, source])).values()]
  const colors = { available: '#92d5c6', marginal: '#e7bd7b', blocked: '#ee987d', 'out-of-range': '#ee987d' }
  const blockers = (ids: readonly string[]) => ids.map(id => bodies.find(body => body.id === id)?.name ?? id).join(', ')
  const status = success ? manualLink
    ? success.linkStatus === 'out-of-range' ? 'Out of antenna range · blocking unknown' : 'Within antenna range · blocking unknown'
    : ({ available: 'Link available', marginal: 'Link at boundary', blocked: `Blocked by ${blockers(success.blockingBodyIds) || names.center}`, 'out-of-range': 'Out of antenna range' } as const)[success.linkStatus] : ''
  const editingDraft = editingArray !== null ? draftFor(editingArray) : defaultLoadout
  function changeTime(value: string) {
    setUT(value)
    if (value.trim() !== '' && Number.isFinite(Number(value))) setWindowUT(value)
  }
  function formatGameTime(value: number) {
    const date = utToGameDate(value, catalog.calendar)
    if (!date) return `UT ${format.format(value)} s`
    return `Y${date.year} D${date.day} ${String(date.hour).padStart(2, '0')}:${String(date.minute).padStart(2, '0')}`
  }
  function potentialRate(sample: OrbitalSignalSample) {
    if (!senderBaseRate || senderBaseRate.status !== 'success') return ratePlaceholder
    const estimate = calculateKerbalismBitrate({
      baseRateBitsPerSecond: senderBaseRate.baseRateBitsPerSecond, rawStrength: sample.rangeStrength,
      dampingExponent, antennaSpeed, minimumBitsPerSecond,
      linkAvailable: sample.linkStatus !== 'out-of-range' && sample.distanceM <= sample.maximumRangeM,
    })
    return estimate.status === 'success' ? formatScienceRateBitsPerSecond(estimate.rateBitsPerSecond) : 'Check rate settings'
  }
  function availability(sample: OrbitalSignalSample) {
    return sample.occluded ? `Blocked by ${blockers(sample.blockingBodyIds) || names.center} · actual signal 0%${radio.kerbalism ? ', science rate 0 B/s' : ''}`
      : sample.linkStatus === 'out-of-range' ? 'Out of antenna range' : 'Direct link available at these positions'
  }
  const phaseControl = !manualLink && <SignalPositionControls mode={effectivePositionMode}
    onModeChange={value => { setPositionMode(value); if (value === 'date') setWindowUT(ut) }}
    phase={phase} onPhaseChange={setPhase} ut={ut} onUTChange={changeTime} onNavigateUT={setUT}
    calendar={catalog.calendar} advanced={advanced} referenceAngle={referenceAngle} onReferenceAngleChange={setReferenceAngle}
    sweep={sweep} path={hasRelays} nameA={hasRelays ? names[receivingEndpoint === 'a' ? 'b' : 'a'] : names.a} circular={geometry === 'reference' || geometry === 'manual'} manualOrbits={geometry === 'manual'} />
  const swapControl = <Tooltip title="Swap bodies and antennas between endpoint slots, keeping the link direction and DSN">
    <Button aria-label="Swap signal endpoints" size="small" onClick={swap} startIcon={<SwapHorizRounded />} sx={{ textTransform: 'none', minHeight: 32 }}>Swap endpoints</Button>
  </Tooltip>

  function bodyField(endpoint: 'a' | 'b') {
    const label = endpoint.toUpperCase()
    const primary = endpoint === 'a'
    const options = primary ? candidates : bOptions
    return <TextField select fullWidth size="small" label={`Planet ${label}`} value={(primary ? orbitA : orbitB)?.id ?? ''} onChange={event => changePlanet(endpoint, event.target.value)} sx={fieldStyles}>
      {primary ? catalog.bodies.filter(parent => options.some(body => body.parentBodyId === parent.id)).flatMap(parent => [
        <ListSubheader key={parent.id} sx={{ fontSize: 12, lineHeight: '24px' }}>{parent.name}</ListSubheader>,
        ...options.filter(body => body.parentBodyId === parent.id).map(body => <MenuItem key={body.id} value={body.id} sx={{ fontSize: 13 }}>{body.name}</MenuItem>),
      ]) : options.map(body => <MenuItem key={body.id} value={body.id} sx={{ fontSize: 13 }}>{body.name}</MenuItem>)}
    </TextField>
  }

  const endpointGrid = { display: 'grid', gridTemplateColumns: reference ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 1 } as const
  const maximumRangeM = radioCheck.status === 'success' ? radioCheck.maximumRangeM : null
  const validOcclusion = Number.isFinite(numericOcclusion) && numericOcclusion > 0 && numericOcclusion <= 1
  const planningError = geometryErrors[0] ?? (!manualLink && !validOcclusion ? 'Occlusion factor must be greater than 0 and no more than 1.' : undefined)
    ?? (radioCheck.status === 'invalid' ? radioCheck.errors[0] : undefined)
  const canEditPlanningError = !advanced && !!planningError
  const senderId = receivingEndpoint === 'a' ? selectedBId : selectedAId
  const receiverId = receivingEndpoint === 'a' ? selectedAId : selectedBId
  const pathIds = useMemo(() => [senderId, ...relays.map(relay => relay.bodyId), receiverId], [senderId, relays, receiverId])
  const receiverDraft = receivingEndpoint === 'a' ? aDraft : bDraft
  const pathRadio = useMemo(() => {
    if (!hasRelays) return null
    const loadouts = [senderDraft, ...relays.map(relay => relayLoadouts[relay.id] ?? defaultLoadout), receiverDraft]
    return preparePathRadio(pathIds.map((id, index) => ({
      bodyId: id, name: bodies.find(body => body.id === id)?.name ?? id, loadout: loadouts[index]!,
    })), { antennas: radio.vesselAntennas, dsnLevels, homeId: pack.transferHubBodyId ?? '', rangeMultiplier: numericRange,
      kerbalism: radio.kerbalism ? { exponent: dampingExponent, speed: antennaSpeed, minimumRate: minimumBitsPerSecond } : undefined })
  }, [hasRelays, senderDraft, relays, relayLoadouts, receiverDraft, pathIds, bodies, radio, dsnLevels, pack.transferHubBodyId, numericRange, dampingExponent, antennaSpeed, minimumBitsPerSecond])
  const pathGeometry = useMemo(() => hasRelays && reference ? preparePathEnvelope(bodies, pathIds, circularEnvelope) : null,
    [hasRelays, reference, bodies, pathIds, circularEnvelope])
  const pathError = !reference ? 'Manual orbits and exact distance specify two endpoints. Choose Actual or Circular reference orbits to evaluate the relay path.'
    : pathRadio?.status === 'invalid' ? pathRadio.message : planningError
  const pathValid = !pathError
  const pathInput = useMemo(() => pathGeometry && pathRadio?.status === 'success' && pathValid
    ? { geometry: pathGeometry, radio: pathRadio, occlusion: numericOcclusion } : null, [pathGeometry, pathRadio, pathValid, numericOcclusion])
  const [pathResult, setPathResult] = useState<{ input: typeof pathInput; envelope: PathEnvelope } | null>(null)
  useEffect(() => {
    if (!pathInput) return
    return scheduleOrbitalSampling(buildPathEnvelope(pathInput.geometry, pathInput.radio, pathInput.occlusion),
      result => setPathResult({ input: pathInput, envelope: result }))
  }, [pathInput])
  const pathEnvelope = pathResult?.input === pathInput ? pathResult?.envelope : undefined
  const senderIsDsn = senderDraft.selection.startsWith('dsn:')
  const canReverse = !receiverDraft.selection.startsWith('dsn:') && (senderIsDsn
    || resolveSignalEndpointPower(senderDraft, 'receiver', radio.vesselAntennas, dsnLevels).status === 'success')
  const routeTitle = pathIds.map(nameFor).join(' → ')
  const bestPathMode = hasRelays && pathMode === 'best'
  const routeChoices = pathEnvelope?.status === 'success' ? pathEnvelope.total.choices : null

  function addRelay() {
    const parent = bodies.find(body => body.id === senderId)?.parentBodyId
    const unused = candidates.filter(body => !pathIds.includes(body.id))
    const body = unused.find(body => body.parentBodyId === parent && ['stock:duna', 'rss:mars'].includes(body.id))
      ?? unused.find(body => body.parentBodyId === parent) ?? unused[0] ?? candidates.find(body => body.id !== receiverId)
    if (!body || relays.length >= MAX_SIGNAL_RELAYS) return
    const id = nextRelayId.current++
    setRelays(previous => [...previous, { id, bodyId: body.id }])
    if (!hasRelays) {
      setPathMode('best')
      if (receivingEndpoint === 'a') setAlignment(previous => (360 - previous) % 360)
    }
    setScope(-1)
  }

  function moveRelay(index: number, step: number) {
    setRelays(previous => {
      const next = [...previous]
      ;[next[index], next[index + step]] = [next[index + step]!, next[index]!]
      return next
    })
    setScope(-1)
  }

  function removeRelay(id: number) {
    setRelayLoadouts(previous => {
      const next = { ...previous }
      delete next[id]
      return next
    })
    setRelays(previous => previous.filter(relay => relay.id !== id))
    if (relays.length === 1 && receivingEndpoint === 'a') setAlignment(previous => (360 - previous) % 360)
    setScope(-1)
  }

  function reversePath() {
    setReceivingEndpoint(previous => previous === 'a' ? 'b' : 'a')
    setRelays(previous => previous.toReversed())
    if (geometry === 'actual') setReferenceAngle(String(normalizeDegrees(numericReference + phase)))
    setPhase(previous => (360 - previous) % 360)
    setAlignment(previous => (360 - previous) % 360)
    setScope(-1)
  }

  const addRelayButton = <Tooltip title={relays.length >= MAX_SIGNAL_RELAYS ? 'Three intermediate relays is the planner’s sampling limit.' : 'Insert a spacecraft before the receiver'}>
    <span><Button size="small" startIcon={<AddRounded />} onClick={addRelay} disabled={relays.length >= MAX_SIGNAL_RELAYS || candidates.length === 0}
      sx={{ textTransform: 'none', minHeight: 32, px: .75, whiteSpace: 'nowrap' }}>Add relay</Button></span>
  </Tooltip>
  const chainDivider = { alignItems: 'center', justifyContent: 'center', gap: .5, flexWrap: 'wrap',
    '&::before, &::after': { content: '""', height: '1px', bgcolor: 'divider', flex: 1 } } as const
  const relayControls = <Stack spacing={.65}>
    {relays.map((relay, index) => <Box key={relay.id} data-testid="signal-relay-node" sx={{ ...signalPanel, p: .85, bgcolor: '#73c8fa0b' }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .5, mb: .5 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Relay {index + 1}</Typography>
        <Stack direction="row">
          {relays.length > 1 && <>
            <IconButton size="small" aria-label={`Move relay ${index + 1} up`} disabled={index === 0} onClick={() => moveRelay(index, -1)} sx={{ width: 32, height: 32 }}><ArrowUpwardRounded fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={`Move relay ${index + 1} down`} disabled={index === relays.length - 1} onClick={() => moveRelay(index, 1)} sx={{ width: 32, height: 32 }}><ArrowDownwardRounded fontSize="small" /></IconButton>
          </>}
          <IconButton size="small" aria-label={`Remove relay ${index + 1}`} onClick={() => removeRelay(relay.id)} sx={{ width: 32, height: 32 }}><CloseRounded fontSize="small" /></IconButton>
        </Stack>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
        <TextField select size="small" fullWidth label={`Relay ${index + 1} body`} value={candidates.some(body => body.id === relay.bodyId) ? relay.bodyId : ''}
          onChange={event => {
            const bodyId = event.target.value
            setRelays(previous => previous.map(item => item.id === relay.id ? { ...item, bodyId } : item))
          }} sx={fieldStyles}>
          {candidates.map(body => <MenuItem key={body.id} value={body.id} sx={{ fontSize: 13, whiteSpace: 'normal' }}>{body.name}</MenuItem>)}
        </TextField>
        {endpointFields(relay.id)}
      </Box>
    </Box>)}
    <Stack direction="row" sx={chainDivider}>{addRelayButton}</Stack>
  </Stack>

  const customRateText = customEdit?.rate.trim() ?? ''
  const customValid = customEdit !== null && numeric(customEdit.power) > 0 && numeric(customEdit.power) <= 1e18
    && (customRateText === '' || numeric(customRateText) >= 0 && numeric(customRateText) <= MAX_KERBALISM_RATE_BITS_PER_SECOND)
  const summaryRow = (label: string, value: ReactNode) => <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'baseline', fontSize: 13, color: 'text.secondary' }}>
    <span>{label}</span><Box component="span" sx={{ textAlign: 'right', color: 'text.primary', fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</Box>
  </Stack>

  const specificPerformance = success ? <>
    <Typography role="status" data-testid="signal-link-status" sx={{ fontSize: 12, fontWeight: 500, color: colors[success.linkStatus] }}>{status}</Typography>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
      <Metric label="Separation at selected positions" value={distance(success.distanceM)} testId="signal-distance" />
      <Metric label="Signal strength" value={strength(success.signalStrength)} testId="signal-strength" color={colors[success.linkStatus]} description={manualLink ? 'Distance-based CommNet strength; body blocking cannot be determined from distance alone.' : 'Raw CommNet signal strength for the selected 3D positions, including blocking by bodies with known positions. Kerbalism damping does not change this value.'}
        secondary={radio.kerbalism ? { label: 'Transmission efficiency', value: strength(success.dampedStrength), testId: 'signal-transmission-efficiency' } : undefined} />
    </Box>
    {radio.kerbalism && <>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
        <Metric label={`Science rate · ${scienceDirection}`} value={rate ? formatScienceRateBitsPerSecond(rate.rateBitsPerSecond) : ratePlaceholder} testId="signal-science-rate" description="Science transmitted per second on this hop, after Antenna speed, transmission efficiency, and any configured minimum. Displayed in decimal bytes per second." />
      </Box>
      {rate?.floorApplied && <Typography data-testid="signal-rate-floor" sx={{ fontSize: 12, color: 'secondary.main', lineHeight: 1.4 }}>The calculated rate is below your minimum; using {formatScienceRateBitsPerSecond(minimumBitsPerSecond)}. Disconnected links stay at zero.</Typography>}
      <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>
        {senderBaseRate?.status === 'dsn' ? 'A DSN receives science; choose a vessel as the sender to estimate a science rate.'
          : senderBaseRate?.status === 'success' && senderBaseRate.externalCount === 0 ? 'Internal antennas do not transmit science. Select an external antenna for a science rate.'
            : "Estimated science rate for this link. A relay's next link can be slower; complete paths home aren't calculated."}
      </Typography>
    </>}
  </> : <Alert severity="info" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>{result?.status === 'invalid' ? result.errors[0] : 'Enter two orbital radii and antenna powers.'}</Typography>
    {effectivePositionMode === 'date' && <Button size="small" onClick={() => setPositionMode('phase')} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Use Relative phase</Button>}
    {!advanced && <Button size="small" onClick={onOpenAdvanced} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Edit in Advanced mode</Button>}
  </Alert>

  return <Box data-testid="interplanetary-planner" data-signal-geometry={geometry} data-signal-position-mode={effectivePositionMode} sx={{ minWidth: 0 }}>
    <Typography component="h3" sx={{ m: 0, fontSize: 17, fontWeight: 650 }}>Interplanetary signals</Typography>
    <Typography sx={{ mt: .25, mb: 1.5, fontSize: 13, color: 'text.secondary' }}>{hasRelays ? 'Plan a manually ordered relay path across the selected system.' : 'Plan one communication link across the selected system.'}</Typography>
    <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)', '@media (min-width: 850px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.8fr)' } }}>
      <Stack spacing={1.25} sx={{ minWidth: 0 }}>
        <Stack spacing={1.25} sx={signalPanel}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: .5 }}>
            <SignalSection number={1}>Link configuration</SignalSection>
            {hasRelays && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{relays.length + 1} hops</Typography>}
          </Stack>
          <TextField select fullWidth size="small" label="Radio setup" value={radioId} onChange={event => onRadioChange(event.target.value as RadioProfileId)} sx={fieldStyles}>
            {radioProfileOptions.map(option => <MenuItem key={option.id} value={option.id} sx={{ fontSize: 13 }}>{option.name}</MenuItem>)}
          </TextField>
          {!dsnSettingsValid && <DsnModifierWarning onEdit={!advanced ? onOpenAdvanced : undefined} />}
          {([receivingEndpoint === 'a' ? 'b' : 'a', receivingEndpoint] as const).map((endpoint, index) => <Stack key={endpoint} spacing={.75}>
            {index > 0 && (hasRelays ? relayControls : <Stack direction="row" sx={chainDivider}>{swapControl}{addRelayButton}</Stack>)}
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
              <Box component="span" sx={{ pr: .75, color: endpoint === receivingEndpoint ? 'primary.light' : 'secondary.light' }}>●</Box>
              {endpoint === receivingEndpoint ? 'Receiving at' : 'Transmitting from'} · {endpoint.toUpperCase()}
            </Typography>
            <Box sx={endpointGrid}>{reference && bodyField(endpoint)}{endpointFields(endpoint)}</Box>
          </Stack>)}
          {hasRelays ? <Tooltip title={canReverse ? 'Reverse the ordered relay path and swap transmitter and receiver roles.' : 'Reversing needs two vessel endpoints and a relay-capable antenna on the current transmitter.'}>
            <span><Button size="small" disabled={!canReverse} onClick={reversePath} startIcon={<SwapHorizRounded />} sx={{ minHeight: 32, textTransform: 'none' }}>{senderIsDsn ? 'Make DSN the receiver' : 'Reverse route'}</Button></span>
          </Tooltip> : <TextField select fullWidth size="small" label="Signal receiver" value={receivingEndpoint} onChange={event => setReceivingEndpoint(event.target.value as 'a' | 'b')} sx={fieldStyles}>
            <MenuItem value="a" sx={{ fontSize: 13 }}>A · {names.a}</MenuItem>
            <MenuItem value="b" sx={{ fontSize: 13 }}>B · {names.b}</MenuItem>
          </TextField>}
          {!hasRelays && <Stack spacing={.5} sx={{ pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
            {summaryRow('Maximum antenna range', maximumRangeM === null ? '—' : <output data-testid="signal-range">{distance(maximumRangeM)}</output>)}
            {radio.kerbalism && maximumRangeM !== null && summaryRow('Full-strength sender rate', <output data-testid="signal-full-strength-rate">{fullRate?.status === 'success' ? formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond) : ratePlaceholder}</output>)}
          </Stack>}
        </Stack>
        <Stack spacing={.65} sx={signalPanel}>
          <Typography component="h4" sx={{ fontSize: 14, fontWeight: 600 }}>{hasRelays ? 'Route overview' : 'Link overview'}</Typography>
          {hasRelays && <ToggleButtonGroup value={pathMode} exclusive fullWidth size="small" aria-label="Path selection"
            onChange={(_, value: PathSelectionMode | null) => { if (value) setPathMode(value) }}
            sx={{ '& .MuiToggleButton-root': { minHeight: 36, px: .7, textTransform: 'none', fontSize: 12, lineHeight: 1.25 } }}>
            <ToggleButton value="best">Best available path</ToggleButton>
            <ToggleButton value="forced">Forced relay path</ToggleButton>
          </ToggleButtonGroup>}
          {bestPathMode && summaryRow('Direct', `${nameFor(senderId)} → ${nameFor(receiverId)}`)}
          {bestPathMode ? summaryRow('Via relays', <span data-testid="signal-direction">{routeTitle}</span>)
            : <Typography data-testid="signal-direction" sx={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{hasRelays ? routeTitle : directionSummary}</Typography>}
          {bestPathMode && routeChoices && <Typography data-testid="signal-relay-benefit" sx={{ fontSize: 12, color: 'text.secondary' }}>
            {routeChoices.strongerRelay > 0 && 'Relays improve usable signal in some samples.'}
            {routeChoices.relayBackup > 0 && `${routeChoices.strongerRelay > 0 ? ' ' : ''}${routeChoices.blockageBackup > 0 ? 'Relays can maintain a link during direct blockage.' : 'Relays can maintain a link beyond direct range.'}`}
            {routeChoices.strongerRelay === 0 && routeChoices.relayBackup === 0 && 'No relay benefit detected in the modeled samples.'}
          </Typography>}
          {summaryRow('Receiver type', (receivingEndpoint === 'a' ? aDraft : bDraft).selection.startsWith('dsn:') ? 'Ground station' : 'Relay spacecraft')}
          {hasRelays ? <>
            {summaryRow('Communication hops', relays.length + 1)}
            {radio.kerbalism && fullRate?.status === 'success' && summaryRow('Full-strength sender rate', formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond))}
            {pathEnvelope?.status === 'success' && pathRadio?.status === 'success' && <PathHopRanges bounds={pathEnvelope.slices[alignment]!.hops}
              hopNames={pathRadio.hops.map(hop => hop.name)} alignment={alignment} scope={scope} onScope={setScope} />}
          </> : <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Evaluate each hop separately when planning a relay network.</Typography>}
        </Stack>
        {!advanced && advancedSettingsActive && <AdvancedSettingsNotice onOpen={onOpenAdvanced}
          message={!reference && manualRequired ? 'Reference orbits are unavailable for this pair. Enter orbital data or an exact link distance in Advanced mode.' : undefined} />}
        {!advanced && geometry === 'manual' && <Box data-testid="signal-manual-summary" sx={signalPanel}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Manual orbit geometry is active</Typography>
          <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary' }}>Orbit radii: {Number.isFinite(numeric(manual.a)) ? distance(numeric(manual.a) * 1e9) : 'Not supplied'} / {Number.isFinite(numeric(manual.b)) ? distance(numeric(manual.b) * 1e9) : 'Not supplied'}. Central body radius: {Number.isFinite(numeric(manual.center)) ? distance(numeric(manual.center) * 1000) : 'Not supplied'}.</Typography>
        </Box>}
      </Stack>
      <Stack spacing={1} sx={{ minWidth: 0 }}>
        {hasRelays ? pathError ? <Alert severity="info" sx={{ fontSize: 13 }}>{bestPathMode ? `Path comparison unavailable. ${pathError}` : pathError}
          {!advanced && <Button size="small" onClick={onOpenAdvanced}>Open Advanced</Button>}
        </Alert> : pathEnvelope?.status === 'success' && pathRadio?.status === 'success'
          ? <SignalPathEnvelope envelope={pathEnvelope} radio={pathRadio} mode={pathMode} alignment={alignment} onAlignment={setAlignment} scope={scope} onScope={setScope} />
          : <Box sx={signalPanel} role="status">
            <SignalSection number={3}>Orbital signal envelope</SignalSection>
            <Typography sx={{ mt: .75, fontSize: 13 }}>{pathEnvelope?.status === 'unavailable' ? `${bestPathMode ? 'Path comparison unavailable. ' : ''}${pathEnvelope.reason}` : 'Sampling shared orbital configurations…'}</Typography>
            {!advanced && pathEnvelope?.status === 'unavailable' && <Button size="small" onClick={onOpenAdvanced}>Open Advanced</Button>}
          </Box> : firstMissing ? <UnavailableAntennaAlert
          names={[...new Set(missingEndpoints.flatMap(endpoint => endpoint.names))]}
          restoreLabel={restoreRadio.name} onRestore={() => onRadioChange(restoreRadio.id)}
          replaceLabel={firstMissing.draft.selection === 'array' ? 'Edit antenna array' : 'Use RA-100'}
          onReplace={() => { if (firstMissing.draft.selection === 'array') editArray(firstMissing.endpoint); else setDraft(firstMissing.endpoint, { selection: 'ra-100' }) }}
        /> : receiverNeedsRelay ? <Alert severity="warning" data-testid="signal-receiver-warning" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>
          <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>Choose a relay antenna or a DSN level for signal receiver {receivingEndpoint.toUpperCase()}.</Typography>
          <Button size="small" onClick={() => setDraft(receivingEndpoint, { selection: 'ra-100' })} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Use RA-100</Button>
          {!advanced && (receivingEndpoint === 'a' ? aDraft : bDraft).selection === 'array' && <Button size="small" onClick={() => editArray(receivingEndpoint)} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Edit antenna array</Button>}
        </Alert> : planningError ? <Alert severity="info" sx={{ fontSize: 13 }}>{planningError}
          {canEditPlanningError && <Button onClick={onOpenAdvanced} size="small">Edit in Advanced mode</Button>}
        </Alert> : envelope?.status === 'success' && maximumRangeM !== null ? <SignalEnvelope envelope={envelope} maximumRangeM={maximumRangeM}
          exponent={radio.kerbalism ? dampingExponent : undefined} science={fullRate?.status === 'success' ? scienceSettings : undefined}
          scienceUnavailable={radio.kerbalism && fullRate?.status !== 'success' ? ratePlaceholder : undefined}
          occlusionFactor={numericOcclusion} alignment={alignment} onAlignmentChange={setAlignment} />
          : envelope?.status === 'unavailable' ? <Box sx={signalPanel}>
            <SignalSection number={3}>Orbital signal envelope</SignalSection>
            <Typography sx={{ mt: 1, fontSize: 13 }}>{envelope.reason}</Typography>
            {!advanced && <Button size="small" onClick={onOpenAdvanced}>Open Advanced</Button>}
          </Box> : !manualLink ? <Box sx={signalPanel} role="status">
            <SignalSection number={3}>Orbital signal envelope</SignalSection>
            <Typography sx={{ mt: 1, fontSize: 13, color: 'text.secondary' }}>Calculating orbital configurations…</Typography>
          </Box> : null}
        {!hasRelays && manualLink && maximumRangeM !== null && <><SignalSection number={2}>Expected link performance</SignalSection><Typography sx={{ fontSize: 13 }}>Manual link distance: {Number.isFinite(input.distanceM) ? distance(input.distanceM!) : 'Not supplied'}</Typography></>}
        {!hasRelays && manualLink && !firstMissing && !receiverNeedsRelay && <>{specificPerformance}
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Distance alone does not establish a clear path. Body blocking and orbital positions are unknown.</Typography>
        </>}
      </Stack>
    </Box>
    {advanced && <Stack spacing={1} sx={{ mt: 2 }}>
      <SignalSection number={4}>Advanced configuration &amp; simulation</SignalSection>
      <Box sx={{ display: 'grid', alignItems: 'start', gap: 1, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.1fr)' } }}>
        <Stack spacing={1} sx={{ minWidth: 0 }}>
          <Box component="details" open sx={signalPanel}>
            <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.light', fontSize: 13 }}>Radio and signal settings</Box>
            <Stack spacing={1} sx={{ mt: 1.5 }}>
              <TextField select fullWidth size="small" label="Signal geometry" value={geometry} onChange={event => changeGeometry(event.target.value as typeof geometry)} sx={fieldStyles}>
                <MenuItem value="actual" disabled={candidates.length < 2}>Actual orbits</MenuItem>
                <MenuItem value="reference" disabled={candidates.length < 2}>Circular reference orbits</MenuItem>
                <MenuItem value="manual-distance">Manual link distance</MenuItem>
                <MenuItem value="manual">Manual orbits</MenuItem>
              </TextField>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{radioId === 'stock' ? 'Uses stock antenna and ground-station power ratings.' : radio.description}</Typography>
              {radio.pbc && <DsnModifierControls value={dsnModifier} onChange={onDsnModifierChange} />}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
                <NumberField label="Range multiplier" value={rangeMultiplier} onChange={onRangeMultiplierChange} min={Number.MIN_VALUE} max={100} />
                {!manualLink && <NumberField label="Occlusion factor" value={occlusionFactor} onChange={setOcclusionFactor} min={Number.MIN_VALUE} max={1} />}
              </Box>
              {manualLink && <NumberField label="Link distance" value={manualDistance} onChange={setManualDistance} min={0} max={1e7} unit="Gm" helperText="Exact spacecraft separation. Distance alone cannot determine body blocking or orbital positions." />}
              {geometry === 'manual' && <>
                <NumberField label="Orbit radius A" value={manual.a} onChange={value => setManual(previous => ({ ...previous, a: value, initialized: true }))} unit="Gm" min={Number.MIN_VALUE} />
                <NumberField label="Orbit radius B" value={manual.b} onChange={value => setManual(previous => ({ ...previous, b: value, initialized: true }))} unit="Gm" min={Number.MIN_VALUE} />
                <NumberField label="Central radius" value={manual.center} onChange={value => setManual(previous => ({ ...previous, center: value, initialized: true }))} unit="km" min={Number.MIN_VALUE} />
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Enter both orbit radii from the same center, not as altitudes above a surface.</Typography>
              </>}
              {([['a', aDraft], ['b', bDraft]] as const).map(([endpoint, draft]) => draft.selection === 'custom' && <Stack key={endpoint} spacing={.75}>
                <NumberField label={`Power ${endpoint.toUpperCase()}`} value={draft.customPower} onChange={value => setDraft(endpoint, { customPower: value })} min={Number.MIN_VALUE} max={1e18} unit="m" />
                {radio.kerbalism && <ScienceRateField label={`Full-strength rate ${endpoint.toUpperCase()}`} valueBitsPerSecond={draft.customRate} onChangeBitsPerSecond={value => setDraft(endpoint, { customRate: value })} />}
              </Stack>)}
            </Stack>
          </Box>
          {radio.kerbalism && dampingControls}
          {radio.kerbalism && rateControls}
          {geometry === 'actual' && <OrbitalElementsEditor bodies={overridden.bodies} bodyAId={aId} bodyBId={bId} drafts={orbitalDrafts} selection={orbitalEditorSelection} onSelectionChange={setOrbitalEditorSelection}
            onChange={(id, key, value) => setOrbitalDrafts(previous => ({ ...previous, [id]: { ...previous[id], [key]: value } }))}
            onRestore={id => setOrbitalDrafts(previous => { if (!id) return {}; const next = { ...previous }; delete next[id]; return next })} />}
        </Stack>
        {!manualLink && <Box component="details" data-testid="signal-simulation" open={simulate} onToggle={event => setSimulate(event.currentTarget.open)} sx={signalPanel}>
          <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.light', fontSize: 13 }}>Simulate specific orbital positions</Box>
          {hasRelays && simulate && reference && <Stack spacing={.75} sx={{ mt: .75 }}>
            {phaseControl}
            {pathRadio?.status === 'success' && !planningError && calendarErrors.length === 0
              ? <SignalPathSimulation input={input} pathIds={pathIds} radio={pathRadio} mode={pathMode} dateWindowUT={sweepUT} calendar={catalog.calendar} formatTime={formatGameTime}
                  onPosition={value => { if (effectivePositionMode === 'date') setUT(String(value)); else setPhase(value) }} />
              : <Typography sx={{ fontSize: 12, color: 'warning.light' }}>{pathError ?? calendarErrors[0] ?? 'Check the path configuration.'}</Typography>}
          </Stack>}
          {showSimulation && <Stack spacing={1} sx={{ mt: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>This position check is independent of the planning envelope.</Typography>
            {!firstMissing && !receiverNeedsRelay && specificPerformance}
            {success && success.fallbackReasons.length > 0 && <Alert severity="info" data-testid="signal-geometry-notice" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>Circular approximation: {success.fallbackReasons.join(' ')}</Alert>}
            {success && sweepResult?.status === 'invalid' && <Alert severity="info" data-testid="signal-sweep-notice" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>Graph unavailable: {sweepResult.errors[0]} The selected-position result above is still calculated.</Alert>}
            {reference && [...new Set([...(orbitA?.limitations ?? []), ...(orbitB?.limitations ?? [])])].map(note => <Typography key={note} sx={{ fontSize: 12, lineHeight: 1.4, color: 'text.secondary' }}>{note}</Typography>)}
            {phaseControl}
            {success && sweep && !manualLink && <OrbitalSignalDiagram input={input} sweep={sweep} kerbalism={radio.kerbalism} receivingEndpoint={receivingEndpoint} nameA={names.a} nameB={names.b} centerName={names.center} colorA={orbitA?.color ?? '#73c8fa'} colorB={orbitB?.color ?? '#e7bd7b'} centerColor={center?.color} onPhaseChange={setPhase} onTimeChange={value => setUT(String(value))} formatTime={formatGameTime} calendarDayS={catalog.calendar === 'kerbin' ? 21600 : 86400} />}
            {success && sweep && !manualLink && <Box sx={{ mt: .5 }}>
              <Typography sx={{ mb: .5, fontSize: 12, color: 'text.secondary' }}>Closest and farthest positions · potential before blockage</Typography>
              <Typography data-testid="signal-extrema-scope" sx={{ mb: .75, fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{sweep.scopeLabel} These are estimates within this sweep or time window, not all possible alignments.</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
                <Metric label={`Closest position · ${distance(sweep.closest.distanceM)}`} value={strength(sweep.closest.rangeStrength)} testId="signal-best"
                  secondary={radio.kerbalism ? { label: 'Transmission efficiency', value: strength(sweep.closest.dampedRangeStrength), testId: 'signal-best-transmission-efficiency' } : undefined}
                  rateText={radio.kerbalism ? potentialRate(sweep.closest) : undefined} rateTestId="signal-best-rate" availabilityText={availability(sweep.closest)} description="Distance-based signal potential before body blocking within the displayed sweep. The availability line includes blocking." />
                <Metric label={`Farthest position · ${distance(sweep.farthest.distanceM)}`} value={strength(sweep.farthest.rangeStrength)} testId="signal-worst"
                  secondary={radio.kerbalism ? { label: 'Transmission efficiency', value: strength(sweep.farthest.dampedRangeStrength), testId: 'signal-worst-transmission-efficiency' } : undefined}
                  rateText={radio.kerbalism ? potentialRate(sweep.farthest) : undefined} rateTestId="signal-worst-rate" availabilityText={availability(sweep.farthest)} description="Distance-based signal potential before body blocking within the displayed sweep. The availability line includes blocking." />
              </Box>
            </Box>}
          </Stack>}
        </Box>}
      </Box>
    </Stack>}

    <Box component="details" sx={{ mt: 1, fontSize: 12, color: 'text.secondary', '& summary': { cursor: 'pointer', minHeight: 32, color: 'primary.main' } }}>
      <Box component="summary">Signal assumptions and sources</Box>
      <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>The envelope sweeps independent positions around a shared parent. Alignment is the signed B-minus-A longitude of the projected radius vectors in the source XY plane. Distances and shared-parent blocking checks use the 3D positions. Estimated extrema are sampled and refined. Other blocking bodies and local horizons require separate checks. Poor performance means below 5% signal or 1 B/s of science data.</Typography>
      <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>Actual orbits use Keplerian ellipses with eccentricity, inclination, ascending node, periapsis direction, mean anomaly, epoch, and period from pinned source data. Positions are 3D and are translated through the parent hierarchy to a common frame. In Relative phase, A stays at its reference true anomaly (0° at periapsis by default); B’s true anomaly equals that reference plus the slider angle, each measured from its own periapsis. Ancestor positions are held at the reference UT. This sweep is a selected configuration, not an in-game date or a complete range of all alignments.</Typography>
      <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>In-game date advances both orbits from their source epochs using Kepler’s equation. The graph covers its labeled synodic or fallback time interval; Closest and Farthest refer only to that window. Clicking the graph or navigating extrema keeps that window fixed; entering a new date starts a new window. Kerbin uses 426 six-hour days; RSS uses the Gregorian calendar from 1951-01-01 TAI. Match UT directly if your installation changes the calendar. Circular reference orbits deliberately omit eccentricity and inclination. Missing orbital shape data causes an explicit circular fallback; missing dated phase or epoch data does not produce an invented dated position. Manual orbits retains the older coplanar radius model; Manual link distance evaluates only the entered distance, without blockage or orbit claims.</Typography>
      <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>Stock CommNet: maximum range = √(sender power × receiving relay/DSN power) × Range multiplier. Power values are KSP antenna ratings in metres, not watts. Signal strength follows the existing CommNet curve and becomes zero when a known intervening body blocks the 3D segment. Actual orbits checks all bodies with known positions and radii; Circular reference and Manual orbits preserve the shared-central-body-only blocking model. Endpoint bodies themselves are excluded because these estimates use their centres; local horizon checks require actual craft or ground-station positions. Bodies with missing positions or radii are not checked. Antennas on separate craft never combine. The sender uses its full antenna loadout; only relay antennas count on a receiving craft. Custom receiving power assumes relay hardware. RealAntennas and RemoteTech use different rules and remain unsupported.</Typography>
      {hasRelays && <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>The path uses simultaneous positions for every hop. Multiply the raw hop strengths for route signal. Kerbalism forwards at the slowest directional hop rate. Weakest-hop efficiency is the lowest damping factor across the path. The planner can model up to three intermediate craft. Actual dates use one shared hierarchy and game time, while the envelope varies independent sibling phases.</Typography>}
      {catalog.notes.map(note => <Typography key={note} sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>{note}</Typography>)}
      {radio.kerbalism && <Typography sx={{ mt: .5, fontSize: 12, lineHeight: 1.45 }}>Kerbalism transmission efficiency is S^k, where S is raw CommNet signal strength and k is the damping exponent. It scales science rate without changing signal strength or maximum antenna range. Science rate = the sender's geometric-mean external antenna rate × Antenna speed × S^k. The base rate uses all active external antenna rates, counted by quantity; it does not add them. Full-strength sender rate includes Antenna speed before signal loss. Selected antennas are assumed powered, enabled, deployed and working. Internal antennas send no science. A positive calculated rate uses your minimum science-rate setting when needed; blocked, out-of-range or zero rates stay at zero. The rate assumes power is available and the link is free from plasma blackouts, storms and antenna failures.</Typography>}
      <Stack spacing={.5} sx={{ mt: .75 }}>{sources.map(source => <Link key={source.id} href={source.url} target="_blank" rel="noreferrer" sx={{ fontSize: 12, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{source.title}</Link>)}</Stack>
    </Box>
    {customEdit && <Dialog open fullWidth maxWidth="xs" aria-labelledby="custom-signal-antenna-title" onClose={() => setCustomEdit(null)}>
      <DialogTitle id="custom-signal-antenna-title">Custom antenna · {typeof customEdit.endpoint === 'number' ? labelFor(customEdit.endpoint) : names[customEdit.endpoint]}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ pt: 1 }}>
          <NumberField label="Effective antenna power" value={customEdit.power} onChange={power => setCustomEdit({ ...customEdit, power })} min={Number.MIN_VALUE} max={1e18} unit="m"
            helperText={(customEdit.endpoint === receivingEndpoint || typeof customEdit.endpoint === 'number') ? 'Enter the combined relay-capable antenna rating. The receiver must be able to relay.' : 'Enter the final combined antenna rating in metres.'} />
          {radio.kerbalism && <ScienceRateField label="Full-strength science rate" valueBitsPerSecond={customEdit.rate} onChangeBitsPerSecond={rate => setCustomEdit({ ...customEdit, rate })}
            helperText="Optional. Enter the rate before Antenna speed and damping." />}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setCustomEdit(null)}>Cancel</Button>
        <Button variant="contained" disabled={!customValid} onClick={() => {
          setDraft(customEdit.endpoint, { selection: 'custom', customPower: customEdit.power, customRate: customEdit.rate })
          setCustomEdit(null)
        }}>Apply</Button>
      </DialogActions>
    </Dialog>}
    {editingArray !== null && <AntennaArrayDialog open role="client" requireRelay={typeof editingArray === 'number'} title={`${labelFor(editingArray)} antenna array`} description={typeof editingArray === 'number' ? 'Choose at least one relay antenna. The full array is used for sending, and only relay hardware is counted for receiving.' : editingArray === receivingEndpoint ? 'Antennas fitted to the receiving craft. Only relay antennas help receive this link. Direct antennas stay in the loadout for sending; the combined power shown here is the sending rating.' : 'Antennas fitted to one sending craft. Direct and relay antennas may work together. Antennas on separate craft do not combine.'}
      entries={editingDraft.array ?? [{ antennaId: radio.vesselAntennas.some(antenna => antenna.id === editingDraft.selection) ? editingDraft.selection : 'ra-100', count: 1 }]}
      antennas={radio.vesselAntennas} radioLabel={radio.name} onClose={() => setEditingArray(null)} onApply={entries => { setDraft(editingArray, { selection: 'array', array: entries }); setEditingArray(null) }} />}
  </Box>
}
