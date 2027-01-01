import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { returningPlayerState } from './fixtures/returningPlayer'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import { setBreakdown } from './helpers/breakdownDisclosure'
import { itineraryDirection, itineraryPanel } from './helpers/itinerary'
import { showNetworkView } from './helpers/networkWorkspace'
import { showSignalsView } from './helpers/signalsWorkspace'

const button = (root: Page | Locator, name: string) => root.getByRole('button', { name, exact: true })
const trigger = (root: Page | Locator, body: string) => button(root, `Body information for ${body}`)
const summary = (page: Page, body: string) => page.getByRole('dialog', { name: `Body information for ${body}`, exact: true })
const reader = (page: Page) => page.getByRole('dialog', { name: 'Body library', exact: true })
const details = (page: Page) => reader(page).getByRole('article', { name: 'Body details' })
const map = (page: Page) => page.getByTestId('signal-orbit-map')
const time = (page: Page) => page.getByTestId('signal-inspection')
const scroll = (panel: Locator) => panel.evaluate(element => element.scrollTop)

async function choose(page: Page, label: string, value: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
}

async function viewDetails(page: Page, body: string) {
  const panel = summary(page, body)
  await expect(panel).toBeVisible()
  await button(panel, 'View full body details').click()
  await expect(panel).toBeHidden()
  await expect(details(page).getByRole('heading', { name: body, exact: true })).toBeVisible()
}

async function visitIke(page: Page) {
  await viewDetails(page, 'Duna')
  await button(details(page), 'Ike').click()
  await expect(details(page).getByRole('heading', { name: 'Ike', exact: true })).toBeVisible()
}

async function leaveReader(page: Page, host: string, source: Locator) {
  await button(reader(page), 'Return to ' + host).click()
  await expect(reader(page)).toBeHidden()
  await expect(source).toBeFocused()
  await expect(source).toHaveAttribute('aria-expanded', 'false')
}

// Save real UI edits once per group. Each case restores its own browser
// context and still performs all transient interactions on the live planner.
function fromWorkingPlan(prepare: (page: Page) => Promise<void>, returningPlayer = false) {
  let saved: Awaited<ReturnType<BrowserContext['storageState']>> | undefined
  test.beforeAll(async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, storageState: returningPlayer ? returningPlayerState(baseURL) : undefined })
    try {
      await prepare(page)
      saved = await page.context().storageState({ indexedDB: true })
    } finally {
      await page.close()
    }
  })
  test.use({
    storageState: async ({ baseURL }, provide) => {
      if (saved) expect(saved.origins.map(entry => entry.origin)).toContain(new URL(baseURL!).origin)
      await provide(saved)
    },
  })
}

