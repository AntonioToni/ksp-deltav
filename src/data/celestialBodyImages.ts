import { getBasePackId } from './planetPacks'

const thumbnails = import.meta.glob<string>('./{stock,opm,rss}-portraits/*.png', {
  eager: true,
  import: 'default',
  query: '?no-inline',
})

const portraits = import.meta.glob<string>('./body-portraits/*/*-portrait.webp', {
  eager: true,
  import: 'default',
  query: '?no-inline',
})

function artworkIdentity(packId: string, bodyId: string) {
  const baseId = getBasePackId(packId)
  const [system, body, extra] = bodyId.split(':')
  if (!body || extra !== undefined) return undefined

  const sharedStockBody = baseId === 'opm' && system === 'stock'
  const ownBody = baseId === system && (system === 'stock' || system === 'opm' || system === 'rss')
  return sharedStockBody || ownBody ? { system, body } : undefined
}

/** Resolve by built-in pack and body identity, including OPM's reparented Eeloo. */
export function celestialBodyImage(packId: string, bodyId: string): string | undefined {
  const identity = artworkIdentity(packId, bodyId)
  return identity && thumbnails[`./${identity.system}-portraits/${identity.body}.png`]
}

/** Asset URLs are registered eagerly, but only the selected portrait is rendered. */
export function celestialBodyPortrait(packId: string, bodyId: string): string | undefined {
  const identity = artworkIdentity(packId, bodyId)
  return identity && portraits[`./body-portraits/${identity.system}/${identity.body}-portrait.webp`]
}
