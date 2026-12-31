import indexHtml from '../../index.html?raw'
import { describe, expect, it } from 'vitest'
import { DEPLOYMENT_HEAD_SLOT, deploymentHeaders, deploymentHtml, deploymentRobots, PREVIEW_CONTENT_SECURITY_POLICY, PRODUCTION_CONTENT_SECURITY_POLICY, PRODUCTION_HSTS, PRODUCTION_PERMISSIONS_POLICY, SECURITY_TXT, resolveDeploymentContext } from './deployment'

const production = resolveDeploymentContext({ production: true })
const preview = resolveDeploymentContext({ production: true, previewPRNumber: '24' })

describe('Cloudflare deployment build context', () => {
  it('keeps diagnostic workers and loopback sockets out of hosted policies', () => {
    for (const [policy, allowed] of [[PREVIEW_CONTENT_SECURITY_POLICY, "'none'"], [PRODUCTION_CONTENT_SECURITY_POLICY, "'self'"]] as const) {
      const directives = policy.split('; ')
      expect(directives.filter(d => d.startsWith('connect-src'))).toEqual(['connect-src ' + allowed])
      expect(directives.filter(d => d.startsWith('worker-src'))).toEqual(["worker-src 'none'"])
    }
  })

  it('preserves local and production default paths and storage keys', () => {
    expect(resolveDeploymentContext({}).basePath).toBe('/')
    expect(production).toEqual({ basePath: '/', previewPRNumber: null, isPreview: false, target: 'cloudflare', canonicalUrl: 'https://ksp.antoniotoni.com/', storagePrefix: '' })
  })

  it('identifies an explicit PR path and isolates its storage', () => {
    expect(preview).toEqual({ basePath: '/', previewPRNumber: 24, isPreview: true, target: 'cloudflare', canonicalUrl: 'https://ksp.antoniotoni.com/', storagePrefix: 'ksp-deltav:preview:pr-24:' })
    expect(resolveDeploymentContext({ production: true, previewPRNumber: '25' }).storagePrefix).not.toBe(preview.storagePrefix)
  })

  it.each(['0', '-2', '2.1', '2e3', '024', 'Infinity', '9007199254740992', '24;evil'])('rejects invalid PR identity %s', previewPRNumber => {
    expect(() => resolveDeploymentContext({ basePath: '/ksp-deltav/previews/pr-24/', previewPRNumber })).toThrow(/positive safe integer/)
  })

  it.each(['https://example.com/', '//example.com/', '/a/../b/', '/a//b/', '/a/?token=x', '/a/#hash', '/a/%2e%2e/', '/missing-slash'])('rejects unsafe or ambiguous asset base %s', basePath => {
    expect(() => resolveDeploymentContext({ basePath })).toThrow(/root/)
  })

  it('rejects retired Pages targets and nested paths, including with a valid preview identity', () => {
    expect(() => resolveDeploymentContext({ target: 'pages' })).toThrow(/VITE_DEPLOY_TARGET/)
    expect(() => resolveDeploymentContext({ basePath: '/ksp-deltav/' })).toThrow(/root/)
    expect(() => resolveDeploymentContext({ previewPRNumber: '24', basePath: '/ksp-deltav/previews/pr-24/' })).toThrow(/root/)
    expect(() => resolveDeploymentContext({ basePath: '/ksp-deltav/previews/pr-24/' })).toThrow(/root/)
  })

  it('marks production HTML and adds preview safeguards before resources', () => {
    const html = indexHtml
    expect(html).not.toContain('application/ld+json')
    expect(html).not.toContain('name="robots"')
    const prod = deploymentHtml(html, production)
    expect(prod).toContain('content="cloudflare-production"')
    expect(prod).toContain('content="index, follow, max-image-preview:large"')
    expect(prod).toContain('application/ld+json')
    expect(prod).not.toContain('Content-Security-Policy')
    expect(prod.match(/application\/ld\+json/g)).toHaveLength(2)
    const result = deploymentHtml(html, preview)
    expect(result).toContain('content="noindex, nofollow, noarchive"')
    expect(result).not.toContain('content="index, follow, max-image-preview:large"')
    expect(result).not.toContain('application/ld+json')
    expect(result).toContain('name="ksp-preview-pr" content="24"')
    expect(result.indexOf('Content-Security-Policy')).toBeLessThan(result.indexOf('<link'))
    expect(result.indexOf('Content-Security-Policy')).toBeLessThan(result.indexOf('<script'))
    expect(prod).not.toContain(DEPLOYMENT_HEAD_SLOT)
    expect(result).not.toContain(DEPLOYMENT_HEAD_SLOT)
    expect(result.match(/name="robots"/g)).toHaveLength(1)
    expect(prod.match(/name="robots"/g)).toHaveLength(1)
    expect(result).toContain('<script type="module" src="/src/main.tsx"></script>')
    expect(result).toContain('href="https://ksp.antoniotoni.com/"')
    expect(result).toContain(PREVIEW_CONTENT_SECURITY_POLICY)
    expect(PREVIEW_CONTENT_SECURITY_POLICY).toContain("connect-src 'none'")
    expect(PREVIEW_CONTENT_SECURITY_POLICY).toContain("script-src 'self'")
  })

  it('inserts noindex into the explicit deployment slot', () => {
    expect(deploymentHtml(`<html><head>${DEPLOYMENT_HEAD_SLOT}</head><body></body></html>`, preview)).toContain('content="noindex, nofollow, noarchive"')
    expect(deploymentRobots(preview)).toBe('User-agent: *\nDisallow: /\n')
    expect(deploymentRobots(production)).toBe('User-agent: *\nSitemap: https://ksp.antoniotoni.com/sitemap.xml\n')
  })
  it.each(['', DEPLOYMENT_HEAD_SLOT + DEPLOYMENT_HEAD_SLOT])('rejects missing or duplicate deployment slots (%s)', slots => {
    const html = `<html><head>${slots}</head><body></body></html>`
    expect(() => deploymentHtml(html, production)).toThrow(/exactly one deployment head slot/)
    expect(() => deploymentHtml(html, preview)).toThrow(/exactly one deployment head slot/)
  })
})


