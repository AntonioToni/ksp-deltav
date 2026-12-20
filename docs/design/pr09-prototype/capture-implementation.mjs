import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const current = process.env.REVIEW_URL || 'http://127.0.0.1:4229'
const baseline = process.env.BASELINE_URL || 'http://127.0.0.1:4230'
const output = process.env.REVIEW_OUTPUT || 'review-captures'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const errors = []
const evidence = {}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, label) => page.getByLabel(label, { exact: true })
const center = page => page.locator('[data-network-center]')
const details = page => page.locator('[data-deployment-details] > summary')
const carrier = page => page.getByTestId('deployment-diagram')

async function open(origin, width = 1440, height = 900, hasTouch = false) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin + '/network-deployment')
  await page.getByRole('heading', { name: 'Relay geometry', exact: true }).waitFor()
  return page
}

async function view(page, name) {
  const views = page.getByRole('group', { name: 'Network views' })
  if (await views.isVisible()) await views.getByRole('button', { name, exact: true }).click()
}

async function choose(page, fieldName, option) {
  await page.getByRole('combobox', { name: fieldName, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function setOrbit(page, altitude = '600', count = 4) {
  await field(page, 'Orbit altitude').fill(altitude)
  await choose(page, 'Relay count', `${count} relays`)
}

async function confirmPack(page) {
  const confirmation = page.getByRole('alertdialog', { name: /^Switch to / })
  await expect(confirmation.or(button(page, 'Planetary system, planet packs & add-ons')).first()).toBeVisible()
  if (await confirmation.isVisible()) await confirmation.getByRole('button', { name: 'Switch system', exact: true }).click()
}

async function switchSystem(page, base) {
  await button(page, 'Planetary system, planet packs & add-ons').click()
  await page.locator(`[role="menuitemradio"][data-base-system="${base}"]`).click()
  await confirmPack(page)
}

async function kerbalismArray(page) {
  await choose(page, 'Radio setup', 'Probes Before Crew + Kerbalism')
  await button(page, 'Advanced').click()
  await choose(page, 'Relay antenna', 'Antenna array…')
  const array = page.getByRole('dialog', { name: 'Relay antenna array' })
  await array.getByRole('spinbutton', { name: 'Antenna count 1' }).fill('4')
  await array.getByRole('button', { name: 'Apply', exact: true }).click()
}

async function metrics(page, ids) {
  const values = {}
  for (const id of ids) {
    const cell = page.getByTestId(id)
    await expect(cell).toBeVisible()
    values[id] = (await cell.innerText()).replace(/\s+/g, ' ')
  }
  return values
}

async function shot(page, name) {
  await page.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready })
  await page.mouse.move(1, 1)
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]))
    .toEqual([page.viewportSize().width, page.viewportSize().height])
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}

const network = ['relay-coverage', 'relay-neighbor-distance', 'relay-period', 'relay-neighbor-signal',
  'relay-surface-worst-signal', 'relay-surface-best-signal']
const deployment = ['relay-release-interval', 'relay-deployment-duration', 'relay-injection', 'relay-circularization',
  'relay-periapsis', 'relay-apoapsis']

async function readBoth(page, original, extraNetwork = []) {
  const radio = await metrics(page, [...network, ...extraNetwork])
  if (original) await page.getByRole('tab', { name: 'Deployment', exact: true }).click()
  else await details(page).click()
  return { network: radio, deployment: await metrics(page, deployment) }
}

async function parity(name, configure, extraNetwork) {
  const left = await open(baseline)
  const right = await open(current)
  await configure(left, true)
  await configure(right, false)
  const expected = await readBoth(left, true, extraNetwork)
  expect(await readBoth(right, false, extraNetwork)).toEqual(expected)
  evidence[name] = expected
  await left.close()
  await right.close()
}