test.describe('Dated Duna link', () => {
  fromWorkingPlan(async page => {
    await page.goto('/signals')
    await map(page).waitFor()
    await showSignalsView(page, 'Setup')
    await choose(page, 'Receiver body', 'Jool')
    await expect(page.getByRole('combobox', { name: 'Receiver body', exact: true })).toContainText('Jool')
    await choose(page, 'Receiver body', 'Duna')
    await choose(page, 'Duna antenna', 'HG-5')
    await showSignalsView(page, 'Analysis')
    await page.getByRole('tab', { name: 'Enter date' }).click()
    await page.getByRole('textbox', { name: 'Universal time' }).fill('654321.25')
    await button(page, 'Apply date').click()
    await page.getByRole('tab', { name: 'Timeline' }).click()

    await expect(time(page)).toHaveAttribute('data-parameter', '654321.25')
    await expect.poll(async () => (await working(page))?.draft.inputs.signals)
      .toMatchObject({ bId: 'stock:duna', ut: '654321.25' })
  })

  async function pendingSignalPlacement(page: Page) {
    await page.goto('/signals')
    await map(page).waitFor()
    await showSignalsView(page, 'Analysis')
    await expect(page.getByRole('tab', { name: 'Timeline' })).toHaveAttribute('aria-selected', 'true')
    await choose(page, 'Time window', '30 days')
    await expect(time(page)).toHaveAttribute('data-parameter', '654321.25')
    await expect(page.getByTestId('signal-exact-time')).toHaveAttribute('data-ut', '654321.25')
    await button(page, 'System').click()
    await button(page, 'Zoom in').click()
    await map(page).press('ArrowRight')
    const marker = button(map(page), 'Inspect Duna')
    await button(map(page), 'Inspect Kerbin').press('Enter')
    await expect(trigger(page, 'Kerbin')).toBeVisible()
    await marker.press('Enter')
    await expect(marker).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Place orbital relay').click()
    const radius = page.getByRole('textbox', { name: 'Orbital radius (Gm)' })
    const angle = page.getByRole('textbox', { name: 'Orbital angle (°)' })
    await radius.fill('17.00')
    await angle.fill('-90.0')
    await expect(button(page, 'Confirm relay')).toBeEnabled()
    const info = trigger(page, 'Duna')
    await expect(info).toHaveAttribute('aria-haspopup', 'dialog')
    await info.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const panel = page.getByRole('region', { name: 'Signal analysis' })
    const state = async () => ({
      camera: await map(page).getAttribute('data-camera'),
      inspection: await time(page).evaluate(el => ({ ...el.dataset })),
      marker: await marker.evaluate(el => ({ ...el.dataset })),
      preview: await page.getByTestId('orbital-relay-preview').evaluate(el => ({ ...el.dataset })),
      top: await scroll(panel),
    })
    // Wait for the selected window to be sampled before comparing panel scroll.
    await expect(page.getByTestId('signals-strength-chart').locator('[data-signal-curve="with-occlusion"]')).toHaveAttribute('d', /^M/)
    const before = await state()
    await expect.poll(async () => (await working(page))?.draft.inputs.signals?.ut).toBe('654321.25')
    const saved = await working(page)
    const unchanged = async () => {
      await expect(info).toBeFocused()
      await expect(marker).toHaveAttribute('aria-pressed', 'true')
      await expect(map(page)).toHaveAttribute('data-scope', 'system')
      await expect(radius).toHaveValue('17.00')
      await expect(angle).toHaveValue('-90.0')
      await expect(button(page, 'Confirm relay')).toBeEnabled()
      await expect(page.getByRole('combobox', { name: 'Time window' })).toContainText('30 days')
      expect(await state()).toEqual(before)
      expect(await working(page)).toEqual(saved)
    }

    return { info, panel, unchanged }
  }

  test('Signals keeps a dated System view, selection and pending coordinates while inspecting Ike', async ({ page, hasTouch }) => {
    const { info, unchanged } = await pendingSignalPlacement(page)
    if (hasTouch) await info.tap()
    else await info.click()
    await visitIke(page)
    await expect(page).toHaveURL(/\/signals$/)
    await leaveReader(page, 'Signals', info)
    await unchanged()
  })

  test('Signals keeps a dated placement draft through Escape and backdrop dismissal', async ({ page, hasTouch }) => {
    const { info, panel, unchanged } = await pendingSignalPlacement(page)
    await info.press('Space')
    await expect(summary(page, 'Duna')).toBeVisible()
    await page.keyboard.press('Escape')
    await unchanged()

    // The backdrop covers a real, pickable part of the map during this gesture.
    const box = (await map(page).boundingBox())!
    const outside = { x: box.x + 22, y: Math.max(box.y + 22, (await panel.boundingBox())!.y + 22) }
    expect(outside.y).toBeLessThan(box.y + box.height)
    await info.click()
    const dialog = summary(page, 'Duna')
    await expect(dialog).toBeVisible()
    const bounds = (await dialog.boundingBox())!
    expect(outside.x < bounds.x || outside.y < bounds.y || outside.x > bounds.x + bounds.width).toBe(true)
    if (hasTouch) await page.touchscreen.tap(outside.x, outside.y)
    else {
      await page.mouse.move(outside.x, outside.y)
      await page.mouse.wheel(0, -120)
      await page.mouse.click(outside.x, outside.y)
    }
    await expect(dialog).toBeHidden()
    await unchanged()
  })
})

