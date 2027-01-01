import type { LinkStatus } from '../../types/relay'
import type { OrbitalBody, OrbitalSignalSuccess, OrbitalTrack, Vector3 } from '../../types/orbital'
import { addVectors, orbitalPositionAtTrueAnomaly } from '../../utils/orbitalGeometry'

/** Node identity is a chain slot, separate from the body providing its position.
 * Other endpoint sources can resolve positions before reaching this view. */
export interface SignalChainNode {
  id: string
  reference: { kind: 'body'; bodyId: string } | { kind: 'orbital-relay'; orbitId: string } | { kind: 'observed-vessel'; observationId: string }
  role: 'transmitter' | 'relay' | 'receiver'
  label: string
}

export interface SignalMapLink {
  id: string
  from: string
  to: string
  scope: number
  status: LinkStatus | 'unknown'
  strength: number
  science?: number | null
  distanceM: number
  blockers: readonly string[]
  alternative?: boolean
  candidateOnly?: boolean
}

export interface SignalOrbitScene {
  frame: string
  packId: string
  centerId: string | null
  bodies: readonly (OrbitalBody & { color?: string })[]
  chain: readonly SignalChainNode[]
  /** Planetary context and authored endpoint positions share one frame. */
  nodePositions: Readonly<Record<string, Vector3>>
  positions: Readonly<Record<string, Vector3>>
  tracks: readonly OrbitalTrack[]
  links: readonly SignalMapLink[]
  circular: boolean
}

export function bodyNodePositions(chain: readonly SignalChainNode[], positions: Readonly<Record<string, Vector3>>) {
  return Object.fromEntries(chain.flatMap(node => {
    const position = node.reference.kind === 'body' ? positions[node.reference.bodyId] : node.reference.kind === 'orbital-relay' ? positions[node.reference.orbitId] : undefined
    return position ? [[node.id, position]] : []
  }))
}

export function systemTracks(scene: SignalOrbitScene): OrbitalTrack[] {
  if (scene.circular) return []
  const known = new Set(scene.tracks.map(track => track.bodyId))
  const roots = new Set(scene.bodies.filter(body => body.parentBodyId === null).map(body => body.id))
  return scene.bodies.flatMap(body => {
    if (!body.parentBodyId || !roots.has(body.parentBodyId) || known.has(body.id) || !scene.positions[body.id]) return []
    const center = scene.positions[body.parentBodyId]
    const { semiMajorAxisM, eccentricity, inclinationDeg, longitudeAscendingNodeDeg, argumentOfPeriapsisDeg } = body.orbit ?? {}
    if (!center || !semiMajorAxisM || semiMajorAxisM <= 0 || eccentricity === undefined || eccentricity < 0 || eccentricity >= 1 ||
      inclinationDeg === undefined || longitudeAscendingNodeDeg === undefined || argumentOfPeriapsisDeg === undefined ||
      ![semiMajorAxisM, eccentricity, inclinationDeg, longitudeAscendingNodeDeg, argumentOfPeriapsisDeg].every(Number.isFinite)) return []
    const orbit = { semiMajorAxisM, eccentricity, inclinationDeg, longitudeAscendingNodeDeg, argumentOfPeriapsisDeg }
    return [{ bodyId: body.id, parentBodyId: body.parentBodyId, center, points: Array.from({ length: 65 }, (_, step) =>
      addVectors(center, orbitalPositionAtTrueAnomaly(orbit, step * 360 / 64))) }]
  }).slice(0, 24)
}

type PathPoint = Pick<import('./useSignalPathInspection').ValidSignalPathInspection,
  'selected' | 'choice' | 'mode' | 'links' | 'direct' | 'network' | 'activeEdges' | 'radio'>

export function selectedPathLinks(
  chain: readonly SignalChainNode[],
  inspection: PathPoint,
): SignalMapLink[] {
  const { selected, choice, mode, links, direct, network, activeEdges } = inspection
  if (network) return network.edges.map(({ from, to }, index) => {
    const source = chain[from]!
    const target = chain[to]!
    const performance = links[index]!
    const segment = selected.links[index]!
    const active = activeEdges.includes(index)
    return { id: index === 0 ? 'direct' : source.id + '/' + target.id, from: source.id, to: target.id, scope: index === 0 ? -1 : index,
      status: segment.unavailable ? 'unknown' : segment.blockers.length ? 'blocked' : !performance.inRange ? 'out-of-range' : segment.localVisibilityUnknown ? 'unknown' : 'available',
      strength: performance.signal, science: inspection.radio.kerbalism ? performance.science : undefined, distanceM: segment.distanceM, blockers: segment.blockers, alternative: !active, candidateOnly: index !== 0 && !active }
  })
  function link(index: number, comparison: boolean): SignalMapLink {
    const baseline = index < 0
    const from = baseline ? chain[0]! : chain[index]!
    const to = baseline ? chain.at(-1)! : chain[index + 1]!
    const segment = baseline ? selected.direct : selected.links[index]!
    const radio = baseline ? direct : links[index]!
    return { id: baseline ? 'direct' : from.id + '/' + to.id, from: from.id, to: to.id, scope: index,
      status: segment.unavailable ? 'unknown' : segment.blockers.length ? 'blocked' : !radio.inRange ? 'out-of-range' : segment.localVisibilityUnknown ? 'unknown' : 'available',
      strength: radio.signal, distanceM: segment.distanceM, blockers: segment.blockers, alternative: comparison }
  }
  return [...links.map((_, index) => link(index, choice !== 'relay')), link(-1, mode === 'forced' || choice !== 'direct')]
}

/** A chart and sweep are unnecessary when projecting a single evaluated point. */
export function pathScene(packId: string, bodies: SignalOrbitScene['bodies'], chain: readonly SignalChainNode[],
  path: PathPoint & { centerId: string | null; tracks: () => OrbitalTrack[] }, circular: boolean): SignalOrbitScene {
  return {
    frame: JSON.stringify([packId, path.centerId]), packId, centerId: path.centerId, bodies, chain,
    positions: path.selected.positions, nodePositions: bodyNodePositions(chain, path.selected.positions),
    tracks: path.tracks(), links: selectedPathLinks(chain, path), circular,
  }
}

export function directScene(packId: string, bodies: SignalOrbitScene['bodies'], chain: readonly SignalChainNode[],
  direct: OrbitalSignalSuccess, bodyAId: string, bodyBId: string): SignalOrbitScene | undefined {
  if (!direct.pointA || !direct.pointB) return
  const positions = { ...direct.bodyPositions, [bodyAId]: direct.pointA, [bodyBId]: direct.pointB }
  return {
    frame: JSON.stringify([packId, direct.centerId]), packId, centerId: direct.centerId, bodies, chain,
    positions, nodePositions: bodyNodePositions(chain, positions), tracks: direct.orbitPaths, circular: direct.geometryUsed === 'circular',
    links: [{ id: 'direct', from: chain[0]!.id, to: chain[1]!.id, scope: -1,
      status: direct.localVisibilityUnknown && !direct.occluded && direct.linkStatus !== 'out-of-range' ? 'unknown' : direct.linkStatus,
      strength: direct.signalStrength, distanceM: direct.distanceM, blockers: direct.blockingBodyIds }],
  }
}
