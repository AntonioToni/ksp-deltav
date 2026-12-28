import { describe, expect, it } from 'vitest'
import { stockPack } from '../../data/stock'
import { opmPack } from '../../data/opm'
import { getSignalOrbitalCatalog } from '../../data/signalOrbitalCatalog'
import { prepareOrbitalPath } from '../../utils/orbitalSignals'
import { vectorDistance } from '../../utils/orbitalGeometry'
import { getRadioProfile } from '../../data/radioProfiles'
import { defaultSignalLoadout } from '../../planning/state'
import { formatScienceRateBitsPerSecond } from '../../utils/formatScienceRate'
import { orbitalRelayId, relayPlane } from '../../utils/orbitalRelay'
import { prepareNetworkRadio } from '../../utils/signalPath'
import { modelPath } from '../modelPath'
import { createModel } from './model'
import { references, kerbinRotationS } from './reference'

describe('same orbital facts and explicit dates as offline Signals', () => {
  for (const [systemId, pack] of [['stock', stockPack], ['opm', opmPack]] as const) {
    it('agrees in the common frame without changing the saved ' + systemId + ' pack', () => {
      const original = JSON.stringify(pack)
      const bodies = getSignalOrbitalCatalog(pack).bodies
      const facts = references.find(r => r.profile.id === systemId)!
      const model = createModel({
        sessionId: 'temporary', systemId, calendar: 'kerbin', vessels: [],
        bodies: [...facts.bodies.values()].map(b => ({ ...b, referenceId: b.id })),
        configuration: { basis: { direction: [1,0,0], north: [0,1,0] }, revision: 'current', rotationS: kerbinRotationS },
        capabilities: { vesselPosition: true, velocity: true }, coverage: { complete: true, bodyLimit: 256, vesselLimit: 1000 },
      })
      const ids = ['stock:kerbin','stock:duna']
      const geometry = prepareOrbitalPath({ bodies, bodyAId: ids[0]!, bodyBId: ids[1]!, geometry: 'actual',
        positionMode: 'date', phaseDeg: 0, utS: 0, powerA: 1, powerB: 1, rangeMultiplier: 1, occlusionFactor: 1 }, ids)
      if (geometry.status !== 'success' || !geometry.centerId) throw Error('Missing reference')
      for (const t of [0, 1650000, 12345678]) {
        const offline = geometry.positionsAt(t)
        for (const b of model.bodies) {
          expect(vectorDistance(model.at(t).relative(b.id, geometry.centerId).positionM, offline[b.id]!)).toBeLessThan(.001)
        }
      }
      model.revoke()
      expect(JSON.stringify(pack)).toBe(original)
    })
  }
})

it('retains the authored Jool constellation and considers the hidden Sun on every candidate edge', () => {
  const model = createModel({
    sessionId: 'temporary', systemId: 'stock', calendar: 'kerbin', vessels: [],
    bodies: [...references[0]!.bodies.values()].map(b => ({ ...b, referenceId: b.id })),
    configuration: { basis: { direction: [1,0,0], north: [0,1,0] }, revision: 'stock' },
    capabilities: { vesselPosition: true, velocity: true }, coverage: { complete: true, bodyLimit: 256, vesselLimit: 1000 },
  })
  const preset = getRadioProfile('kerbalism')
  const ids = ['stock:jool', ...[1,2,3].map(orbitalRelayId), 'stock:kerbin']
  const radio = prepareNetworkRadio(ids.map(id => ({
    bodyId: id, name: id, loadout: id === 'stock:kerbin' ? { ...defaultSignalLoadout, selection: 'dsn:dsn3' } : defaultSignalLoadout,
  })), [1,2,3], {
    homeId: 'stock:kerbin', rangeMultiplier: 1, antennas: preset.vesselAntennas, dsnLevels: preset.dsnLevels,
    kerbalism: { exponent: 6.00918, speed: 1.5, minimumRate: 1 },
  })
  if (radio.status !== 'success') throw Error('Missing radio setup')
  const relays = ids.slice(1,4).map((id, i) => ({ kind: 'orbit', id, orbit: {
    systemId: 'stock', parentId: model.root, plane: relayPlane, radiusM: 45e9, epochS: 0,
    phaseRad: (i - 1) * 2 * Math.PI / 3,
  } } as const))
  const plan = { ids, radio, relays, start: 0, end: 9e6 }
  const original = JSON.stringify(plan)
  const reading = modelPath(model, plan)?.exact(1650000)
  if (reading?.source !== 'modeled') throw Error('Missing modeled signal')
  expect(reading.result.directBlocked).toBe(true)
  expect(reading.result.activeEdges.map(i => radio.network.edges[i]!.to)).toEqual([2,4])
  expect((reading.result.performance.signal * 100).toFixed(2)).toBe('32.89')
  expect(formatScienceRateBitsPerSecond(reading.result.performance.science!, 2)).toBe('6.06 kB/s')
  expect(JSON.stringify(plan)).toBe(original)
  expect(modelPath(model, { ...plan, relays: relays.map(r => ({ ...r, orbit: { ...r.orbit, systemId: 'opm' } })) })).toBeUndefined()
})
