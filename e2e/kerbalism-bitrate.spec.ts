import { fillCustomPowerMetres, fillCustomRateBytes } from './helpers/customPower'
import { customNetworkField, openCustomNetworkAntenna, saveCustomNetworkAntenna } from './helpers/networkAntenna'
import { preferAdvancedRelayMode } from './helpers/relayMode'
import { chooseSignalAntennaOption, openSignalSimulation, selectCircularSignalReference } from './helpers/signalGeometry'
import { selectDuringMenuTransition } from './helpers/stationaryMenu'
import { expect, test, type Locator, type Page } from '@playwright/test'

const kerbalism = 'Kerbalism + CommNet'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const combo = (page: Page, name: string) => /^Antenna [AB]$/.test(name)
  ? planner(page).locator(`[data-signal-endpoint-config="${name.at(-1)!.toLowerCase()}"]`).getByRole('combobox')
  : planner(page).getByRole('combobox', { name, exact: true })
const field = (page: Page, name: string) => planner(page).getByLabel(name, { exact: true }).and(planner(page).locator('input:visible'))
const metric = (page: Page, id: string) => planner(page).getByTestId(id)
const rateSummary = (page: Page) => planner(page).locator('summary:visible').filter({ hasText: 'Science rate settings' })
const scienceRate = (page: Page) => metric(page, 'signal-science-rate')
let browserErrors: string[]

test.beforeEach(async ({ page }) => {
  browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  await preferAdvancedRelayMode(page)
  await page.goto('./')
  await expect(button(page, 'CommNet relay planner')).toBeVisible()
})

test.afterEach(() => {
  expect(browserErrors, 'Science-rate planning should not produce browser errors').toEqual([])
})

async function openPlanner(page: Page) {
  await button(page, 'CommNet relay planner').click()
  await expect(planner(page)).toBeVisible()
}

async function choose(page: Page, label: string, option: string) {
  await combo(page, label).click()
  if (/^Antenna [AB]$/.test(label)) return chooseSignalAntennaOption(page, option)
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function section(page: Page, name: 'Network' | 'Signals') {
  await planner(page).getByRole('tab', { name, exact: true }).click()
  if (name === 'Signals') {
    await selectCircularSignalReference(page)
    await openSignalSimulation(page, { ifAvailable: true })
  }
}

async function openRates(page: Page) {
  const summary = rateSummary(page)
  if (!await summary.evaluate(element => element.parentElement?.hasAttribute('open'))) await summary.click()
}

async function setExponent(page: Page, exponent = '6') {
  const summary = planner(page).locator('summary:visible').filter({ hasText: 'Kerbalism damping' })
  if (!await summary.evaluate(element => element.parentElement?.hasAttribute('open'))) await summary.click()
  await choose(page, 'Damping mode', 'Custom exponent')
  await field(page, 'Damping exponent').fill(exponent)
}

async function openKerbalismSignals(page: Page) {
  await openPlanner(page)
  await choose(page, 'Radio setup', kerbalism)
  await section(page, 'Signals')
}

async function manualHalfRange(page: Page, senderRate = '4500', otherRate = '9000') {
  await setExponent(page)
  await openRates(page)
  await field(page, 'Antenna speed').fill('1')
  await choose(page, 'Signal geometry', 'Manual orbits')
  await field(page, 'Orbit radius A').fill('10')
  await field(page, 'Orbit radius B').fill('15')
  await field(page, 'Central radius').fill('100000')
  for (const endpoint of ['A', 'B']) {
    await choose(page, `Antenna ${endpoint}`, 'Custom power')
    await field(page, `Power ${endpoint}`).fill('10000000000')
  }
  await field(page, 'Full-strength rate A').fill(senderRate)
  await field(page, 'Full-strength rate B').fill(otherRate)
  await planner(page).getByRole('button', { name: 'Closest', exact: true }).click()
  await expect(metric(page, 'signal-range')).toHaveText('10 Gm')
  await expect(metric(page, 'signal-strength')).toHaveText('50%')
  for (const endpoint of ['A', 'B']) {
    await expect(field(page, `Full-strength rate ${endpoint}`).locator('..').getByText('B/s', { exact: true })).toBeVisible()
  }
}

async function selectMission(page: Page) {
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) {
    const node = page.locator(`[data-node-id="${id}"]`)
    await node.focus()
    await node.press('Enter')
  }
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
}

