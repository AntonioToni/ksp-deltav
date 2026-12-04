import { getBasePackId } from './planetPacks'

const portraits = import.meta.glob<string>('./{stock,opm,rss}-portraits/*.png', {
  eager: true,
  import: 'default',
  query: '?no-inline',
})

/** Resolve by built-in pack and body identity, including OPM's reparented Eeloo. */
export function celestialBodyImage(packId: string, bodyId: string): string | undefined {
  const baseId = getBasePackId(packId)
  const [system, body, extra] = bodyId.split(':')
  if (!body || extra !== undefined) return undefined

  const sharedStockBody = baseId === 'opm' && system === 'stock'
  const ownBody = baseId === system && (system === 'stock' || system === 'opm' || system === 'rss')
  if (!sharedStockBody && !ownBody) return undefined
  return portraits[`./${system}-portraits/${body}.png`]
}
