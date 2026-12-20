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
const systemButton = page => button(page, 'Planetary system, planet packs & add-ons')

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

async function compareStock() {
  const original = await open(1440, 900, false)
  await stock(original)
  const originalNetwork = await metrics(original, networkMetrics)
  await shot(original, 'existing-1440')
  await original.getByRole('tab', { name: 'Deployment', exact: true }).click()
  const originalRelease = await metrics(original, deploymentMetrics)
  await original.close()

  const page = await open(1440, 900)
  await stock(page)
  expect(await metrics(page, networkMetrics)).toEqual(originalNetwork)
  await shot(page, 'stock-1440')
  await button(page, 'Deployment').press('Enter')
  await expect(group(page, 'Deployment plan and geometry')).toBeFocused()
  expect(await metrics(page, deploymentMetrics)).toEqual(originalRelease)
  await expect(page.getByTestId('deployment-steps').getByRole('listitem')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Deployment')).toBeFocused()
  await expect(group(page, 'Deployment plan and geometry')).toBeHidden()
  for (const [label, region] of [['Setup', 'Network setup'], ['Results', 'Network results']]) {
    await button(page, label).click()
    await expect(group(page, region)).toBeHidden()
    await button(page, label).click()
    await expect(group(page, region)).toBeVisible()
  }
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
  const pbcOriginal = await open(1920, 1080, false)
  await setKerbalismArray(pbcOriginal)
  const radioMetrics = [...networkMetrics, 'relay-neighbor-rate', 'relay-surface-worst-rate']
  evidence.kerbalism = await metrics(pbcOriginal, radioMetrics)
  await pbcOriginal.close()
  const pbc = await open(1920, 1080)
  await setKerbalismArray(pbc)
  expect(await metrics(pbc, radioMetrics)).toEqual(evidence.kerbalism)
  await shot(pbc, 'kerbalism-1920')
  await pbc.close()

  const desktop = await open(1280, 720)
  await stock(desktop)
  await button(desktop, 'Deployment').click()
  await expect(desktop.getByTestId('deployment-diagram')).toBeVisible()
  await shot(desktop, 'deployment-1280')
  await desktop.close()

  const mobile = await open(390, 844, true, true)
  await shot(mobile, 'network-390')
  await button(mobile, 'Setup').tap()
  await stock(mobile)
  await button(mobile, 'Results').tap()
  await expect(mobile.getByTestId('relay-surface-worst-signal')).toHaveText('41.16%')
  await shot(mobile, 'results-390')
  await button(mobile, 'Setup').tap()
  await button(mobile, 'Deployment').tap()
  await expect(mobile.getByTestId('deployment-diagram')).toBeInViewport()
  await shot(mobile, 'deployment-390')
  await button(mobile, 'Back to Setup').tap()
  await expect(altitude(mobile)).toHaveValue('600')
  await mobile.setViewportSize({ width: 667, height: 375 })
  await button(mobile, 'Network').tap()
  await expect(diagram(mobile)).toBeInViewport({ ratio: 0.98 })
  await shot(mobile, 'landscape-667')
  await mobile.close()

  const tablet = await open(768, 1024, true, true)
  await systemButton(tablet).tap()
  await tablet.locator('[role="menuitemradio"][data-base-system="OPM"]').tap()
  await expect(systemButton(tablet)).toHaveAccessibleDescription('Outer Planets Mod')
  await button(tablet, 'Setup').tap()
  await choose(tablet, 'Relay body', 'Tekto')
  await button(tablet, 'Advanced').tap()
  await button(tablet, 'Body data').tap()
  await expect(tablet.getByText('Reference body preset', { exact: true })).toBeVisible()
  await shot(tablet, 'opm-tablet-768')
  await tablet.setViewportSize({ width: 1024, height: 768 })
  await expect(group(tablet, 'Network setup')).toBeVisible()
  await expect(group(tablet, 'Network results')).toBeVisible()
  await expect(diagram(tablet)).toBeInViewport()
  await tablet.close()

  const custom = await open(320, 568, true, true)
  await systemButton(custom).tap()
  await custom.getByRole('menuitem', { name: 'Manage planet packs' }).tap()
  await dialog(custom, 'Planet packs').getByRole('tab', { name: 'Custom packs' }).tap()
  await custom.getByLabel('Import planet pack').setInputFiles('docs/examples/custom-pack.json')
  await button(custom, 'Use Haven example system').tap()
  const confirm = custom.getByRole('alertdialog', { name: /^Switch to / })
  if (await confirm.isVisible()) await button(custom, 'Switch system').tap()
  await expect(dialog(custom, 'Planet packs')).toBeHidden()
  await button(custom, 'Setup').tap()
  await button(custom, 'Advanced').tap()
  await expect(custom.getByText('Custom body data', { exact: true })).toBeVisible()
  await expect(custom.getByRole('textbox', { name: 'Body radius' })).toHaveValue('')
  await shot(custom, 'custom-320')
  // An explicit partial manual draft must stay editable and must not unlock an incomplete deployment.
  await custom.getByRole('textbox', { name: 'Body radius' }).fill('600')
  await expect(custom.getByRole('textbox', { name: 'Gravitational parameter' })).toHaveValue('')
  await button(custom, 'Deployment').tap()
  await expect(custom.getByTestId('relay-deployment-status')).toHaveText('Deployment blocked')
  await expect(custom.getByTestId('deployment-steps')).toHaveCount(0)
  await button(custom, 'Back to Setup').tap()
  await expect(custom.getByRole('textbox', { name: 'Body radius' })).toHaveValue('600')
  await custom.close()

  expect(errors).toEqual([])
  await writeFile(join(output, 'observations.json'), JSON.stringify({ browser: browser.version(), ...evidence }, null, 2) + '\n')
} finally { await browser.close() }
