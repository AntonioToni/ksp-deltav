// Run from the repository root against an unmodified local production build.
// A fresh browser profile per size. The synthetic fixture lives only there.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { attachmentFixture, readAttached } from '../../../e2e/fixtures/attachedPlans.ts'
import { anchorReleases, openRedHorizon, releaseTitle, releaseUT } from '../../../e2e/fixtures/deploymentReleases.ts'
import { button, career } from '../../../e2e/fixtures/timeline.ts'
import { showNetworkView } from '../../../e2e/helpers/networkWorkspace.ts'
import { showSignalsView } from '../../../e2e/helpers/signalsWorkspace.ts'

const output = process.argv[2]
const calendar = process.argv.includes('--calendar')
const detail = calendar || process.argv.includes('--detail')
await mkdir(output, { recursive: true })
const baseURL = 'http://127.0.0.1:4218'

async function seed(page) {
  await attachmentFixture(page)
  const data = career()
  data.name = 'Red Horizon'
  const [duna, mun, , station] = data.missions
  duna.events = []
  data.missions = [duna]
  if (calendar) {
    // Additional manual interventions only in the disposable review campaign.
    // Relative to Kerbin Y2 D1 00:00. The two tests overlap for 12 minutes.
    const year = 426 * 21600
    const action = ({ id, revision }, title, minute, duration) => ({
      id, revision, title, utS: year + minute * 60, durationS: duration * 60,
      intervention: true, priority: 'normal', status: 'planned', notes: '', provenance: { kind: 'manual' },
    })
    duna.span = { startUT: year - 40 * 60, endUT: year + 185 * 60 }
    mun.events = [action(mun.events[0], 'Relay check', 25, 22), action(mun.events[1], 'Orbit trim', 105, 9)]
    station.events = [action(station.events[0], 'Antenna test', 35, 23), action(station.events[1], 'Downlink', 120, 9)]
    data.missions.push(mun, station)
  }
  await page.evaluate(async ({ data, ut }) => {
    const { state, plans, storage, stock: { stockPack: pack }, refs, orbits, campaign: { campaigns } } = window.AttachmentFixture
    const mission = {
      ...state.defaultMission(pack, true), startId: 'stock:kerbin:orbit', endId: 'stock:duna:orbit',
      waypointIds: ['stock:mun:orbit'], redundancy: 10,
    }
    const radio = state.defaultRadio(pack.id)
    const body = pack.bodies.find(b => b.id === 'stock:duna')
    const relay = state.defaultRelay(body, refs.createPlanetaryReferenceResolver(pack).relayPreset(body.id), radio)
    const signals = state.defaultSignals(orbits.getSignalOrbitalCatalog(pack).bodies, pack.transferHubBodyId, body.id, 'date')
    signals.receivingEndpoint = 'a'
    signals.savedADraft.selection = 'dsn:dsn3'
    signals.ut = signals.windowUT = String(ut)
    const source = { mission, relay, signals, radio }
    const draft = await plans.captureWorkingDraft(source)
    if (draft.status !== 'valid') throw Error('Invalid capture fixture')
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const current = await db.read()
      if (current.present || (await db.write(current, draft.value)).status !== 'saved') throw Error('Expected fresh profile')
    } finally { db.close() }
    const backup = await campaigns.inspect(JSON.stringify({ kind: 'ksp-deltav-campaign', version: 1, campaign: data }))
    if (backup.status !== 'ok' || (await backup.value.commit()).status !== 'ok') throw Error('Campaign restore failed')
  }, { data, ut: releaseUT[0] })
  return data
}

