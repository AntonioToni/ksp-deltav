import type { MetadataIssue } from '../../../src/telemetry/krpc/provider'
import type { ConnectionLoss } from '../../../src/telemetry/provider'
import {
  compatibilityFields, profileFor, profileLabel, type CompatibilityIssue,
} from '../../../src/telemetry/krpc/profiles.ts'

// The page does not load the reference ephemerides. A string is printable
// only if it is in this closed public vocabulary, even in a malformed reply.
const reviewed = new Set(['root', ...Object.entries({
  stock: 'kerbol moho eve gilly kerbin mun minmus duna ike dres jool laythe vall tylo bop pol eeloo',
  opm: 'sarnus hale ovok slate tekto urlum polta priax wal tal neidon thatmo nissee plock karen',
  kcalbeloh: 'kcalbeloh onrefni rouqea iomena uleg maelg mehtna meiuqer sunorc sedah suluco tot sera dipuc noi '
    + 'simesystem simetra simeht noira norihc noyreg aralca aralcb anneheg arorua ahtpan anehta efil elad eulb enots wh3141a wh3141b',
}).flatMap(([base, names]) => names.split(' ').map(n => base + ':' + n))])

const stages = {
  identities: 'Body identities', graph: 'Parent graph', physics: 'Body properties',
  orbit: 'Orbital reference', calendar: 'Kerbin calendar', profile: 'Expected configuration',
}
const id = (v?: string) => v && reviewed.has(v) ? v : 'unrecognized'
const count = (n?: number) => Number.isInteger(n) && n! >= 0 && n! <= 256 ? String(n) : 'unknown'
const numeric = (v?: number) => Number.isFinite(v) ? String(Number(v!.toPrecision(11))) : 'unavailable'

function action(field: CompatibilityIssue['field']) {
  switch (field) {
    case 'wormholes': return 'Check Wormholes and both public IDs locally. A reviewed system has both WH3141A and WH3141B or neither.'
    case 'system': return 'Disconnect and compare the expected system with the effective profile. No automatic switch.'
    case 'epochS': return 'Compare the effective Orbit epoch and Kopernicus global Epoch locally. Do not infer a missing epoch.'
    case 'meanAnomalyAtEpochRad': return 'Compare the meanAnomalyAtEpoch and meanAnomalyAtEpochD keys and their units locally.'
    case 'longitudeAscendingNodeDeg': case 'argumentOfPeriapsisDeg':
    case 'velocity': case 'position': case 'inclinationDeg':
      return 'Compare signed inclination, node, periapsis and anomaly in the effective Orbit locally.'
    case 'periodS': return 'Compare the effective period override, parent GM and semimajor axis locally.'
    case 'semiMajorAxisM': return 'Compare the effective semimajor axis, DistanceFactor and Rescale locally.'
    case 'radiusM': case 'gravitationalParameter':
      return 'Compare radius, mass or geeASL, Rescale and RealisticStarSize locally.'
    case 'rotation': return 'Compare the home body and sidereal rotation period locally.'
    default: return 'Compare the public body IDs, referenceBody, HomeSwitch and wormhole presence locally.'
  }
}

function failure(reason: ConnectionLoss) {
  switch (reason) {
    case 'metadata': return 'Malformed service metadata · Share this report for schema review.'
    case 'metadata-limit': return 'Service metadata limit exceeded · Share the bounded counts for review.'
    case 'signature': return 'Required service signature mismatch · Check the selected kRPC release and service definitions.'
    case 'protocol': return 'Protocol incompatibility · Match the installed server release and protocol explicitly.'
    case 'refused': return 'Approval or policy refusal · Check the allowed origin and one-time approval.'
    case 'session-changed': return 'Flight changed · Return to a stable flight scene before reconnecting.'
    case 'frame': return 'Reference frame mismatch · Check the root and reference-plane configuration locally.'
    case 'inventory': return 'Invalid or oversized inventory · Check for duplicate identities and supported limits.'
    case 'incompatible': return 'Unavailable reference · Compare the public body graph and orbital fields locally.'
    case 'timeout': return 'Connection timed out · Check the listener and one-time approval.'
    case 'lost': return 'Transport failure · Check the local WebSocket listener and allowed origin.'
    default: return 'Discovery interrupted · Check the installed server version and local listener.'
  }
}

