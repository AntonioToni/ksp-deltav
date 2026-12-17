import entries from './cloudflare-entries.json'
import { describe, expect, it } from 'vitest'
import { deploymentHtml, resolveDeploymentContext } from './deployment'
import { pageSchema, resolveRoute, routeIds, routes, workspaces } from './plannerRoutes'

describe('static workspace contract', () => {
  it('declares every canonical exactly once and keeps CommNet out of primary navigation', () => {
    expect(entries.toSorted()).toEqual(routeIds.map(id => routes[id].entry).sort())
    expect(workspaces).toEqual(['mission', 'network', 'signals', 'timeline', 'bodies'])
    for (const field of ['title', 'description', 'canonical'] as const) {
      expect(new Set(routeIds.map(id => routes[id][field])).size).toBe(6)
    }
    for (const invalid of ['/index', '/commnet//', '//', '/other', '/signals/extra']) {
      expect(resolveRoute(invalid)).toBeUndefined()
    }
  })

  it.each(routeIds)('matches registry, templates, aliases and deployment context for %s', id => {
    const { entry, path, title, description, canonical } = routes[id]
    expect(resolveRoute(path)).toBe(id)
    expect(resolveRoute('/' + entry)).toBe(id)
    if (path !== '/') expect(resolveRoute(path + '/')).toBe(id)
    const templates = import.meta.glob<string>('../../*.html', { query: '?raw', eager: true, import: 'default' })
    const html = templates['../../' + entry]!.replaceAll('&amp;', '&')
    expect(html).toContain(`<title>${title}</title>`)
    expect(html).toContain(`rel="canonical" href="${canonical}"`)
    expect(html).toContain(`property="og:url" content="${canonical}"`)
    for (const [field, value] of Object.entries({ title, description })) {
      expect(html).toContain(`property="og:${field}" content="${value}"`)
      expect(html).toContain(`name="twitter:${field}" content="${value}"`)
    }
    expect(html).toContain(`name="description" content="${description}"`)
    expect(html).toContain('<script type="module" src="/src/main.tsx">')
    const preview = deploymentHtml(html, resolveDeploymentContext({ previewPRNumber: '24' }), '/' + entry)
    expect(preview).toContain('noindex, nofollow, noarchive')
    expect(preview).not.toContain('application/ld+json')
    const live = deploymentHtml(html, resolveDeploymentContext({ production: true }), '/' + entry)
    if (id !== 'mission') expect(live).toContain(pageSchema(id))
  })
})
