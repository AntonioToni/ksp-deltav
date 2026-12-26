import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const url = process.env.REVIEW_URL || 'http://127.0.0.1:4240/signals'
const output = process.env.REVIEW_OUTPUT || 'signals-review-captures'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const evidence = {}
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByLabel(name, { exact: true })
const views = page => page.getByRole('group', { name: 'Signals views' })

async function open(width, height, review = 'signals', touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url + (review ? '?review=' + review : ''))
  if (review) await expect(page.locator('[data-signals-review]')).toBeVisible()
  else await expect(page.getByRole('combobox', { name: 'Radio setup', exact: true })).toBeVisible()
  return page
}

async function view(page, name, touch = false) {
  if (await views(page).isVisible()) {
    const control = button(views(page), name)
    await (touch ? control.tap() : control.click())
    await expect(control).toHaveAttribute('aria-pressed', 'true')
  }
}

async function choose(page, fieldName, option) {
  await page.getByRole('combobox', { name: fieldName, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function shot(page, name) {
  await page.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready })
  await page.mouse.move(1, 1)
  const size = page.viewportSize()
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([size.width, size.height])
  for (const panel of await page.getByRole('region', { name: /^Signal (analysis|setup|results)$/ }).all()) {
    if (await panel.isVisible()) expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}

async function values(page, ids) {
  return Object.fromEntries(await Promise.all(ids.map(async id => {
    const element = page.getByTestId(id)
    await expect(element).toBeVisible()
    return [id, (await element.innerText()).replace(/\s+/g, ' ')]
  })))
}

const map = page => page.getByTestId('review-orbit-map')
const time = page => page.getByTestId('review-time-value')
const relay = (page, id) => map(page).getByRole('button', { name: 'Inspect Orbital relay ' + id, exact: true })
const currentUT = async page => Number(await time(page).getAttribute('data-ut'))
const position = page => page.getByTestId('review-position-details')
const units = ['signal-link-status', 'signal-distance', 'signal-strength']
const marker = async (item, axis) => Number(await item.getAttribute('data-' + axis + '-m'))
const chooseBody = (page, name) => choose(page, 'Receiver body', name)

async function enterDate(page) {
  await button(page.getByRole('group', { name: 'Inspection mode' }), 'In-game date').click()
  await expect(time(page)).toHaveAttribute('data-ut', /[0-9]/)
}

async function startPlacement(page, touch = false) {
  const place = button(page, 'Place relay')
  await (touch ? place.tap() : place.click())
  await expect(button(page, 'Place relay')).toHaveAttribute('aria-pressed', 'true')
}

async function numericPreview(page, radius, angle) {
  const show = page.locator('summary', { hasText: 'Enter radius and phase' })
  if (!await field(page, 'Radius (Gm)').isVisible()) await show.click()
  await field(page, 'Radius (Gm)').fill(String(radius))
  await field(page, 'Phase (°)').fill(String(angle))
  await button(page, 'Preview coordinates').click()
}

const topAnalysis = page => page.getByRole('region', { name: 'Signal analysis' }).evaluate(element => { element.scrollTop = 0 })
const revision = page => page.evaluate(async () => {
  const { WORKING_PLAN_DATABASE } = await import('/src/planning/workingPlanDatabase.ts')
  if (!(await indexedDB.databases()).some(db => db.name === WORKING_PLAN_DATABASE)) return null
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(WORKING_PLAN_DATABASE)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const request = db.transaction('working').objectStore('working').get('current')
      request.onsuccess = () => { resolve(request.result?.revision ?? null); db.close() }
      request.onerror = () => { reject(request.error); db.close() }
    }
  })
})

async function pointOnMap(page, centerName, anchorName, radiusM, angle) {
  await map(page).scrollIntoViewIfNeeded()
  const origin = map(page).getByRole('button', { name: 'Inspect ' + centerName, exact: true })
  const anchor = map(page).getByRole('button', { name: 'Inspect ' + anchorName, exact: true })
  const center = async item => {
    const bounds = await item.locator('circle').first().boundingBox()
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
  }
  const [a, b, deltaX, deltaY] = await Promise.all([center(origin), center(anchor), marker(anchor, 'x'), marker(anchor, 'y')])
  const pixelsPerM = Math.hypot(a.x - b.x, a.y - b.y) / Math.hypot(deltaX - await marker(origin, 'x'), deltaY - await marker(origin, 'y'))
  return { x: a.x + Math.cos(angle) * radiusM * pixelsPerM, y: a.y - Math.sin(angle) * radiusM * pixelsPerM }
}

