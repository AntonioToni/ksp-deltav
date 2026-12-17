import { pageSchema, routes, type Route } from './plannerRoutes'

// Initial metadata is served statically. Keep it in sync on same-document navigation.
export function syncPlannerMetadata(doc: Document, route: Route, preview: boolean): void {
  const { title, description, canonical } = routes[route]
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

  const schema = doc.head.querySelector('script[id$="-page-schema"]')
  if (preview || route === 'mission') schema?.remove()
  else if (schema?.id !== `${route}-page-schema`) {
    const script = doc.createElement('script')
    script.id = `${route}-page-schema`
    script.type = 'application/ld+json'
    script.textContent = pageSchema(route)
    if (schema) schema.replaceWith(script)
    else doc.head.append(script)
  }
}