async function onScreen(locator: Locator, page: Page) {
  await locator.scrollIntoViewIfNeeded()
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  if (!box) throw new Error('Expected a visible science-rate control')
  const viewport = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(-1)
  expect(box.y).toBeGreaterThanOrEqual(-1)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1)
}

async function pageFits(page: Page) {
  expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, x: scrollX, y: scrollY })))
    .toEqual({ ...page.viewportSize()!, x: 0, y: 0 })
}

test('shows decimal byte rates while applying speed and damping separately', async ({ page }) => {
  await openKerbalismSignals(page)
  // RA-100: .480 decimal MB/s × 8,000,000 bit/MB × Normal speed 1.5.
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('720 kB/s')
  await openRates(page)
  await expect(field(page, 'Antenna speed')).toHaveValue('1.5')
  await expect(field(page, 'Minimum science rate')).toHaveValue('1')
  await expect(field(page, 'Minimum science rate').locator('..').getByText('bit/s', { exact: true })).toBeVisible()
  await manualHalfRange(page)
  // Half range gives raw S=.5. With k=6, 36,000 × .5^6 = 562.5 bit/s.
  await expect(metric(page, 'signal-transmission-efficiency')).toHaveText('1.56%')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('4.5 kB/s')
  await expect(scienceRate(page)).toHaveText('70.313 B/s')
  await field(page, 'Antenna speed').fill('2')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('9 kB/s')
  await expect(scienceRate(page)).toHaveText('140.625 B/s')
  await expect(metric(page, 'signal-strength')).toHaveText('50%')
  await expect(metric(page, 'signal-range')).toHaveText('10 Gm')
  await field(page, 'Antenna speed').fill('1')
  await field(page, 'Full-strength rate A').fill('1000000')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('1 MB/s')
  await expect(scienceRate(page)).toHaveText('15.625 kB/s')
  await field(page, 'Full-strength rate A').fill('1000000000')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('1 GB/s')
  await expect(scienceRate(page)).toHaveText('15.625 MB/s')
})

test('uses only the sending vessel rate and keeps both saved rates when reversing a manual link', async ({ page }) => {
  await openKerbalismSignals(page)
  await manualHalfRange(page)
  await field(page, 'Full-strength rate B').fill('0.125')
  await expect(scienceRate(page)).toHaveText('70.313 B/s')
  await field(page, 'Full-strength rate B').fill('9000')
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await expect(scienceRate(page)).toHaveText('140.625 B/s')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('9 kB/s')
  await expect(planner(page).getByRole('region', { name: 'Transmitter', exact: true })).toContainText('Endpoint B')
  await expect(field(page, 'Full-strength rate A')).toHaveValue('4500')
  await expect(field(page, 'Full-strength rate B')).toHaveValue('9000')
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await expect(scienceRate(page)).toHaveText('70.313 B/s')
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await field(page, 'Full-strength rate B').fill('18000')
  await expect(scienceRate(page)).toHaveText('281.25 B/s')
  await expect(metric(page, 'signal-strength')).toHaveText('50%')
  for (const radio of ['Kerbalism + RSS', 'Kerbalism + RSS + CBK', 'Stock CommNet', kerbalism]) {
    await choose(page, 'Radio setup', radio)
    if (radio !== 'Stock CommNet') {
      await expect(field(page, 'Full-strength rate A')).toHaveValue('4500')
      await expect(field(page, 'Full-strength rate B')).toHaveValue('18000')
      await expect(scienceRate(page)).toHaveText('281.25 B/s')
    }
    await expect(metric(page, 'signal-strength')).toHaveText('50%')
  }
  const modes = planner(page).getByRole('group', { name: 'Relay planner mode', exact: true })
  await modes.getByRole('button', { name: 'Basic', exact: true }).click()
  await expect(field(page, 'Full-strength rate A')).toHaveCount(0)
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('50%')
  await expect(metric(page, 'envelope-alignment-efficiency')).toHaveText('1.56%')
  await expect(metric(page, 'envelope-alignment-science')).toHaveText('281.25 B/s')
  await planner(page).getByRole('button', { name: 'Close', exact: true }).click()
  await openPlanner(page)
  await expect(metric(page, 'envelope-alignment-science')).toHaveText('281.25 B/s')
  await modes.getByRole('button', { name: 'Advanced', exact: true }).click()
  await expect(field(page, 'Full-strength rate A')).toHaveValue('4500')
  await expect(field(page, 'Full-strength rate B')).toHaveValue('18000')
})