test('Signals keeps gestures on the map and resumes playback only on explicit Play', async ({ page, hasTouch }) => {
  await page.goto('/signals')
  const canvas = map(page)
  await canvas.waitFor()
  const box = (await canvas.boundingBox())!
  const x = Math.round(box.x + box.width / 2)
  const y = Math.round(box.y + 32)
  const initial = await canvas.getAttribute('data-camera')
  if (hasTouch) {
    const session = await page.context().newCDPSession(page)
    const pair = (spread: number) => [{ x: x - spread, y, id: 1 }, { x: x + spread, y, id: 2 }]
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair(20) })
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pair(45) })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 25, y + 20, { steps: 5 })
    await page.mouse.up()
  }
  await expect(canvas).not.toHaveAttribute('data-camera', initial!)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const camera = await canvas.getAttribute('data-camera')
  await button(page, 'Play').click()
  await expect(time(page)).toHaveAttribute('data-playing', 'true')
  await expect(time(page)).not.toHaveAttribute('data-parameter', '0')
  const info = trigger(page, 'Duna')
  await info.press('Enter')
  await expect(summary(page, 'Duna')).toBeVisible()
  await expect(time(page)).toHaveAttribute('data-playing', 'false')
  const paused = await time(page).getAttribute('data-parameter')
  await button(summary(page, 'Duna'), 'Close').click()
  await expect(info).toBeFocused()
  await expect(time(page)).toHaveAttribute('data-playing', 'false')
  await expect(time(page)).toHaveAttribute('data-parameter', paused!)
  await expect(canvas).toHaveAttribute('data-camera', camera!)
  await button(page, 'Play').click()
  await expect(time(page)).not.toHaveAttribute('data-parameter', paused!)
})

