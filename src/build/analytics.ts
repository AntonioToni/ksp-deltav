import { analyticsEnabled, deployment } from './runtime'

const productionOrigin = 'https://antoniotoni.github.io'
const productionPath = '/ksp-deltav/'
const countEndpoint = 'https://ksp-deltav.goatcounter.com/count'
const optOutKey = 'ksp-deltav:analytics-opt-out'
const titles = {
  'system-stock': 'Planetary system · Stock',
  'system-opm': 'Planetary system · Outer Planets Mod',
  'system-rss': 'Planetary system · Real Solar System',
  'system-stock-kcalbeloh': 'Planetary system · Stock + Kcalbeloh',
  'system-opm-kcalbeloh': 'Planetary system · OPM + Kcalbeloh',
  'system-custom': 'Planetary system · Custom',
  'mission-calculated': 'Mission calculated',
  'mission-one-way': 'Mission mode · One way',
  'mission-round-trip': 'Mission mode · Round trip',
  'mission-return-only': 'Mission mode · Return only',
  'mission-breakdown-opened': 'Mission breakdown opened',
  'mission-stops-opened': 'Mission stops opened',
  'landing-capture-opened': 'Landing & Capture opened',
  'relays-opened': 'Relay planner opened',
  'relays-network': 'Relay planner · Network',
  'relays-deployment': 'Relay planner · Deployment',
  'relays-body-data': 'Relay planner · Body data',
  'relays-signals': 'Relay planner · Signals',
} as const

export type AnalyticsEvent = keyof typeof titles
export type SystemEvent = Extract<AnalyticsEvent, `system-${string}`>

interface GoatCounterHit {
  path: string
  title: string
  referrer: string
  event: boolean
}

type TrackerWindow = Window & {
  goatcounter?: { filter: () => string | false; url: (hit: GoatCounterHit) => string | undefined }
  doNotTrack?: string
}

const seen = new Set<AnalyticsEvent>()
const pending = new Set<AnalyticsEvent>()
let status: 'idle' | 'loading' | 'ready' | 'disabled' = 'idle'

function isProductionPage() {
  return analyticsEnabled && deployment.basePath === productionPath
    && window.location.origin === productionOrigin && window.location.pathname === productionPath
    && window.top === window && !window.navigator.webdriver
}

function canTrack() {
  const browser = window as TrackerWindow
  const navigator = browser.navigator as Navigator & { globalPrivacyControl?: boolean }
  try {
    return isProductionPage() && !navigator.globalPrivacyControl
      && ![navigator.doNotTrack, browser.doNotTrack].some(value => value === '1' || value === 'yes')
      && !['#analytics-off', '#analytics-on'].includes(browser.location.hash)
      && browser.localStorage.getItem(optOutKey) !== '1'
      && browser.localStorage.getItem('skipgc') !== 't'
  } catch {
    return false
  }
}

function referringOrigin() {
  try {
    const source = new URL(document.referrer)
    if ((source.protocol === 'https:' || source.protocol === 'http:') && source.origin !== productionOrigin) {
      return source.origin
    }
  } catch {
    // Direct navigations have no referrer.
  }
  return ''
}

function send(event?: AnalyticsEvent) {
  const tracker = (window as TrackerWindow).goatcounter
  try {
    if (!canTrack() || !tracker || tracker.filter() !== false) return
    const hit: GoatCounterHit = event === undefined
      ? { path: productionPath, title: 'KSP Delta-V Planner', referrer: referringOrigin(), event: false }
      : { path: event, title: titles[event], referrer: '', event: true }
    const generated = tracker.url(hit)
    if (!generated) return
    const trackerUrl = new URL(generated)
    const requestUrl = new URL(countEndpoint)
    if (trackerUrl.origin !== requestUrl.origin || trackerUrl.pathname !== requestUrl.pathname) return

    // count.js includes location.search as a separate field even with an explicit
    // path. Build the request from fixed metadata and vetted tracker fields.
    requestUrl.searchParams.set('p', hit.path)
    requestUrl.searchParams.set('t', hit.title)
    if (hit.referrer) requestUrl.searchParams.set('r', hit.referrer)
    if (hit.event) requestUrl.searchParams.set('e', 'true')
    for (const key of ['s', 'b']) {
      const value = trackerUrl.searchParams.get(key)
      if (value && /^\d{1,6}$/.test(value)) requestUrl.searchParams.set(key, value)
    }
    void window.fetch(requestUrl, {
      method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', keepalive: true,
    }).catch(() => {})
  } catch {
    // Analytics is optional even if storage, the script or transport fails.
  }
}

export function initializeAnalytics() {
  if (status !== 'idle') return
  status = 'disabled'
  if (!isProductionPage()) return
  try {
    const { hash } = window.location
    if (hash === '#analytics-off') window.localStorage.setItem(optOutKey, '1')
    if (hash === '#analytics-on') window.localStorage.removeItem(optOutKey)
  } catch {
    return
  }
  if (!canTrack()) return

  status = 'loading'
  const load = () => {
    if (!canTrack()) {
      status = 'disabled'
      pending.clear()
      return
    }
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://gc.zgo.at/count.js'
    script.referrerPolicy = 'no-referrer'
    script.dataset.goatcounter = countEndpoint
    script.dataset.goatcounterSettings = JSON.stringify({ no_onload: true, no_events: true })
    script.addEventListener('load', () => {
      const tracker = (window as TrackerWindow).goatcounter
      status = typeof tracker?.url === 'function' && typeof tracker.filter === 'function' ? 'ready' : 'disabled'
      if (status === 'ready') {
        send()
        for (const event of pending) send(event)
      }
      pending.clear()
    }, { once: true })
    script.addEventListener('error', () => {
      status = 'disabled'
      pending.clear()
    }, { once: true })
    document.head.append(script)
  }
  if (document.visibilityState === 'visible') load()
  else {
    const whenVisible = () => {
      if (document.visibilityState !== 'visible') return
      document.removeEventListener('visibilitychange', whenVisible)
      load()
    }
    document.addEventListener('visibilitychange', whenVisible)
  }
}

/** At most one submission per allowlisted event per document. */
export function trackAnalyticsEvent(event: AnalyticsEvent) {
  if ((status !== 'loading' && status !== 'ready')
    || typeof event !== 'string' || !Object.hasOwn(titles, event) || seen.has(event)) return
  seen.add(event)
  if (status === 'loading') pending.add(event)
  else queueMicrotask(() => send(event))
}