describe('Workers Static Assets', () => {
  const production = resolveDeploymentContext({ target: 'cloudflare', production: true })
  const preview = resolveDeploymentContext({ target: 'cloudflare', production: true, previewPRNumber: '24' })
  const html = `<head>${DEPLOYMENT_HEAD_SLOT}<link rel="canonical" href="https://ksp.antoniotoni.com/" /></head>`

  it('uses root paths and canonical metadata for production and previews', () => {
    expect(production.basePath).toBe('/')
    expect(preview.basePath).toBe('/')
    expect(deploymentHtml(html, production)).toContain('cloudflare-production')
    expect(deploymentHtml(html, production)).toContain('href="https://ksp.antoniotoni.com/"')
    expect(deploymentRobots(production)).toContain('Sitemap: https://ksp.antoniotoni.com/sitemap.xml')
    expect(deploymentHtml(html, preview)).toContain('cloudflare-preview')
    expect(preview.storagePrefix).toBe('ksp-deltav:preview:pr-24:')
    expect(() => resolveDeploymentContext({ target: 'cloudflare', basePath: '/ksp-deltav/' })).toThrow(/root/)
    expect(() => resolveDeploymentContext({ target: 'other' })).toThrow(/VITE_DEPLOY_TARGET/)
  })

  it('adds noindex and browser isolation to preview response headers', () => {
    expect(deploymentHeaders(production)).toContain('X-Content-Type-Options: nosniff')
    expect(deploymentHeaders(production)).not.toContain('noindex')
    expect(deploymentHeaders(preview)).toContain('X-Robots-Tag: noindex, nofollow, noarchive')
    expect(deploymentHeaders(preview)).toContain("frame-ancestors 'none'")
    expect(deploymentHeaders(preview)).toContain(PREVIEW_CONTENT_SECURITY_POLICY)
  })
})