test('floors only positive rates and never creates science on a zero or disconnected link', async ({ page }) => {
  await openKerbalismSignals(page)
  await manualHalfRange(page, '.0008')
  // .0064 / 64 = .0001 bit/s before the configured minimum.
  await expect(scienceRate(page)).toHaveText('0.125 B/s')
  await expect(metric(page, 'signal-rate-floor')).toContainText('using 0.125 B/s')
  await expect(field(page, 'Minimum science rate')).toHaveValue('1')
  await field(page, 'Minimum science rate').fill('0')
  await expect(scienceRate(page)).toHaveText('1.25e-5 B/s')
  await expect(metric(page, 'signal-rate-floor')).toHaveCount(0)
  await field(page, 'Minimum science rate').fill('100')
  await expect(field(page, 'Minimum science rate')).toHaveValue('100')
  await expect(scienceRate(page)).toHaveText('12.5 B/s')
  await expect(metric(page, 'signal-rate-floor')).toContainText('using 12.5 B/s')
  await field(page, 'Full-strength rate A').fill('0')
  await expect(scienceRate(page)).toHaveText('0 B/s')
  await expect(metric(page, 'signal-rate-floor')).toHaveCount(0)
  await field(page, 'Full-strength rate A').fill('4500')
  await field(page, 'Antenna speed').fill('0')
  await expect(scienceRate(page)).toHaveText('0 B/s')
  await field(page, 'Antenna speed').fill('1')
  await setExponent(page, '1000000')
  await expect(scienceRate(page)).toHaveText('0 B/s')
  await expect(metric(page, 'signal-link-status')).toHaveText('Link available')
  await setExponent(page)
  await planner(page).getByRole('button', { name: 'Opposite', exact: true }).click()
  await expect(metric(page, 'signal-link-status')).toHaveText('Blocked by Manual central body')
  await expect(scienceRate(page)).toHaveText('0 B/s')
  await planner(page).getByRole('button', { name: 'Closest', exact: true }).click()
  await field(page, 'Orbit radius B').fill('25')
  await expect(metric(page, 'signal-link-status')).toHaveText('Out of antenna range')
  await expect(scienceRate(page)).toHaveText('0 B/s')
})

test('preserves fractional byte input and labels tiny positive signals accurately', async ({ page }) => {
  await openKerbalismSignals(page)
  await manualHalfRange(page, '1.2300', '9000')
  await field(page, 'Minimum science rate').fill('0')
  await expect(field(page, 'Full-strength rate A')).toHaveValue('1.2300')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('1.23 B/s')
  await expect(scienceRate(page)).toHaveText('0.0192 B/s')
  await field(page, 'Antenna speed').fill('2')
  await expect(field(page, 'Full-strength rate A')).toHaveValue('1.2300')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('2.46 B/s')
  await field(page, 'Antenna speed').fill('1')
  await field(page, 'Minimum science rate').fill('1')
  await expect(scienceRate(page)).toHaveText('0.125 B/s')
  await field(page, 'Minimum science rate').fill('0')
  const modes = planner(page).getByRole('group', { name: 'Relay planner mode', exact: true })
  await modes.getByRole('button', { name: 'Basic', exact: true }).click()
  await expect(metric(page, 'envelope-alignment-science')).toHaveText('0.0192 B/s')
  await modes.getByRole('button', { name: 'Advanced', exact: true }).click()
  await expect(field(page, 'Full-strength rate A')).toHaveValue('1.23')
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await expect(field(page, 'Full-strength rate A')).toHaveValue('1.23')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('9 kB/s')
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('1.23 B/s')
  await section(page, 'Network')
  const custom = await openCustomNetworkAntenna(page, 'Relay')
  await fillCustomPowerMetres(custom, 'Relay power', '2425000')
  await saveCustomNetworkAntenna(custom)
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText('<0.01%')
  await expect(metric(page, 'relay-neighbor-transmission-efficiency')).toHaveText('<0.01%')
  const link = planner(page).locator('[data-relay-link="neighbor"]').first()
  expect(Number(await link.getAttribute('data-raw-signal'))).toBeGreaterThan(0)
  await expect(link).toHaveAttribute('aria-description', /Signal strength <0\.01% \(raw CommNet\)\. Transmission efficiency <0\.01%/)
})

