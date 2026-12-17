import { openAbout } from './helpers/about'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import type { PlanetPack } from '../src/types/planner'

const canonical = 'https://ksp.antoniotoni.com/'
const prNumber = process.env.VITE_PREVIEW_PR_NUMBER?.trim() ?? ''
const preview = /^[1-9]\d*$/.test(prNumber)
const storagePrefix = preview ? `ksp-deltav:preview:pr-${prNumber}:` : ''
const relayKey = 'ksp-deltav:relay-planner-mode'
const packsKey = 'ksp-deltav:custom-packs:v1'
const otherPrefix = `ksp-deltav:preview:pr-${prNumber === '25' ? '26' : '25'}:`
const relayDialog = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
let pageErrors: string[]

test.beforeEach(({ page }, testInfo) => {
  pageErrors = []
  test.skip(testInfo.config.metadata.staticDeployment !== true, 'Static deployment checks require a production build, not the Vite development server.')
  page.on('pageerror', error => pageErrors.push(error.message))
})
test.afterEach(() => expect(pageErrors, 'The deployed application should not throw browser errors').toEqual([]))

async function loadPlanner(page: Page) {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'KSP Mission Planner', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'CommNet relay planner', exact: true })).toBeVisible()
}

function storagePack(id: string, name: string): PlanetPack {
  return {
    id, name, shortName: 'Fixture', version: '1', description: 'Synthetic browser storage fixture.',
    transferHubBodyId: 'fixture:home', assumptions: ['Synthetic directed values.'],
    sources: [{ id: 'fixture', title: 'Synthetic fixture', url: 'https://github.com/AntonioToni/ksp-deltav' }],
    bodies: [
      { id: 'fixture:star', name: 'Fixture star', parentId: null, kind: 'star', hasSurface: false, hasAtmosphere: false, color: '#e7bd7b' },
      { id: 'fixture:home', name: 'Fixture home', parentId: 'fixture:star', kind: 'planet', hasSurface: true, hasAtmosphere: false, color: '#73c8fa' },
    ],
    nodes: [
      { id: 'fixture:surface', bodyId: 'fixture:home', kind: 'surface', label: 'Fixture surface' },
      { id: 'fixture:orbit', bodyId: 'fixture:home', kind: 'orbit', label: 'Fixture orbit' },
    ],
    maneuvers: [
      { id: 'fixture:ascent', from: 'fixture:surface', to: 'fixture:orbit', deltaV: 100, kind: 'ascent', label: 'Synthetic ascent', sourceId: 'fixture', assumptions: [] },
      { id: 'fixture:descent', from: 'fixture:orbit', to: 'fixture:surface', deltaV: 50, kind: 'descent', label: 'Synthetic descent', sourceId: 'fixture', assumptions: [] },
    ],
  }
}

test('serves the expected production or preview indexing policy in the initial HTML', async ({ request, page }) => {
  const response = await request.get('./')
  await expect(response).toBeOK()
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
  if (preview) {
    expect(response.headers()['x-robots-tag']).toContain('noindex')
    expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(response.headers()['cache-control']).toContain('no-store')
  }
  const html = await response.text()
  await page.goto('./')
  const robots = page.locator('head meta[name="robots"]')
  await expect(robots).toHaveCount(1)
  if (preview) {
    await expect(robots).toHaveAttribute('content', /noindex/)
    await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(0)
    expect(html).toMatch(/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i)
    await expect(page.getByTestId('preview-build-badge')).toHaveText(`Preview · PR #${prNumber}`)
    const policy = page.locator('head meta[http-equiv="Content-Security-Policy"]')
    await expect(policy).toHaveCount(1)
    await expect(policy).toHaveAttribute('content', /connect-src\s+'none'/)
  } else {
    await expect(robots).toHaveAttribute('content', /^index, follow/)
    await expect(page.locator('head script[type="application/ld+json"]')).toHaveCount(2)
    await expect(page.getByTestId('preview-build-badge')).toHaveCount(0)
  }
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical)
  await expect(page.locator('meta[name="ksp-deployment"]')).toHaveAttribute('content', preview ? 'cloudflare-preview' : 'cloudflare-production')
  const robotsResponse = await request.get('robots.txt')
  await expect(robotsResponse).toBeOK()
  const rules = await robotsResponse.text()
  expect(rules).toMatch(/User-agent:\s*\*/i)
  if (preview) expect(rules).toMatch(/^Disallow:\s*\/\s*$/m)
  else {
    expect(rules).toContain(`Sitemap: ${canonical}sitemap.xml`)
    const sitemap = await request.get('sitemap.xml')
    await expect(sitemap).toBeOK()
    expect(await sitemap.text()).toContain(`<loc>${canonical}</loc>`)
  }
})