describe('Production response policy', () => {
  it('permits local assets and automatic RUM without allowing arbitrary scripts or frames', () => {
    const headers = deploymentHeaders(production)
    expect(headers).toContain(`Content-Security-Policy: ${PRODUCTION_CONTENT_SECURITY_POLICY}`)
    expect(PRODUCTION_CONTENT_SECURITY_POLICY.split('; ')).toContain("script-src 'self' https://static.cloudflareinsights.com")
    expect(PRODUCTION_CONTENT_SECURITY_POLICY.split('; ')).toContain("connect-src 'self'")
    expect(PRODUCTION_CONTENT_SECURITY_POLICY.split('; ')).toContain("frame-ancestors 'none'")
    expect(PRODUCTION_CONTENT_SECURITY_POLICY).not.toContain("'unsafe-eval'")
    expect(headers).toContain('X-Frame-Options: DENY')
    expect(headers).toContain(`Permissions-Policy: ${PRODUCTION_PERMISSIONS_POLICY}`)
    expect(headers).toContain(`Strict-Transport-Security: ${PRODUCTION_HSTS}`)
    expect(headers).not.toMatch(/includeSubDomains|preload/i)
  })

  it('keeps production exceptions and host-specific HSTS out of preview builds', () => {
    const headers = deploymentHeaders(preview)
    expect(headers).not.toContain('cloudflareinsights.com')
    expect(headers).not.toContain('Strict-Transport-Security')
    expect(headers).not.toContain('/.well-known/security.txt')
    expect(headers).toContain("connect-src 'none'")
    expect(headers).toContain('Cache-Control: no-store')
  })

  it('disables caching only for the production deployment receipt', () => {
    const headers = deploymentHeaders(production)
    expect(headers).toContain('/deployment.json\n  Cache-Control: no-store\n')
    expect(headers.match(/Cache-Control: no-store/g)).toHaveLength(1)
    expect(headers.split('\n\n')[0]).not.toContain('Cache-Control')
    expect(deploymentHeaders(preview)).toContain('Cache-Control: no-store')
  })

  it('publishes the canonical private reporting contact with a fixed review date', () => {
    expect(SECURITY_TXT).toContain('Contact: https://github.com/AntonioToni/ksp-deltav/security/advisories/new\n')
    expect(SECURITY_TXT).toContain('Expires: 2027-06-01T00:00:00Z\n')
    expect(SECURITY_TXT).toContain('Canonical: https://ksp.antoniotoni.com/.well-known/security.txt\n')
    expect(deploymentHeaders(production)).toContain('/.well-known/security.txt\n  Content-Type: text/plain; charset=utf-8')
  })
})

it('includes the route-specific WebPage only in the production CommNet entry', () => {
  const template = `<html><head>${DEPLOYMENT_HEAD_SLOT}</head><body></body></html>`
  const production = resolveDeploymentContext({ production: true })
  const preview = resolveDeploymentContext({ production: true, previewPRNumber: '69' })
  const pageScript = /<script id="commnet-page-schema" type="application\/ld\+json">(.+?)<\/script>/
  const home = deploymentHtml(template, production, '/index.html')
  const commnet = deploymentHtml(template, production, '/commnet.html')
  const match = pageScript.exec(commnet)
  expect(match).not.toBeNull()
  expect(JSON.parse(match![1]!)).toMatchObject({
    '@type': 'WebPage',
    '@id': 'https://ksp.antoniotoni.com/commnet#webpage',
    isPartOf: { '@id': 'https://ksp.antoniotoni.com/#website' },
    mainEntity: { '@id': 'https://ksp.antoniotoni.com/#application' },
  })
  expect(commnet.replace(`\n    ${match![0]}`, '')).toBe(home)
  expect(deploymentHtml(template, preview, '/commnet.html')).not.toContain('application/ld+json')
})