try {
  await mkdir(output, { recursive: true })
  await parity('Stock Kerbin · lower carrier', page => setOrbit(page))
  await parity('Stock Kerbin · higher carrier', async (page, original) => {
    await setOrbit(page, '820.125', 5)
    if (original) await page.getByRole('tab', { name: 'Deployment', exact: true }).click()
    await button(page, 'Higher carrier').click()
    if (original) await page.getByRole('tab', { name: 'Network', exact: true }).click()
  })
  await parity('Probes Before Crew + Kerbalism · four-antenna array', async page => {
    await setOrbit(page)
    await kerbalismArray(page)
  }, ['relay-neighbor-rate', 'relay-surface-worst-rate'])
  await parity('OPM Tekto · fractional orbit and range multiplier', async page => {
    await switchSystem(page, 'OPM')
    await choose(page, 'Relay body', 'Tekto')
    await setOrbit(page, '600.125', 6)
    await button(page, 'Advanced').click()
    await field(page, 'Range multiplier').fill('1.125')
  })
  await parity('RSS Earth · reviewed preset', async page => {
    await switchSystem(page, 'RSS')
    await setOrbit(page, '3200.125', 6)
  })
  await parity('Haven example · manually entered Kerbin physical values', async (page, original) => {
    await button(page, 'Planetary system, planet packs & add-ons').click()
    await page.getByRole('menuitem', { name: 'Manage planet packs' }).click()
    const manager = page.getByRole('dialog', { name: 'Planet packs' })
    await manager.getByRole('tab', { name: 'Custom packs' }).click()
    await manager.getByLabel('Import planet pack').setInputFiles('docs/examples/custom-pack.json')
    await button(page, 'Use Haven example system').click()
    await confirmPack(page)
    await button(page, 'Advanced').click()
    for (const [label, value] of [['Body radius', '600'], ['Atmosphere height', '70'],
      ['Gravitational parameter', '3531600000000'], ['Sphere of influence', '84159.2865']]) await field(page, label).fill(value)
    if (original) await page.getByRole('tab', { name: 'Network', exact: true }).click()
    else await button(page, 'Back to constellation setup').click()
    await setOrbit(page)
  })

  const desktop = await open(current)
  await setOrbit(desktop)
  await shot(desktop, 'implemented-desktop')
  await desktop.setViewportSize({ width: 1920, height: 1080 })
  await shot(desktop, 'implemented-large')
  await details(desktop).press('Enter')
  await center(desktop).evaluate(el => {
    const box = el.querySelector('[data-network-card="deployment"]').getBoundingClientRect()
    el.scrollTo(0, el.scrollTop + box.top - el.getBoundingClientRect().top - 12)
  })
  await shot(desktop, 'implemented-details')
  await desktop.setViewportSize({ width: 1280, height: 720 })
  await carrier(desktop).scrollIntoViewIfNeeded()
  await shot(desktop, 'implemented-short')
  await details(desktop).press('Enter')
  await field(desktop, 'Orbit altitude').fill('150')
  await expect(carrier(desktop)).toHaveAttribute('data-deployment-status', 'blocked')
  await carrier(desktop).scrollIntoViewIfNeeded()
  await shot(desktop, 'implemented-blocked')
  await desktop.close()

  const advanced = await open(current, 1920, 1080)
  await setOrbit(advanced)
  await kerbalismArray(advanced)
  await shot(advanced, 'implemented-kerbalism')
  await advanced.close()

  const mobile = await open(current, 390, 844, true)
  await view(mobile, 'Setup')
  await setOrbit(mobile)
  for (const name of ['Setup', 'Network', 'Results', 'Deployment']) {
    await view(mobile, name)
    await shot(mobile, 'implemented-mobile-' + name.toLowerCase())
  }
  await details(mobile).tap()
  await mobile.getByTestId('deployment-steps').scrollIntoViewIfNeeded()
  await shot(mobile, 'implemented-mobile-details')
  await mobile.close()
  expect(errors).toEqual([])
  await writeFile(join(output, 'implementation-parity.json'), JSON.stringify({ browser: browser.version(), baseline: '95fd2f13bd7ca112d34c3ff49d16773a3445ac7e', cases: evidence }, null, 2) + '\n')
} finally {
  await browser.close()
}
