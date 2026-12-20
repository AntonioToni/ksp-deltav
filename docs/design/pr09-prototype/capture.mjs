import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const origin = process.env.REVIEW_URL || 'http://127.0.0.1:4227'
const output = process.env.REVIEW_OUTPUT || 'review-captures'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] })
const errors = []
const evidence = {}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const group = (page, name) => page.getByRole('region', { name, exact: true })
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const diagram = page => page.getByRole('img', { name: /equatorial relay diagram/ })
const altitude = page => page.getByRole('textbox', { name: 'Orbit altitude', exact: true })
const center = page => page.locator('[data-center-layout]')
const orbit = page => page.getByTestId('deployment-diagram')
const details = page => page.locator('summary', { hasText: 'Deployment details' })

async function open(width, height, combined = true, touch = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, reducedMotion: 'reduce' })
  page.setDefaultTimeout(7500)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + '/network-deployment' + (combined ? '?review=combined' : ''))
  await expect(diagram(page)).toBeVisible()
  return page
}
async function shot(page, name) {
  await page.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready })
  await page.mouse.move(1, 1)
  const viewport = page.viewportSize()
  const scroll = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])
  expect(scroll).toEqual([viewport.width, viewport.height])
  for (const panel of await page.locator('[data-center-layout], section[aria-label="Network setup"], section[aria-label="Network results"]').all()) {
    if (await panel.isVisible()) expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}
