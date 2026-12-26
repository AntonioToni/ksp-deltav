import { getEffectiveDsnLevels, getRadioProfile, supportsOpmDsnExtension } from '../data/radioProfiles'
import { builtInConfigurations, getBasePackId } from '../data/planetPacks'
import type { PlanetPack } from '../types/planner'
import type { RadioPlanning, SignalPlanning } from '../planning/state'
import { phoneSheetQuery } from '../responsive'
import { surfaces } from '../theme'

export const paper = { '& .MuiDialog-paper': { m: 1, width: 'calc(100% - 16px)', maxHeight: 'calc(100dvh - 16px)', overflowWrap: 'anywhere' } }
export const heading = { fontSize: 16, fontWeight: 500 }
export const detail = { fontSize: 13, lineHeight: 1.4, color: 'text.secondary' }
export const panel = { borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: surfaces.inset }
export const touchActions = `@media ${phoneSheetQuery}, (pointer: coarse)`
export const actionSize = { minHeight: 36, [touchActions]: { minHeight: 44 } } as const
export const planAction = {
  ...actionSize, px: 1.5, fontSize: 14,
  '& .MuiButton-startIcon': { ml: 0, mr: .75, '& > svg': { fontSize: '18px !important' } },
} as const
export const footer = { px: 2, py: 1, gap: .75, flexWrap: 'wrap', borderTop: '1px solid', borderColor: 'divider' }
export const sectionLabels = { mission: 'Delta-V mission', relay: 'Network & Deployment', signals: 'Signals' }
export const missionModes = { 'one-way': 'One way', 'round-trip': 'Round trip', 'return-only': 'Return only' }

export function systemLabel(pack: PlanetPack) {
  const config = builtInConfigurations.find(config => config.pack === pack)
  return config ? `${config.basePackId === 'stock' ? 'Stock' : 'OPM'} + Kcalbeloh · Wormholes ${config.settings?.wormholes ? 'on' : 'off'}`
    : pack.name
}

const displayNumber = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 15 })

export function quantity(value: string | undefined, unit: string) {
  if (!value?.trim()) return 'Unset'
  return Number.isFinite(Number(value)) ? `${displayNumber.format(Number(value))} ${unit}` : value
}

export function signalSummary(signals: SignalPlanning, pack: PlanetPack) {
  const { aId, bId, receivingEndpoint, relays, geometry, manual, manualDistance } = signals
  const planetary = geometry === 'actual' || geometry === 'reference'
  const body = (id: string) => ({ id, name: pack.bodies.find(body => body.id === id)?.name ?? 'Unset' })
  const a = planetary ? body(aId) : { id: undefined, name: 'Endpoint A' }
  const b = planetary ? body(bId) : { id: undefined, name: 'Endpoint B' }
  const [sender, receiver] = receivingEndpoint === 'a' ? [b, a] as const : [a, b] as const
  // Manual modes specify a single pair. Retained relay choices cannot
  // describe a calculated route until a planetary geometry is selected.
  const chain = planetary ? [sender, ...relays.map((row, index) => row.kind === 'orbit' ? { id: undefined, name: 'Orbital relay ' + (index + 1) } : body(row.bodyId)), receiver] : [sender, receiver]
  const description = geometry === 'manual-distance' ? `Distance · ${quantity(manualDistance, 'Gm')}`
    : geometry === 'manual' ? `Orbits A ${quantity(manual.a, 'Gm')} · B ${quantity(manual.b, 'Gm')} · Center ${quantity(manual.center, 'km')}`
      : undefined
  return { chain, description, sender, receiver }
}

export function signalRadio(signals: SignalPlanning, radio: RadioPlanning, pack: PlanetPack) {
  const profile = getRadioProfile(radio.radioId)
  const count = signals.relays.length
  const retained = count > 0 && (signals.geometry === 'manual' || signals.geometry === 'manual-distance')
  const parts = [profile.name, `${count} ${retained ? 'retained ' : ''}${count === 1 ? 'relay' : 'relays'}`]
  const dsn = [signals.savedADraft, signals.savedBDraft].find(draft => draft.selection.startsWith('dsn:'))?.selection.slice(4)
  if (dsn) {
    const extended = supportsOpmDsnExtension(profile) && radio.extendOpmDsn && getBasePackId(pack.id) === 'opm'
    const modifier = extended || profile.pbc ? Number(radio.dsnModifier) : 1
    const level = getEffectiveDsnLevels(profile, modifier, extended).find(item => item.id === (dsn === 'dsn4' && !extended ? 'dsn3' : dsn))
    if (level) parts.push(level.name + (modifier === 1 ? '' : ` ×${modifier}`))
    if (extended) parts.push('OPM extension')
  }
  return parts.join(' · ')
}
