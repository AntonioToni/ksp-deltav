import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const appOrigin = 'https://antoniotoni.github.io'
const path = '/ksp-deltav/'
const scriptUrl = 'https://gc.zgo.at/count.js'
const countUrl = 'https://ksp-deltav.goatcounter.com/count'
const fakeTracker = `
  const script = document.currentScript
  const settings = JSON.parse(script.dataset.goatcounterSettings)
  window.goatcounter = {
    filter: () => false,
    url: hit => script.dataset.goatcounter + '?' + new URLSearchParams({
      p: hit.path, t: hit.title, r: hit.referrer, e: hit.event,
      q: location.search, s: screen.width, b: 0
    })
  }
  if (!settings.no_onload) throw new Error('Automatic pageview enabled')
`

async function simulatedSite(page: Page, localBase: string, blocked = false) {
  const requests: URL[] = []
  const scripts: string[] = []
  // Intercept every network request before navigating, including the real
  // production origin. Never forward a tracker request to the network.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.href === scriptUrl) {
      scripts.push(url.href)
      return blocked ? route.abort('blockedbyclient') : route.fulfill({ contentType: 'application/javascript', body: fakeTracker })
    }
    if (url.origin + url.pathname === countUrl) {
      requests.push(url)
      return route.fulfill({ status: 204 })
    }
    if (url.origin === appOrigin && url.pathname.startsWith(path)) {
      const relative = url.pathname.slice(path.length)
      if (relative === '' || relative.startsWith('assets/')) {
        const response = await page.request.get(new URL(relative, localBase).href)
        return route.fulfill({ response })
      }
    }
    return route.abort()
  })
  return { requests, scripts }
}

test('sends one allowlisted visit and deduplicated actions on simulated production', async ({ page, baseURL }, testInfo) => {
  test.skip(testInfo.config.metadata.pagesDeployment !== true, 'requires production JavaScript')
  const { requests, scripts } = await simulatedSite(page, baseURL!)
  // Explicitly override the webdriver guard inside the fully intercepted fixture.
  const pack = JSON.parse(await readFile(new URL('../docs/examples/custom-pack.json', import.meta.url), 'utf8'))
  const storedPack = JSON.stringify({ version: 1, packs: [{ ...pack, id: 'private-pack', name: 'Private custom planet pack' }] })
  await page.addInitScript(saved => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false })
    Object.defineProperty(document, 'referrer', { get: () => 'https://example.org/private?tag=private#private' })
    localStorage.setItem('ksp-deltav:relay-planner-mode', 'advanced')
    localStorage.setItem('ksp-deltav:custom-packs:v1', saved)
  }, storedPack)
  await page.goto(`${appOrigin}${path}?mission=private#private`)
  await expect.poll(() => requests.map(url => url.searchParams.get('p'))).toEqual([path])

  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) await page.locator(`[data-node-id="${id}"]`).press('Enter')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await page.getByRole('slider', { name: 'Delta-V reserve' }).press('End')
  await page.getByRole('button', { name: 'Round trip', exact: true }).click()
  await page.getByRole('button', { name: 'Show breakdown', exact: true }).click()
  await page.getByRole('button', { name: 'Hide breakdown', exact: true }).click()
  await page.getByRole('button', { name: 'Return only', exact: true }).click()
  await page.getByRole('button', { name: 'Stops (0)', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Landing & Capture', exact: true }).click()
  await page.keyboard.press('Escape')
  const relays = page.getByRole('button', { name: 'CommNet relay planner', exact: true })
  await relays.click()
  const relay = page.getByRole('dialog', { name: 'CommNet relay planner' })
  for (const name of ['Network', 'Deployment', 'Body data', 'Signals', 'Network']) {
    await relay.getByRole('tab', { name, exact: true }).click()
  }
  await relay.getByRole('button', { name: 'Close relay planner' }).click()
  await relays.click()
  await relay.getByRole('button', { name: 'Close relay planner' }).click()
  await page.getByRole('button', { name: 'OPM', exact: true }).click()
  const packsButton = page.getByRole('button', { name: 'Custom planet packs', exact: true })
  const packs = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await packsButton.click()
  await packs.getByRole('tab', { name: 'Add-ons' }).click()
  await packs.getByRole('button', { name: 'Use OPM + Kcalbeloh', exact: true }).click()
  await page.getByRole('button', { name: 'Stock', exact: true }).click()
  await page.getByRole('button', { name: 'RSS', exact: true }).click()
  await packsButton.click()
  await packs.getByRole('tab', { name: 'Custom packs' }).click()
  await packs.getByRole('button', { name: 'Use Private custom planet pack', exact: true }).click()
  await page.getByRole('button', { name: 'Model assumptions and data sources', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Privacy & analytics' })).toHaveAttribute('href', /docs\/PRIVACY\.md$/)

  const eventPaths = [
    'system-stock', 'mission-calculated', 'mission-one-way', 'mission-round-trip', 'mission-return-only',
    'mission-breakdown-opened', 'mission-stops-opened', 'landing-capture-opened',
    'relays-opened', 'relays-network', 'relays-deployment', 'relays-body-data', 'relays-signals',
    'system-opm', 'system-opm-kcalbeloh', 'system-stock-kcalbeloh', 'system-rss', 'system-custom',
  ]
  await expect.poll(() => requests.map(url => url.searchParams.get('p')).sort()).toEqual([path, ...eventPaths].sort())
  expect(scripts).toEqual([scriptUrl])
  const visit = requests.find(url => url.searchParams.get('p') === path)!
  expect(visit.searchParams.get('r')).toBe('https://example.org')
  expect(visit.searchParams.has('e')).toBe(false)
  for (const hit of requests) {
    expect(hit.href.toLowerCase()).not.toContain('private')
    expect([...hit.searchParams.keys()].every(key => ['p', 't', 'r', 's', 'b', 'e'].includes(key))).toBe(true)
    if (hit !== visit) {
      expect(hit.searchParams.get('e')).toBe('true')
      expect(hit.searchParams.has('r')).toBe(false)
    }
  }
})

test('honors webdriver, supports browser opt-out and keeps the app usable without the tracker', async ({ page, baseURL }, testInfo) => {
  test.skip(testInfo.config.metadata.pagesDeployment !== true, 'requires production JavaScript')
  const { requests, scripts } = await simulatedSite(page, baseURL!, true)
  await page.goto(appOrigin + path)
  await expect(page.getByRole('heading', { name: 'KSP DeltaV Planner' })).toBeVisible()
  expect(scripts).toHaveLength(0)

  await page.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }) })
  await page.goto(`${appOrigin}${path}?privacy=1#analytics-off`)
  await expect(page.getByRole('heading', { name: 'KSP DeltaV Planner' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ksp-deltav:analytics-opt-out'))).toBe('1')
  await page.goto(appOrigin + path)
  await expect(page.getByRole('heading', { name: 'KSP DeltaV Planner' })).toBeVisible()
  expect(scripts).toHaveLength(0)

  await page.goto(`${appOrigin}${path}?privacy=1#analytics-on`)
  await expect(page.getByRole('heading', { name: 'KSP DeltaV Planner' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ksp-deltav:analytics-opt-out'))).toBeNull()
  await page.goto(appOrigin + path)
  await expect.poll(() => scripts.length).toBe(1)
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) await page.locator(`[data-node-id="${id}"]`).press('Enter')
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  expect(requests).toHaveLength(0)
})