async function choose(page, field, option) {
  await page.getByRole('combobox', { name: field, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}
async function stock(page) {
  await altitude(page).fill('600')
  await choose(page, 'Relay count', '4 relays')
}
async function metrics(page, ids) {
  const values = {}
  for (const id of ids) {
    await expect(page.getByTestId(id)).toBeVisible()
    values[id] = (await page.getByTestId(id).innerText()).replace(/\s+/g, ' ')
  }
  return values
}
const networkMetrics = ['relay-coverage', 'relay-ring-status', 'relay-period', 'relay-surface-worst-signal']
const deploymentMetrics = ['relay-release-interval', 'relay-deployment-duration', 'relay-periapsis', 'relay-apoapsis', 'relay-injection', 'relay-circularization']

async function geometry(page) {
  return center(page).evaluate(el => {
    const [relay, deployment] = Array.from(el.querySelectorAll('[data-review-card]'), card => card.getBoundingClientRect())
    const [relaySvg, deploymentSvg] = Array.from(el.querySelectorAll('svg[role="img"]'), svg => svg.getBoundingClientRect().height)
    return {
      center: [el.clientWidth, el.clientHeight], cards: [relay.width, deployment.width],
      separation: deployment.top - relay.bottom, diagrams: [relaySvg, deploymentSvg],
    }
  })
}

async function compareStock() {
  const original = await open(1440, 900, false)
  await stock(original)
  const originalNetwork = await metrics(original, networkMetrics)
  await original.getByRole('tab', { name: 'Deployment', exact: true }).click()
  const originalRelease = await metrics(original, deploymentMetrics)
  await original.close()

  const page = await open(1440, 900)
  await stock(page)
  expect(await metrics(page, networkMetrics)).toEqual(originalNetwork)
  await expect(page.getByRole('group', { name: 'Workspace panels' })).toHaveCount(0)
  for (const name of ['Setup', 'Results', 'Deployment']) await expect(button(page, 'Hide ' + name)).toHaveCount(0)
  await expect(page.locator('[data-review-card=relay]').getByRole('heading', { name: 'Kerbin' })).toHaveCount(0)
  await expect(diagram(page)).toBeInViewport({ ratio: 0.98 })
  await expect(orbit(page)).toBeInViewport({ ratio: 0.98 })
  evidence.layouts = { 'final-1440': await geometry(page) }
  const visibleMetrics = deploymentMetrics.filter(id => id !== 'relay-apoapsis' && id !== 'relay-periapsis')
  expect(await metrics(page, visibleMetrics)).toEqual(Object.fromEntries(visibleMetrics.map(id => [id, originalRelease[id]])))
  await shot(page, 'final-1440')
  await details(page).press('Enter')
  expect(await metrics(page, deploymentMetrics)).toEqual(originalRelease)
  await expect(page.getByText('0.75', { exact: true })).toBeVisible()
  await expect(page.getByTestId('deployment-steps').getByRole('listitem')).toHaveCount(4)
  await page.getByTestId('deployment-steps').scrollIntoViewIfNeeded()
  await shot(page, 'final-details')
  await details(page).press('Enter')
  const goodInterval = originalRelease['relay-release-interval']
  const frame = await geometry(page)
  await button(page, 'Higher carrier').click()
  await expect(orbit(page)).toHaveAttribute('data-deployment-mode', 'higher')
  await expect(page.getByTestId('relay-release-interval')).not.toHaveText(goodInterval)
  await expect(page.getByTestId('relay-injection').locator('..')).toContainText('Prograde')
  expect(await geometry(page)).toEqual(frame)
  await button(page, 'Lower carrier').click()
  await expect(page.getByTestId('relay-injection').locator('..')).toContainText('Retrograde')
  await altitude(page).fill('150')
  await expect(page.getByTestId('relay-deployment-status')).toHaveText('Deployment blocked')
  for (const id of visibleMetrics) await expect(page.getByTestId(id)).toHaveCount(0)
  await orbit(page).scrollIntoViewIfNeeded()
  await shot(page, 'final-blocked')
  await altitude(page).fill('')
  await expect(orbit(page)).toHaveCount(0)
  for (const id of visibleMetrics) await expect(page.getByTestId(id)).toHaveCount(0)
  await altitude(page).fill('600')
  await expect(page.getByTestId('relay-release-interval')).toHaveText(goodInterval)
  await choose(page, 'Relay count', '5 relays')
  await expect(diagram(page).locator('[data-relay-satellite]')).toHaveCount(5)
  await expect(page.getByTestId('relay-release-interval')).not.toHaveText(goodInterval)
  expect(await geometry(page)).toEqual(frame)
  await choose(page, 'Relay count', '4 relays')
  await expect(page.getByRole('combobox', { name: 'Surface antenna' }).locator('[aria-description="Communotron 16"]')).toBeVisible()
  await expect(altitude(page)).toHaveValue('600')
  evidence.stock = { network: originalNetwork, deployment: originalRelease }
  await page.close()
}

async function setKerbalismArray(page) {
  await choose(page, 'Radio setup', 'Probes Before Crew + Kerbalism')
  await stock(page)
  await button(page, 'Advanced').click()
  await choose(page, 'Relay antenna', 'Antenna array…')
  const array = dialog(page, 'Relay antenna array')
  await array.getByRole('spinbutton', { name: 'Antenna count 1' }).fill('4')
  await expect(array.getByTestId('antenna-array-power')).toBeVisible()
  await button(page, 'Apply').click()
  await expect(page.getByRole('combobox', { name: 'Relay antenna', exact: true })).toContainText('Array (4)')
}

try {
  await mkdir(output, { recursive: true })
  await compareStock()
  for (const [width, height] of [[1920, 1080], [2560, 1440]]) {
    const page = await open(width, height)
    await stock(page)
    await expect(center(page)).toHaveAttribute('data-center-layout', 'stacked')
    await expect(diagram(page)).toBeInViewport({ ratio: 0.98 })
    await expect(orbit(page)).toBeInViewport({ ratio: 0.98 })
    const layout = await geometry(page)
    expect(layout.cards[0]).toBe(layout.cards[1])
    expect(layout.separation).toBe(16)
    expect(layout.diagrams[0]).toBeGreaterThan(evidence.layouts['final-1440'].diagrams[0])
    expect(layout.diagrams[1]).toBeGreaterThan(evidence.layouts['final-1440'].diagrams[1])
    evidence.layouts['final-' + width] = layout
    await shot(page, 'final-' + width)
    await page.close()
  }

  const pbc = await open(1920, 1080)
  await setKerbalismArray(pbc)
  evidence.kerbalism = await metrics(pbc, [...networkMetrics, 'relay-neighbor-rate', 'relay-surface-worst-rate'])
  await shot(pbc, 'final-kerbalism')
  await pbc.close()

  const desktop = await open(1280, 720)
  await stock(desktop)
  await expect(orbit(desktop)).toBeVisible()
  await details(desktop).press('Enter')
  expect(await center(desktop).evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
  await center(desktop).evaluate(el => {
    const deployment = el.querySelector('[data-review-card="deployment"]')
    el.scrollTo(0, el.scrollTop + deployment.getBoundingClientRect().top - el.getBoundingClientRect().top - 12)
  })
  expect(await center(desktop).evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await expect(orbit(desktop)).toBeInViewport({ ratio: 0.98 })
  await expect(group(desktop, 'Network setup')).toBeInViewport()
  await expect(group(desktop, 'Network results')).toBeInViewport()
  evidence.layouts['final-1280'] = await geometry(desktop)
  await shot(desktop, 'final-1280')
  await desktop.close()

  const mobile = await open(390, 844, true, true)
  await button(mobile, 'Setup').tap()
  await stock(mobile)
  await button(mobile, 'Network').tap()
  const marker = diagram(mobile).locator('[data-relay-satellite="0"]')
  const originalPosition = await marker.getAttribute('transform')
  await button(mobile, 'Rotate relays').tap()
  const rotatedPosition = await marker.getAttribute('transform')
  expect(rotatedPosition).not.toEqual(originalPosition)
  await button(mobile, 'Setup').tap()
  await button(mobile, 'Deployment').tap()
  await expect(orbit(mobile)).toBeInViewport()
  await shot(mobile, 'final-mobile-390')
  await details(mobile).tap()
  await mobile.getByTestId('deployment-steps').scrollIntoViewIfNeeded()
  const deploymentScroll = await center(mobile).evaluate(el => el.scrollTop)
  expect(deploymentScroll).toBeGreaterThan(0)
  await button(mobile, 'Network').tap()
  await button(mobile, 'Setup').tap()
  await button(mobile, 'Deployment').tap()
  await expect.poll(() => center(mobile).evaluate(el => el.scrollTop)).toBe(deploymentScroll)
  await button(mobile, 'Back to Setup').tap()
  await expect(altitude(mobile)).toHaveValue('600')
  await expect(button(mobile, 'Deployment')).toBeFocused()
  await button(mobile, 'Network').tap()
  await expect(marker).toHaveAttribute('transform', rotatedPosition)
  await mobile.setViewportSize({ width: 667, height: 375 })
  await expect(diagram(mobile)).toBeInViewport({ ratio: 0.98 })
  await mobile.setViewportSize({ width: 768, height: 1024 })
  await expect(center(mobile)).toHaveAttribute('data-center-layout', 'compact')
  await mobile.setViewportSize({ width: 1024, height: 768 })
  await expect(center(mobile)).toHaveAttribute('data-center-layout', 'stacked')
  await expect(group(mobile, 'Network results')).toBeVisible()
  await mobile.close()

  expect(errors).toEqual([])
  await writeFile(join(output, 'final-observations.json'), JSON.stringify({ browser: browser.version(), ...evidence }, null, 2) + '\n')
} finally { await browser.close() }
