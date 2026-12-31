import type { PlanSection } from '../planning/snapshots'
import { usesSignalDate, type PlanningState, type RadioPlanning, type RelayPlanning, type SignalPlanning } from '../planning/state'

// Drafts deliberately allow incomplete decimal text. Number("12.") is finite,
// but committing that value while the fractional part is missing is ambiguous.
// Leave the original spelling, units and precision to capturePortablePlan.
function complete(text: string) {
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim()) && Number.isFinite(Number(text))
}

function partial(text: string) {
  return !!text.trim() && !complete(text)
}

function radioIssue(radio: RadioPlanning | undefined) {
  if (!radio || ![radio.rangeMultiplier, radio.dsnModifier, radio.customExponent, radio.antennaSpeed,
    radio.minimumBitsPerSecond].every(complete)) return 'Complete the radio settings in Advanced mode before copying.'
}

export function relayDraftIssue(relay: RelayPlanning, radio: RadioPlanning | undefined) {
  const active = relay.profiles.get(relay.bodyId)
  if (!active || ![active.radius, active.mu, active.atmosphere, active.altitude, relay.safetyMargin].every(complete)) {
    return 'Complete the body data, orbit altitude and clearance before copying.'
  }
  for (const draft of relay.profiles.values()) {
    if ([draft.radius, draft.mu, draft.atmosphere, draft.soi, draft.altitude].some(partial)) {
      return 'Finish the numbers in each edited body profile before copying.'
    }
  }
  if ([relay.relayCustomPower, relay.clientCustomPower, relay.dsnCustomPower,
    relay.relayCustomRate, relay.clientCustomRate].some(partial)) return 'Complete the custom antenna settings before copying.'
  return radioIssue(radio)
}

export function signalDraftIssue(signals: SignalPlanning, radio: RadioPlanning | undefined) {
  const dated = usesSignalDate(signals.geometry, signals.positionMode)
  if (partial(signals.windowUT) || (dated && !complete(signals.windowUT))) {
    return 'In Signals, apply a complete date outside the current time window to reset it, then apply your date.'
  }
  if (signals.calendarDraft || partial(signals.ut) || (dated && !complete(signals.ut))) {
    return 'Finish and apply a valid Signals date before copying.'
  }
  const { manual, manualDistance, geometry, referenceUT, referenceAngle, positionBDraft } = signals
  if (partial(referenceUT) || (!dated && geometry !== 'manual-distance' && !complete(referenceUT))
    || partial(referenceAngle) || (geometry === 'actual' && !dated && !complete(referenceAngle))
    || (positionBDraft !== null && !complete(positionBDraft)) || [...signals.fixedAngles.values()].some(partial)) {
    return 'Complete the reference time and orbital positions in Signals before copying.'
  }
  if ([manual.a, manual.b, manual.center, manualDistance].some(partial)
    || (geometry === 'manual-distance' && !complete(manualDistance))
    || (geometry === 'manual' && ![manual.a, manual.b, manual.center].every(complete))) {
    return 'Complete the manual geometry in Advanced setup before copying.'
  }
  for (const draft of signals.orbitalDrafts.values()) {
    if (!Object.values(draft).every(complete)) return 'Complete or restore the orbital elements before copying.'
  }
  for (const endpoint of [signals.savedADraft, signals.savedBDraft, ...signals.relayLoadouts.values()]) {
    if (partial(endpoint.customRate) || partial(endpoint.customPower) || (endpoint.selection === 'custom' && !complete(endpoint.customPower))) {
      return 'Complete the custom antenna settings before copying.'
    }
  }
  if (!complete(signals.occlusionFactor)) return 'Complete the occlusion factor in Advanced setup before copying.'
  return radioIssue(radio)
}

/** Check only the chosen section of a working or named draft. The portable
 * validator still owns physical ranges, references and pack compatibility. */
export function sectionDraftIssue(state: PlanningState, section: PlanSection): string | undefined {
  switch (section) {
    case 'mission':
      if (!state.mission.startId || !state.mission.endId) return 'Select an origin and destination in Mission before copying.'
      return
    case 'relay':
      return state.relay ? relayDraftIssue(state.relay, state.radio) : 'Open Network & Deployment to set up a constellation first.'
    case 'signals':
      return state.signals ? signalDraftIssue(state.signals, state.radio) : 'Open Signals to set up a link first.'
  }
}