test('loads JavaScript, CSS, fonts, favicon and artwork below the configured deployment path', async ({ page, request, baseURL }) => {
  if (!baseURL) throw new Error('Deployment asset checks require baseURL.')
  const base = new URL(baseURL)
  const loaded: { url: string; type: string; status: number }[] = []
  const failures: string[] = []
  page.on('response', response => loaded.push({ url: response.url(), type: response.request().resourceType(), status: response.status() }))
  page.on('requestfailed', failed => failures.push(failed.url()))
  await loadPlanner(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  for (const type of ['script', 'stylesheet', 'font']) {
    const assets = loaded.filter(asset => asset.type === type)
    expect(assets.length, `Expected deployed ${type} requests`).toBeGreaterThan(0)
    for (const asset of assets) {
      const url = new URL(asset.url)
      expect(url.origin).toBe(base.origin)
      expect(url.pathname.startsWith(base.pathname), `${type} asset must stay under ${base.pathname}`).toBe(true)
      expect(asset.status).toBe(200)
    }
  }
  const icons = page.locator('head link[rel="icon"], head link[rel="apple-touch-icon"]')
  await expect(icons).toHaveCount(3)
  for (const [type, name] of [['image/svg+xml', 'favicon.svg'], ['image/png', 'assets/favicon-96.png'], ['image/png', 'apple-touch-icon.png']] as const) {
    const faviconURL = await icons.and(page.locator(`[href="/${name}"]`)).getAttribute('href')
    expect(new URL(faviconURL!, baseURL).pathname).toBe(`${base.pathname}${name}`)
    const response = await request.get(faviconURL!)
    await expect(response).toBeOK()
    expect(response.headers()['content-type']).toContain(type)
  }
  const artwork = await request.get('social-preview.png')
  await expect(artwork).toBeOK()
  expect((await artwork.body()).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(failures).toEqual([])
})

test('keeps mission planning, header controls, preview identification and relay dialogs usable', async ({ page }) => {
  await loadPlanner(page)
  const header = page.getByRole('banner')
  const badge = header.getByTestId('preview-build-badge')
  if (preview) {
    await expect(badge).toBeVisible()
    await expect(badge).toHaveText(`Preview · PR #${prNumber}`)
  } else await expect(badge).toHaveCount(0)
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) {
    const destination = page.locator(`[data-node-id="${id}"]`)
    await destination.focus()
    await destination.press('Enter')
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  for (const control of [
    header.getByRole('button', { name: 'Landing & Capture', exact: true }),
    header.getByRole('button', { name: 'CommNet relay planner', exact: true }),
    header.getByRole('button', { name: 'Plans', exact: true }),
    page.viewportSize()!.width < 600 ? header.getByRole('button', { name: 'More options' }) : header.getByRole('link', { name: 'GitHub project (opens in a new tab)', exact: true }),
    ...(preview ? [badge] : []),
  ]) {
    await expect(control).toBeInViewport({ ratio: .99999 })
  }
  await header.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  await expect(relayDialog(page)).toBeVisible()
  for (const tab of ['Network', 'Deployment', 'Body data', 'Signals']) {
    await relayDialog(page).getByRole('tab', { name: tab, exact: true }).click()
    await expect(relayDialog(page).getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  }
  await relayDialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, x: scrollX, y: scrollY }))
  expect(dimensions).toEqual({ ...page.viewportSize()!, x: 0, y: 0 })
})

