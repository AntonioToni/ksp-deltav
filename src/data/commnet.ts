import type { DataSource } from '../types/planner'
import { kcalbelohConfigSource } from './kcalbelohReference'
import { kcalbelohGravitySource, kcalbelohSoiSource } from './kcalbelohPhysics'
import { rssPhysicsSource } from './rssPhysics'
import { stockPhysicsSource } from './stockPhysics'
import { opmConfigSource } from './opmReference'

export interface CommNetPowerPreset {
  id: string
  name: string
  /** Effective CommNet power in meters. */
  power: number
}

export interface CommNetAntenna extends CommNetPowerPreset {
  combinable: boolean
  combinabilityExponent: number
  relay: boolean
}

export const commNetSources: readonly DataSource[] = [
  { id: 'commnet-stock-bodies', title: 'KSP Trajectory Optimization Tool stock body constants · pinned revision', url: stockPhysicsSource.url },
  { id: 'commnet-opm-bodies', title: 'Official OPM body constants · pinned revision', url: opmConfigSource.url },
  { id: 'commnet-rss-bodies', title: 'Official RSS body constants and equatorial-radius patches · pinned revision', url: rssPhysicsSource.url },
  { id: 'commnet-kcalbeloh-bodies', title: 'Official Kcalbeloh 1.1.8 body constants · default 1× configuration', url: kcalbelohConfigSource.url },
  kcalbelohGravitySource,
  kcalbelohSoiSource,
  { id: 'commnet-stock-antennas', title: 'Stock CommNet antenna and DSN powers · pinned community catalog', url: 'https://github.com/IgaguriMK/ksp-commnet-calculator-core/blob/2ee8d9af84f2c0bb9d4287b9d80123dfba2efd80/resources/antennas.yaml' },
  { id: 'commnet-normal-settings', title: 'Stock Normal CommNet settings · LunaMultiplayer reference', url: 'https://github.com/LunaMultiplayer/LunaMultiplayer/blob/b3b9efce0cb6d18d5ae3723eb3aeb0b3f90eccbc/Server/Settings/Definition/GameplaySettingsDefinition.cs' },
  { id: 'commnet-antenna-combination', title: 'Stock CommNet antenna combination semantics · Kerbalism adapter', url: 'https://github.com/Kerbalism/Kerbalism4/blob/bc3d7ccbbe5f4b20455b3de7d25b6e9812f8672f/src/Kerbalism/Comms/CommHandlerEditorCommNet.cs' },
]

/*! Stock antenna catalog attribution: Copyright 2019 Igaguri.
 * Licensed under the MIT License; see docs/RELAYS.md for the retained notice.
 * Numerical antenna/DSN facts are reorganized here without source implementation.
 */
export const relayAntennas: readonly CommNetAntenna[] = [
  { id: 'hg-5', name: 'HG-5', power: 5_000_000, combinable: true, combinabilityExponent: .75, relay: true },
  { id: 'ra-2', name: 'RA-2', power: 2_000_000_000, combinable: true, combinabilityExponent: .75, relay: true },
  { id: 'ra-15', name: 'RA-15', power: 15_000_000_000, combinable: true, combinabilityExponent: .75, relay: true },
  { id: 'ra-100', name: 'RA-100', power: 100_000_000_000, combinable: true, combinabilityExponent: .75, relay: true },
]

export const clientAntennas: readonly CommNetAntenna[] = [
  { id: 'internal', name: 'Internal antenna', power: 5_000, combinable: false, combinabilityExponent: 0, relay: false },
  { id: 'communotron-16', name: 'Communotron 16', power: 500_000, combinable: true, combinabilityExponent: 1, relay: false },
  { id: 'communotron-16-s', name: 'Communotron 16-S', power: 500_000, combinable: false, combinabilityExponent: 0, relay: false },
  { id: 'dts-m1', name: 'Communotron DTS-M1', power: 2_000_000_000, combinable: true, combinabilityExponent: .75, relay: false },
  { id: 'hg-55', name: 'Communotron HG-55', power: 15_000_000_000, combinable: true, combinabilityExponent: .75, relay: false },
  { id: 'communotron-88-88', name: 'Communotron 88-88', power: 100_000_000_000, combinable: true, combinabilityExponent: .75, relay: false },
]

/** A receiving vessel may use either direct or relay-capable antennas. */
export const vesselAntennas: readonly CommNetAntenna[] = [...clientAntennas, ...relayAntennas]

export const dsnLevels: readonly CommNetPowerPreset[] = [
  { id: 'dsn1', name: 'DSN level 1', power: 2_000_000_000 },
  { id: 'dsn2', name: 'DSN level 2', power: 50_000_000_000 },
  { id: 'dsn3', name: 'DSN level 3', power: 250_000_000_000 },
]