async function setSystem(page, id, label) {
  const selector = button(page, 'Planetary system, planet packs & add-ons')
  await selector.click()
  await page.locator('[role="menuitemradio"][data-base-system="' + id + '"]').click()
  const confirm = page.getByRole('alertdialog', { name: /^Switch to / })
  await expect(confirm.or(selector).first()).toBeVisible()
  if (await confirm.isVisible()) await button(confirm, 'Switch system').click()
  await expect(selector).toHaveAccessibleDescription(label)
}

try {
  await mkdir(output, { recursive: true })
  let directBaseline
  for (const variant of ['signals-map', 'signals']) {
    const page = await open(1440, 900, variant)
    await chooseBody(page, 'Duna')
    await expect(map(page)).toBeInViewport({ ratio: .85 })
    const displayed = await values(page, units)
    if (variant === 'signals-map') directBaseline = displayed
    else expect(displayed).toEqual(directBaseline)
    await shot(page, variant === 'signals-map' ? 'orbital-before-1440' : 'orbital-after-1440')
    await page.close()
  }
  evidence.stock = directBaseline

  const blocked = await open(1440, 900)
  await chooseBody(blocked, 'Duna')
  await button(blocked, 'Advanced').click()
  await choose(blocked, 'Signal geometry', 'Circular reference orbits')
  await button(blocked, 'Inspect sampled blockage').click()
  await expect(blocked.getByTestId('signal-link-status')).toContainText('Blocked by Kerbol')
  await expect(blocked.getByText('Within range in sampled model')).toBeVisible()
  evidence.blocked = await values(blocked, units)
  await button(blocked, 'Fit communication path').click()
  await shot(blocked, 'orbital-blocked-1440')
  await blocked.close()

  const desktop = await open(1920, 1080)
  await chooseBody(desktop, 'Duna')
  await startPlacement(desktop)
  await button(desktop, 'Switch to in-game date').click()
  const epoch = await currentUT(desktop)
  const coordinate = await pointOnMap(desktop, 'Kerbol', 'Kerbin', 17e9, .8)
  await desktop.mouse.click(coordinate.x, coordinate.y)
  await expect(desktop.getByTestId('relay-placement-preview')).toBeVisible()
  await expect(relay(desktop, 1)).toHaveCount(0)
  await desktop.keyboard.press('Escape')
  await expect(desktop.getByTestId('relay-placement-preview')).toHaveCount(0)
  await startPlacement(desktop)
  await desktop.mouse.click(coordinate.x, coordinate.y)
  await button(desktop, 'Confirm relay').click()
  await expect(relay(desktop, 1)).toHaveAttribute('data-epoch', String(epoch))
  await expect(desktop.getByTestId('signal-strength')).toHaveCount(0)
  const relayRadius = Math.hypot(await marker(relay(desktop, 1), 'x'), await marker(relay(desktop, 1), 'y'))
  expect(Math.abs(relayRadius - 17e9)).toBeLessThan(3e8)
  await button(desktop, 'System').click()
  await startPlacement(desktop)
  const outer = await pointOnMap(desktop, 'Kerbol', 'Kerbin', 45e9, 2.45)
  await desktop.mouse.click(outer.x, outer.y)
  await expect(button(desktop, 'Confirm relay')).toBeEnabled()
  await button(desktop, 'Confirm relay').click()
  const outerRadius = Math.hypot(await marker(relay(desktop, 2), 'x'), await marker(relay(desktop, 2), 'y'))
  expect(Math.abs(outerRadius - 45e9)).toBeLessThan(7e8)
  await expect(map(desktop).locator('[data-link-state="unvalidated"]')).toHaveCount(3)
  const chain = desktop.getByTestId('orbital-review-chain')
  await expect(chain.getByRole('button')).toHaveCount(3)
  await chain.getByRole('button').first().press('Enter')
  await expect(map(desktop).locator('[data-review-hop="0"]')).toHaveAttribute('aria-pressed', 'true')
  await button(desktop, 'Orbital relay 2').click()
  expect(await relay(desktop, 1).getAttribute('data-period')).not.toBe(await relay(desktop, 2).getAttribute('data-period'))
  await choose(desktop, 'Orbital relay antenna', 'HG-5')
  await choose(desktop, 'Orbital relay antenna', 'Antenna array')
  await button(desktop.getByRole('dialog', { name: 'Relay antenna array' }), 'Apply').click()
  await expect(button(desktop, 'Edit array')).toBeVisible()
  await button(desktop, 'Move orbital relay earlier').click()
  await expect(map(desktop).locator('[data-review-hop="0"]')).toHaveAttribute('aria-label', /Orbital relay 2/)
  await button(desktop, 'Move orbital relay later').click()
  await button(desktop, 'Fit communication path').click()
  await topAnalysis(desktop)
  await shot(desktop, 'orbital-chain-1920')

  const before = await marker(relay(desktop, 1), 'x')
  const fit = await map(desktop).getAttribute('data-review-fit')
  await expect.poll(() => revision(desktop)).toBeTruthy()
  const saved = await revision(desktop)
  await button(desktop, 'Play').click()
  await expect.poll(() => currentUT(desktop)).toBeGreaterThan(epoch)
  await button(desktop, 'Pause').click()
  await expect(relay(desktop, 1)).not.toHaveAttribute('data-x-m', String(before))
  await expect(map(desktop)).toHaveAttribute('data-review-fit', fit)
  // Playback and inspection do not publish plan changes.
  expect(await revision(desktop)).toBe(saved)
  const newTime = await currentUT(desktop)
  await button(desktop, 'Previous inspection step').click()
  expect(await currentUT(desktop)).toBeLessThan(newTime)
  await button(desktop, 'Next inspection step').click()
  await expect(time(desktop)).toHaveAttribute('data-ut', String(newTime))

  const destination = await pointOnMap(desktop, 'Kerbol', 'Kerbin', 20e9, 1.3)
  const handle = await relay(desktop, 1).locator('circle').first().boundingBox()
  await desktop.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await desktop.mouse.down()
  await desktop.mouse.move(destination.x, destination.y, { steps: 6 })
  await desktop.mouse.up()
  await expect(button(desktop, 'Apply orbit')).toBeEnabled()
  await expect(relay(desktop, 1)).toHaveAttribute('data-epoch', String(epoch))
  await button(desktop, 'Apply orbit').click()
  await expect(relay(desktop, 1)).toHaveAttribute('data-epoch', String(newTime))
  await expect(relay(desktop, 2)).toHaveAttribute('data-epoch', String(epoch))
  await expect(map(desktop)).toHaveAttribute('data-review-fit', fit)
  evidence.chain = { placementUT: epoch, editedUT: newTime, firstRadiusM: relayRadius, outerRadiusM: outerRadius }

  await startPlacement(desktop)
  await numericPreview(desktop, 100000, 30)
  await expect(desktop.getByText('Outside the supported stellar region.', { exact: true })).toBeVisible()
  await expect(button(desktop, 'Confirm relay')).toBeDisabled()
  await topAnalysis(desktop)
  await shot(desktop, 'orbital-boundary-1920')
  await button(desktop, 'Cancel placement').click()
  await button(desktop, 'Synthetic observation').click()
  await expect(map(desktop).getByRole('button', { name: 'Inspect Mock vessel 1' })).toBeVisible()
  await expect(relay(desktop, 1)).toHaveCount(0)
  await expect(button(desktop, 'Place relay')).toBeDisabled()
  await button(desktop, 'Review copy to Planning').click()
  await topAnalysis(desktop)
  await shot(desktop, 'orbital-synthetic-1920')
  await button(desktop, 'Use UT in Planning').click()
  await expect(relay(desktop, 1)).toBeVisible()
  expect(await currentUT(desktop)).toBe(newTime)

  await button(desktop, 'Play').click()
  await expect(button(desktop, 'Pause')).toBeVisible()
  await startPlacement(desktop)
  await expect(button(desktop, 'Play')).toBeDisabled()
  await button(desktop, 'Cancel placement').click()
  await expect(button(desktop, 'Play')).toBeEnabled()

  // Reuse the production vector/period/propagation helpers through the review model.
  evidence.geometry = await desktop.evaluate(async () => {
    const model = await import('/src/components/reviewRelayGeometry.ts')
    const { vectorDistance } = await import('/src/utils/orbitalGeometry.ts')
    const { planetPacks } = await import('/src/data/planetPacks.ts')
    const { createPlanetarySystem } = await import('/src/data/planetarySystem.ts')
    const bodies = createPlanetarySystem(planetPacks.find(pack => pack.id === 'stock')).catalog.bodies
    const parent = bodies.find(body => body.id === 'stock:kerbol')
    const origin = { x: 7e6, y: -3e6, z: 8e5 }
    const region = model.relayRegion(parent, origin, bodies)
    const radiusM = 17e9
    const epoch = 120_000_000
    const placed = model.placeInRelayRegion({ ...origin, x: origin.x + radiusM }, region, epoch, [])
    const orbit = placed.orbit
    const second = model.placeInRelayRegion({ ...origin, x: origin.x + 45e9 }, region, epoch, []).orbit
    const { periodS } = orbit
    function error(ut, expected) {
      return vectorDistance(model.pointAtInspection(orbit, origin, ut), expected)
    }
    return {
      toleranceM: .01, radiusM, epochS: epoch, periodS, outerOrbitPeriodS: second.periodS,
      epochErrorM: error(epoch, { ...origin, x: origin.x + radiusM }),
      forwardQuarterErrorM: error(epoch + periodS / 4, { ...origin, y: origin.y + radiusM }),
      backwardsQuarterErrorM: error(epoch - periodS / 4, { ...origin, y: origin.y - radiusM }),
      fullPeriodErrorM: error(epoch + periodS, { ...origin, x: origin.x + radiusM }),
      boundaryM: region.outerRadiusM,
      rejected: [
        model.placeInRelayRegion(origin, region, epoch, []),
        model.placeInRelayRegion({ ...origin, x: Infinity }, region, epoch, []),
        model.placeInRelayRegion({ ...origin, x: origin.x + region.outerRadiusM * 1.01 }, region, epoch, []),
        model.placeInRelayRegion({ ...origin, x: origin.x + radiusM }, region, epoch,
          [{ name: 'fixture body', center: { ...origin, x: origin.x + radiusM }, radiusM: 1e5 }]),
        model.placeInRelayRegion({ ...origin, x: origin.x + radiusM, z: origin.z + 1 }, region, epoch, []),
      ].map(result => result.error),
    }
  })
  for (const [key, value] of Object.entries(evidence.geometry)) if (key.endsWith('ErrorM')) expect(value).toBeLessThan(.01)
  expect(evidence.geometry.outerOrbitPeriodS).toBeGreaterThan(evidence.geometry.periodS)
  expect(evidence.geometry.rejected.every(Boolean)).toBe(true)
  await button(desktop, 'Add relay').click()
  await expect(map(desktop).locator('[data-link-state="unvalidated"]')).toHaveCount(4)
  await expect(relay(desktop, 1)).toHaveAttribute('data-epoch', String(newTime))
  await expect(button(desktop, 'Add relay')).toBeDisabled()
  await expect(button(desktop, 'Place relay')).toBeDisabled()

  const inspectionMode = desktop.getByRole('group', { name: 'Inspection mode' })
  await button(desktop, 'Play').click()
  await expect(button(desktop, 'Pause')).toBeVisible()
  await button(inspectionMode, 'Orbital positions').click()
  await enterDate(desktop)
  await expect(button(desktop, 'Play')).toBeEnabled()

  const timeSlider = desktop.getByRole('slider', { name: 'Inspection universal time' })
  await timeSlider.press('End')
  const windowEnd = await currentUT(desktop)
  await expect(button(desktop, 'Play')).toBeDisabled()
  await button(desktop, 'Previous inspection step').click()
  await expect.poll(() => currentUT(desktop)).toBeLessThan(windowEnd)
  await button(desktop, 'Play').click()
  await expect(time(desktop)).toHaveAttribute('data-ut', String(windowEnd))
  await expect(button(desktop, 'Play')).toBeDisabled()
  await desktop.close()

  const rss = await open(2560, 1440)
  await setSystem(rss, 'RSS', 'Real Solar System')
  await chooseBody(rss, 'Mars')
  await enterDate(rss)
  await position(rss).click()
  await field(rss, 'Universal time').fill('36678896')
  expect(await currentUT(rss)).toBe(36678896)
  evidence.rss = await values(rss, units)
  await position(rss).click()
  await startPlacement(rss)
  const rssPoint = await pointOnMap(rss, 'Sun', 'Earth', 180e9, .8)
  await rss.mouse.click(rssPoint.x, rssPoint.y)
  await expect(button(rss, 'Confirm relay')).toBeEnabled()
  await button(rss, 'Confirm relay').click()
  await expect(relay(rss, 1)).toBeVisible()
  await topAnalysis(rss)
  await shot(rss, 'orbital-rss-2560')
  await rss.close()

  const opm = await open(1024, 768)
  await setSystem(opm, 'OPM', 'Outer Planets Mod')
  await chooseBody(opm, 'Sarnus')
  await choose(opm, 'Sarnus antenna', 'HG-5')
  const sampled = opm.getByTestId('envelope-best-signal')
  await expect(sampled).toHaveText('0%')
  expect(await sampled.evaluate(el => getComputedStyle(el).color)).not.toBe('rgb(129, 199, 132)')
  await expect(opm.getByTestId('signal-link-status')).toContainText('Out of antenna range')
  evidence.opm = await values(opm, ['signal-link-status', 'envelope-best-signal'])
  await shot(opm, 'orbital-opm-1024')
  await opm.close()

  const local = await open(768, 1024, 'signals', true)
  await view(local, 'Setup', true)
  await chooseBody(local, 'Mun')
  await view(local, 'Analysis', true)
  await enterDate(local)
  await startPlacement(local)
  await expect(local.getByText(/Placement needs a reviewed stellar frame/)).toBeVisible()
  await expect(button(local, 'Confirm relay')).toHaveCount(0)
  await shot(local, 'orbital-local-limit-768')
  await local.close()

  const phone = await open(390, 844, 'signals', true)
  await view(phone, 'Setup', true)
  await chooseBody(phone, 'Duna')
  await view(phone, 'Analysis', true)
  await enterDate(phone)
  await startPlacement(phone, true)
  const p = await pointOnMap(phone, 'Kerbol', 'Kerbin', 16e9, .7)
  const cd = await phone.context().newCDPSession(phone)
  const anchors = spread => [{ x: p.x - spread, y: p.y, id: 1 }, { x: p.x + spread, y: p.y, id: 2 }]
  await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: anchors(12) })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: anchors(28) })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  expect(Number(await map(phone).getAttribute('data-zoom'))).toBeGreaterThan(1)
  await expect(phone.getByTestId('relay-placement-preview')).toHaveCount(0)
  await button(phone, 'Fit communication path').tap()
  const tap = await pointOnMap(phone, 'Kerbol', 'Kerbin', 16e9, .7)
  await phone.touchscreen.tap(tap.x, tap.y)
  await expect(button(phone, 'Confirm relay')).toBeEnabled()
  await shot(phone, 'orbital-touch-390')
  await button(phone, 'Confirm relay').tap()
  const dest = await pointOnMap(phone, 'Kerbol', 'Kerbin', 18e9, 1.1)
  const mark = await relay(phone, 1).locator('circle').first().boundingBox()
  await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mark.x + mark.width / 2, y: mark.y + mark.height / 2 }] })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [dest] })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(button(phone, 'Apply orbit')).toBeEnabled()
  await button(phone, 'Apply orbit').tap()
  await expect(button(phone, 'Apply orbit')).toHaveCount(0)
  await startPlacement(phone, true)
  await map(phone).press('Enter')
  await expect(phone.getByTestId('relay-placement-preview')).toBeVisible()
  await numericPreview(phone, 25, 45)
  const radiusField = field(phone, 'Radius (Gm)')
  await radiusField.focus()
  await phone.setViewportSize({ width: 320, height: 390 })
  await expect(radiusField).toBeInViewport({ ratio: .95 })
  await shot(phone, 'orbital-keyboard-320')
  await button(phone, 'Cancel placement').tap()
  await phone.setViewportSize({ width: 667, height: 375 })
  await map(phone).scrollIntoViewIfNeeded()
  await shot(phone, 'orbital-landscape-667')
  await phone.close()

  const ordinary = await open(1440, 900, null)
  await expect(ordinary.locator('[data-signals-review]')).toHaveCount(0)
  await expect(button(ordinary, 'Place relay')).toHaveCount(0)
  await ordinary.close()
  expect(errors).toEqual([])
  await writeFile(join(output, 'orbital-observations.json'), JSON.stringify({ browser: browser.version(), ...evidence }, null, 2) + '\n')
} finally {
  await browser.close()
}