test.describe('Round trip to Duna', () => {
  async function addStop(page: Page, stops: Locator, name: string) {
    await stops.getByRole('combobox', { name: 'Choose a stop' }).fill(name)
    await page.getByRole('option', { name, exact: true }).click()
    await button(stops, 'Add stop').click()
  }

  fromWorkingPlan(async page => {
    await page.goto('/')
    const node = (id: string) => page.locator(`[data-node-id="stock:${id}:surface"]`)
    await node('kerbin').press('Enter')
    await node('duna').press('Enter')
    await button(page, 'Round trip').click()
    await page.getByRole('slider', { name: 'Delta-V reserve' }).press('End')
    await button(page, 'Stops (0)').click()
    const stops = page.getByRole('dialog', { name: 'Mission stops' })
    await addStop(page, stops, 'Mun surface')
    await addStop(page, stops, 'Minmus low orbit')
    await button(stops, 'Done').click()
    await expect.poll(async () => (await working(page))?.draft.inputs.mission?.waypointIds)
      .toEqual(['stock:mun:surface', 'stock:minmus:orbit'])
    await expect.poll(async () => (await working(page))?.draft.inputs.mission)
      .toMatchObject({ missionMode: 'round-trip', redundancy: 100, endId: 'stock:duna:surface' })
  }, true)

  async function openMissionStops(page: Page, zoom = false) {
    await page.goto('/')
    await expect(page.getByRole('slider', { name: 'Delta-V reserve' })).toHaveAttribute('aria-valuenow', '100')
    if (zoom) await button(page, 'Zoom in').click()
    await button(page, 'Stops (2)').click()
    const stops = page.getByRole('dialog', { name: 'Mission stops' })
    await expect(stops).toBeVisible()
    return stops
  }

  test('Mission keeps the active stop pick and camera through Escape and a visit to Ike', async ({ page }) => {
    const stops = await openMissionStops(page, true)
    await button(stops, 'Select stop on map').click()
    await expect(stops).toBeHidden()
    const view = page.locator('svg[data-map-presentation]')
    const camera = await view.getAttribute('viewBox')
    const info = trigger(page, 'Duna')
    await info.press('Enter')
    await expect(summary(page, 'Duna')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(info).toBeFocused()
    await expect(button(page, 'Cancel stop selection')).toBeVisible()
    await info.press('Space')
    await visitIke(page)
    await leaveReader(page, 'Mission', info)
    await expect(stops).toBeHidden()
    await expect(button(page, 'Cancel stop selection')).toBeVisible()
    await expect(view).toHaveAttribute('viewBox', camera!)
    await page.keyboard.press('Escape')
    await expect(stops).toBeVisible()
  })

  test('Mission keeps the exact repeated visit, chronological breakdown and totals', async ({ page }) => {
    const stops = await openMissionStops(page)
    await addStop(page, stops, 'Mun surface')
    await button(stops, 'Done').click()
    const total = await page.getByTestId('route-total').innerText()
    await setBreakdown(page, true)
    const visits = trigger(itineraryDirection(page, 'Outbound'), 'Mun')
    await expect(visits).toHaveCount(2)
    const second = visits.nth(1)
    await second.scrollIntoViewIfNeeded()
    const ledger = itineraryPanel(page).locator('[data-results-scroll]')
    const before = { top: await scroll(ledger), labels: await ledger.innerText() }
    await second.press('Enter')
    await viewDetails(page, 'Mun')
    await leaveReader(page, 'Mission', second)
    await expect(visits).toHaveCount(2)
    expect({ top: await scroll(ledger), labels: await ledger.innerText() }).toEqual(before)
    await setBreakdown(page, false)
    await expect(page.getByTestId('route-total')).toHaveText(total)
    await expect(button(page, 'Stops (3)')).toBeVisible()
    await expect(page.getByRole('slider', { name: 'Delta-V reserve' })).toHaveAttribute('aria-valuenow', '100')
  })
})

test.describe('Ike constellation', () => {
  fromWorkingPlan(async page => {
    await page.goto('/network-deployment')
    await page.locator('[data-network-workspace]').waitFor()
    await showNetworkView(page, 'Setup')
    await choose(page, 'Relay body', 'Ike')
    await choose(page, 'Relay count', '4 relays')
    const altitude = page.getByLabel('Orbit altitude', { exact: true })
    await altitude.fill('250')
    await expect.poll(async () => (await working(page))?.draft.inputs.relay?.profiles.find(([id]) => id === 'stock:ike')?.[1])
      .toMatchObject({ altitude: '250' })
  })

  async function editIke(page: Page) {
    await showNetworkView(page, 'Setup')
    await button(page, 'Body data').click()
    await button(page, 'Edit in Advanced mode').click()
    const radius = page.getByLabel('Body radius', { exact: true })
    await expect(radius).toHaveValue('130')
    await radius.fill('135')
    await expect.poll(async () => (await working(page))?.draft.inputs.relay?.profiles.find(([id]) => id === 'stock:ike')?.[1].radius).toBe('135')
    return radius
  }

  test('Network keeps deployment and the Ike radius draft', async ({ page }) => {
    await page.goto('/network-deployment')
    await page.locator('[data-network-workspace]').waitFor()
    const altitude = page.getByLabel('Orbit altitude', { exact: true })
    await showNetworkView(page, 'Deployment')
    await button(page, 'Higher carrier').click()
    await page.locator('[data-deployment-details] > summary').click()
    await showNetworkView(page, 'Network')
    await button(page, 'Rotate relays').click()
    const satellite = page.locator('[data-relay-satellite="0"]').first()
    const radius = await editIke(page)
    const saved = await working(page)
    expect(saved?.draft.inputs.relay).toMatchObject({ phase: 15, bodyId: 'stock:ike', deploymentMode: 'higher' })
    const rotation = await satellite.getAttribute('transform')
    const info = trigger(page, 'Ike')
    await info.click()
    await viewDetails(page, 'Ike')
    await expect(details(page)).toContainText(/130\s*km/)
    await expect(details(page)).toContainText(/135\s*km/)
    await button(details(page), 'Duna').click()
    await expect(details(page).getByRole('heading', { name: 'Duna', exact: true })).toBeVisible()
    await leaveReader(page, 'Network & Deployment', info)
    await expect(radius).toHaveValue('135')
    await expect(page.getByRole('combobox', { name: 'Celestial body' })).toContainText('Ike')
    await button(page, 'Back to constellation setup').click()
    await expect(altitude).toHaveValue('250')
    await expect(page.getByRole('combobox', { name: 'Relay count' })).toContainText('4 relays')
    await showNetworkView(page, 'Network')
    await expect(satellite).toHaveAttribute('transform', rotation!)
    await showNetworkView(page, 'Deployment')
    await expect(button(page, 'Higher carrier')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-deployment-details]')).toHaveJSProperty('open', true)
    expect(await working(page)).toEqual(saved)
  })

  test('Network restores the edited Ike radius and clears the difference', async ({ page }) => {
    await page.goto('/network-deployment')
    await page.locator('[data-network-workspace]').waitFor()
    const radius = await editIke(page)
    const info = trigger(page, 'Ike')
    await button(page, 'Restore preset').click()
    await expect(radius).toHaveValue('130')
    await info.click()
    await viewDetails(page, 'Ike')
    await expect(details(page)).toContainText(/130\s*km/)
    await expect(details(page)).not.toContainText(/135\s*km/)
    await leaveReader(page, 'Network & Deployment', info)
  })
})
