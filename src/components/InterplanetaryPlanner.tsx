import DatedSignalChart, { type DatedSignalPoint } from './signals/DatedSignalChart'
import AttachmentEntry from '../attachments/Entry'
import { signalDraftIssue } from '../attachments/drafts'
import SampledSignalRange from './signals/SampledSignalRange'
import type { PlanningStore } from '../planning/store'
import { defaultSignals, numericDraft as numeric, defaultSignalLoadout as defaultLoadout, type EndpointDraft } from '../planning/state'
import { selectPositionMode, selectSignalTime, signalInspectionTime } from '../planning/signalTime'
import { usePlanningSlice } from '../planning/usePlanningSlice'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { routeLink } from '../app/navigation'
import { orbitalRelayId, relayReferenceId, relayElements, previewRelayConstellation, formatOrbitalCoordinate, compatibleRelayGroup, previewRelaySpacing, relayRegion } from '../utils/orbitalRelay'
import { canPickRelay, placementAtPoint } from './signals/spatialRelay'
import type { RelayProposal } from './signals/relayProposal'
import OrbitalRelayPlacement, { type RelayPlacementDraft } from './signals/OrbitalRelayPlacement'
import { createPortal } from 'react-dom'
import {
  Alert, Box, Button, ListSubheader, MenuItem,
  IconButton, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { RelayTooltip as Tooltip } from './RelayOverlays'
import AddRounded from '@mui/icons-material/AddRounded'
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded'
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded'
import { phoneSheet } from '../responsive'
import { interplanetarySources } from '../data/interplanetary'
import type { PlanetarySystem } from '../data/planetarySystem'
import { effectiveEndpoint } from '../planning/radioConfiguration'
import { useRadioConfiguration } from '../planning/useRadioConfiguration'
import { DsnSettings, KerbalismSettings } from './RadioSettings'
import CommNetBodySelect from './CommNetBodySelect'
import { getRadioProfile, radioProfileOptions, type RadioProfileId } from '../data/radioProfiles'
import { getKerbalismRadioProfileId } from '../data/kerbalism'
import { calculateAntennaArray } from '../utils/antennaArray'
import { calculateOrbitalSignal, sampleDatedDirect, sampleOrbitalSignals, sampleOrbitalSignalsWork, signalPathPeriods, supportsIndependentOrbitalPositions } from '../utils/orbitalSignals'
import { applyOrbitalOverrides } from '../utils/orbitalOverrides'
import { EARTH_DAY_SECONDS, KERBIN_DAY_SECONDS, utToGameDate } from '../utils/gameTime'
import { alignmentBinDegrees, sampledAlignment } from '../utils/signalAlignmentBins'
import { normalizeDegrees, trueAnomalyAtUT } from '../utils/orbitalGeometry'
import type { OrbitalBody, OrbitalSignalInput, OrbitalSignalResult, OrbitalSignalSample, OrbitalSignalSweepResult } from '../types/orbital'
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
import CommNetNumberField from './CommNetNumberField'
import CustomAntennaDialog from './CustomAntennaDialog'
import UnavailableAntennaAlert from './UnavailableAntennaAlert'
import SignalEnvelope, { PendingSignalEnvelope, SignalSection } from './SignalEnvelope'
import { signalAction, signalDisclosureContent, signalDisclosurePanel, signalField, signalGap, signalResultSurface, signalToggle, signalType } from './signalsStyles'
import { scheduleOrbitalEnvelope, scheduleOrbitalSampling, type OrbitalEnvelope } from '../utils/orbitalEnvelope'
import { MAX_KERBALISM_RATE_BITS_PER_SECOND } from '../utils/kerbalismBitrate'
import { DsnModifierWarning } from './DsnModifierControls'
import SignalPathEnvelope, { PathHopRanges } from './SignalPathEnvelope'
import SignalPathComparison from './SignalPathComparison'
import HierarchicalSignalBounds from './HierarchicalSignalBounds'
import { boundOrbitalSeparation, hierarchySweepOrbits } from '../utils/hierarchicalSignals'
import SignalPathSimulation, { SignalPathChart, SignalPathCurrent } from './SignalPathSimulation'
import type SignalsLayout from './signals/SignalsLayout'
import type { SignalsView } from './signals/SignalsLayout'
import type { ActionHost, Command } from './contextActions/model'
import type { signalActions } from './signals/signalActions'
import type SignalOrbitMap from './signals/SignalOrbitMap'
import SignalInspectionBar from './signals/SignalInspectionBar'
import { calendarFields, signalDateWindow, type SignalWindowPreset } from './signals/signalDateWindow'
import { useSampledSignalRange, useSignalPathInspection } from './signals/useSignalPathInspection'
import { bodyNodePositions, selectedPathLinks, type SignalChainNode, type SignalOrbitScene } from './signals/signalOrbitScene'
import SignalAssumptions from './SignalAssumptions'
import { buildPathEnvelope, preparePathEnvelope, type PathEnvelope } from '../utils/orbitalPathEnvelope'
import { inspectedPathMetrics, MAX_SIGNAL_RELAYS, prepareNetworkRadio, preparePathRadio, type PathSelectionMode } from '../utils/signalPath'
import { pathPercent, pathRate } from '../utils/formatPathMetrics'

interface InterplanetaryPlannerProps {
  store: PlanningStore
  active: boolean
  plannerOpen: boolean
  mode: RelayMode
  onOpenAdvanced: () => void
  system: PlanetarySystem
  initialBodyId: string | null
  workspace?: { actions?: typeof signalActions; body: (id: string) => Command; compact: boolean; Layout: typeof SignalsLayout; Map: typeof SignalOrbitMap; modeControl: ReactNode }
}

type Endpoint = 'a' | 'b' | number


const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const distanceUnit = (value: number) => value >= 1e12 ? [1e12, 'Tm'] as const : value >= 1e9 ? [1e9, 'Gm'] as const
  : value >= 1e6 ? [1e6, 'Mm'] as const : value >= 1000 ? [1000, 'km'] as const : [1, 'm'] as const
const distance = (value: number): string => {
  const [scale, unit] = distanceUnit(value)
  return `${format.format(value / scale)} ${unit}`
}
const distanceRange = (closest: number, farthest: number) => {
  const [scale, unit] = distanceUnit(farthest)
  return closest > 0 && closest / scale < .001 ? `${distance(closest)} – ${distance(farthest)}`
    : `${format.format(closest / scale)} – ${format.format(farthest / scale)} ${unit}`
}
const strength = (value: number) => value > 0 && value < .0001 ? '<0.01%' : `${percent.format(value * 100)}%`

function Metric({ label, value, testId, color, secondary, description, rateText, rateTestId, availabilityText, keepTogether }: { keepTogether?: boolean; label: string; value: string; testId: string; color?: string; secondary?: { label: string; value: string; testId: string }; description?: string; rateText?: string; rateTestId?: string; availabilityText?: string }) {
  // A portaled tooltip can outlive its visible anchor while the dialog scrolls.
  return <Tooltip title={description ? <span>{description}</span> : ''} describeChild slotProps={{ popper: { popperOptions: { strategy: 'fixed' } } }}><Box sx={signalResultSurface}>
    <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.3 }}>{label}</Typography>
    <Typography component="output" data-testid={testId} aria-description={description} sx={{ ...signalType.result, display: 'block', color: color ?? 'text.primary', whiteSpace: keepTogether ? 'nowrap' : undefined }}>{value}</Typography>
    {secondary && <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.3 }}>{secondary.label} <Box component="output" data-testid={secondary.testId} aria-description="Kerbalism factor applied to science rate, separate from raw CommNet signal strength." sx={{ color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}>{secondary.value}</Box></Typography>}
    {rateText !== undefined && <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>Potential science rate <Box component="output" data-testid={rateTestId} sx={{ color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>{rateText}</Box></Typography>}
    {availabilityText && <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{availabilityText}</Typography>}
  </Box></Tooltip>
}

export default function InterplanetaryPlanner({ store, active, plannerOpen, mode, onOpenAdvanced: openAdvanced, system, initialBodyId, workspace }: InterplanetaryPlannerProps) {
  const advanced = mode === 'advanced'
  const { pack, catalog, bodySystems, signalBodies: candidates } = system
  const configuration = useRadioConfiguration(store, system, 'visit')
  const { radioId, rangeMultiplier } = configuration.draft
  const { radioId: onRadioChange, rangeMultiplier: onRangeMultiplierChange } = configuration.fields
  const { radioProfile: radio, radioSources, opmDsnActive, modifiedDsn, dsnLevels, dsnSettingsValid, dampingExponent,
    antennaSpeed, minimumBitsPerSecond, rangeMultiplier: numericRange, advancedRadioSettingsActive } = configuration.effective
  const firstA = candidates.find(body => body.id === pack.transferHubBodyId) ?? candidates[0]
  const hasReferenceOrbits = candidates.some(body => body.orbit?.semiMajorAxisM)
  const [signals, fields, updateSignals] = usePlanningSlice(store, 'signals', () =>
    defaultSignals(candidates, pack.transferHubBodyId, initialBodyId, workspace ? 'date' : 'phase'))
  const { geometry, aId, bId, manual, manualDistance, alignment: savedAlignment, relays, relayLoadouts, pathMode, phase,
    pathPhaseAnchor, ut, calendarDraft, referenceUT, referenceAngle, positionBDraft, sweepBodyId,
    fixedAngles, orbitalDrafts, occlusionFactor, savedADraft, savedBDraft, receivingEndpoint } = signals
  const { geometry: setGeometry, aId: setAId, bId: setBId, manual: setManual, manualDistance: setManualDistance,
    alignment: setAlignment, relays: setRelays, pathMode: setPathMode,
    phase: setPhase, positionMode: setPositionMode, referenceUT: setReferenceUT,
    referenceAngle: setReferenceAngle, positionBDraft: setPositionBDraft, sweepBodyId: setSweepBodyId,
    fixedAngles: setFixedAngles, orbitalDrafts: setOrbitalDrafts, occlusionFactor: setOcclusionFactor,
    receivingEndpoint: setReceivingEndpoint } = fields
  const [simulate, setSimulate] = useState(false)
  const [customEdit, setCustomEdit] = useState<{ endpoint: Endpoint; power: string; rate: string } | null>(null)
  const [scope, setScope] = useState(-1)
  const [view, setView] = useState<SignalsView>('analysis')
  function onOpenAdvanced() {
    openAdvanced()
    if (workspace) setView('setup')
  }
  const [plot, setPlot] = useState<'positions' | 'range'>('positions')
  const [summaryHost, setSummaryHost] = useState<HTMLDivElement | null>(null)
  const [nodeSelection, setNodeSelection] = useState<string | null>(null)
  const [hopSelection, setHopSelection] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [editingDate, setEditingDate] = useState(false)
  const [manualInspection, setManualInspection] = useState(0)
  const [cursor, setCursor] = useState<{ key: string; value: number } | null>(null)
  const [alignmentCursor, setAlignmentCursor] = useState<{ key: string; value: number } | null>(null)
  const [dateWindow, setDateWindow] = useState<{ key: string; size: SignalWindowPreset; anchor: number }>()
  const [relayEditor, setRelayEditor] = useState<{ id: number; session: number }>()
  const [linksExpanded, setLinksExpanded] = useState<boolean | null>(null)
  const hasRelays = relays.length > 0
  const automatic = pathMode === 'network'
  const [placement, setPlacement] = useState<RelayPlacementDraft>()
  const [spacingDraft, setSpacingDraft] = useState<{ session: string; referenceId: number }>()
  const spacingButton = useRef<HTMLButtonElement>(null)
  const placementButton = useRef<HTMLButtonElement>(null)
  const editOrbitButton = useRef<HTMLButtonElement>(null)
  const [orbitTransition, setOrbitTransition] = useState(false)
  const placed = useMemo(() => new Map(relays.flatMap(relay => relay.kind === 'orbit'
    ? [[orbitalRelayId(relay.id), { kind: 'orbit', id: orbitalRelayId(relay.id), orbit: relay.orbit }] as const] : [])), [relays])
  const placedNames = useMemo(() => new Map(relays.flatMap((relay, index) => relay.kind === 'orbit'
    ? [[orbitalRelayId(relay.id), 'Orbital relay ' + (index + 1)] as const] : [])), [relays])
  const hasPlacedRelays = placed.size > 0
  // The endpoint slot that anchors a shared-parent path phase when the chain is created.
  const [orbitalEditorSelection, setOrbitalEditorSelection] = useState('a')
  const aDraft = useMemo(() => effectiveEndpoint(savedADraft, opmDsnActive), [savedADraft, opmDsnActive])
  const bDraft = useMemo(() => effectiveEndpoint(savedBDraft, opmDsnActive), [savedBDraft, opmDsnActive])
  const [editingArray, setEditingArray] = useState<Endpoint | null>(null)
  if (!plannerOpen) {
    if (customEdit) setCustomEdit(null)
    if (editingArray !== null) setEditingArray(null)
  }
  const overridden = useMemo(() => applyOrbitalOverrides(catalog.bodies, orbitalDrafts), [catalog.bodies, orbitalDrafts])
  const orbitA = overridden.bodies.find(body => body.id === aId) ?? firstA
  const bOptions = candidates.filter(body => body.id !== orbitA?.id)
  const orbitB = overridden.bodies.find(body => body.id === bId && bOptions.some(option => option.id === body.id))
    ?? overridden.bodies.find(body => body.id === bOptions[0]?.id)
  const reference = geometry === 'actual' || geometry === 'reference'
  const manualLink = geometry === 'manual-distance'
  const { effectivePositionMode, selectedUT: savedUT, sweepUT } = useMemo(() => signalInspectionTime(signals), [signals])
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
  const phaseReferenceBodyId = pathPhaseAnchor === 'a' ? selectedAId : selectedBId
  const senderId = receivingEndpoint === 'a' ? selectedBId : selectedAId
  const receiverId = receivingEndpoint === 'a' ? selectedAId : selectedBId
  const pathIds = useMemo(() => [senderId, ...relays.map(relayReferenceId), receiverId], [senderId, relays, receiverId])
  // Authored node identity stays stable if a relay changes body or order.
  const chainIds = [receivingEndpoint === 'a' ? 'b' : 'a', ...relays.map(relay => 'relay:' + relay.id), receivingEndpoint]
  const adjacentIds = chainIds.slice(1).map((id, index) => chainIds[index] + '/' + id)
  const actualA = String(orbitA?.id ?? '')
  const actualB = String(orbitB?.id ?? '')
  const region = useMemo(() => workspace ? relayRegion(catalog.bodies, [actualA, actualB,
    ...relays.flatMap(row => row.kind === 'orbit' ? [] : [row.bodyId])]) : undefined,
    [workspace, catalog.bodies, actualA, actualB, relays])
  const selectedNode = nodeSelection && chainIds.includes(nodeSelection) ? nodeSelection : null
  const planSession = store.getSession()
  const inspectionKey = JSON.stringify([planSession, pack.id, pathIds, [...placed], geometry, effectivePositionMode, ut, referenceUT, sweepUT,
    pathMode, radioId, numericRange, dampingExponent, occlusionFactor,
    phase, positionBDraft, referenceAngle, sweepBodyId, [...fixedAngles], [...orbitalDrafts]])
  const placementSession = JSON.stringify([planSession, pack.id, geometry, effectivePositionMode, ut, sweepUT, pathIds, [...placed], radioId])
  const editingSpacing = spacingDraft?.session === placementSession ? spacingDraft : undefined
  // Keep coordinates available for recovery if the date or authoring inputs
  // change, but never carry the editor across a plan replacement.
  const editingPlacement = (placement?.proposal ? placement.proposal.session === planSession
    : placement?.session === placementSession) ? placement : undefined
  const cursorKey = effectivePositionMode === 'date' ? JSON.stringify([planSession, pack.id, geometry, ut, sweepUT]) : inspectionKey
  const transient = workspace && cursor?.key === cursorKey ? cursor.value : undefined
  const selectedUT = effectivePositionMode === 'date' ? transient ?? savedUT : savedUT
  const selectedPhase = effectivePositionMode === 'phase' ? transient ?? phase : phase
  const alignmentKey = JSON.stringify([planSession, pack.id, pathIds, geometry, savedAlignment])
  const alignment = workspace && alignmentCursor?.key === alignmentKey ? alignmentCursor.value : savedAlignment
  function inspectAlignment(value: number) {
    if (workspace) setAlignmentCursor({ key: alignmentKey, value })
    else setAlignment(value)
  }
  function inspectPosition(value: number) {
    if (Number.isFinite(value)) setCursor({ key: cursorKey, value })
  }
  function seekPosition(value: number) {
    if (editingPlacement || editingSpacing) return
    setManualInspection(previous => previous + 1)
    inspectPosition(value)
  }
  function selectNode(id: string) {
    setNodeSelection(previous => previous === id ? null : id)
    setHopSelection(null)
  }
  function selectHop(index: number) {
    const id = linkKeys[index] ?? 'direct'
    setHopSelection(previous => previous === id ? null : id)
    setNodeSelection(null)
  }
  const sweepOrbits = useMemo(() => reference
    ? hierarchySweepOrbits(bodies, hasRelays ? pathIds : [selectedAId, selectedBId]) : [],
  [reference, bodies, hasRelays, pathIds, selectedAId, selectedBId])
  const sweepOrbit = sweepOrbits.find(orbit => orbit.id === sweepBodyId) ?? sweepOrbits[0]
  const activeSweepId = sweepOrbit?.id
  const fixedTrueAnomaliesDeg = useMemo(() => Object.fromEntries(sweepOrbits.flatMap(({ id }) => {
    const angle = fixedAngles.get(id)
    return id !== activeSweepId && angle !== undefined && angle.trim() !== '' ? [[id, numeric(angle)]] : []
  })), [sweepOrbits, activeSweepId, fixedAngles])
  const powerA = endpointA.status === 'success' ? Number(endpointA.power) : NaN
  const powerB = endpointB.status === 'success' ? Number(endpointB.power) : NaN
  const numericOcclusion = numeric(occlusionFactor)
  const numericReference = geometry === 'actual' ? numeric(referenceAngle) : 0
  const independentOrbitalPositions = geometry === 'actual' && !hasRelays && supportsIndependentOrbitalPositions(orbitA, orbitB)
  // Keep the entered B angle while editing A, including which end of the slider
  // the user selected when 0° and 360° describe the same point.
  const wrappedReference = normalizeDegrees(numericReference)
  const positionB = positionBDraft ?? String(wrappedReference ? normalizeDegrees(wrappedReference + phase) : phase)
  const referenceAnomaly = effectivePositionMode === 'date' || activeSweepId !== undefined ? 0 : Number(numericReference)
  const datedWorkspace = !!workspace && effectivePositionMode === 'date'
  const periods = useMemo(() => datedWorkspace ? signalPathPeriods(bodies, pathIds, placed, placedNames) : null, [datedWorkspace, bodies, pathIds, placed, placedNames])
  const windowKey = JSON.stringify([planSession, pack.id])
  const preference = dateWindow?.key === windowKey ? dateWindow : undefined
  const windowSize = preference && (preference.size !== 'orbit' || periods)
    ? preference.size : periods ? 'orbit' : 'year'
  const anchor = preference?.anchor ?? sweepUT
  const calendar = catalog.calendar
  const interval = useMemo(() => {
    if (!datedWorkspace) return undefined
    const span = signalDateWindow(calendar, windowSize, anchor, periods)
    if (Number.isFinite(savedUT) && (savedUT < span.start || savedUT > span.end) && !Number.isFinite(preference?.anchor)) {
      return signalDateWindow(calendar, windowSize, savedUT, periods)
    }
    return span
  }, [datedWorkspace, calendar, windowSize, anchor, periods, savedUT, preference?.anchor])
  const numericDistance = numeric(manualDistance) * 1e9
  const baseInput = useMemo(() => ({
    bodies, bodyAId: selectedAId, bodyBId: selectedBId,
    geometry: geometry === 'reference' || geometry === 'manual' ? 'circular' as const : geometry,
    referenceTrueAnomalyDeg: referenceAnomaly, sweepBodyId: activeSweepId, fixedTrueAnomaliesDeg, distanceM: numericDistance,
    powerA, powerB, rangeMultiplier: numericRange, occlusionFactor: geometry === 'manual-distance' ? 1 : numericOcclusion, dampingExponent,
  }), [bodies, selectedAId, selectedBId, geometry, referenceAnomaly, activeSweepId, fixedTrueAnomaliesDeg, numericDistance, powerA, powerB, numericRange, numericOcclusion, dampingExponent])
  const inputPhase = independentOrbitalPositions && effectivePositionMode === 'phase' && !Number.isFinite(numeric(positionB)) ? NaN : selectedPhase
  const input = useMemo<OrbitalSignalInput>(() => ({ ...baseInput, positionMode: effectivePositionMode, phaseDeg: inputPhase, utS: selectedUT }),
    [baseInput, effectivePositionMode, inputPhase, selectedUT])
  const sweepInput = useMemo<OrbitalSignalInput>(() => ({
    ...baseInput, positionMode: effectivePositionMode, phaseDeg: 0, utS: interval?.start ?? sweepUT, dateInterval: interval,
  }), [baseInput, effectivePositionMode, sweepUT, interval])
  // Moving B or navigating the graph changes the selected marker without
  // rebuilding the sweep. Moving A changes the sweep's reference position.
  const showSimulation = active && (workspace || advanced && simulate) && !manualLink && !hasRelays
  const calculated = useMemo(() => showSimulation || manualLink && !hasRelays ? calculateOrbitalSignal(input) : null,
    [showSimulation, manualLink, hasRelays, input])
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
  const legacyDate = !workspace && sweepInput.positionMode === 'date'
  const legacyPhase = useMemo(() => showSimulation && !workspace && !legacyDate ? sampleOrbitalSignals(sweepInput) : null,
    [sweepInput, showSimulation, workspace, legacyDate])
  const [sampled, setSampled] = useState<{ input: OrbitalSignalInput; result: OrbitalSignalSweepResult }>()
  const stellarIds = useMemo(() => new Set(catalog.bodies.filter(body => body.kind === 'star' || body.kind === 'black-hole').map(body => body.id)), [catalog.bodies])
  // Legacy dates use the original extrema and occultation proof. Keep the
  // selected point synchronous. A partial edit cancels work even though the
  // last valid windowUT stays in the draft for later navigation.
  const scheduleSweep = showSimulation && (!!workspace || legacyDate && !calendarDraft
    && !!success && !!utToGameDate(selectedUT, calendar))
  useEffect(() => {
    if (!scheduleSweep) return
    const publish = (result: OrbitalSignalSweepResult) => setSampled({ input: sweepInput, result })
    if (legacyDate) return scheduleOrbitalSampling(sampleOrbitalSignalsWork(sweepInput), publish, 'task')
    if (sweepInput.positionMode === 'date') return scheduleOrbitalSampling(sampleDatedDirect(sweepInput, stellarIds), publish)
    function* sweepWork() {
      yield
      return sampleOrbitalSignals(sweepInput)
    }
    return scheduleOrbitalSampling(sweepWork(), publish)
  }, [scheduleSweep, legacyDate, sweepInput, stellarIds])
  const sweepResult = scheduleSweep && sampled?.input === sweepInput ? sampled.result : legacyPhase
  const radioCheck = calculateOrbitalSignal({ ...input, geometry: 'manual-distance', distanceM: 0 })
  const circularEnvelope = geometry === 'reference' || geometry === 'manual'
  const envelopeInputs = useMemo(() => manualLink || hasRelays ? null : [bodies, selectedAId, selectedBId, circularEnvelope] as const,
    [bodies, selectedAId, selectedBId, circularEnvelope, manualLink, hasRelays])
  const [envelopeResult, setEnvelopeResult] = useState<{ inputs: typeof envelopeInputs; value: OrbitalEnvelope } | null>(null)
  useEffect(() => {
    if (!active || !envelopeInputs) return
    return scheduleOrbitalEnvelope([...envelopeInputs], value => setEnvelopeResult({ inputs: envelopeInputs, value }))
  }, [active, envelopeInputs])
  const envelope = envelopeResult?.inputs === envelopeInputs ? envelopeResult?.value ?? null : null
  const sweep = sweepResult?.status === 'success' && calculated?.status === 'success' ? { ...sweepResult, current: calculated } : null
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
  const transmittingEndpoint = receivingEndpoint === 'a' ? 'b' : 'a'
  const scienceDirection = receivingEndpoint === 'a' ? 'B → A' : 'A → B'
  const names = { a: reference ? orbitA?.name ?? 'Planet A' : 'Endpoint A', b: reference ? orbitB?.name ?? 'Planet B' : 'Endpoint B', center: reference ? center?.name ?? 'Common reference' : 'Manual central body' }
  const nameFor = (id: string) => placedNames.get(id) ?? bodies.find(body => body.id === id)?.name ?? id
  const draftFor = (endpoint: Endpoint) => endpoint === 'a' ? aDraft : endpoint === 'b' ? bDraft : relayLoadouts.get(endpoint) ?? defaultLoadout
  const labelFor = (endpoint: Endpoint) => typeof endpoint === 'number' ? `Relay ${relays.findIndex(relay => relay.id === endpoint) + 1}` : `Endpoint ${endpoint.toUpperCase()}`
  const setDraft = (endpoint: Endpoint, changes: Partial<EndpointDraft>) => {
    if (typeof endpoint === 'number') {
      updateSignals(previous => ({ ...previous, relayLoadouts: new Map(previous.relayLoadouts).set(endpoint, {
        ...(previous.relayLoadouts.get(endpoint) ?? defaultLoadout), ...changes,
      }) }), 'commit')
      return
    }
    const chooseDsn = changes.selection?.startsWith('dsn:')
    if (chooseDsn && endpoint !== receivingEndpoint) setScope(-1)
    const key = endpoint === 'a' ? 'savedADraft' : 'savedBDraft'
    updateSignals(previous => ({
      ...previous, [key]: { ...previous[key], ...changes }, ...(chooseDsn && { receivingEndpoint: endpoint }),
    }), 'commit')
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
  const advancedSettingsActive = geometry !== 'actual' || orbitalDrafts.size > 0 || numeric(referenceAngle) !== 0
    || numeric(referenceUT) !== 0 || numericRange !== 1 || numeric(occlusionFactor) !== 1
    || (opmDsnActive || modifiedDsn) && [aDraft.selection, bDraft.selection].some(selection => selection.startsWith('dsn:'))
    || advancedRadioSettingsActive

  function editArray(endpoint: Endpoint) {
    setEditingArray(endpoint)
  }

  function changeGeometry(next: typeof geometry) {
    setScope(-1)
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
    if (next === 'actual' || next === 'reference') {
      if (orbitA?.id !== pack.transferHubBodyId && aDraft.selection.startsWith('dsn:')) setDraft('a', { selection: 'ra-100' })
      if (orbitB?.id !== pack.transferHubBodyId && bDraft.selection.startsWith('dsn:')) setDraft('b', { selection: 'ra-100' })
    }
    setGeometry(next)
  }

  function changeBody(endpoint: 'a' | 'b', id: string) {
    setScope(-1)
    if (endpoint === 'a') {
      const other = candidates.find(body => body.id === bId && body.id !== id)
        ?? candidates.find(body => body.id !== id)
      setAId(id)
      setBId(other?.id ?? '')
      if (id !== pack.transferHubBodyId && aDraft.selection.startsWith('dsn:')) setDraft('a', { selection: 'ra-100' })
      if (other?.id !== pack.transferHubBodyId && bDraft.selection.startsWith('dsn:')) setDraft('b', { selection: 'ra-100' })
    } else {
      setBId(id)
      if (id !== pack.transferHubBodyId && bDraft.selection.startsWith('dsn:')) setDraft('b', { selection: 'ra-100' })
    }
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
      <TextField data-signal-antenna={endpoint} select fullWidth size="small" label="Antenna" value={draft.selection} error={unavailable || unavailableArray || resolved.status === 'needs-relay'}
        onChange={event => { if (!['array', 'custom'].includes(event.target.value)) setDraft(endpoint, { selection: event.target.value }) }} sx={signalField}
        helperText={<Box component="span" data-testid={`signal-power-${endpoint}`}>{unavailable ? 'Unavailable in this setup' : unavailableArray ? 'Edit array or restore its radio setup' : resolved.status === 'needs-relay' ? 'Relay receiver required' : Number.isFinite(value) && value > 0 ? send?.status === 'success' && send.power !== value ? `Receive ${distance(value)} · Send ${distance(send.power)}` : `Effective power ${distance(value)}` : 'Enter effective power'}</Box>}
        slotProps={{ select: {
          SelectDisplayProps: { 'aria-label': antennaLabel, 'aria-labelledby': undefined },
          renderValue: () => unavailable ? `${unavailableName} (unavailable)` : draft.selection === 'array' ? `Array (${array?.status === 'success' ? array.totalCount : '—'})`
            : draft.selection === 'custom' ? 'Custom antenna' : draft.selection.startsWith('dsn:') ? dsnLevels.find(level => level.id === draft.selection.slice(4))?.name
              : radio.vesselAntennas.find(antenna => antenna.id === draft.selection)?.name,
        } }}>
        {unavailable && <MenuItem value={draft.selection} disabled sx={{ fontSize: 12 }}>{unavailableName} (unavailable)</MenuItem>}
        {radio.vesselAntennas.filter(antenna => !relay || antenna.relay).map(antenna => <MenuItem key={antenna.id} value={antenna.id} sx={{ fontSize: 12 }}>{antenna.name}</MenuItem>)}
        {!relay && allowDsn(endpoint) && <ListSubheader sx={{ fontSize: 12, lineHeight: '24px' }}>DSN station power</ListSubheader>}
        {!relay && allowDsn(endpoint) && dsnLevels.map(level => <MenuItem key={level.id} value={`dsn:${level.id}`} sx={{ fontSize: 12 }}>{level.name}</MenuItem>)}
        <MenuItem value="array" onClick={() => editArray(endpoint)} sx={signalType.body}>Antenna array…</MenuItem>
        <MenuItem value="custom" onClick={() => setCustomEdit({ endpoint, power: draft.customPower || (Number.isFinite(value) ? String(value) : ''), rate: draft.customRate })} sx={signalType.body}>Custom antenna…</MenuItem>
      </TextField>
      {isReceiver && resolved.status === 'success' && resolved.ignoredDirectCount > 0 && <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{resolved.ignoredDirectCount} direct antenna{resolved.ignoredDirectCount === 1 ? '' : 's'} retained for sending; only relay antennas help receive this link.</Typography>}
      {isReceiver && draft.selection === 'custom' && <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>This custom value assumes the receiving craft has a working relay antenna.</Typography>}
    </Stack>
  }

  const colors = { available: 'success.main', marginal: 'warning.main', blocked: 'error.main', 'out-of-range': 'error.main' }
  const blockers = (ids: readonly string[]) => ids.map(id => bodies.find(body => body.id === id)?.name ?? id).join(', ')
  const status = success && success.localVisibilityUnknown && !success.occluded && success.linkStatus !== 'out-of-range'
    ? 'Within modelled antenna range · local visibility unknown' : success ? manualLink
    ? success.linkStatus === 'out-of-range' ? 'Out of antenna range · blocking unknown' : 'Within antenna range · blocking unknown'
    : ({ available: 'Link available', marginal: 'Link at boundary', blocked: `Blocked by ${blockers(success.blockingBodyIds) || names.center}`, 'out-of-range': 'Out of antenna range' } as const)[success.linkStatus] : ''
  const editingDraft = editingArray !== null ? draftFor(editingArray) : defaultLoadout
  const changeTime = (ut: string) => {
    setCursor(null)
    updateSignals(previous => selectSignalTime(previous, ut, 'edit'))
  }
  const navigateTime = (ut: string) => updateSignals(previous => selectSignalTime(previous, ut, 'navigate'))
  function applyDate(value: number, draft: string) {
    const outside = !interval || value < interval.start || value > interval.end
    if (outside) setDateWindow({ key: windowKey, size: windowSize, anchor: value })
    setCursor(null)
    if (draft !== ut || calendarDraft) updateSignals(previous => selectSignalTime(previous, draft, outside ? 'edit' : 'navigate'))
  }
  function formatGameTime(value: number) {
    const date = utToGameDate(value, catalog.calendar)
    if (!date) return `UT ${format.format(value)} s`
    return `Y${date.year} D${date.day} ${String(date.hour).padStart(2, '0')}:${String(date.minute).padStart(2, '0')}${workspace ? ':' + String(Math.floor(date.second)).padStart(2, '0') : ''}`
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
  function availabilityWarning(sample: OrbitalSignalSample) {
    return sample.occluded ? `Blocked by ${blockers(sample.blockingBodyIds) || names.center} · actual signal 0%${radio.kerbalism ? ', science rate 0 B/s' : ''}`
      : sample.linkStatus === 'out-of-range' ? 'Out of antenna range'
        : sample.localVisibilityUnknown ? 'Within modelled antenna range · local visibility unknown' : undefined
  }
  function choosePhase(value: number) {
    setCursor(null)
    setPositionBDraft(null)
    setPhase(value)
  }
  const inspectedPositionB = transient !== undefined && effectivePositionMode === 'phase'
    ? String(normalizeDegrees(Number(referenceAngle) + selectedPhase)) : positionB
  function changeOrbitalPosition(endpoint: 'a' | 'b', value: string) {
    const first = endpoint === 'a' ? value : referenceAngle
    const second = endpoint === 'b' ? value : inspectedPositionB
    setCursor(null)
    if (endpoint === 'a') setReferenceAngle(value)
    setPositionBDraft(second)
    const a = numeric(first), b = numeric(second)
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const difference = normalizeDegrees(b) - normalizeDegrees(a)
      setPhase(difference === 0 && b === 360 && a === 0 ? 360 : normalizeDegrees(difference))
    }
  }
  function changeInspectionMode(value: 'phase' | 'date') {
    if (hasPlacedRelays && value !== 'date') return
    setCursor(null)
    updateSignals(previous => selectPositionMode(previous, value))
  }
  const phaseControl = !manualLink && <SignalPositionControls mode={effectivePositionMode} hideModeSwitch={!!workspace}
    onModeChange={changeInspectionMode}
    phase={selectedPhase} onPhaseChange={choosePhase} ut={transient !== undefined && effectivePositionMode === 'date' ? String(selectedUT) : ut}
    onUTChange={changeTime} onNavigateUT={workspace ? value => seekPosition(Number(value)) : navigateTime}
    referenceUT={referenceUT} onReferenceUTChange={setReferenceUT}
    calendar={catalog.calendar} calendarDraft={calendarDraft} onCalendarChange={(draft, result) => {
      if (result.status === 'success') changeTime(String(result.utS))
      else updateSignals(previous => ({ ...previous, ut: '', calendarDraft: draft }))
    }}
    referenceAngle={referenceAngle}
    onReferenceAngleChange={value => { setPositionBDraft(null); setReferenceAngle(value) }}
    orbitalPositions={independentOrbitalPositions ? { nameA: names.a, nameB: names.b, positionB: inspectedPositionB, onChange: changeOrbitalPosition } : undefined}
    sweep={sweep} path={hasRelays} pathReferenceName={hasRelays ? names[pathPhaseAnchor] : undefined}
    hierarchy={sweepOrbit ? { options: sweepOrbits, selected: sweepOrbit.id, onSelect: setSweepBodyId, angles: fixedAngles,
      onAngle: (id, value) => setFixedAngles(previous => new Map(previous).set(id, value)) } : undefined} circular={geometry === 'reference' || geometry === 'manual'} manualOrbits={geometry === 'manual'} />
  function bodyField(endpoint: 'a' | 'b') {
    const role = endpoint === receivingEndpoint ? 'Receiver' : 'Transmitter'
    const label = `${role} body`
    const primary = endpoint === 'a'
    const options = primary ? candidates : bOptions
    return <CommNetBodySelect packId={pack.id} systems={bodySystems} eligibleBodies={options}
      label="Body" accessibleLabel={label} endpoint={endpoint} value={(primary ? orbitA : orbitB)?.id ?? ''}
      onChange={bodyId => changeBody(endpoint, bodyId)} />
  }

  const signalResults = useRef<HTMLDivElement>(null)
  const endpointGrid = { display: 'grid', gridTemplateColumns: reference && !workspace ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 1 } as const
  const maximumRangeM = radioCheck.status === 'success' ? radioCheck.maximumRangeM : null
  const validOcclusion = Number.isFinite(numericOcclusion) && numericOcclusion > 0 && numericOcclusion <= 1
  const planningError = geometryErrors[0] ?? (!manualLink && !validOcclusion ? 'Occlusion factor must be greater than 0 and no more than 1.' : undefined)
    ?? (radioCheck.status === 'invalid' ? radioCheck.errors[0] : undefined)
  const canEditPlanningError = !advanced && !!planningError
  const receiverDraft = receivingEndpoint === 'a' ? aDraft : bDraft
  const pathRadio = useMemo(() => {
    if (!hasRelays) return null
    const loadouts = [senderDraft, ...relays.map(relay => relayLoadouts.get(relay.id) ?? defaultLoadout), receiverDraft]
    const nodes = pathIds.map((id, index) => ({
      bodyId: id, name: placedNames.get(id) ?? bodies.find(body => body.id === id)?.name ?? id, loadout: loadouts[index]!,
    }))
    const options = { antennas: radio.vesselAntennas, dsnLevels, homeId: pack.transferHubBodyId ?? '', rangeMultiplier: numericRange,
      kerbalism: radio.kerbalism ? { exponent: dampingExponent, speed: antennaSpeed, minimumRate: minimumBitsPerSecond } : undefined }
    return automatic ? prepareNetworkRadio(nodes, relays.map(relay => relay.id), options) : preparePathRadio(nodes, options)
  }, [hasRelays, automatic, senderDraft, relays, relayLoadouts, receiverDraft, pathIds, bodies, placedNames, radio, dsnLevels, pack.transferHubBodyId, numericRange, dampingExponent, antennaSpeed, minimumBitsPerSecond])
  const pathGeometry = useMemo(() => hasRelays && !automatic && !hasPlacedRelays && reference ? preparePathEnvelope(bodies, pathIds, circularEnvelope) : null,
    [hasRelays, automatic, hasPlacedRelays, reference, bodies, pathIds, circularEnvelope])
  const orbitError = hasPlacedRelays
    ? !workspace ? 'Open the Signals workspace to inspect orbital relays.'
      : geometry !== 'actual' || !datedWorkspace ? 'Use Actual orbits and an in-game date to inspect this orbital route.'
        : !region || 'error' in region ? region?.error ?? 'The stellar placement region is unavailable.'
          : [...placed.values()].some(({ orbit }) => orbit.systemId !== pack.id || orbit.parentId !== region.parent.id
            || orbit.radiusM > region.outerRadiusM) ? 'This route includes an orbital relay outside the current stellar region.' : undefined
    : undefined
  const pathError = orbitError ?? (!reference ? 'Manual orbits and exact distance specify two endpoints. Choose Actual or Circular reference orbits to evaluate the relay path.'
    : pathRadio?.status === 'invalid' ? pathRadio.message : planningError)
  const pathInspection = useSignalPathInspection({ stellarIds, input, pathIds, phaseReferenceBodyId, mode: pathMode, dateWindowUT: sweepUT, dateInterval: interval, placed,
    radio: active && hasRelays && (workspace || advanced && simulate) && pathRadio?.status === 'success' &&
      !pathError && (workspace || !automatic) && calendarErrors.length === 0 ? pathRadio : null })
  const network = pathInspection?.status === 'success' ? pathInspection.network : undefined
  const linkKeys = network
    ? network.edges.map(({ from, to }, index) => index === 0 ? 'direct' : chainIds[from] + '/' + chainIds[to])
    : adjacentIds
  const hopScope = workspace ? linkKeys.indexOf(hopSelection ?? '') : scope
  const relatedHops = !selectedNode ? [] : network ? network.edges.flatMap(({ from, to }, index) =>
    chainIds[from] === selectedNode || chainIds[to] === selectedNode ? [index] : [])
    : [chainIds.indexOf(selectedNode) - 1, chainIds.indexOf(selectedNode)]
  const pathValid = !pathError
  const pathInput = useMemo(() => pathGeometry && pathRadio?.status === 'success' && pathValid
    ? { geometry: pathGeometry, radio: pathRadio, occlusion: numericOcclusion } : null, [pathGeometry, pathRadio, pathValid, numericOcclusion])
  const [pathResult, setPathResult] = useState<{ input: typeof pathInput; envelope: PathEnvelope } | null>(null)
  useEffect(() => {
    if (!active || !pathInput) return
    return scheduleOrbitalSampling(buildPathEnvelope(pathInput.geometry, pathInput.radio, pathInput.occlusion),
      result => setPathResult({ input: pathInput, envelope: result }))
  }, [active, pathInput])
  const pathEnvelope = pathResult?.input === pathInput ? pathResult?.envelope : undefined
  const separation = useMemo(() => reference && !hasPlacedRelays ? {
    hops: pathIds.slice(1).map((id, index) => boundOrbitalSeparation(bodies, pathIds[index]!, id, circularEnvelope)),
    direct: boundOrbitalSeparation(bodies, senderId, receiverId, circularEnvelope),
  } : null, [reference, hasPlacedRelays, pathIds, bodies, circularEnvelope, senderId, receiverId])
  const showDirectBounds = !hasRelays && envelope?.status === 'unavailable' && separation !== null && maximumRangeM !== null
    && !planningError && !firstMissing && !receiverNeedsRelay
  const showFullRate = radio.kerbalism && maximumRangeM !== null
  const fallbackRadio = radio.kerbalism ? { exponent: dampingExponent, speed: antennaSpeed, minimumRate: minimumBitsPerSecond } : undefined
  const boundsAction = advanced ? undefined : onOpenAdvanced
  const senderIsDsn = senderDraft.selection.startsWith('dsn:')
  const canReverse = !receiverDraft.selection.startsWith('dsn:') && (senderIsDsn
    || resolveSignalEndpointPower(senderDraft, 'receiver', radio.vesselAntennas, dsnLevels).status === 'success')
  const directTitle = `${nameFor(senderId)} → ${nameFor(receiverId)}`
  const routeTitle = pathIds.map(nameFor).join(' → ')
  const bestPathMode = hasRelays && pathMode === 'best'
  const alignmentLabel = !hasRelays && receivingEndpoint === 'a' ? 'transmitter minus receiver projected longitude' : 'receiver minus transmitter projected longitude'

  function addRelay(explicitBody?: string) {
    if (relays.length >= MAX_SIGNAL_RELAYS) return
    const parent = bodies.find(body => body.id === senderId)?.parentBodyId
    const unused = candidates.filter(body => !pathIds.includes(body.id))
    const body = explicitBody !== undefined ? unused.find(candidate => candidate.id === explicitBody)
      : unused.find(body => body.parentBodyId === parent && ['stock:duna', 'rss:mars'].includes(body.id))
      ?? unused.find(body => body.parentBodyId === parent) ?? unused[0] ?? candidates.find(body => body.id !== receiverId)
    if (!body) return
    const used = new Set(relays.map(relay => relay.id))
    const id = Array.from({ length: MAX_SIGNAL_RELAYS }, (_, index) => index + 1).find(id => !used.has(id))!
    updateSignals(previous => {
      if (previous.relays.length >= MAX_SIGNAL_RELAYS) return previous
      return {
        ...previous, relays: [...previous.relays, { id, bodyId: body.id }],
        ...(previous.relays.length ? {} : {
          pathPhaseAnchor: transmittingEndpoint, pathMode: workspace ? 'network' : 'best',
          alignment: receivingEndpoint === 'a' ? (360 - previous.alignment) % 360 : previous.alignment,
        }),
      }
    })
    if (workspace) setRelayEditor({ id, session: planSession })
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
    if (relayEditor?.id === id) setRelayEditor(undefined)
    if (nodeSelection === 'relay:' + id) setNodeSelection(null)
    setHopSelection(null)
    updateSignals(previous => {
      const remainingLoadouts = new Map(previous.relayLoadouts)
      remainingLoadouts.delete(id)
      return {
        ...previous, relayLoadouts: remainingLoadouts, relays: previous.relays.filter(relay => relay.id !== id),
        alignment: previous.relays.length === 1 && receivingEndpoint === 'a' ? (360 - previous.alignment) % 360 : previous.alignment,
      }
    })
    setScope(-1)
  }

  function reverseLink() {
    setReceivingEndpoint(transmittingEndpoint)
  }

  function reversePath() {
    updateSignals(previous => ({
      ...previous, receivingEndpoint: transmittingEndpoint, relays: previous.relays.toReversed(),
      sweepBodyId: sweepOrbit?.id ?? previous.sweepBodyId,
      alignment: previous.alignment === 0 || previous.alignment === 360 ? previous.alignment : 360 - previous.alignment,
    }))
    setScope(previous => previous < 0 ? previous : relays.length - previous)
  }

  const placementAntennas = radio.vesselAntennas.filter(antenna => antenna.relay)
  function placementDraft(id?: number): RelayPlacementDraft {
    const relay = id === undefined ? undefined : placed.get(orbitalRelayId(id))
    const elements = relay && region && !('error' in region) ? relayElements(relay.orbit, region.parent) : null
    const degrees = elements && Number.isFinite(selectedUT) ? trueAnomalyAtUT(elements, selectedUT) : NaN
    const angleRad = (degrees > 180 ? degrees - 360 : degrees) * Math.PI / 180
    return {
      id, session: placementSession, count: 1,
      antenna: (placementAntennas.find(antenna => antenna.id === defaultLoadout.selection) ?? placementAntennas[0])?.id ?? '',
      radiusM: relay?.orbit.radiusM, angleRad: Number.isFinite(angleRad) ? angleRad : undefined, changed: false,
      radius: formatOrbitalCoordinate((relay?.orbit.radiusM ?? NaN) / 1e9, 3),
      angle: formatOrbitalCoordinate(degrees > 180 ? degrees - 360 : degrees, 2),
    }
  }

  function beginPlacement(id?: number, point?: { x: number; y: number }, origin?: { x: number; y: number }) {
    if (geometry !== 'actual' || !datedWorkspace) {
      setOrbitTransition(true)
      return
    }
    const draft = placementDraft(id)
    setPlacement(point && origin ? placementAtPoint(draft, point, origin) : draft)
  }
  function finishPlacement() {
    setPlacement(undefined)
    setOrbitTransition(false)
    requestAnimationFrame(() => {
      const button = placementButton.current
      if (editingPlacement?.id !== undefined || !button || button.disabled) editOrbitButton.current?.focus()
      else button.focus()
    })
  }

  const slots = MAX_SIGNAL_RELAYS - relays.length
  const addRelayButton = <Button size="small" startIcon={<AddRounded />} onClick={() => addRelay()}
    disabled={slots <= 0 || candidates.length === 0} sx={signalAction}>{workspace ? 'Add body relay' : 'Add relay'}</Button>
  const addRelayControls = workspace ? slots > 0 && <Stack direction="row" role="group" aria-label="Add relay"
    sx={{ gap: .5, flexWrap: 'wrap' }}>
    {addRelayButton}
    <Button size="small" onClick={() => { setView('analysis'); beginPlacement() }}
      disabled={!!editingPlacement?.proposal || !region || 'error' in region || !placementAntennas.length} sx={signalAction}>Place orbital relay on map</Button>
  </Stack> : <Tooltip title={slots <= 0 ? 'Sampling limit: three intermediate relays.' : 'Insert a relay before the receiver'}>
    <span>{addRelayButton}</span>
  </Tooltip>
  const linkActions = {
    alignItems: 'center', justifyContent: 'center', gap: signalGap.xs,
    ...(!workspace && { '&::before, &::after': { content: '""', height: '1px', bgcolor: 'divider', flex: 1 } }),
  } as const
  const relayAction = { width: 32, height: 32, [phoneSheet]: { width: 44, height: 44 } } as const
  const relayControls = <Stack spacing={.65}>
    {workspace && <Typography component="h4" sx={signalType.heading}>Relays · {relays.length}/{MAX_SIGNAL_RELAYS}</Typography>}
    {relays.map((relay, index) => {
      const selected = selectedNode === 'relay:' + relay.id
      const expanded = !workspace || (relayEditor?.session === planSession && relayEditor.id === relay.id)
      const draft = draftFor(relay.id)
      const antenna = draft.selection === 'array' ? 'Antenna array' : draft.selection === 'custom' ? 'Custom antenna'
        : allAntennas.find(antenna => antenna.id === draft.selection)?.name ?? draft.selection
      const editorId = 'signal-relay-editor-' + relay.id
      const actions = <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        {relays.length > 1 && !automatic && <>
          <IconButton size="small" aria-label={`Move relay ${index + 1} up`} disabled={index === 0} onClick={() => moveRelay(index, -1)} sx={relayAction}><ArrowUpwardRounded fontSize="small" /></IconButton>
          <IconButton size="small" aria-label={`Move relay ${index + 1} down`} disabled={index === relays.length - 1} onClick={() => moveRelay(index, 1)} sx={relayAction}><ArrowDownwardRounded fontSize="small" /></IconButton>
        </>}
        {!workspace && <IconButton size="small" aria-label={`Remove relay ${index + 1}`} onClick={() => removeRelay(relay.id)} sx={relayAction}><CloseRounded fontSize="small" /></IconButton>}
      </Stack>
      return <Box key={relay.id} data-testid="signal-relay-node" sx={{ borderTop: workspace ? 0 : '1px solid', borderColor: 'divider',
        pt: workspace ? 0 : signalGap.sm,
        ...(workspace && { borderLeft: '2px solid', borderLeftColor: selectedNode === 'relay:' + relay.id ? 'primary.light' : 'divider', pl: 1 }) }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: .5, mb: workspace ? 0 : .5 }}>
          {workspace ? <Button aria-pressed={selected}
            aria-label={`Select relay ${index + 1}`} aria-description={`${relay.kind === 'orbit' ? 'Orbital relay' : nameFor(relay.bodyId)} · ${antenna}${relay.kind === 'orbit' ? ' · ' + distance(relay.orbit.radiusM) : ''}`} onClick={() => selectNode('relay:' + relay.id)}
            sx={{ ...signalAction, flex: 1, justifyContent: 'start', minWidth: 0, textAlign: 'left', px: .5,
              '&[aria-pressed="true"]': { color: 'primary.light' } }}>
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography sx={{ ...signalType.body, fontWeight: 700 }}>{relay.kind === 'orbit' ? 'Orbital relay' : 'Relay'} {index + 1}{relay.kind !== 'orbit' && ' · ' + nameFor(relay.bodyId)}</Typography>
              <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{antenna}{relay.kind === 'orbit' && ' · ' + distance(relay.orbit.radiusM)}</Typography>
            </Box>
          </Button>
            : <Typography sx={{ ...signalType.body, fontWeight: 700 }}>Relay {index + 1}</Typography>}
          {workspace && <IconButton size="small" aria-label={`Edit relay ${index + 1}`} aria-expanded={expanded} aria-controls={editorId}
            onClick={() => setRelayEditor(expanded ? undefined : { id: relay.id, session: planSession })} sx={relayAction}>
            <ExpandMoreRounded fontSize="small" sx={{ transform: expanded ? 'rotate(180deg)' : undefined }} />
          </IconButton>}
          {workspace && <IconButton title="Remove relay" size="small" aria-label={`Remove relay ${index + 1}`}
            onClick={() => removeRelay(relay.id)} sx={relayAction}><CloseRounded fontSize="small" /></IconButton>}
          {!workspace && actions}
        </Stack>
        <Box id={workspace ? editorId : undefined} hidden={!expanded}>
          {workspace && relays.length > 1 && !automatic && actions}
          <Box sx={{ display: 'grid', gridTemplateColumns: workspace ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
            {relay.kind === 'orbit' ? <Button disabled={!!editingPlacement?.proposal} size="small" sx={signalAction} onClick={() => {
              setView('analysis')
              setNodeSelection('relay:' + relay.id)
              beginPlacement(relay.id)
            }}>Edit orbit on map</Button> : <CommNetBodySelect packId={pack.id} systems={bodySystems} eligibleBodies={candidates}
              label="Body" accessibleLabel={`Relay ${index + 1} body`} value={candidates.some(body => body.id === relay.bodyId) ? relay.bodyId : ''}
              onChange={bodyId => {
                setRelays(previous => previous.map(item => item.id === relay.id && item.kind !== 'orbit' ? { ...item, bodyId } : item))
                setScope(-1)
              }} />}
            {endpointFields(relay.id)}
          </Box>
        </Box>
      </Box>
    })}
    <Stack direction="row" sx={linkActions}>
      {(!workspace || canReverse) && <Tooltip title={canReverse ? 'Swap transmitter and receiver and reverse relay order.' : 'Requires two vessels and a relay-capable transmitter.'}>
        <Box component="span" sx={{ minWidth: 0 }}><Button size="small" disabled={!canReverse} onClick={reversePath} startIcon={<SwapHorizRounded />} sx={signalAction}>{senderIsDsn ? 'Make DSN the receiver' : 'Reverse route'}</Button></Box>
      </Tooltip>}
      {!workspace && addRelayControls}
    </Stack>
    {workspace && addRelayControls}
  </Stack>

  function endpointGroup(endpoint: 'a' | 'b', role: 'Transmitter' | 'Receiver') {
    return <Stack component="section" aria-label={role} spacing={1} sx={{ minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: signalGap.xs }}>
        <Typography component="h4" sx={{ ...signalType.heading, color: 'text.primary' }}>{role}</Typography>
        {!reference && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{names[endpoint]}</Typography>}
      </Stack>
      <Box sx={endpointGrid}>{reference && bodyField(endpoint)}{endpointFields(endpoint)}</Box>
    </Stack>
  }

  const customRateText = customEdit?.rate.trim() ?? ''
  const customValid = customEdit !== null && numeric(customEdit.power) > 0 && numeric(customEdit.power) <= 1e18
    && (customRateText === '' || numeric(customRateText) >= 0 && numeric(customRateText) <= MAX_KERBALISM_RATE_BITS_PER_SECOND)
  const summaryRow = (label: string, value: ReactNode) => <Stack direction="row" sx={{ justifyContent: 'space-between', gap: signalGap.sm, alignItems: 'baseline', ...signalType.secondary, color: 'text.secondary' }}>
    <span>{label}</span><Box component="span" sx={{ textAlign: 'right', color: 'text.primary', fontWeight: 500, overflowWrap: 'anywhere' }}>{value}</Box>
  </Stack>

  const chartSamples = datedWorkspace && pathInspection?.status === 'success' ? pathInspection.chart : undefined
  const directDatedSamples = datedWorkspace && sweepResult?.status === 'success' ? sweepResult.samples : undefined
  const datedPoints = useMemo<DatedSignalPoint[]>(() => chartSamples ? chartSamples.map(({ parameter, result }) => ({
    ut: parameter, ...inspectedPathMetrics(result, hopScope),
    event: result?.outage ? 'outage' : result?.directBlocked ? 'direct-blockage' : undefined,
  })) : (directDatedSamples ?? []).map(sample => ({
    ut: sample.parameter, signal: sample.signalStrength, direct: null, efficiency: sample.dampedStrength,
    event: sample.occluded || sample.linkStatus === 'out-of-range' ? 'outage' : undefined,
  })), [chartSamples, directDatedSamples, hopScope])
  const networkBins = useSampledSignalRange({
    chart: automatic || hasPlacedRelays ? chartSamples : undefined,
    samples: pathInspection?.status === 'success' ? pathInspection.samples : undefined,
    senderId, receiverId, senderParent: orbitA?.parentBodyId, receiverParent: orbitB?.parentBodyId,
  })
  const sampledEvaluation = useMemo(() => {
    type EventKind = 'Direct blockage' | 'Network outage' | 'Route interruption' | 'Blockage'
    const events: { start: number; end: number; type: EventKind }[] = []
    let current: (typeof events)[number] | undefined
    const strengths: number[] = []
    function append(parameter: number, type?: EventKind) {
      if (!type) current = undefined
      else if (current?.type === type) current.end = parameter
      else {
        current = { start: parameter, end: parameter, type }
        events.push(current)
      }
    }
    if (chartSamples) {
      for (const { parameter, result } of chartSamples) {
        if (result && !result.unresolved) strengths.push(result.performance.signal)
        append(parameter, result?.outage ? pathMode === 'forced' ? 'Route interruption' : 'Network outage' : result?.directBlocked ? 'Direct blockage' : undefined)
      }
    } else if (sweepResult?.status === 'success') {
      for (const sample of sweepResult.samples) {
        if (datedWorkspace) strengths.push(sample.signalStrength)
        append(sample.parameter, sample.occluded ? 'Blockage' : undefined)
      }
    }
    return { events, strengths }
  }, [sweepResult, chartSamples, pathMode, datedWorkspace])
  const sampledBlockages = sampledEvaluation.events

  const specificPerformance = success ? <>
    <Typography role="status" data-testid="signal-link-status" sx={{ fontSize: workspace ? 13 : 12, fontWeight: 500, color: success.localVisibilityUnknown && success.linkStatus === 'available' ? 'warning.light' : colors[success.linkStatus] }}>{status}</Typography>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75,
      ...(workspace && { '& > :first-of-type': { order: 1 } }),
    }}>
      <Metric label={workspace ? 'Distance' : advanced ? 'Separation' : 'Separation at selected positions'} value={distance(success.distanceM)} testId="signal-distance" />
      <Metric label={advanced && success.occluded ? 'Actual signal strength' : 'Signal strength'} value={strength(success.signalStrength)} testId="signal-strength" color={colors[success.linkStatus]} description={manualLink ? 'Distance-based CommNet strength; body blocking cannot be determined from distance alone.' : 'Raw CommNet signal strength for the selected 3D positions, including blocking by bodies with known positions. Kerbalism damping does not change this value.'}
        secondary={radio.kerbalism ? { label: 'Transmission efficiency', value: strength(success.dampedStrength), testId: 'signal-transmission-efficiency' } : undefined} />
    </Box>
    {radio.kerbalism && <>
      <Box sx={{ display: 'grid', gridTemplateColumns: workspace ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
        <Metric keepTogether={!!workspace && !!rate} label={`${success.localVisibilityUnknown ? 'Potential science rate' : 'Science rate'} · ${workspace ? directTitle : scienceDirection}`} value={rate ? formatScienceRateBitsPerSecond(rate.rateBitsPerSecond, workspace ? 2 : 3) : ratePlaceholder} testId="signal-science-rate" color="primary.main" description="Science transmitted per second on this hop, after Antenna speed, transmission efficiency, and any configured minimum. Displayed in decimal bytes per second." />
      </Box>
      {rate?.floorApplied && <Typography data-testid="signal-rate-floor" sx={{ fontSize: 12, color: 'secondary.main', lineHeight: 1.4 }}>The calculated rate is below your minimum; using {formatScienceRateBitsPerSecond(minimumBitsPerSecond)}. Disconnected links stay at zero.</Typography>}
      {(senderBaseRate?.status === 'dsn' || senderBaseRate?.status === 'success' && senderBaseRate.externalCount === 0) && <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>
        {senderBaseRate?.status === 'dsn' ? 'A DSN receives science; choose a vessel as the sender to estimate a science rate.'
          : senderBaseRate?.status === 'success' && senderBaseRate.externalCount === 0 ? 'Internal antennas do not transmit science. Select an external antenna for a science rate.'
            : null}
      </Typography>}
    </>}
  </> : <Alert severity="info" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>
    <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>{result?.status === 'invalid' ? result.errors[0] : 'Enter two orbital radii and antenna powers.'}</Typography>
    {!workspace && effectivePositionMode === 'date' && <Button size="small" onClick={() => setPositionMode('phase')} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>{independentOrbitalPositions ? 'Use Orbital positions' : 'Use Relative phase'}</Button>}
    {!advanced && <Button size="small" onClick={onOpenAdvanced} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Edit in Advanced mode</Button>}
  </Alert>

  const datedDirect = datedWorkspace && !hasRelays
  const writeSampledSummary = workspace ? (content: ReactNode) => datedDirect
    ? <Box component="details" sx={signalDisclosurePanel}><summary>Potential signal before blockage</summary><Stack spacing={.75} sx={signalDisclosureContent}>{content}</Stack></Box>
    : summaryHost ? createPortal(<Stack spacing={1}>{content}</Stack>, summaryHost) : null : undefined
  const hopRanges = pathEnvelope?.status === 'success' && pathRadio?.status === 'success' && <PathHopRanges
    bounds={pathEnvelope.slices[alignment]!.hops} totals={pathEnvelope.total.hops} hopNames={pathRadio.hops.map(hop => hop.name)}
    alignment={alignment} scope={hopScope} onScope={workspace ? value => { if (value >= 0) selectHop(value); else setHopSelection(null); setPlot('range'); setView('analysis') } : setScope}
    expanded={linksExpanded ?? (workspace ? false : null)} onExpand={setLinksExpanded} workspace={!!workspace} />
  const setupFields = <>
    <TextField select fullWidth size="small" label="Radio setup" value={radioId} onChange={event => onRadioChange(event.target.value as RadioProfileId)} sx={signalField}>
      {radioProfileOptions.map(option => <MenuItem key={option.id} value={option.id} sx={signalType.body}>{option.name}</MenuItem>)}
    </TextField>
    {!dsnSettingsValid && <DsnModifierWarning onEdit={!advanced ? onOpenAdvanced : undefined} />}
    {endpointGroup(transmittingEndpoint, 'Transmitter')}
    {hasRelays ? relayControls : <Stack spacing={.5}>
      <Stack direction="row" sx={linkActions}>
        <Tooltip describeChild title="Reverse transmission and retain each body’s settings">
          <Button size="small" onClick={reverseLink} startIcon={<SwapHorizRounded />} sx={signalAction}>Reverse link</Button>
        </Tooltip>
        {!workspace && addRelayControls}
      </Stack>
      {workspace && addRelayControls}
    </Stack>}
    {endpointGroup(receivingEndpoint, 'Receiver')}
    {!hasRelays && senderIsDsn && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>
      Ground station transmitter · Radio estimates only. Reverse the link for science or a relay route.
    </Typography>}
    {!workspace && !hasRelays && (!showDirectBounds || showFullRate) && <Stack spacing={.5} sx={{ pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
      {!showDirectBounds && summaryRow('Maximum antenna range', maximumRangeM === null ? '—' : <output data-testid="signal-range">{distance(maximumRangeM)}</output>)}
      {showFullRate && summaryRow('Full-strength sender rate', <output data-testid="signal-full-strength-rate">{fullRate?.status === 'success' ? formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond) : ratePlaceholder}</output>)}
    </Stack>}
    {hasRelays && !workspace && <Stack spacing={.5} sx={{ pt: signalGap.sm, borderTop: '1px solid', borderColor: 'divider' }}>
      <ToggleButtonGroup value={pathMode} exclusive fullWidth size="small" aria-label="Path selection"
        onChange={(_, value: PathSelectionMode | null) => { if (value) { setPathMode(value); setScope(-1) } }}
        sx={signalToggle}>
        <ToggleButton value="best">Best available path</ToggleButton>
        <ToggleButton value="forced">Forced relay path</ToggleButton>
      </ToggleButtonGroup>
      {!workspace && summaryRow(`${relays.length + 1} hops`, <span data-testid="signal-direction">{routeTitle}</span>)}
      {!workspace && radio.kerbalism && fullRate?.status === 'success' && summaryRow('Full-strength sender rate', formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond))}
      {!workspace && hopRanges}

    </Stack>}
  </>
  const setupNotices = <>
    {!advanced && advancedSettingsActive && <AdvancedSettingsNotice onOpen={onOpenAdvanced}
      message={!hasReferenceOrbits ? 'Reference orbits are unavailable for this pair. Enter manual orbit radii or choose Manual link distance in Advanced mode.' : undefined} />}
    {!advanced && geometry === 'manual' && <Box data-testid="signal-manual-summary" sx={signalResultSurface}>
      <Typography sx={{ fontSize: 13, fontWeight: 700 }}>Manual orbit geometry is active</Typography>
      <Typography sx={{ mt: .5, fontSize: 12, color: 'text.secondary' }}>Orbit radii: {Number.isFinite(numeric(manual.a)) ? distance(numeric(manual.a) * 1e9) : 'Not supplied'} / {Number.isFinite(numeric(manual.b)) ? distance(numeric(manual.b) * 1e9) : 'Not supplied'}. Central body radius: {Number.isFinite(numeric(manual.center)) ? distance(numeric(manual.center) * 1000) : 'Not supplied'}.</Typography>
    </Box>}
  </>
  const advancedFields = <>
    <Box component="details" open sx={signalDisclosurePanel}>
      <Box component="summary">Radio and signal settings</Box>
      <Stack spacing={1} sx={signalDisclosureContent}>
        <TextField select fullWidth size="small" label="Signal geometry" value={geometry} onChange={event => changeGeometry(event.target.value as typeof geometry)} sx={signalField}>
          <MenuItem value="actual" disabled={candidates.length < 2}>Actual orbits</MenuItem>
          <MenuItem value="reference" disabled={candidates.length < 2}>Circular reference orbits</MenuItem>
          <MenuItem value="manual-distance">Manual link distance</MenuItem>
          <MenuItem value="manual">Manual orbits</MenuItem>
        </TextField>
        <DsnSettings configuration={configuration} />
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
          <CommNetNumberField label="Range multiplier" value={rangeMultiplier} onChange={onRangeMultiplierChange} min={Number.MIN_VALUE} max={100} />
          {!manualLink && <CommNetNumberField label="Occlusion factor" value={occlusionFactor} onChange={setOcclusionFactor} min={Number.MIN_VALUE} max={1} />}
        </Box>
        {manualLink && <CommNetNumberField grouped label="Link distance" value={manualDistance} onChange={setManualDistance} min={0} max={1e7} unit="Gm" helperText="Exact spacecraft separation. Distance alone cannot determine body blocking or orbital positions." />}
        {geometry === 'manual' && <>
          <CommNetNumberField grouped label="Orbit radius A" value={manual.a} onChange={value => setManual(previous => ({ ...previous, a: value, initialized: true }))} unit="Gm" min={Number.MIN_VALUE} />
          <CommNetNumberField grouped label="Orbit radius B" value={manual.b} onChange={value => setManual(previous => ({ ...previous, b: value, initialized: true }))} unit="Gm" min={Number.MIN_VALUE} />
          <CommNetNumberField grouped label="Central radius" value={manual.center} onChange={value => setManual(previous => ({ ...previous, center: value, initialized: true }))} unit="km" min={Number.MIN_VALUE} />
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Enter both orbit radii from the same center, not as altitudes above a surface.</Typography>
        </>}
        {([['a', aDraft], ['b', bDraft]] as const).map(([endpoint, draft]) => draft.selection === 'custom' && <Stack key={endpoint} spacing={.75}>
          <CommNetNumberField grouped label={`Power ${endpoint.toUpperCase()}`} value={draft.customPower} onChange={value => setDraft(endpoint, { customPower: value })} min={Number.MIN_VALUE} max={1e18} unit="m" />
          {radio.kerbalism && <ScienceRateField label={`Full-strength rate ${endpoint.toUpperCase()}`} valueBitsPerSecond={draft.customRate} onChangeBitsPerSecond={value => setDraft(endpoint, { customRate: value })} />}
        </Stack>)}
      </Stack>
    </Box>
    {radio.kerbalism && <KerbalismSettings configuration={configuration} />}
    {geometry === 'actual' && <OrbitalElementsEditor bodies={overridden.bodies} bodyAId={aId} bodyBId={bId} drafts={orbitalDrafts} selection={orbitalEditorSelection} onSelectionChange={setOrbitalEditorSelection}
      onChange={(id, key, value) => setOrbitalDrafts(previous => new Map(previous).set(id, { ...previous.get(id), [key]: value }))}
      onRestore={id => setOrbitalDrafts(previous => {
        if (id === undefined) return new Map()
        const next = new Map(previous)
        next.delete(id)
        return next
      })} />}
  </>
  const currentPath = pathInspection?.status === 'success' ? pathInspection : null
  const pathComparison = workspace && hasRelays && (currentPath || !automatic) ? <Stack spacing={.5} sx={{ ...signalType.caption, color: 'text.secondary' }}>
    {currentPath && <>
      <Typography sx={signalType.heading}>At the inspected {currentPath.isDate ? 'date' : 'alignment'}</Typography>
      {summaryRow(`Direct · ${directTitle}`, <output>{pathPercent(currentPath.direct.signal)}</output>)}
      <Typography sx={signalType.caption}>{[
        currentPath.choice === 'direct' && 'Selected',
        currentPath.selected.direct.blockers.length ? 'Blocked by ' + currentPath.blockerNames(currentPath.selected.direct.blockers)
          : !currentPath.direct.inRange ? 'Out of range' : currentPath.selected.direct.localVisibilityUnknown ? 'Local visibility unknown'
            : currentPath.choice === 'relay' && pathMode === 'best' ? 'Weaker signal' : 'In modeled range',
        radio.kerbalism && pathRate(currentPath.direct.science),
      ].filter(Boolean).join(' · ')}</Typography>
      {!automatic && <>{summaryRow(`Via relays · ${routeTitle}`, <output>{pathPercent(currentPath.route.signal)}</output>)}
      <Typography sx={signalType.caption}>{[
        currentPath.choice === 'relay' && 'Selected',
        !currentPath.route.inRange ? 'Chain unavailable · see link details'
          : currentPath.selected.links.some(link => link.localVisibilityUnknown) ? 'Chain in modeled range · local visibility unknown'
            : currentPath.choice === 'direct' ? 'Chain works independently in the model · not stronger' : 'Chain in modeled range',
        radio.kerbalism && pathRate(currentPath.route.science),
      ].filter(Boolean).join(' · ')}</Typography></>}
    </>}
    {!automatic && <>
      <Typography sx={{ ...signalType.caption, color: 'warning.light' }}>{pathMode === 'forced'
        ? 'This saved plan forces the complete relay chain.' : 'This saved plan compares the direct link with the complete ordered chain.'}</Typography>
      <Button size="small" sx={{ ...signalAction, alignSelf: 'start' }} onClick={() => {
        setPathMode('network')
        setHopSelection(null)
      }}>Use automatic path selection</Button>
    </>}
  </Stack> : undefined
  const envelopeContent = <>
    {hasRelays ? pathError ? <Alert severity="info" sx={signalType.body}>{bestPathMode ? `Path comparison unavailable. ${pathError}` : pathError}
        {!advanced && <Button size="small" onClick={onOpenAdvanced}>Open Advanced</Button>}
      </Alert> : pathEnvelope?.status === 'success' && pathRadio?.status === 'success'
        ? <SignalPathEnvelope envelope={pathEnvelope} radio={pathRadio} mode={pathMode} alignment={alignment} onAlignment={inspectAlignment} scope={hopScope} onScope={workspace ? value => { if (value >= 0) selectHop(value); else setHopSelection(null) } : setScope} renderSummary={writeSampledSummary} />
        : pathEnvelope?.status === 'unavailable' && pathRadio?.status === 'success' && separation
          ? <HierarchicalSignalBounds links={pathRadio.hops.map((hop, index) => ({ hop, separation: separation.hops[index]! }))}
              direct={bestPathMode ? { hop: pathRadio.direct, separation: separation.direct } : undefined}
              unavailableRoute={senderId === receiverId || pathIds.some((id, index) => id === pathIds[index - 1])
                ? pathEnvelope.reason : undefined}
              kerbalism={pathRadio.kerbalism} formatDistance={distance} onOpenAdvanced={boundsAction} />
        : !pathEnvelope && pathGeometry?.status === 'success'
          ? <PendingSignalEnvelope kerbalism={!!radio.kerbalism} route />
          : <Box sx={signalResultSurface} role="status">
          <SignalSection>Orbital signal range</SignalSection>
          <Typography sx={{ mt: .75, fontSize: 13 }}>{pathEnvelope?.status === 'unavailable' ? `${bestPathMode ? 'Path comparison unavailable. ' : ''}${pathEnvelope.reason}` : 'Sampling shared orbital configurations…'}</Typography>
          {!advanced && pathEnvelope?.status === 'unavailable' && <Button size="small" onClick={onOpenAdvanced}>Open Advanced</Button>}
        </Box> : firstMissing ? <UnavailableAntennaAlert
        names={[...new Set(missingEndpoints.flatMap(endpoint => endpoint.names))]}
        restoreLabel={restoreRadio.name} onRestore={() => onRadioChange(restoreRadio.id)}
        replaceLabel={firstMissing.draft.selection === 'array' ? 'Edit antenna array' : 'Use RA-100'}
        onReplace={() => { if (firstMissing.draft.selection === 'array') editArray(firstMissing.endpoint); else setDraft(firstMissing.endpoint, { selection: 'ra-100' }) }}
      /> : receiverNeedsRelay ? <Alert severity="warning" data-testid="signal-receiver-warning" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>
        <Typography sx={{ fontSize: 12, lineHeight: 1.45 }}>Choose a relay-capable antenna{allowDsn(receivingEndpoint) && ' or a DSN level'} for the receiver, or reverse the link.</Typography>
        <Button size="small" onClick={() => setDraft(receivingEndpoint, { selection: 'ra-100' })} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Use RA-100</Button>
        {!advanced && (receivingEndpoint === 'a' ? aDraft : bDraft).selection === 'array' && <Button size="small" onClick={() => editArray(receivingEndpoint)} sx={{ mt: .5, minHeight: 32, px: 1, fontSize: 12 }}>Edit antenna array</Button>}
      </Alert> : planningError ? <Alert severity="info" sx={signalType.body}>{planningError}
        {canEditPlanningError && <Button onClick={onOpenAdvanced} size="small">Edit in Advanced mode</Button>}
      </Alert> : envelope?.status === 'success' && maximumRangeM !== null ? <SignalEnvelope envelope={envelope} maximumRangeM={maximumRangeM}
        exponent={radio.kerbalism ? dampingExponent : undefined} science={fullRate?.status === 'success' ? scienceSettings : undefined}
        scienceUnavailable={radio.kerbalism && fullRate?.status !== 'success' ? ratePlaceholder : undefined}
        occlusionFactor={numericOcclusion} alignment={alignment} onAlignmentChange={inspectAlignment} alignmentLabel={alignmentLabel} renderSummary={writeSampledSummary} />
        : showDirectBounds
          ? <HierarchicalSignalBounds links={[{ hop: {
              name: `${nameFor(senderId)} → ${nameFor(receiverId)}`, maximumRangeM,
              baseRate: senderBaseRate?.status === 'success' ? senderBaseRate.baseRateBitsPerSecond : null,
            }, separation: separation.direct }]} kerbalism={fallbackRadio} formatDistance={distance} onOpenAdvanced={boundsAction} />
        : envelope?.status === 'unavailable' ? <Box sx={signalResultSurface}>
          <SignalSection>Orbital signal range</SignalSection>
          <Typography sx={{ mt: 1, fontSize: 13 }}>{envelope.reason}</Typography>
          {!advanced && <Button size="small" onClick={onOpenAdvanced}>Open Advanced</Button>}
        </Box> : !manualLink ? <PendingSignalEnvelope kerbalism={!!radio.kerbalism} /> : null}
  </>
  const separationDetails = success && sweep && !manualLink && <Box sx={{ mt: .5 }}>
      <Typography data-testid="signal-extrema-scope" sx={{ ...signalType.caption, mb: signalGap.sm, color: 'text.secondary' }}>
        Range-only signal · {sweep.interval.overview ? 'Displayed samples' : effectivePositionMode === 'date' ? 'Selected time window' : 'Selected orbital sweep'}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: .75 }}>
        <Metric label={`Closest position · ${distance(sweep.closest.distanceM)}`} value={strength(sweep.closest.rangeStrength)} testId="signal-best"
          secondary={radio.kerbalism ? { label: 'Transmission efficiency', value: strength(sweep.closest.dampedRangeStrength), testId: 'signal-best-transmission-efficiency' } : undefined}
          rateText={radio.kerbalism ? potentialRate(sweep.closest) : undefined} rateTestId="signal-best-rate" availabilityText={availabilityWarning(sweep.closest)} description="Potential signal before body blocking within the displayed sweep." />
        <Metric label={`Farthest position · ${distance(sweep.farthest.distanceM)}`} value={strength(sweep.farthest.rangeStrength)} testId="signal-worst"
          secondary={radio.kerbalism ? { label: 'Transmission efficiency', value: strength(sweep.farthest.dampedRangeStrength), testId: 'signal-worst-transmission-efficiency' } : undefined}
          rateText={radio.kerbalism ? potentialRate(sweep.farthest) : undefined} rateTestId="signal-worst-rate" availabilityText={availabilityWarning(sweep.farthest)} description="Potential signal before body blocking within the displayed sweep." />
      </Box>
    </Box>
  const directPlot = <>
    {legacyDate && scheduleSweep && !sweepResult &&
      <Typography role="status" sx={signalType.caption}>Calculating graph, closest and farthest positions…</Typography>}
    {success && success.fallbackReasons.length > 0 && <Alert severity="info" data-testid="signal-geometry-notice" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>Circular approximation: {success.fallbackReasons.join(' ')}</Alert>}
    {success && sweepResult?.status === 'invalid' && <Alert severity="info" data-testid="signal-sweep-notice" sx={{ fontSize: 12, '& .MuiAlert-message': { minWidth: 0 } }}>Graph unavailable: {sweepResult.errors[0]} The selected-position result above is still calculated.</Alert>}
    {reference && [...new Set([...(orbitA?.limitations ?? []), ...(orbitB?.limitations ?? [])])].map(note => <Typography key={note} sx={{ fontSize: 12, lineHeight: 1.4, color: 'text.secondary' }}>{note}</Typography>)}
    {success && sweep && !manualLink && <OrbitalSignalDiagram chartOnly={!!workspace} input={input} sweep={sweep} kerbalism={radio.kerbalism} receivingEndpoint={receivingEndpoint} nameA={names.a} nameB={names.b} centerName={names.center} colorA={orbitA?.color ?? '#73c8fa'} colorB={orbitB?.color ?? '#e7bd7b'} centerColor={center?.color} onPhaseChange={workspace ? seekPosition : choosePhase} onTimeChange={workspace ? seekPosition : value => navigateTime(String(value))} formatTime={formatGameTime} calendarDayS={catalog.calendar === 'kerbin' ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS} />}
    {separationDetails}
  </>
  const assumptions = <SignalAssumptions hasRelays={hasRelays} hasOrbitalRelays={hasPlacedRelays} automatic={automatic} kerbalism={!!radio.kerbalism} alignment={alignmentLabel} notes={catalog.notes} radioDescription={radio.description}
      orbitalSources={catalog.sources} radioSources={[...interplanetarySources.filter(source => source.id === 'commnet-signal-strength'), ...radioSources]} />
  const dialogs = <>
    {customEdit && <CustomAntennaDialog name={typeof customEdit.endpoint === 'number' ? labelFor(customEdit.endpoint) : names[customEdit.endpoint]}
      powerLabel="Effective antenna power" power={customEdit.power} onPowerChange={power => setCustomEdit({ ...customEdit, power })}
      receiving={customEdit.endpoint === receivingEndpoint || typeof customEdit.endpoint === 'number'}
      rate={radio.kerbalism ? {
        bits: customEdit.rate, onChange: rate => setCustomEdit({ ...customEdit, rate }),
      } : undefined}
      canApply={customValid} onClose={() => setCustomEdit(null)} onApply={() => {
        setDraft(customEdit.endpoint, { selection: 'custom', customPower: customEdit.power, customRate: customEdit.rate })
        setCustomEdit(null)
      }} />}
    {editingArray !== null && <AntennaArrayDialog open role="client" requireRelay={typeof editingArray === 'number'} title={`${labelFor(editingArray)} antenna array`}
      showReceivingPower={typeof editingArray === 'number' || editingArray === receivingEndpoint}
      entries={editingDraft.array ?? [{ antennaId: radio.vesselAntennas.some(antenna => antenna.id === editingDraft.selection) ? editingDraft.selection : 'ra-100', count: 1 }]}
      antennas={radio.vesselAntennas} onClose={() => setEditingArray(null)} onApply={entries => { setDraft(editingArray, { selection: 'array', array: entries }); setEditingArray(null) }} />}
  </>

  if (!workspace && (hasPlacedRelays || hasRelays && automatic)) return <Alert severity="info" sx={signalType.body}>
    {hasPlacedRelays ? 'This plan includes orbital relays.' : 'This plan uses automatic network routing.'} Open Signals to inspect or edit it.
    <Button {...routeLink('signals', window.location.search)} size="small" sx={signalAction}>Open Signals workspace</Button>
  </Alert>

  if (workspace) {
    const { Layout, Map: OrbitMap } = workspace
    const chain = pathIds.map((bodyId, index): SignalChainNode => ({
      id: chainIds[index]!, reference: placed.has(bodyId) ? { kind: 'orbital-relay', orbitId: bodyId } : { kind: 'body', bodyId }, label: nameFor(bodyId),
      role: index === 0 ? 'transmitter' : index === pathIds.length - 1 ? 'receiver' : 'relay',
    }))
    const path = currentPath
    const direct = !hasRelays && !planningError && !firstMissing && !receiverNeedsRelay ? success : null
    const directPositions = direct?.pointA && direct.pointB
      ? { ...direct.bodyPositions, [input.bodyAId]: direct.pointA, [input.bodyBId]: direct.pointB } : undefined
    const scene: SignalOrbitScene | undefined = path ? {
      frame: JSON.stringify([pack.id, path.centerId]), packId: pack.id, centerId: path.centerId, bodies, chain,
      positions: path.selected.positions, nodePositions: bodyNodePositions(chain, path.selected.positions), tracks: path.tracks(), links: selectedPathLinks(chain, path), circular: circularEnvelope,
    } : direct && directPositions ? {
      frame: JSON.stringify([pack.id, direct.centerId]), packId: pack.id, centerId: direct.centerId, bodies, chain,
      positions: directPositions, nodePositions: bodyNodePositions(chain, directPositions),
      tracks: direct.orbitPaths, circular: direct.geometryUsed === 'circular',
      links: [{ id: 'direct', from: chain[0]!.id, to: chain[1]!.id, scope: -1,
        status: direct.localVisibilityUnknown && !direct.occluded && direct.linkStatus !== 'out-of-range' ? 'unknown' : direct.linkStatus,
        strength: direct.signalStrength, distanceM: direct.distanceM, blockers: direct.blockingBodyIds }],
    } : undefined
    const regionOrigin = region && !('error' in region) ? scene?.positions[region.parent.id] : undefined
    const phaseDegrees = numeric(editingPlacement?.angle ?? '')
    const wrappedPhase = phaseDegrees >= -180 && phaseDegrees <= 180 ? phaseDegrees : normalizeDegrees(phaseDegrees + 180) - 180
    const proposal = editingPlacement?.proposal
    const staleProposal = proposal && (proposal.epochS !== selectedUT || proposal.signals !== signals ||
      proposal.radio !== configuration.draft || placementSession !== editingPlacement?.session)
    const editingBlocked = !!proposal && (!workspace.actions || staleProposal)
    const draftResult = editingPlacement && !staleProposal && region && !('error' in region) && scene
      ? previewRelayConstellation(region, pack.id, editingPlacement.radiusM ?? numeric(editingPlacement.radius) * 1e9,
        editingPlacement.angleRad ?? wrappedPhase * Math.PI / 180, selectedUT, editingPlacement.count, scene.positions) : undefined
    const preview = draftResult?.relays
    const canConfirm = !!preview && !!editingPlacement && !editingBlocked && (editingPlacement.id !== undefined ||
      editingPlacement.count <= slots && placementAntennas.some(antenna => antenna.id === editingPlacement.antenna))
    const placementProblem = !region || 'error' in region ? region?.error ?? 'No supported stellar region for this path.'
      : datedWorkspace && (!scene || !regionOrigin) ? 'Use a valid inspection date and complete the communication inputs.'
        : undefined
    const creationProblem = placementProblem ?? (slots <= 0 ? 'The route already has three relays.'
      : !placementAntennas.length ? 'No eligible relay antenna.' : undefined)
    const pending = editingPlacement || editingSpacing || orbitTransition ? 'Finish or cancel the current preview first.'
      : planningError ?? (firstMissing || receiverNeedsRelay ? 'Resolve antenna settings in Setup.' : undefined)
    const copyIssue = playing ? 'Pause playback in Analysis before copying.'
      : editingDate ? 'In Analysis, open Enter date and apply or cancel your edit before copying.'
        : customEdit || editingArray !== null ? 'Finish or cancel the antenna edit before copying.'
          : pending ?? signalDraftIssue(signals, configuration.draft)
    const currentInputs = () => store.getSession() === planSession && store.getState().signals === signals &&
      store.getState().radio === configuration.draft
    const resolveActions = workspace.actions
    const actions: ActionHost | undefined = scene && reference && resolveActions ? {
      revision: [signals, configuration.draft, pack, inspectionKey, selectedUT, selectedPhase, alignment, mode, view,
        nodeSelection, hopSelection, editingPlacement, editingSpacing, orbitTransition, scene.frame, playing, customEdit, editingArray],
      valid: currentInputs,
      resolve: key => resolveActions({
        signals, chain, name: nameFor, distance, body: workspace.body, canReverse, placementProblem,
        pending,
        eligible: id => candidates.some(body => body.id === id),
        antenna: slot => {
          const choice = slot === undefined ? defaultLoadout.selection : draftFor(slot).selection
          return choice === 'array' ? 'Antenna array' : choice === 'custom' ? 'Custom antenna' :
            allAntennas.find(antenna => antenna.id === choice)?.name ?? choice
        },
        validate: ids => {
          if (!hasPlacedRelays) return
          const next = relayRegion(catalog.bodies, ids)
          if ('error' in next) return next.error
          if ([...placed.values()].some(({ orbit }) => orbit.systemId !== pack.id || orbit.parentId !== next.parent.id ||
              orbit.radiusM > next.outerRadiusM)) return 'Outside the placed relay’s stellar frame.'
        },
        reverse: hasRelays ? reversePath : reverseLink, change: changeBody, add: addRelay, remove: removeRelay,
        inspect: id => {
          setNodeSelection('relay:' + id)
          setHopSelection(null)
        },
        edit: id => {
          setNodeSelection('relay:' + id)
          setHopSelection(null)
          beginPlacement(id)
        },
        configure: id => {
          setView('setup')
          setRelayEditor({ id, session: planSession })
          // A compact view switch focuses the new section. Only continue
          // that hand-off while the user hasn't focused another control.
          requestAnimationFrame(() => {
            if (store.getSession() !== planSession || store.getState().signals !== signals) return
            const control = document.getElementById('signal-relay-editor-' + id)?.querySelector<HTMLElement>('[role="combobox"]')
            if (!control?.getClientRects().length || control.closest('[aria-hidden=true],[inert]')) return
            const focused = document.activeElement
            if (focused === document.body || focused === control.closest('section') ||
              focused?.matches('[data-action-key="relay:' + id + '"],[data-map-actions]')) control.focus()
          })
        },
      }, key),
    } : undefined
    const focusedRelay = relays.find(row => row.kind === 'orbit' && 'relay:' + row.id === selectedNode)
    const referenceRelay = focusedRelay ?? relays.toSorted((a, b) => a.id - b.id)
      .find(row => row.kind === 'orbit' && compatibleRelayGroup(relays, row.id).length >= 2)
    const referenceId = editingSpacing?.referenceId ?? referenceRelay?.id
    const spacingGroup = referenceId === undefined ? [] : compatibleRelayGroup(relays, referenceId)
    const spacing = editingSpacing && region && !('error' in region) && scene
      ? previewRelaySpacing(spacingGroup, region, selectedUT, scene.positions) : undefined
    const changes = spacing?.changes
    function closeSpacing() {
      setSpacingDraft(undefined)
      requestAnimationFrame(() => spacingButton.current?.focus())
    }
    function confirmSpacing() {
      if (!changes || store.getSession() !== planSession) return
      updateSignals(previous => ({ ...previous, relays: previous.relays.map(row => {
        const change = changes.find(item => item.id === row.id)
        return row.kind === 'orbit' && change ? { ...row, orbit: change.orbit } : row
      }) }))
      closeSpacing()
    }
    function confirmPlacement() {
      if (!preview || !canConfirm || !editingPlacement || !currentInputs()) return
      const { id: editedId, changed, antenna } = editingPlacement
      const used = new Set(relays.map(row => row.id))
      const ids = editedId === undefined
        ? Array.from({ length: MAX_SIGNAL_RELAYS }, (_, index) => index + 1).filter(id => !used.has(id)).slice(0, preview.length)
        : [editedId]
      if (ids.length !== preview.length) return
      const authored = ids.map((id, index) => ({ kind: 'orbit' as const, id, orbit: preview[index]!.orbit }))
      if (editedId === undefined) updateSignals(previous => {
        if (previous.relays !== relays) return previous
        return {
          ...previous,
          ...(previous.relays.length === 0 && { pathMode: 'network' as const }),
          relays: [...previous.relays, ...authored],
          relayLoadouts: new Map([...previous.relayLoadouts, ...ids.map(id => [id, { ...defaultLoadout, selection: antenna }] as const)]),
        }
      }, 'commit')
      else if (changed) updateSignals(previous => ({
        ...previous, relays: previous.relays.map(row => row.id === editedId ? authored[0]! : row),
      }), 'commit')
      const id = ids[0]!
      setNodeSelection('relay:' + id)
      setRelayEditor({ id, session: planSession })
      setHopSelection(null)
      setPlot('positions')
      finishPlacement()
    }
    const periodDuration = (seconds: number) => {
      const day = catalog.calendar === 'kerbin' ? KERBIN_DAY_SECONDS : EARTH_DAY_SECONDS
      const days = Math.floor(seconds / day)
      const hours = Math.floor((seconds % day) / 3600)
      const minutes = Math.floor((seconds % 3600) / 60)
      return [days > 0 && `${days.toLocaleString('en-US')}d`, hours > 0 && `${hours}h`,
        days === 0 && minutes > 0 && `${minutes}m`].filter(Boolean).join(' ') || `${Math.round(seconds)}s`
    }
    // Blank-space placement cannot opt a player into a different date, mode
    // or frame. Keep the candidate entirely outside the planning store.
    const propose = actions && scene && region && !('error' in region) && regionOrigin &&
      canPickRelay(region, scene.positions, {
        actual: geometry === 'actual' && !scene.circular,
        dated: datedWorkspace && !!utToGameDate(selectedUT, calendar),
        playing, blocked: !active || !!pending || !!creationProblem || !!customEdit || editingArray !== null,
      }) ? (point: { x: number; y: number }): RelayProposal => {
        const draft = placementAtPoint(placementDraft(), point, regionOrigin)
        const result = previewRelayConstellation(region, pack.id, draft.radiusM, draft.angleRad, selectedUT, 1, scene.positions)
        const orbit = result.relays?.[0]
        const date = calendarFields(selectedUT, calendar)
        return {
          parent: region.parent.name ?? region.parent.id, origin: regionOrigin,
          date: `Y${date.year} D${date.day} ${date.time}`,
          radius: distance(draft.radiusM), angle: draft.angle + '°',
          result: orbit ? {
            point: orbit.point, radiusM: draft.radiusM, period: periodDuration(orbit.periodS),
            edit: () => setPlacement({ ...draft, proposal: {
              epochS: selectedUT, session: planSession, signals, radio: configuration.draft,
            } }),
          } : { error: result.error ?? 'Cannot verify this orbit.' },
        }
      } : undefined
    const placementProps = {
      propose,
      compactActionsBelow: !!editingPlacement || !!editingSpacing,
      controls: <Stack direction="row" sx={{ gap: .5, flexWrap: 'wrap', '& button': { minHeight: { xs: 44, sm: 34 } } }}>
        {editingSpacing ? <>
          <Button variant="contained" size="small" sx={signalAction} disabled={!changes} onClick={confirmSpacing}>Confirm spacing</Button>
          <Button size="small" sx={signalAction} onClick={closeSpacing}>Cancel</Button>
        </> : editingPlacement ? <>
          <Button variant="contained" size="small" sx={signalAction} disabled={!canConfirm} onClick={confirmPlacement}>
            {editingPlacement.id !== undefined ? 'Apply changes' : editingPlacement.count === 1 ? 'Confirm relay' : `Confirm ${editingPlacement.count} relays`}
          </Button>
          <Button size="small" sx={signalAction} onClick={finishPlacement}>Cancel</Button>
        </> : <>
        {focusedRelay && <Button ref={editOrbitButton} size="small" sx={signalAction} onClick={() => beginPlacement(focusedRelay.id)}>Edit selected orbit</Button>}
        <Tooltip title={creationProblem ?? (playing ? 'Pause playback to preview a relay with right-click.' : '')}>
          <span><Button ref={placementButton} size="small" sx={signalAction} onClick={() => editingPlacement || orbitTransition ? finishPlacement() : beginPlacement()}
            disabled={!!creationProblem} aria-expanded={orbitTransition}>Place orbital relay</Button></span>
        </Tooltip>
        {referenceId !== undefined && spacingGroup.length >= 2 && scene && !placementProblem && <Button
          ref={spacingButton} size="small" sx={signalAction} onClick={() => setSpacingDraft({ session: placementSession, referenceId })}>Evenly space relays</Button>}
        </>}
      </Stack>,
      sharedTrackIds: spacingGroup.length >= 2 ? spacingGroup.map(row => orbitalRelayId(row.id)) : [],
      spacingPoints: changes?.map(change => ({ id: change.id, point: change.point })),
      form: editingSpacing ? <Stack sx={{ px: 1.25, pb: 1, gap: .25 }}>
        <Typography role="status" sx={signalType.body}>
          {spacing?.error ?? `Relay ${relays.findIndex(row => row.id === referenceId) + 1} stays fixed · ${360 / spacingGroup.length}° spacing`}
        </Typography>
        {changes && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Results show the current plan until you confirm.</Typography>}
      </Stack> : orbitTransition && !editingPlacement ? <Stack spacing={.5} sx={{ px: 1.25, pb: 1 }}>
        <Typography sx={signalType.body}>Orbital relays use Actual orbits at an in-game date.</Typography>
        <Stack direction="row" sx={{ gap: .5, flexWrap: 'wrap' }}>
          <Button sx={signalAction} onClick={() => {
            updateSignals(previous => selectPositionMode({ ...previous, geometry: 'actual' }, 'date'))
            setOrbitTransition(false)
          }}>Use actual orbits and in-game date</Button>
          <Button sx={signalAction} onClick={finishPlacement}>Cancel</Button>
        </Stack>
      </Stack> : editingPlacement ? <OrbitalRelayPlacement draft={editingPlacement} change={setPlacement}
        parent={region && !('error' in region) ? region.parent.name : undefined}
        status={staleProposal ? 'Plan or date changed. Cancel and choose a fresh point.'
          : editingBlocked ? 'Review the working plan before confirming.'
          : preview?.[0] ? `Period ${periodDuration(preview[0].periodS)}${preview.length > 1 ? ` · ${360 / preview.length}° spacing` : ''}`
          : !editingPlacement.radius && !editingPlacement.angle ? 'Choose a map point or enter orbital coordinates.'
            : draftResult?.error ?? placementProblem}
        valid={canConfirm} slots={slots} antennas={placementAntennas} confirm={confirmPlacement} radii={relays.flatMap((row, index) =>
          row.kind === 'orbit' && row.id !== editingPlacement.id && row.orbit.parentId === (region && !('error' in region) ? region.parent.id : undefined)
            ? [{ id: row.id, label: `Relay ${index + 1} · ${distance(row.orbit.radiusM)}`, radiusM: row.orbit.radiusM }] : [])} /> : placementProblem
        ? <Typography sx={{ ...signalType.caption, color: 'text.secondary', px: 1.25, pb: 1 }}>Placement unavailable · {placementProblem}</Typography>
        : playing && !creationProblem ? <Typography sx={{ ...signalType.caption, px: 1.25, pb: 1 }}>
          Pause playback to preview a relay with right-click.
        </Typography> : undefined,
      preview: preview?.[0] && regionOrigin
        ? { points: preview.map(item => item.point), origin: regionOrigin, radiusM: preview[0].orbit.radiusM } : undefined,
      onPoint: editingPlacement && !editingBlocked && regionOrigin ? (point: { x: number; y: number }) =>
        setPlacement(placementAtPoint(editingPlacement, point, regionOrigin)) : undefined,
      onDrag: !editingSpacing && !editingPlacement && regionOrigin && hasPlacedRelays ? (node: string, point: { x: number; y: number }) =>
        beginPlacement(Number(node.slice('relay:'.length)), point, regionOrigin) : undefined,
      onDragStart: () => setManualInspection(previous => previous + 1),
    }
    const unavailable = manualLink && !hasRelays ? 'Manual link distance provides a separation only. Orbital positions and local visibility are unknown.'
      : (hasRelays ? pathError ?? (pathInspection?.status === 'invalid' ? pathInspection.message : undefined) : undefined)
        ?? (result?.status === 'invalid' ? result.errors[0] : undefined)
        ?? 'Orbital positions are unavailable for this configuration.'
    const movingId = input.sweepBodyId ?? input.bodyBId
    const phaseMotion = !hasRelays && effectivePositionMode === 'phase' && sweep ? {
      bodyId: movingId, inspect: seekPosition, samples: sweep.samples.flatMap(sample => {
        const point = sample.bodyPositions[movingId] ?? (movingId === input.bodyBId ? sample.pointB : undefined)
        return point ? [{ point, value: sample.parameter }] : []
      }),
    } : undefined
    const envelopeReady = hasRelays ? pathEnvelope?.status === 'success' : envelope?.status === 'success' && maximumRangeM !== null &&
      !firstMissing && !receiverNeedsRelay && !planningError
    const compactSummary = path ? !datedWorkspace ? `Hypothetical · ${path.statusText}`
      : path.choice === 'none' ? path.unresolved ? 'Network visibility unknown' : 'No usable network connection'
        : `${strength(path.performance.signal)} signal · ${path.choice === 'relay' ? 'Relay' : 'Direct'} connection${path.selectedUnknown ? ' · Visibility unknown' : ''}`
      : direct ? manualLink ? `Distance estimate · ${status}` : !datedWorkspace ? `Hypothetical · ${status}`
        : direct.occluded ? `0% signal · ${status}` : direct.linkStatus === 'out-of-range' ? status
          : `${strength(direct.signalStrength)} signal · ${direct.localVisibilityUnknown ? 'Visibility unknown' : direct.linkStatus === 'marginal' ? 'At range boundary' : 'Direct connection'}`
        : hasRelays ? 'Relay path unavailable' : manualLink ? 'Enter a valid link distance' : 'Link unavailable'
    const inspectedParameter = datedWorkspace ? selectedUT : selectedPhase
    const previousBlockage = sampledBlockages.findLast(event => event.end < inspectedParameter)
    const nextBlockage = sampledBlockages.find(event => event.start > inspectedParameter)
    const inspectedEvent = sampledBlockages.find(event => event.start <= inspectedParameter && event.end >= inspectedParameter)
    const activeRoute = path?.network && path.choice === 'relay' ? [
      chain[0]!.label, ...path.activeEdges.map(index => chain[path.network!.edges[index]!.to]!.label),
    ].join(' → ') : routeTitle
    const activeTitle = path?.choice === 'relay' ? `Relay connection · ${activeRoute}`
      : path?.choice === 'direct' ? `Direct connection · ${directTitle}`
        : direct && !manualLink && !direct.occluded && direct.linkStatus !== 'out-of-range' ? `Direct connection · ${directTitle}`
          : manualLink && direct ? `Distance estimate · ${routeTitle}`
            : path || direct ? 'No connection' : 'Connection unavailable'
    const canUseHypothetical = datedWorkspace && !scene && /missing|complete orbital data|orbital period/i.test(unavailable)
    const rangeParent = orbitA?.parentBodyId
    const selectedAlignment = rangeParent && rangeParent === orbitB?.parentBodyId
      ? sampledAlignment(scene?.positions[senderId], scene?.positions[receiverId], scene?.positions[rangeParent])
      : undefined
    const selectedBin = selectedAlignment === undefined ? undefined : Math.floor(selectedAlignment / alignmentBinDegrees)
    const sampledComparison = pathEnvelope?.status === 'success' && pathRadio?.status === 'success'
      ? { envelope: pathEnvelope, alignment, best: bestPathMode, radio: pathRadio } : undefined
    const signalRange = <>
      {(pathComparison || sampledComparison) && <SignalPathComparison current={pathComparison} sampled={sampledComparison} />}
      {!datedDirect && envelopeReady && <SignalSection>Potential signal range</SignalSection>}
      {!datedDirect && <Box ref={setSummaryHost} sx={{ '&:empty': { display: 'none' } }} />}
      {datedWorkspace && (path || direct) && <Box sx={signalResultSurface}>
        <SignalSection>During selected time window</SignalSection>
        {sampledEvaluation.strengths.length > 0 ? <>
          {summaryRow('Signal range', <output aria-label="Observed signal range">{strength(Math.min(...sampledEvaluation.strengths))} – {strength(Math.max(...sampledEvaluation.strengths))}</output>)}
          {!path && sweep && summaryRow('Distance range', <output>{distanceRange(sweep.closest.distanceM, sweep.farthest.distanceM)}</output>)}
        </> : <Typography sx={signalType.caption}>Sampling the selected window…</Typography>}
      </Box>}
      {!datedDirect && !envelopeReady && (!path || !hasPlacedRelays && !automatic) && envelopeContent}
    </>
    return <Box data-testid="interplanetary-planner" data-signal-geometry={geometry} data-signal-position-mode={effectivePositionMode}
      sx={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
      <Layout compact={workspace.compact} view={view} setView={setView} summary={compactSummary}
        setup={<Stack spacing={1.5}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: .75 }}>
            <SignalSection>Signal setup</SignalSection>{workspace.modeControl}
            <AttachmentEntry host="signals" issue={copyIssue} />
          </Stack>
          <Stack spacing={1.5} sx={signalResultSurface}>{setupFields}</Stack>
          {setupNotices}
          {advanced && <Stack spacing={1.25}>{advancedFields}</Stack>}
        </Stack>}
        analysis={<Stack spacing={1} onKeyDown={event => {
          if (event.key === 'Escape' && (editingPlacement || editingSpacing || orbitTransition)) {
            event.stopPropagation()
            if (editingSpacing) closeSpacing(); else finishPlacement()
          }
        }}>
          <OrbitMap actions={actions} scene={scene} unavailable={unavailable} selection={selectedNode} onSelect={selectNode}
            scopeHop={hopScope} directSelected={hopSelection === 'direct'} onHop={selectHop} network={!!network} phaseMotion={phaseMotion} placement={placementProps} />
          {!manualLink && <>
            {interval ? <>
              <SignalInspectionBar key={windowKey} onPlayback={setPlaying} onDateEdit={setEditingDate}
                parameter={selectedUT} interval={sweep?.interval ?? interval} calendar={calendar} calendarDraft={calendarDraft}
                savedUT={ut} saveDate={applyDate} inspect={inspectPosition} formatTime={formatGameTime}
                session={inspectionKey + '/' + manualInspection + '/' + interval.start + '/' + interval.end}
                active={active && !editingPlacement && !editingSpacing && !orbitTransition && (!workspace.compact || view === 'analysis')} ready={!!scene && !editingPlacement && !editingSpacing && !orbitTransition} size={windowSize}
                outerBody={periods?.outerBody}
                changeSize={size => setDateWindow({ key: windowKey, size, anchor: Number.isFinite(selectedUT) ? selectedUT : interval.start })} />
              {canUseHypothetical && !hasPlacedRelays && <Button sx={{ ...signalAction, alignSelf: 'start' }} onClick={() => changeInspectionMode('phase')}>
                Use a hypothetical estimate
              </Button>}
            </> : <Box component="details" data-testid="signal-simulation" sx={{ ...signalDisclosurePanel, maxWidth: 840 }}>
              <Box component="summary">{geometry === 'manual' ? 'Manual orbital alignment' : 'Saved hypothetical alignment'}</Box>
              <Stack spacing={1} sx={signalDisclosureContent}>
                {phaseControl}
                {reference && <Button sx={{ ...signalAction, alignSelf: 'start' }} onClick={() => changeInspectionMode('date')}>Use in-game date</Button>}
              </Stack>
            </Box>}
            <ToggleButtonGroup aria-label="Analysis scope" value={plot} exclusive size="small"
              onChange={(_, value: typeof plot | null) => { if (value) setPlot(value) }}
              sx={{ ...signalToggle, alignSelf: 'start', '& button': { minHeight: 40 } }}>
              <ToggleButton value="positions">{datedWorkspace ? 'Signal over time' : 'Signal by orbital position'}</ToggleButton><ToggleButton value="range">Possible signal range</ToggleButton>
            </ToggleButtonGroup>
            <Stack hidden={plot !== 'positions'} spacing={1} sx={{ minWidth: 0, '&[hidden]': { display: 'none' } }}>
              {datedWorkspace && interval && (path || direct) ? <DatedSignalChart samples={datedPoints} interval={interval}
                comparison={!!path} kerbalism={!!radio.kerbalism} formatTime={formatGameTime} onPosition={seekPosition}
                focusedName={hopScope >= 0 && (!network || hopScope > 0) ? (network?.edges[hopScope]?.hop ?? path?.radio.hops[hopScope])?.name : undefined}
                limited={path?.samplingUnresolved ?? sweep?.samplingUnresolved}
                visibilityLimited={path?.selectedUnknown || direct?.localVisibilityUnknown || path?.chart.some(({ result }) => result?.unknown)}
                exact={{ ut: selectedUT, ...(path ? inspectedPathMetrics(path, hopScope) : {
                  signal: direct?.signalStrength ?? null, efficiency: direct?.dampedStrength ?? null, direct: null,
                }) }} />
                : path ? <SignalPathChart workspace inspection={path} calendar={catalog.calendar} formatTime={formatGameTime}
                onPosition={seekPosition} scope={hopScope} directSelected={hopSelection === 'direct'} sweepBodyId={input.sweepBodyId} />
                : direct ? directPlot : <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Position samples unavailable.</Typography>}
              {(direct || path) && sampledBlockages.length > 0 && <Stack direction="row" role="group" aria-label="Sampled blockage navigation"
                sx={{ flexWrap: 'wrap', gap: .5, alignItems: 'center' }}>
                <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{inspectedEvent?.type ?? (path ? 'Sampled interruptions' : 'Sampled blockage')}</Typography>
                <Button size="small" sx={signalAction} aria-label="Previous sampled blockage" disabled={!previousBlockage} aria-description={previousBlockage?.type}
                  onClick={() => previousBlockage && seekPosition(previousBlockage.start)}>Previous</Button>
                <Button size="small" sx={signalAction} aria-label="Next sampled blockage" disabled={!nextBlockage} aria-description={nextBlockage?.type}
                  onClick={() => nextBlockage && seekPosition(nextBlockage.start)}>Next</Button>
              </Stack>}
            </Stack>
            <Box hidden={plot !== 'range'} sx={{ minWidth: 0 }}>
              {networkBins.length > 0 ? <SampledSignalRange bins={networkBins} selected={selectedBin} inspect={seekPosition} />
                : envelopeReady || datedDirect ? envelopeContent
                  : <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>{hasPlacedRelays || automatic
                    ? 'A sampled alignment range needs verified link samples and a top-down alignment around a shared orbital parent.'
                    : 'Alignment plot unavailable. See Signal results for model limits and available estimates.'}</Typography>}
              {datedDirect && separationDetails && <Box component="details" sx={{ ...signalDisclosurePanel, mt: 1 }}>
                <summary>Closest and farthest sampled positions</summary><Box sx={signalDisclosureContent}>{separationDetails}</Box>
              </Box>}

            </Box>
          </>}
        </Stack>}
        results={<Stack spacing={1.25} sx={{ '& [data-testid="signal-distance"]': {
          fontSize: { xs: 17, lg: 18 }, overflowWrap: 'anywhere',
        } }}>
          <SignalSection>Current connection</SignalSection>
          <Typography data-testid="signal-direction" sx={{ ...signalType.body, fontWeight: 700, overflowWrap: 'anywhere' }}>{activeTitle}</Typography>
          {hasRelays && pathMode === 'forced' && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Saved route preference · Via relays only</Typography>}
          {path && <SignalPathCurrent inspection={path} scope={hopScope} onHop={selectHop} relatedHops={relatedHops}
            formatDistance={distance} afterCurrent={signalRange} configuredRelays={relays.length} />}
          {!hasRelays && !firstMissing && !receiverNeedsRelay &&
            <Stack spacing={.75}>{specificPerformance}
              {manualLink && <Typography sx={{ ...signalType.caption, color: 'text.secondary' }}>Body blocking and orbital positions are unknown.</Typography>}
            </Stack>}
          {hasRelays && !path && !pathError && <Typography sx={{ ...signalType.body, color: 'warning.light' }}>{unavailable}</Typography>}
          {!path && signalRange}
          {hopRanges}
          {hasRelays && radio.kerbalism && fullRate?.status === 'success' &&
            <Box component="details" sx={signalDisclosurePanel}><summary>Radio details</summary>
              <Box sx={signalDisclosureContent}>{summaryRow('Full-strength sender rate', formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond))}</Box>
            </Box>}
          {!hasRelays && maximumRangeM !== null && (!showDirectBounds || showFullRate) &&
            <Box component="details" sx={signalDisclosurePanel}><summary>Radio details</summary>
              <Stack spacing={.5} sx={signalDisclosureContent}>
                {!showDirectBounds && summaryRow('Maximum antenna range', <output data-testid="signal-range">{distance(maximumRangeM)}</output>)}
                {showFullRate && summaryRow('Full-strength sender rate', <output data-testid="signal-full-strength-rate">{fullRate?.status === 'success' ? formatScienceRateBitsPerSecond(fullRate.fullStrengthBitsPerSecond) : ratePlaceholder}</output>)}
              </Stack>
            </Box>}
          {assumptions}
        </Stack>} />
      {dialogs}
    </Box>
  }

  return <Box data-testid="interplanetary-planner" data-signal-geometry={geometry} data-signal-position-mode={effectivePositionMode} sx={{ minWidth: 0 }}>
    <Box sx={{ display: 'grid', gap: signalGap.lg, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)', '@media (min-width: 850px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.8fr)' } }}>
      <Stack spacing={1.5} sx={{ minWidth: 0 }}>
        <Stack spacing={1.5} sx={signalResultSurface}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: signalGap.xs }}>
            <SignalSection>Link setup</SignalSection>
            <Button size="small" onClick={() => {
              signalResults.current?.focus({ preventScroll: true })
              signalResults.current?.scrollIntoView({ block: 'start' })
            }} sx={{ ...signalAction, display: 'inline-flex', '@media (min-width: 850px)': { display: 'none' } }}>View results</Button>
          </Stack>
          {setupFields}
        </Stack>
        {setupNotices}
      </Stack>
      <Stack component="section" ref={signalResults} tabIndex={-1} aria-label="Signal results" spacing={1} sx={{ minWidth: 0, scrollMarginTop: signalGap.sm }}>
        {envelopeContent}
        {!hasRelays && manualLink && maximumRangeM !== null && <SignalSection>Signal strength</SignalSection>}
        {!hasRelays && manualLink && !firstMissing && !receiverNeedsRelay && <>{specificPerformance}
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Body blocking and orbital positions are unknown.</Typography>
        </>}
      </Stack>
    </Box>
    {advanced && <Stack sx={{ mt: signalGap.lg, gap: signalGap.md }}>
      <SignalSection>Advanced setup and simulation</SignalSection>
      <Box sx={{ display: 'grid', alignItems: 'start', gap: signalGap.md, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.1fr)' } }}>
        <Stack sx={{ minWidth: 0, gap: signalGap.md }}>
          {advancedFields}
        </Stack>
        {!manualLink && <Box component="details" data-testid="signal-simulation" open={simulate} onToggle={event => setSimulate(event.currentTarget.open)} sx={signalDisclosurePanel}>
          <Box component="summary">Simulate specific orbital positions</Box>
          {active && hasRelays && simulate && reference && <Stack spacing={1} sx={signalDisclosureContent}>
            {phaseControl}
            {pathInspection?.status === 'success'
              ? <SignalPathSimulation inspection={pathInspection} calendar={catalog.calendar} formatTime={formatGameTime} sweepBodyId={input.sweepBodyId}
                  onPosition={value => { if (effectivePositionMode === 'date') navigateTime(String(value)); else choosePhase(value) }} />
              : <Typography sx={{ fontSize: 12, color: 'warning.light' }}>{pathInspection?.message ?? pathError ?? calendarErrors[0] ?? 'Check the path configuration.'}</Typography>}
          </Stack>}
          {showSimulation && <Stack spacing={1} sx={signalDisclosureContent}>
            {!firstMissing && !receiverNeedsRelay && specificPerformance}
            {phaseControl}
            {directPlot}
          </Stack>}
        </Box>}
      </Box>
    </Stack>}

    {assumptions}
    {dialogs}
  </Box>
}