test('keeps signal geometry usable while custom rates or shared rate settings need correction', async ({ page }) => {
  await openKerbalismSignals(page)
  await manualHalfRange(page)
  await field(page, 'Full-strength rate A').fill('')
  await expect(scienceRate(page)).toHaveText('Enter sender rate')
  for (const invalid of ['-1', '10000000000000000000']) {
    await field(page, 'Full-strength rate A').fill(invalid)
    await expect(field(page, 'Full-strength rate A')).toHaveAttribute('aria-invalid', 'true')
    await expect(scienceRate(page)).toHaveText('Check sender rate')
    await expect(metric(page, 'signal-range')).toHaveText('10 Gm')
    await expect(metric(page, 'signal-strength')).toHaveText('50%')
    await expect(metric(page, 'signal-link-status')).toHaveText('Link available')
  }
  await field(page, 'Full-strength rate A').fill('4500')
  for (const label of ['Antenna speed', 'Minimum science rate']) {
    await field(page, label).fill('-1')
    await expect(field(page, label)).toHaveAttribute('aria-invalid', 'true')
    await expect(scienceRate(page)).toHaveText('Check rate settings')
    await expect(metric(page, 'signal-strength')).toHaveText('50%')
    await field(page, label).fill('1')
  }
  await expect(scienceRate(page)).toHaveText('70.313 B/s')
})

test('counts repeated and mixed external antenna rates independently of combined power', async ({ page }) => {
  await openKerbalismSignals(page)
  await openRates(page)
  await field(page, 'Antenna speed').fill('1')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('480 kB/s')
  await choose(page, 'Antenna A', 'Antenna array…')
  let editor = page.getByRole('dialog', { name: 'Endpoint A antenna array', exact: true })
  await editor.getByRole('spinbutton', { name: 'Antenna count 1', exact: true }).fill('2')
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(metric(page, 'signal-power-a')).not.toHaveText('Effective power 100 Gm')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('480 kB/s')
  await choose(page, 'Antenna A', 'Antenna array…')
  editor = page.getByRole('dialog', { name: 'Endpoint A antenna array', exact: true })
  await editor.getByRole('button', { name: 'Add antenna', exact: true }).click()
  await editor.getByRole('combobox', { name: 'Antenna 2', exact: true }).click()
  await page.getByRole('option', { name: 'RA-2', exact: true }).click()
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  // Geometric mean of two 3.84 Mbit/s antennas and one .144 Mbit/s antenna.
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('160.664 kB/s')
  await choose(page, 'Antenna A', 'Antenna array…')
  editor = page.getByRole('dialog', { name: 'Endpoint A antenna array', exact: true })
  await editor.getByRole('button', { name: 'Add antenna', exact: true }).click()
  await editor.getByRole('combobox', { name: 'Antenna 3', exact: true }).click()
  await page.getByRole('option', { name: 'Internal antenna', exact: true }).click()
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('160.664 kB/s')
})