export function compatibilityReport(fixture: boolean, protocol: 2 | 3, reason: ConnectionLoss,
  issue?: CompatibilityIssue, metadata?: MetadataIssue) {
  const lines = [(fixture ? 'Synthetic fixture' : 'Disposable game') + ' · ' + (protocol === 3 ? '0.9.0 / P3' : '0.8.0 / P2')]
  if (reason === 'metadata' || reason === 'metadata-limit' || reason === 'signature') {
    lines.push(failure(reason))
    if (metadata) {
      const stage = metadata.stage === 'envelope' ? 'Discovery envelope'
        : metadata.stage === 'declarations' ? 'Reviewed declarations' : 'Service catalog'
      lines.push('Stage · ' + stage)
      const counts: string[] = []
      const add = (label: string, value: number | undefined, max: number) => {
        if (value !== undefined && Number.isSafeInteger(value) && value >= 0 && value <= max) {
          counts.push(label + ' ' + value)
        }
      }
      add('Bytes', metadata.bytes, 8388608)
      add('Services seen', metadata.services, 65)
      add('Members seen', metadata.methods, 8193)
      add('Field cost', metadata.fields, 262145)
      if (counts.length) lines.push(counts.join(' · '))
    }
    return lines.join('\n')
  }
  if (reason !== 'incompatible' || !issue || !Object.hasOwn(stages, issue.stage)
    || !Object.hasOwn(compatibilityFields, issue.field)) return [...lines, failure(reason)].join('\n')

  const p = issue.candidate && profileFor(issue.candidate)
  const [field, unit] = compatibilityFields[issue.field]
  lines.push((issue.kind === 'mismatch' ? 'Measured mismatch' : 'Unavailable reference') + ' · ' + stages[issue.stage])
  const expectedProfile = issue.field === 'system' && issue.expectedProfile ? profileFor(issue.expectedProfile) : undefined
  const partialPair = issue.field === 'wormholes' && p?.wormholes
  if (p) lines.push('Candidate · ' + (partialPair
    ? (p.base === 'opm' ? 'OPM' : 'Stock') + ' + Kcalbeloh · incomplete wormhole pair'
    : profileLabel(p, issue.distanceKnown === true)))
  const expectedCount = partialPair && p ? count(p.count - 2) + ' or ' + count(p.count)
    : count(issue.field === 'system' ? expectedProfile?.count : p?.count)
  lines.push('Bodies · expected ' + expectedCount + ' · observed ' + count(issue.count))
  if (issue.ordinal) lines.push('Unrecognized or duplicate object #' + count(issue.ordinal))
  if (issue.body) lines.push((issue.ordinal || partialPair ? 'Missing ID · ' : 'Reviewed ID · ') + id(issue.body))
  lines.push('Field · ' + field + (unit ? ' (' + unit + ')' : ''))
  if (issue.field === 'system') {
    lines.push('Expected · ' + (expectedProfile ? profileLabel(expectedProfile) : 'unreviewed configuration'))
  } else if (issue.field === 'parent') {
    lines.push('Expected ' + id(issue.expectedParent) + ' · observed ' + id(issue.observedParent))
  } else if (!['identity', 'wormholes', 'count'].includes(issue.field)) {
    const { expected, observed } = issue
    const limit = issue.field === 'position' || issue.field === 'velocity'
    const both = issue.field === 'semiMajorAxisM' && issue.body === 'kcalbeloh:kcalbeloh' && !issue.distanceKnown
    // No sampled clocks, absolute observed epochs, vectors, arbitrary
    // labels, handles, vessel counts, error text or serialized messages.
    const delta = Number.isFinite(expected) && Number.isFinite(observed) ? numeric(observed! - expected!) : 'unavailable'
    lines.push((limit ? 'Limit ' : 'Expected ') + (both ? '2.718e13 or 2.718e14' : numeric(expected))
      + (issue.field === 'epochS' ? '' : ' · observed ' + numeric(observed)) + (both ? '' : ' · difference ' + delta))
  }
  lines.push(action(issue.field))
  return lines.join('\n')
}
