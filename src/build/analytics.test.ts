import { afterEach, expect, it, vi } from 'vitest'

const production = 'https://antoniotoni.github.io/ksp-deltav/'
const endpoint = 'https://ksp-deltav.goatcounter.com/count'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function browser({
  url = production, productionBuild = true, pr, basePath = '/ksp-deltav/',
  stored = {}, navigator = {}, embedded = false,
}: {
  url?: string
  productionBuild?: boolean
  pr?: string
  basePath?: string
  stored?: Record<string, string>
  navigator?: Record<string, unknown>
  embedded?: boolean
} = {}) {
  vi.stubEnv('PROD', productionBuild)
  vi.stubEnv('BASE_URL', basePath)
  vi.stubEnv('VITE_PREVIEW_PR_NUMBER', pr)
  const values = new Map(Object.entries(stored))
  const location = new URL(url)
  const win = {
    location, navigator, top: {},
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
    fetch: vi.fn<(_url: URL, _options: RequestInit) => Promise<void>>().mockResolvedValue(undefined),
    goatcounter: {
      filter: vi.fn(() => false),
      url: vi.fn<(_hit: unknown) => string>().mockImplementation(() => `${endpoint}?p=wrong&q=private-query&r=private-referrer&t=private-title&s=1920&b=0&rnd=nonce&extra=private`),
    },
  }
  if (!embedded) win.top = win
  const script = Object.assign(new EventTarget(), { dataset: {} })
  const doc = Object.assign(new EventTarget(), {
    referrer: 'https://example.org/news?private-referrer=1#private',
    visibilityState: 'visible',
    createElement: vi.fn(() => script),
    head: { append: vi.fn() },
  })
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)
  return { ...await import('./analytics'), win, doc, script, values }
}

const inactiveCases: NonNullable<Parameters<typeof browser>[0]>[] = [
  { productionBuild: false },
  { url: 'http://localhost:4175/ksp-deltav/' },
  { url: 'https://antoniotoni.github.io/ksp-deltav/previews/pr-24/', pr: '24', basePath: '/ksp-deltav/previews/pr-24/' },
  { url: production, pr: '24', basePath: '/ksp-deltav/previews/pr-24/' },
  { url: 'https://antoniotoni.github.io/ksp-deltav/previews/pr-24/' },
  { url: 'https://antoniotoni.github.io/elsewhere/' },
  { url: 'https://antoniotoni.github.io/ksp-deltav/extra' },
  { url: 'https://example.com/ksp-deltav/' },
  { url: 'http://antoniotoni.github.io/ksp-deltav/' },
  { url: 'https://antoniotoni.github.io:8443/ksp-deltav/' },
  { basePath: '/elsewhere/' },
  { navigator: { webdriver: true } },
  { embedded: true },
  { navigator: { globalPrivacyControl: true } },
  { navigator: { doNotTrack: '1' } },
  { stored: { skipgc: 't' } },
  { stored: { 'ksp-deltav:analytics-opt-out': '1' } },
]

it.each(inactiveCases)('does not load analytics for %j', async options => {
  const app = await browser(options)
  app.initializeAnalytics()
  app.trackAnalyticsEvent('relays-opened')
  expect(app.doc.head.append).not.toHaveBeenCalled()
  expect(app.win.fetch).not.toHaveBeenCalled()
})

it.each(['off', 'on'])('updates the opt-out preference from #analytics-%s without tracking that load', async setting => {
  const app = await browser({
    url: `${production}#analytics-${setting}`,
    stored: setting === 'on' ? { 'ksp-deltav:analytics-opt-out': '1' } : {},
  })
  app.initializeAnalytics()
  expect(app.values.has('ksp-deltav:analytics-opt-out')).toBe(setting === 'off')
  expect(app.doc.head.append).not.toHaveBeenCalled()
})

it('loads once, sends a canonical visit and deduplicates allowlisted events across initialization and load', async () => {
  const app = await browser({ url: `${production}?mission=private#private` })
  app.initializeAnalytics()
  app.initializeAnalytics()
  expect(app.doc.head.append).toHaveBeenCalledOnce()
  expect(app.script).toMatchObject({
    async: true, src: 'https://gc.zgo.at/count.js', referrerPolicy: 'no-referrer',
    dataset: { goatcounter: endpoint, goatcounterSettings: '{"no_onload":true,"no_events":true}' },
  })
  app.trackAnalyticsEvent('system-custom')
  app.trackAnalyticsEvent('system-custom')
  app.trackAnalyticsEvent('custom pack name' as never)
  app.trackAnalyticsEvent('constructor' as never)
  expect(app.win.fetch).not.toHaveBeenCalled()
  app.script.dispatchEvent(new Event('load'))
  app.trackAnalyticsEvent('system-custom')
  app.trackAnalyticsEvent('relays-signals')
  app.trackAnalyticsEvent('relays-signals')
  await Promise.resolve()

  expect(app.win.goatcounter.url.mock.calls.map(call => call[0])).toEqual([
    { path: '/ksp-deltav/', title: 'KSP Delta-V Planner', referrer: 'https://example.org', event: false },
    { path: 'system-custom', title: 'Planetary system · Custom', referrer: '', event: true },
    { path: 'relays-signals', title: 'Relay planner · Signals', referrer: '', event: true },
  ])
  const requests = app.win.fetch.mock.calls
  expect(requests.map(([url]) => Object.fromEntries(url.searchParams))).toEqual([
    { p: '/ksp-deltav/', t: 'KSP Delta-V Planner', r: 'https://example.org', s: '1920', b: '0' },
    { p: 'system-custom', t: 'Planetary system · Custom', e: 'true', s: '1920', b: '0' },
    { p: 'relays-signals', t: 'Relay planner · Signals', e: 'true', s: '1920', b: '0' },
  ])
  for (const [url, options] of requests) {
    expect(url.href.split('?')[0]).toBe(endpoint)
    expect(options).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true })
  }
  expect(app.values.size).toBe(0)
})

it.each(['error', 'load'])('discards pending events without retry if the tracker is blocked or missing (%s)', async signal => {
  const app = await browser()
  Object.assign(app.win, { goatcounter: undefined })
  app.initializeAnalytics()
  app.trackAnalyticsEvent('relays-opened')
  app.script.dispatchEvent(new Event(signal))
  app.initializeAnalytics()
  app.trackAnalyticsEvent('mission-calculated')
  expect(app.doc.head.append).toHaveBeenCalledOnce()
  expect(app.win.fetch).not.toHaveBeenCalled()
})

it('waits for visibility and respects an opt-out recorded before the script becomes ready', async () => {
  const app = await browser()
  app.doc.visibilityState = 'hidden'
  app.initializeAnalytics()
  expect(app.doc.head.append).not.toHaveBeenCalled()
  app.doc.visibilityState = 'visible'
  app.doc.dispatchEvent(new Event('visibilitychange'))
  expect(app.doc.head.append).toHaveBeenCalledOnce()
  app.values.set('ksp-deltav:analytics-opt-out', '1')
  app.script.dispatchEvent(new Event('load'))
  expect(app.win.fetch).not.toHaveBeenCalled()
})

it('does not retry a failed analytics request', async () => {
  const app = await browser()
  app.win.fetch.mockRejectedValueOnce(new Error('blocked'))
  app.initializeAnalytics()
  app.script.dispatchEvent(new Event('load'))
  await Promise.resolve()
  expect(app.win.fetch).toHaveBeenCalledOnce()
})
