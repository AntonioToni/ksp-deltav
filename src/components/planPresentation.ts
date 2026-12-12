import { builtInConfigurations } from '../data/planetPacks'
import type { PlanetPack } from '../types/planner'
import type { SignalPlanning } from '../planning/state'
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

export function signalChain({ aId, bId, receivingEndpoint, relays }: SignalPlanning) {
  return [receivingEndpoint === 'a' ? bId : aId, ...relays.map(row => row.bodyId), receivingEndpoint === 'a' ? aId : bId]
}