async function capture(browser, mobile) {
  const page = await browser.newPage({
    baseURL, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: detail ? 3 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort())
  const click = name => button(page, name).click()
  async function shot(name) {
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.fonts.ready)
    const file = (mobile ? 'phone-' : 'desktop-') + name + '.png'
    await page.screenshot({ path: join(output, file), animations: 'disabled', scale: detail ? 'device' : 'css' })
    console.log(file)
  }
  const data = await seed(page)
  await page.goto('/')
  await button(page, 'Show breakdown').waitFor()
  await expect(page.getByTestId('route-total')).toHaveText('4,345 m/s')
  await shot('mission')
  if (detail) {
    // Capture only the highlighted paths and their nodes in situ, preserving
    // the real SVG geometry. Omit unrelated branches from the teaching image.
    const ids = await page.locator('[data-route-edge]').evaluateAll(edges =>
      [...new Set(edges.flatMap(edge => [edge.dataset.from, edge.dataset.to]))])
    if (!ids.includes('stock:mun:orbit') || !ids.includes('stock:duna:orbit')) throw Error('Route changed')
    const omitted = ids.map(id => ':not([data-node-id="' + id + '"])').join('')
    const sheet = await page.addStyleTag({ content:
      '[data-connection-id], [data-body-label], [data-node-id]' + omitted + ', [data-aerobraking-edge] { visibility: hidden }' })
    await shot('path')
    console.log(await page.locator('[data-route-edge]').evaluateAll(edges =>
      edges.map(edge => [edge.dataset.from,edge.dataset.to,edge.getBoundingClientRect().toJSON()])))
    await sheet.evaluate(style => style.remove())
  }
  if (calendar) {
    const target = page.locator('[data-node-id="stock:duna:orbit"]')
    if (mobile) {
      await page.locator('[data-map-actions]').tap()
      await target.tap()
    } else await target.click({ button: 'right' })
    const panel = page.locator('[data-context-panel]')
    await expect(panel).toHaveAccessibleName('Duna low orbit')
    await shot('actions')
    await click('Close actions')
    await expect(panel).toHaveCount(0)
  }
  await click('Stops (1)')
  await button(page, 'Done').waitFor()
  await shot('stops')
  await click('Done')
  await click('Show breakdown')
  await button(page, 'Add to Timeline').waitFor()
  await shot('maneuvers')
  await click('Add to Timeline')
  const review = page.getByRole('dialog', { name: 'Add to Timeline' })
  await review.getByLabel('Campaign', { exact: true }).selectOption(data.id)
  await review.getByLabel('Mission', { exact: true }).selectOption(data.missions[0].id)
  for (const name of ['Network & Deployment', 'Signals']) await review.getByRole('checkbox', { name, exact: true }).check()
  await expect(button(page, 'Add plan')).toBeEnabled()
  await shot('review')
  await click('Add plan')
  await button(page, 'Stay here').waitFor()
  await shot('saved')
  await click('Stay here')
  await page.goto('/bodies')
  if (mobile) await click('Find body')
  if (detail) {
    await page.getByRole('searchbox', { name:'Search bodies' }).fill('Duna')
    await page.locator('[data-body-id="stock:duna"]').waitFor()
    await shot('search')
  }
  await page.locator('[data-body-id="stock:duna"]').click()
  await page.getByRole('article').getByRole('heading', { name: 'Duna', exact: true }).waitFor()
  await shot('bodies')
  await page.goto('/network-deployment')
  await showNetworkView(page, 'Network')
  await shot('network')
  await showNetworkView(page, 'Deployment')
  await page.getByTestId('relay-release-interval').waitFor()
  await shot('deployment')
  await page.goto('/signals')
  await showSignalsView(page, 'Analysis')
  await page.getByTestId('signal-orbit-map').waitFor()
  await shot('signals')
  await showSignalsView(page, 'Results')
  await shot('results')
  await openRedHorizon(page)
  if (calendar) {
    await click('Manual reference time')
    const clock = page.getByRole('dialog')
    await clock.getByLabel('Year').fill('1')
    await clock.getByLabel('Day', { exact: true }).fill('426')
    await clock.getByLabel('Time', { exact: true }).fill('05:30')
    await clock.getByLabel(/Preparation before/).fill('5')
    await click('Apply')
    await expect(button(page, 'Prep 5 min')).toBeVisible()
  }
  await click('Attached plans')
  await click('Schedule releases')
  await anchorReleases(page)
  await expect(button(page, 'Add 3 releases')).toBeEnabled()
  await shot('schedule')
  await click('Add 3 releases')
  await click('View Agenda')
  const event = page.locator('.queue [data-event]').filter({ hasText: releaseTitle(1) })
  await event.waitFor()
  if (calendar) {
    const { campaign } = await readAttached(page, data.id)
    expect(campaign.missions[0].events.map(e => e.utS)).toEqual([...releaseUT])
    await expect(page.locator('.queue .warn')).toHaveText(['12 min overlap', '12 min overlap'])
  }
  await shot('agenda')
  await event.click()
  await button(page, 'Inspect Signals').waitFor()
  await shot('event')
  if (calendar && mobile) {
    // Tall art source for one continuous Agenda + partial details crop.
    // The true 390 × 844 event view above shows only one row above the sheet.
    await page.setViewportSize({ width: 390, height: 1464 })
    await expect(page.locator('.queue .warn').last()).toBeInViewport({ ratio: 1 })
    await shot('selected')
    await page.setViewportSize({ width: 390, height: 844 })
  }
  await click('Inspect Signals')
  await expect(page.locator('.inspection-strength')).toHaveText('98.65%')
  await page.getByTestId('signal-orbit-map').waitFor()
  await shot('inspection')
  await click('Return to Timeline')
  await click('Locate')
  await page.locator('.marker').first().waitFor()
  await shot('located')
  if (calendar && !mobile) {
    await click('Close event details')
    await click('Fit Duna Expedition')
    const plot = page.locator('.gantt')
    await expect(plot).toHaveAttribute('data-span', '13500')
    await expect(plot.locator('.marker.warn')).toHaveCount(2)
    await expect(plot.locator('.collision')).toHaveCount(1)
    await shot('chart')
    const first = plot.locator('.marker').filter({ hasText: releaseTitle(1) })
    await first.click()
    await expect(button(page, 'Inspect Signals')).toBeEnabled()
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await shot('selected')

    // A native, closer chart crop for the wider teaching slide. Pan the
    // window slightly so the third release label fits in the narrower plot.
    await click('Close event details')
    await page.setViewportSize({ width: 1120, height: 765 })
    const lane = plot.locator('.track[data-lane]').first()
    const { x, y, width, height } = await lane.boundingBox()
    await page.mouse.move(x + width / 2, y + height / 4)
    await page.mouse.down()
    await page.mouse.move(x + width / 2 - 28, y + height / 4, { steps: 4 })
    await page.mouse.up()
    const labels = plot.locator('.marker > span > span')
    await expect(labels).toHaveCount(7)
    await expect.poll(() => labels.evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth))).toBe(true)
    await shot('close')
  }
  await page.close()
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  await capture(browser, false)
  await capture(browser, true)
} finally { await browser.close() }
