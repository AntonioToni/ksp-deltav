const stockPortraits = import.meta.glob<string>('./stock-portraits/*.png', {
  eager: true,
  import: 'default',
  query: '?no-inline',
})

/** Resolve by built-in pack and body identity, including when a custom pack reuses a name or ID. */
export function celestialBodyImage(packId: string, bodyId: string): string | undefined {
  if (packId !== 'stock' || !bodyId.startsWith('stock:')) return undefined
  return stockPortraits[`./stock-portraits/${bodyId.slice('stock:'.length)}.png`]
}