test('distinguishes internal control antennas and DSN receivers from science transmitters', async ({ page }) => {
  await openKerbalismSignals(page)
  await manualHalfRange(page)
  await field(page, 'Orbit radius B').fill('10.00001')
  await choose(page, 'Antenna A', 'Internal antenna')
  await expect(metric(page, 'signal-link-status')).toHaveText('Link available')
  await expect(metric(page, 'signal-strength')).toHaveText('100%')
  await expect(scienceRate(page)).toHaveText('0 B/s')
  await expect(planner(page).getByText(/Internal antennas do not transmit science/)).toBeVisible()
  await choose(page, 'Antenna A', 'DSN level 3')
  await expect(planner(page).getByRole('region', { name: 'Receiver', exact: true }).getByRole('combobox', { name: 'Endpoint A antenna' })).toHaveText('DSN level 3')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('9 kB/s')
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await expect(scienceRate(page)).toHaveText('Not applicable')
  await expect(planner(page).getByText(/A DSN receives science; choose a vessel as the sender/)).toBeVisible()
  await expect(metric(page, 'signal-link-status')).toHaveText('Link available')
})

test('shares science settings across tabs and profiles while preserving the mission on reopening', async ({ page }) => {
  await selectMission(page)
  await openPlanner(page)
  await choose(page, 'Radio setup', kerbalism)
  await choose(page, 'Relay body', 'Kerbin')
  await setExponent(page)
  await openRates(page)
  await field(page, 'Antenna speed').fill('1')
  // HG-5 base 36,000 bit/s; surface C16 base 17,600 bit/s. Reference
  // orbit r=1.4 Mm, neighbor d=2r sin(60°), surface d=.8 Mm, then S^6.
  await expect(metric(page, 'relay-neighbor-rate')).toHaveText('91.599 B/s')
  await expect(metric(page, 'relay-station-rate')).toHaveText('30.846 B/s')
  for (const [role, power, rate] of [['Relay', '5000000', '4500'], ['Surface', '500000', '2200']] as const) {
    const editor = await openCustomNetworkAntenna(page, role)
    await fillCustomPowerMetres(editor, `${role} power`, power)
    await fillCustomRateBytes(editor, `${role} full-strength rate`, rate)
    await expect(editor.getByRole('combobox', { name: 'Rate unit' })).toHaveText('B/s')
    await saveCustomNetworkAntenna(editor)
  }
  await expect(metric(page, 'relay-neighbor-rate')).toHaveText('91.599 B/s')
  await expect(metric(page, 'relay-station-rate')).toHaveText('30.846 B/s')
  await field(page, 'Antenna speed').fill('2')
  await expect(metric(page, 'relay-neighbor-rate')).toHaveText('183.197 B/s')
  await expect(metric(page, 'relay-station-rate')).toHaveText('61.692 B/s')
  await field(page, 'Minimum science rate').fill('100')
  await section(page, 'Signals')
  await openRates(page)
  await expect(field(page, 'Antenna speed')).toHaveValue('2')
  await expect(field(page, 'Minimum science rate')).toHaveValue('100')
  for (const radio of ['Kerbalism + RSS', 'Kerbalism + RSS + CBK']) {
    await choose(page, 'Radio setup', radio)
    await expect(metric(page, 'signal-full-strength-rate')).toHaveText('960 kB/s')
  }
  await choose(page, 'Radio setup', 'Stock CommNet')
  await expect(rateSummary(page)).toHaveCount(0)
  await expect(scienceRate(page)).toHaveCount(0)
  await choose(page, 'Radio setup', kerbalism)
  await openRates(page)
  await expect(field(page, 'Antenna speed')).toHaveValue('2')
  await expect(field(page, 'Minimum science rate')).toHaveValue('100')
  await planner(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  await openPlanner(page)
  await openRates(page)
  await expect(field(page, 'Antenna speed')).toHaveValue('2')
  await expect(field(page, 'Minimum science rate')).toHaveValue('100')
  await section(page, 'Network')
  await openRates(page)
  await expect(field(page, 'Antenna speed')).toHaveValue('2')
  await expect(field(page, 'Minimum science rate')).toHaveValue('100')
  for (const [role, rate] of [['Relay', '4.5'], ['Surface', '2.2']] as const) {
    const editor = await openCustomNetworkAntenna(page, role)
    await expect(editor.getByRole('combobox', { name: 'Rate unit' })).toHaveText('kB/s')
    await expect(customNetworkField(editor, `${role} full-strength rate`)).toHaveValue(rate)
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  }
  await expect(metric(page, 'relay-neighbor-rate')).toHaveText('183.197 B/s')
  await expect(metric(page, 'relay-station-rate')).toHaveText('61.692 B/s')
})

test('opens the Network surface editor during the antenna menu transition', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await openPlanner(page)
  await choose(page, 'Radio setup', kerbalism)
  const relayEditor = await openCustomNetworkAntenna(page, 'Relay')
  await fillCustomPowerMetres(relayEditor, 'Relay power', '1000000000')
  await fillCustomRateBytes(relayEditor, 'Relay full-strength rate', '4500')
  await saveCustomNetworkAntenna(relayEditor)

  const picker = combo(page, 'Surface antenna')
  const option = page.getByRole('option', { name: 'Custom antenna…', exact: true })
  await selectDuringMenuTransition(picker, option)
  const editor = page.getByRole('dialog', { name: 'Custom antenna · Surface', exact: true })
  await expect(editor).toBeVisible()
})