test('isolates preview preferences and imported packs while preserving production and other PR state', async ({ page }) => {
  await loadPlanner(page)
  const databases = await page.evaluate(async () => (await indexedDB.databases()).map(database => database.name))
  expect(databases).toContain(`${storagePrefix}ksp-deltav:planning`)
  if (preview) expect(databases).not.toContain('ksp-deltav:planning')

  const productionSaved = JSON.stringify({ version: 1, packs: [storagePack('production-saved', 'Production saved pack')] })
  await page.evaluate(({ relayKey, packsKey, otherPrefix, productionSaved }) => {
    localStorage.setItem(relayKey, 'advanced')
    localStorage.setItem(packsKey, productionSaved)
    localStorage.setItem(`${otherPrefix}${relayKey}`, 'basic')
    localStorage.setItem(`${otherPrefix}${packsKey}`, 'other-preview-sentinel')
  }, { relayKey, packsKey, otherPrefix, productionSaved })
  await page.reload()
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  const modes = relayDialog(page).getByRole('group', { name: 'Relay planner mode', exact: true })
  await expect(modes.getByRole('button', { name: preview ? 'Basic' : 'Advanced', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await modes.getByRole('button', { name: preview ? 'Advanced' : 'Basic', exact: true }).click()
  await relayDialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: /^Custom planet packs(?: & add-ons)?$/ }).click()
  const packs = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await packs.getByRole('tab', { name: 'Custom packs', exact: true }).click()
  await expect(packs.getByRole('button', { name: 'Use Production saved pack', exact: true })).toHaveCount(preview ? 0 : 1)
  const imported = storagePack('deployment-local-fixture', 'Deployment local fixture')
  await packs.getByLabel('Import planet pack', { exact: true }).setInputFiles({ name: 'deployment-fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imported)) })
  await expect(packs.getByRole('button', { name: 'Use Deployment local fixture', exact: true })).toBeVisible()
  const saved = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
  expect(saved[`${storagePrefix}${relayKey}`]).toBe(preview ? 'advanced' : 'basic')
  expect(JSON.parse(saved[`${storagePrefix}${packsKey}`]!).packs.some((pack: { id: string }) => pack.id === imported.id)).toBe(true)
  if (preview) {
    expect(saved[relayKey]).toBe('advanced')
    expect(saved[packsKey]).toBe(productionSaved)
  }
  expect(saved[`${otherPrefix}${relayKey}`]).toBe('basic')
  expect(saved[`${otherPrefix}${packsKey}`]).toBe('other-preview-sentinel')
  await page.reload()
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  await expect(relayDialog(page).getByRole('group', { name: 'Relay planner mode', exact: true }).getByRole('button', { name: preview ? 'Advanced' : 'Basic', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('enforces preview analytics restrictions for outbound scripts and both remote and first-party beacons', async ({ page }) => {
  test.skip(!preview, 'Production has no preview-specific CSP restrictions.')
  const escapedRequests: string[] = []
  await page.route('https://preview-analytics.invalid/**', route => {
    escapedRequests.push(route.request().url())
    return route.fulfill({ contentType: 'application/javascript', body: 'window.previewAnalyticsLoaded = true' })
  })
  await page.route(/\/analytics-(probe|beacon)$/, route => {
    escapedRequests.push(route.request().url())
    return route.fulfill({ status: 204, body: '' })
  })
  await loadPlanner(page)
  const result = await page.evaluate(async () => {
    const violations: { directive: string; uri: string }[] = []
    document.addEventListener('securitypolicyviolation', event => violations.push({ directive: event.effectiveDirective, uri: event.blockedURI }))
    const remoteFetchBlocked = await fetch('https://preview-analytics.invalid/collect').then(() => false, () => true)
    const localFetchBlocked = await fetch(new URL('analytics-probe', location.href)).then(() => false, () => true)
    // sendBeacon's boolean describes queue acceptance, not network delivery.
    // Chromium may return true even when CSP subsequently rejects the beacon.
    navigator.sendBeacon(new URL('analytics-beacon', location.href), 'preview-test')
    const scriptBlocked = await new Promise<boolean>(resolve => {
      const script = document.createElement('script')
      script.src = 'https://preview-analytics.invalid/tracker.js'
      script.onload = () => resolve(false)
      script.onerror = () => resolve(true)
      document.head.append(script)
    })
    return { remoteFetchBlocked, localFetchBlocked, scriptBlocked, violations }
  })
  expect(result.remoteFetchBlocked).toBe(true)
  expect(result.localFetchBlocked).toBe(true)
  expect(result.scriptBlocked).toBe(true)
  expect(result.violations.some(event => event.directive === 'connect-src' && event.uri.endsWith('/analytics-beacon'))).toBe(true)
  expect(result.violations.some(event => event.directive.startsWith('script-src'))).toBe(true)
  expect(escapedRequests).toEqual([])
})

test('serves production security headers and the private disclosure contact', async ({ request }) => {
  test.skip(preview, 'Production-only response policy.')
  const response = await request.get('./')
  await expect(response).toBeOK()
  const headers = response.headers()
  expect(headers['content-security-policy']).toContain("script-src 'self' https://static.cloudflareinsights.com")
  expect(headers['content-security-policy']).toContain("connect-src 'self'")
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['strict-transport-security']).toBe('max-age=86400')
  expect(headers['permissions-policy']).toContain('camera=()')
  expect(headers['permissions-policy']).toContain('geolocation=()')
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
  const security = await request.get('.well-known/security.txt')
  await expect(security).toBeOK()
  expect(security.headers()['content-type']).toMatch(/^text\/plain;\s*charset=utf-8$/i)
  const contact = await security.text()
  expect(contact).toContain('Contact: https://github.com/AntonioToni/ksp-deltav/security/advisories/new')
  expect(contact).toContain('Canonical: https://ksp.antoniotoni.com/.well-known/security.txt')
  expect(contact).toContain('Expires: 2027-06-01T00:00:00Z')
})

test('enforces production CSP while permitting same-origin resources and the RUM script origin', async ({ page }) => {
  test.skip(preview, 'Production-only response policy.')
  const unexpectedRequests: string[] = []
  // Stub the vendor script and the blocked origin locally; send no external traffic.
  await page.route('https://static.cloudflareinsights.com/**', route =>
    route.fulfill({ contentType: 'application/javascript', body: 'document.documentElement.dataset.rumFixture = "loaded"' }))
  await page.route('https://production-csp.invalid/**', route => {
    unexpectedRequests.push(route.request().url())
    return route.fulfill({ contentType: 'application/javascript', body: 'document.documentElement.dataset.blockedFixture = "loaded"' })
  })
  await loadPlanner(page)
  const result = await page.evaluate(async () => {
    const loadScript = (src: string) => new Promise<boolean>(resolve => {
      const script = document.createElement('script')
      script.src = src
      script.onload = () => resolve(true)
      script.onerror = () => resolve(false)
      document.head.append(script)
    })
    const allowed = await loadScript('https://static.cloudflareinsights.com/beacon.min.js')
    const blocked = await loadScript('https://production-csp.invalid/script.js')
    const sameOrigin = await fetch(new URL('robots.txt', location.href)).then(response => response.ok, () => false)
    const remoteFetch = await fetch('https://production-csp.invalid/collect').then(() => true, () => false)
    const inline = document.createElement('script')
    inline.textContent = 'document.documentElement.dataset.inlineFixture = "loaded"'
    document.head.append(inline)
    return {
      allowed, blocked, sameOrigin, remoteFetch,
      vendorExecuted: document.documentElement.dataset.rumFixture === 'loaded',
      blockedExecuted: document.documentElement.dataset.blockedFixture === 'loaded',
      inlineExecuted: document.documentElement.dataset.inlineFixture === 'loaded',
    }
  })
  expect(result).toEqual({ allowed: true, blocked: false, sameOrigin: true, remoteFetch: false, vendorExecuted: true, blockedExecuted: false, inlineExecuted: false })
  expect(unexpectedRequests).toEqual([])
})

// Local builds must not embed analytics; live native previews must not load a beacon.
// Production edge-injected RUM is managed separately and is not exercised here.
test('keeps test builds free of browser analytics and discloses production RUM', async ({ page }) => {
  const attempted: string[] = []
  await page.route(/(gc\.zgo\.at|goatcounter\.com|cloudflareinsights\.com|\/cdn-cgi\/rum)/, route => {
    attempted.push(route.request().url())
    return route.abort()
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  await relayDialog(page).getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(relayDialog(page).getByRole('tab', { name: 'Signals', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('script[data-goatcounter], script[data-cf-beacon]')).toHaveCount(0)
  await relayDialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await openAbout(page)
  // The trusted publisher can verify previews with either information layout.
  const privacyTab = page.getByRole('tab', { name: 'Privacy', exact: true })
  const privacyIsSeparate = await privacyTab.isVisible()
  if (privacyIsSeparate) await privacyTab.click()
  const privacy = page.getByRole('tabpanel', { name: privacyIsSeparate ? 'Privacy' : 'Sources & assumptions' })
  const disclosure = privacy.locator('summary').filter({ hasText: /^Privacy$/ })
  if (await disclosure.isVisible()) await disclosure.click()
  else await expect(privacy.getByRole('heading', { name: 'Privacy', exact: true })).toBeVisible()
  await expect(privacy.getByRole('link', { name: 'Cloudflare’s privacy policy' })).toHaveAttribute('href', 'https://www.cloudflare.com/privacypolicy/')
  await expect(privacy.getByText('On the public production site, Cloudflare Web Analytics', { exact: false })).toBeVisible()
  await expect(privacy.getByText('Visitors estimated to be in the EEA, UK or Switzerland are excluded', { exact: false })).toBeVisible()
  await expect(privacy.getByRole('link', { name: 'Cloudflare’s RUM documentation' })).toHaveAttribute('href', 'https://developers.cloudflare.com/speed/observatory/rum-beacon/')
  expect(attempted).toEqual([])
})

// Fulfill both origins locally: never send migration test traffic to production.
test('legacy redirect uses the fixed canonical URL without forwarding query or fragment data', async ({ browser }) => {
  const html = await readFile('.github/cutover/legacy-site/index.html', 'utf8')
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === 'https://legacy.example.test') return route.fulfill({ contentType: 'text/html', body: html })
      if (url.href === canonical) return route.fulfill({ contentType: 'text/html', body: '<h1>Canonical destination</h1>' })
      return route.abort()
    })
    const page = await context.newPage()
    for (const suffix of ['', '?private=fixture#fragment']) {
      await page.goto(`https://legacy.example.test/ksp-deltav/${suffix}`)
      await page.waitForURL(canonical)
      await expect(page.getByRole('heading', { name: 'Canonical destination' })).toBeVisible()
      expect(page.url()).toBe(canonical)
    }
  } finally {
    await context.close()
  }
})

test('keeps generated plan links on the expected deployment origin', async ({ page }) => {
  await loadPlanner(page)
  await page.getByRole('button', { name: 'Plans', exact: true }).click()
  await page.getByRole('button', { name: 'Share / Export', exact: true }).click()
  const field = page.getByLabel(preview ? 'Preview link' : 'Shareable link', { exact: true })
  const link = new URL(await field.inputValue())
  expect(link.origin).toBe(new URL(preview ? page.url() : canonical).origin)
  expect(link.pathname).toBe('/')
  expect(link.hash).toMatch(/^#plan=1\.gz\./)
})
