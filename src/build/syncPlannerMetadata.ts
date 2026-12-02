import { COMMNET_PAGE_SCHEMA, COMMNET_PAGE_SCHEMA_ID, commnet, home } from './plannerRoutes'

// Initial metadata is served statically. Keep it in sync on same-document navigation.
export function syncPlannerMetadata(doc: Document, relayOpen: boolean, preview: boolean): void {
  const { title, description, canonical } = relayOpen ? commnet : home
  doc.title = title
  doc.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical)
  for (const [selector, value] of [
    ['meta[name="description"]', description],
    ['meta[property="og:title"]', title],
    ['meta[property="og:description"]', description],
    ['meta[property="og:url"]', canonical],
    ['meta[name="twitter:title"]', title],
    ['meta[name="twitter:description"]', description],
  ] as const) doc.querySelector(selector)?.setAttribute('content', value)

  const pageSchema = doc.getElementById(COMMNET_PAGE_SCHEMA_ID)
  if (preview || !relayOpen) pageSchema?.remove()
  else if (!pageSchema) {
    const script = doc.createElement('script')
    script.id = COMMNET_PAGE_SCHEMA_ID
    script.type = 'application/ld+json'
    script.textContent = COMMNET_PAGE_SCHEMA
    doc.head.append(script)
  }
}