test('keeps Deployment body options selectable during the menu transition', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await openPlanner(page)
  await planner(page).getByRole('tab', { name: 'Deployment', exact: true }).click()
  const picker = combo(page, 'Relay body')
  const option = page.getByRole('option', { name: 'Duna', exact: true })
  await selectDuringMenuTransition(picker, option, hasTouch ? 'touch' : 'mouse')
  await expect(picker).toHaveText('Duna')

  await picker.press('Enter')
  const listbox = page.getByRole('listbox', { name: 'Relay body', exact: true })
  await expect(option).toBeFocused()
  await option.press('Escape')
  await expect(listbox).toBeHidden()
  await expect(picker).toBeFocused()
})

for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }, { width: 1920, height: 1080 }]) {
  test(`keeps rate controls and both planning tabs usable at ${viewport.width}×${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport)
    await selectMission(page)
    await openPlanner(page)
    await choose(page, 'Radio setup', kerbalism)
    await setExponent(page)
    await openRates(page)
    await field(page, 'Antenna speed').fill('1')
    await field(page, 'Minimum science rate').fill('0')
    for (const role of ['Relay', 'Surface'] as const) {
      const editor = await openCustomNetworkAntenna(page, role)
      await fillCustomPowerMetres(editor, `${role} power`, '1000000000')
      const rateField = customNetworkField(editor, `${role} full-strength rate`)
      await fillCustomRateBytes(editor, `${role} full-strength rate`, '4500')
      await onScreen(rateField, page)
      await saveCustomNetworkAntenna(editor)
    }
    for (const id of ['relay-neighbor-rate', 'relay-station-rate']) {
      await expect(metric(page, id)).toHaveText(/(?:B|kB|MB|GB)\/s$/)
      await onScreen(metric(page, id), page)
    }
    await onScreen(planner(page).getByRole('button', { name: 'Close', exact: true }), page)
    await pageFits(page)
    if (testInfo.project.name === 'desktop') await page.screenshot({ path: `/tmp/bitrate-network-${viewport.width}.png`, animations: 'disabled' })
    await section(page, 'Signals')
    await manualHalfRange(page)
    await openRates(page)
    await expect(field(page, 'Minimum science rate')).toHaveValue('0')
    await onScreen(field(page, 'Antenna speed'), page)
    await onScreen(field(page, 'Full-strength rate A'), page)
    await onScreen(field(page, 'Full-strength rate B'), page)
    await expect(scienceRate(page)).toHaveText('70.313 B/s')
    await onScreen(scienceRate(page), page)
    await onScreen(planner(page).getByRole('button', { name: 'Close', exact: true }), page)
    await onScreen(planner(page).getByRole('button', { name: 'Close relay planner', exact: true }), page)
    await pageFits(page)
    if (testInfo.project.name === 'desktop') await page.screenshot({ path: `/tmp/bitrate-signals-${viewport.width}.png`, animations: 'disabled' })
    await planner(page).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
    await pageFits(page)
  })
}
