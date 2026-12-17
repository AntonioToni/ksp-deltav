import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { exploreSignalAlignment, openSignalSimulation, selectCircularSignalReference } from './helpers/signalGeometry'

const storageKey = 'ksp-deltav:relay-planner-mode'
const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const button = (page: Page, name: string) => planner(page).getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => planner(page).getByLabel(name, { exact: true }).and(planner(page).locator('input:visible'))
const combo = (page: Page, name: string) => /^Planet [AB]$/.test(name)
  ? planner(page).locator(`[data-signal-body="${name.at(-1)!.toLowerCase()}"]`).getByRole('combobox')
  : planner(page).getByRole('combobox', { name, exact: true })
const metric = (page: Page, id: string) => planner(page).getByTestId(id)
const modeGroup = (page: Page) => planner(page).getByRole('group', { name: 'Relay planner mode', exact: true })
const modeButton = (page: Page, mode: 'Basic' | 'Advanced') => modeGroup(page).getByRole('button', { name: mode, exact: true })
const endpoint = (page: Page, side: 'a' | 'b') => planner(page).locator(`[data-signal-endpoint-config="${side}"]`).getByRole('combobox')
let errors: string[]

test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto('./')
})

test.afterEach(() => expect(errors, 'Relay mode changes must not produce browser errors').toEqual([]))

async function openPlanner(page: Page) {
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  await expect(planner(page)).toBeVisible()
}

async function section(page: Page, name: 'Network' | 'Deployment' | 'Body data' | 'Signals') {
  await planner(page).getByRole('tab', { name, exact: true }).click()
}

async function setMode(page: Page, mode: 'Basic' | 'Advanced') {
  await modeButton(page, mode).click()
  await expect(modeButton(page, mode)).toHaveAttribute('aria-pressed', 'true')
  if (mode === 'Advanced') await openSignalSimulation(page, { ifAvailable: true })
}

async function choose(page: Page, label: string, value: string) {
  await combo(page, label).click()
  await page.getByRole('option', { name: value, exact: true }).click()
}

async function chooseEndpoint(page: Page, side: 'a' | 'b', value: string) {
  await endpoint(page, side).click()
  await page.getByRole('option', { name: value, exact: true }).click()
}

async function revealDetails(page: Page, name: RegExp) {
  const details = planner(page).locator('details:visible').filter({ has: page.locator('summary', { hasText: name }) })
  if (await details.getAttribute('open') === null) await details.locator('summary').click()
}

async function importExample(page: Page) {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8')) as { name: string }
  await page.getByRole('button', { name: 'Planetary system, planet packs & add-ons', exact: true }).click()
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await manager.getByRole('tab', { name: 'Custom packs', exact: true }).click()
  await manager.getByLabel('Import planet pack', { exact: true }).setInputFiles({ name: 'basic-mode-body.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) })
  await manager.getByRole('button', { name: `Use ${pack.name}`, exact: true }).click()
}

test('starts new users in one Basic mode across all four tabs with essential results', async ({ page }) => {
  await openPlanner(page)
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Orbit altitude')).toHaveValue('800')
  await expect(metric(page, 'relay-coverage')).toHaveText('100%')
  await expect(metric(page, 'relay-neighbor-distance')).toHaveText('2,424.9 km')
  await expect(metric(page, 'relay-period')).toHaveText('1h 32m 18s')
  await expect(metric(page, 'relay-neighbor-signal')).toBeVisible()
  await expect(metric(page, 'relay-station-signal')).toBeVisible()
  await expect(combo(page, 'DSN level')).toHaveCount(0)
  await expect(metric(page, 'relay-dsn-range')).toHaveCount(0)
  await section(page, 'Deployment')
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Target orbit altitude')).toHaveValue('800')
  await expect(field(page, 'Clearance margin')).toHaveCount(0)
  await expect(metric(page, 'relay-periapsis')).toHaveText('136.8 km')
  await expect(metric(page, 'relay-circularization')).toHaveText('269.3 m/s')
  await section(page, 'Body data')
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(metric(page, 'relay-body-reference-radius')).toHaveText('600 km')
  await expect(metric(page, 'relay-body-reference-atmosphere')).toHaveText('70 km')
  await expect(field(page, 'Gravitational parameter')).toHaveCount(0)
  await expect(field(page, 'Range multiplier')).toHaveCount(0)
  await section(page, 'Signals')
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(combo(page, 'Radio setup')).toBeVisible()
  await expect(combo(page, 'Planet A')).toHaveText('Kerbin')
  await expect(combo(page, 'Planet B')).toHaveText('Duna')
  await expect(combo(page, 'Kerbin antenna')).toBeVisible()
  await expect(combo(page, 'Duna antenna')).toBeVisible()
  await expect(combo(page, 'Signal geometry')).toHaveCount(0)
  await expect(field(page, 'Range multiplier')).toHaveCount(0)
  await expect(field(page, 'Occlusion factor')).toHaveCount(0)
  await expect(planner(page).getByTestId('interplanetary-planner')).toHaveAttribute('data-signal-geometry', 'actual')
  await expect(metric(page, 'orbital-envelope-chart')).toBeVisible()
  await expect(metric(page, 'signal-strength')).toHaveCount(0)
})

test('uses clear antenna and relay-link labels in both modes without flagging default settings', async ({ page }) => {
  await openPlanner(page)
  for (const radio of ['Stock CommNet', 'Kerbalism + CommNet']) {
    await section(page, 'Network')
    await choose(page, 'Radio setup', radio)
    const kerbalism = radio === 'Kerbalism + CommNet'
    const signal = await metric(page, 'relay-neighbor-signal').textContent()
    const rate = kerbalism ? await metric(page, 'relay-neighbor-rate').textContent() : null
    for (const mode of ['Advanced', 'Basic'] as const) {
      await setMode(page, mode)
      await expect(combo(page, 'Surface antenna')).toHaveText('Communotron 16')
      await expect(planner(page).getByText('Relay-to-relay link', { exact: true })).toBeVisible()
      await expect(metric(page, 'relay-neighbor-signal')).toHaveText(signal!)
      if (kerbalism) {
        await expect(metric(page, 'relay-neighbor-signal')).toHaveText('52.25%')
        await expect(metric(page, 'relay-neighbor-transmission-efficiency')).toHaveText('2.02%')
        await expect(planner(page).getByRole('heading', { name: 'Relay-to-relay link' }).locator('..').getByText('Science rate', { exact: true })).toBeVisible()
        await expect(metric(page, 'relay-neighbor-rate')).toHaveText(rate!)
      } else {
        await expect(metric(page, 'relay-neighbor-rate')).toHaveCount(0)
        await expect(metric(page, 'relay-neighbor-transmission-efficiency')).toHaveCount(0)
      }
      for (const name of ['Network', 'Deployment', 'Body data', 'Signals'] as const) {
        await section(page, name)
        await expect(button(page, 'View settings')).toHaveCount(0)
        await expect(planner(page).getByRole('note').filter({ hasText: 'Custom advanced settings are active.' })).toHaveCount(0)
      }
      await section(page, 'Network')
    }
  }
})

test('shows advanced-setting notices only in affected tabs and clears them when defaults are restored', async ({ page }) => {
  await openPlanner(page)
  const defaultSignal = await metric(page, 'relay-neighbor-signal').textContent()
  await setMode(page, 'Advanced')
  await section(page, 'Body data')
  await field(page, 'Range multiplier').fill('2')
  await section(page, 'Network')
  const customizedSignal = await metric(page, 'relay-neighbor-signal').textContent()
  expect(customizedSignal).not.toBe(defaultSignal)
  await setMode(page, 'Basic')
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(customizedSignal!)
  await expect(button(page, 'View settings')).toBeVisible()
  await section(page, 'Deployment')
  await expect(button(page, 'View settings')).toHaveCount(0)
  await section(page, 'Body data')
  await expect(button(page, 'View settings')).toBeVisible()
  await section(page, 'Signals')
  await expect(button(page, 'View settings')).toBeVisible()
  const signal = await metric(page, 'envelope-worst-signal').textContent()
  await button(page, 'View settings').click()
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Range multiplier')).toHaveValue('2')
  await expect(metric(page, 'envelope-worst-signal')).toHaveText(signal!)
  await field(page, 'Range multiplier').fill('1')
  await setMode(page, 'Basic')
  for (const name of ['Signals', 'Body data', 'Deployment', 'Network'] as const) {
    await section(page, name)
    await expect(button(page, 'View settings')).toHaveCount(0)
  }
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(defaultSignal!)
})

test('remembers the selected mode after reopening, reloading, and changing planet packs', async ({ page }) => {
  await openPlanner(page)
  await setMode(page, 'Advanced')
  await expect(combo(page, 'DSN level')).toBeVisible()
  await expect(metric(page, 'relay-dsn-range')).toHaveText('1.1 Gm')
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('advanced')
  await button(page, 'Close').click()
  await openPlanner(page)
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(planner(page)).toBeVisible()
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Close').click()
  await page.getByRole('button', { name: 'RSS', exact: true }).click()
  await openPlanner(page)
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await expect(combo(page, 'Relay body')).toHaveText('Earth')
  await setMode(page, 'Basic')
  await page.reload()
  await expect(planner(page)).toBeVisible()
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
})

test('keeps a saved relay array and its results active while Basic keeps its editor accessible', async ({ page }) => {
  await openPlanner(page)
  await setMode(page, 'Advanced')
  await field(page, 'Orbit altitude').fill('900')
  await choose(page, 'Relay antenna', 'Antenna array…')
  const editor = page.getByRole('dialog', { name: 'Relay antenna array', exact: true })
  await editor.getByRole('spinbutton', { name: 'Antenna count 1', exact: true }).fill('4')
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(combo(page, 'Relay antenna')).toHaveText('Array (4)')
  const distance = await metric(page, 'relay-neighbor-distance').textContent()
  const signal = await metric(page, 'relay-neighbor-signal').textContent()
  await setMode(page, 'Basic')
  await expect(field(page, 'Orbit altitude')).toHaveValue('900')
  await expect(combo(page, 'Relay antenna')).toHaveText('Array (4)')
  await expect(metric(page, 'relay-neighbor-distance')).toHaveText(distance!)
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(signal!)
  await expect(metric(page, 'relay-dsn-range')).toHaveCount(0)
  await expect(button(page, 'View settings')).toHaveCount(0)
  await choose(page, 'Relay antenna', 'Antenna array…')
  await expect(editor.getByRole('spinbutton', { name: 'Antenna count 1', exact: true })).toHaveValue('4')
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
})

test('retains exact customized body values and exposes active range and occlusion settings', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Body data')
  await button(page, 'Edit in Advanced mode').click()
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  const mu = '3531600000000.125'
  await field(page, 'Gravitational parameter').fill(mu)
  await field(page, 'Range multiplier').fill('2')
  await choose(page, 'Occlusion', 'KSP normal')
  await section(page, 'Network')
  const signal = await metric(page, 'relay-neighbor-signal').textContent()
  await setMode(page, 'Basic')
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(signal!)
  await button(page, 'View settings').click()
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await expect(planner(page).getByRole('tab', { name: 'Body data', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(field(page, 'Gravitational parameter')).toHaveValue('3,531,600,000,000.125')
  await expect(field(page, 'Range multiplier')).toHaveValue('2')
  await expect(combo(page, 'Occlusion')).toHaveText('KSP normal')
  await setMode(page, 'Basic')
  await expect(metric(page, 'relay-body-reference-mu')).toHaveAccessibleDescription(`Full value: ${mu} m³/s²`)
  await expect(field(page, 'Gravitational parameter')).toHaveCount(0)
})

test('continues applying a hidden clearance margin and keeps blocked deployment actionable', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Deployment')
  await setMode(page, 'Advanced')
  await field(page, 'Clearance margin').fill('100')
  await expect(metric(page, 'relay-deployment-status')).toHaveText('Deployment blocked')
  const periapsis = await metric(page, 'relay-periapsis').textContent()
  await setMode(page, 'Basic')
  await expect(field(page, 'Clearance margin')).toHaveCount(0)
  await expect(metric(page, 'relay-periapsis')).toHaveText(periapsis!)
  await expect(metric(page, 'relay-deployment-status')).toHaveText('Deployment blocked')
  await button(page, 'View settings').click()
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Clearance margin')).toHaveValue('100')
})

test('makes a hidden Network clearance margin discoverable without resetting its calculation', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Deployment')
  await setMode(page, 'Advanced')
  await field(page, 'Clearance margin').fill('20')
  await expect(metric(page, 'relay-deployment-status')).toHaveText('Orbit fits entered limits')
  await section(page, 'Network')
  const altitude = await field(page, 'Orbit altitude').inputValue()
  const coverage = await metric(page, 'relay-coverage').textContent()
  const signal = await metric(page, 'relay-neighbor-signal').textContent()
  await setMode(page, 'Basic')
  await expect(field(page, 'Orbit altitude')).toHaveValue(altitude)
  await expect(metric(page, 'relay-coverage')).toHaveText(coverage!)
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(signal!)
  await expect(button(page, 'View settings')).toBeVisible()
  await button(page, 'View settings').click()
  await expect(modeButton(page, 'Advanced')).toHaveAttribute('aria-pressed', 'true')
  await expect(planner(page).getByRole('tab', { name: 'Deployment', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(field(page, 'Clearance margin')).toHaveValue('20')
  await field(page, 'Clearance margin').fill('10')
  await section(page, 'Network')
  await setMode(page, 'Basic')
  await expect(button(page, 'View settings')).toHaveCount(0)
})

test('provides an Advanced entry point when a custom body has no required reference physics', async ({ page }) => {
  await importExample(page)
  await openPlanner(page)
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(planner(page).getByRole('tab', { name: 'Body data', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(metric(page, 'relay-body-reference-radius')).toHaveText('Not supplied')
  await expect(metric(page, 'relay-body-reference-mu')).toHaveText('Not supplied')
  await expect(planner(page).getByRole('alert').filter({ hasText: /needs valid/ })).toBeVisible()
  await button(page, 'Edit in Advanced mode').click()
  await field(page, 'Body radius').fill('600')
  await field(page, 'Gravitational parameter').fill('3531600000000')
  await expect(field(page, 'Atmosphere height')).toHaveValue('0')
  await setMode(page, 'Basic')
  await expect(metric(page, 'relay-body-reference-radius')).toHaveText('600 km')
  await expect(metric(page, 'relay-body-reference-soi')).toHaveText('Not supplied')
  await section(page, 'Network')
  await expect(metric(page, 'relay-coverage')).toHaveText('100%')
})

test('keeps Stock and Kerbalism estimates and DSN receiving available in Basic Signals', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Signals')
  await selectCircularSignalReference(page)
  await exploreSignalAlignment(page, 90)
  await expect(metric(page, 'envelope-alignment-distance')).toHaveText('24.79 Gm')
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('84.61%')
  await choose(page, 'Radio setup', 'Kerbalism + CommNet')
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('84.61%')
  await expect(metric(page, 'envelope-alignment-efficiency')).toHaveText('36.63%')
  const rate = await metric(page, 'envelope-alignment-science').textContent()
  await setMode(page, 'Advanced')
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('84.61%')
  await expect(metric(page, 'envelope-alignment-efficiency')).toHaveText('36.63%')
  await expect(metric(page, 'envelope-alignment-science')).toHaveText(rate!)
  await setMode(page, 'Basic')
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('84.61%')
  await expect(metric(page, 'envelope-alignment-efficiency')).toHaveText('36.63%')
  await expect(metric(page, 'envelope-alignment-science')).toHaveText(rate!)
  await choose(page, 'Radio setup', 'Stock CommNet')
  await expect(metric(page, 'envelope-alignment-efficiency')).toHaveCount(0)
  await chooseEndpoint(page, 'a', 'DSN level 3')
  await expect(planner(page).getByRole('combobox', { name: 'Transmitter body' })).toHaveText('Duna')
  await expect(planner(page).getByRole('region', { name: 'Receiver', exact: true }).getByRole('combobox', { name: 'Kerbin antenna' })).toHaveText('DSN level 3')
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('93.4%')
})

test('keeps hidden Kerbalism calibration and science overrides active in Basic', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Signals')
  await selectCircularSignalReference(page)
  await exploreSignalAlignment(page, 90)
  await setMode(page, 'Advanced')
  await choose(page, 'Radio setup', 'Kerbalism + CommNet')
  await revealDetails(page, /Kerbalism damping/)
  await choose(page, 'Damping mode', 'Custom exponent')
  await field(page, 'Damping exponent').fill('2')
  await revealDetails(page, /Science rate settings/)
  await field(page, 'Antenna speed').fill('2')
  const strength = await metric(page, 'envelope-alignment-signal').textContent()
  const efficiency = await metric(page, 'envelope-alignment-efficiency').textContent()
  const rate = await metric(page, 'envelope-alignment-science').textContent()
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('84.61%')
  await setMode(page, 'Basic')
  await expect(field(page, 'Damping exponent')).toHaveCount(0)
  await expect(field(page, 'Antenna speed')).toHaveCount(0)
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText(strength!)
  await expect(metric(page, 'envelope-alignment-efficiency')).toHaveText(efficiency!)
  await expect(metric(page, 'envelope-alignment-science')).toHaveText(rate!)
  await button(page, 'View settings').click()
  await revealDetails(page, /Kerbalism damping/)
  await expect(field(page, 'Damping exponent')).toHaveValue('2')
  await revealDetails(page, /Science rate settings/)
  await expect(field(page, 'Antenna speed')).toHaveValue('2')
})

test('provides manual signal geometry entry when a custom pack has no reference orbits', async ({ page }) => {
  await importExample(page)
  await openPlanner(page)
  await section(page, 'Signals')
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(planner(page).getByText(/Reference orbits are unavailable for this pair/)).toBeVisible()
  await expect(field(page, 'Orbit radius A')).toHaveCount(0)
  await button(page, 'Edit in Advanced mode').click()
  await expect(combo(page, 'Signal geometry')).toHaveText('Manual orbits')
  await expect(field(page, 'Orbit radius A')).toHaveValue('')
  await field(page, 'Orbit radius A').fill('10')
  await field(page, 'Orbit radius B').fill('20')
  await field(page, 'Central radius').fill('100000')
  await exploreSignalAlignment(page, 90)
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('87.24%')
  await setMode(page, 'Basic')
  await exploreSignalAlignment(page, 90)
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('87.24%')
})

test('keeps RSS local signals independent of the hidden DSN level', async ({ page }) => {
  await page.getByRole('button', { name: 'RSS', exact: true }).click()
  await openPlanner(page)
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await expect(combo(page, 'Radio setup')).toHaveText('RSS CommNet (without CBK)')
  const neighbor = await metric(page, 'relay-neighbor-signal').textContent()
  const surface = await metric(page, 'relay-station-signal').textContent()
  await setMode(page, 'Advanced')
  await choose(page, 'DSN level', 'DSN level 1')
  await expect(metric(page, 'relay-dsn-range')).toHaveText('447.2 Mm')
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(neighbor!)
  await expect(metric(page, 'relay-station-signal')).toHaveText(surface!)
  await setMode(page, 'Basic')
  await expect(combo(page, 'DSN level')).toHaveCount(0)
  await expect(metric(page, 'relay-neighbor-signal')).toHaveText(neighbor!)
  await expect(metric(page, 'relay-station-signal')).toHaveText(surface!)
})

test('keeps manual signal geometry active in Basic and reopens its exact Advanced fields', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Signals')
  await setMode(page, 'Advanced')
  await choose(page, 'Signal geometry', 'Manual orbits')
  await field(page, 'Orbit radius A').fill('10')
  await field(page, 'Orbit radius B').fill('20')
  await field(page, 'Central radius').fill('100000')
  await expect(metric(page, 'signal-distance')).toHaveText('22.361 Gm')
  await expect(metric(page, 'signal-strength')).toHaveText('87.24%')
  await exploreSignalAlignment(page, 90)
  await setMode(page, 'Basic')
  await expect(field(page, 'Orbit radius A')).toHaveCount(0)
  await expect(combo(page, 'Signal geometry')).toHaveCount(0)
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('87.24%')
  await expect(planner(page).getByRole('slider', { name: 'Explore orbital alignment', exact: true })).toHaveAttribute('aria-valuenow', '90')
  await button(page, 'View settings').click()
  await expect(field(page, 'Orbit radius A')).toHaveValue('10')
  await expect(field(page, 'Orbit radius B')).toHaveValue('20')
  await expect(field(page, 'Central radius')).toHaveValue('100,000')
})

test('exposes hidden invalid signal overrides without replacing or ignoring their values', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Signals')
  await selectCircularSignalReference(page)
  await setMode(page, 'Advanced')
  await field(page, 'Range multiplier').fill('0')
  await setMode(page, 'Basic')
  await expect(metric(page, 'signal-strength')).toHaveCount(0)
  await expect(planner(page).getByRole('alert')).toContainText(/Range multiplier/)
  await button(page, 'Edit in Advanced mode').click()
  await expect(field(page, 'Range multiplier')).toHaveValue('0')
  await field(page, 'Range multiplier').fill('1')
  await openSignalSimulation(page)
  await expect(metric(page, 'signal-strength')).toHaveText('84.61%')
})

test('keeps an invalid hidden DSN configuration visible and editable from Basic Network', async ({ page }) => {
  await openPlanner(page)
  await setMode(page, 'Advanced')
  await choose(page, 'DSN level', 'Custom power')
  await field(page, 'DSN power').fill('0')
  await setMode(page, 'Basic')
  await expect(combo(page, 'DSN level')).toHaveCount(0)
  await expect(field(page, 'DSN power')).toHaveCount(0)
  await expect(planner(page).getByRole('alert')).toContainText(/DSN power/)
  await button(page, 'Edit in Advanced mode').click()
  await expect(field(page, 'DSN power')).toHaveValue('0')
  await field(page, 'DSN power').fill('250000000000')
  await expect(metric(page, 'relay-coverage')).toHaveText('100%')
})

test('retains receiver validation and lets Basic users correct a direct-only receiving antenna', async ({ page }) => {
  await openPlanner(page)
  await section(page, 'Signals')
  await selectCircularSignalReference(page)
  await chooseEndpoint(page, 'b', 'Communotron 16')
  await expect(metric(page, 'envelope-alignment-signal')).toHaveCount(0)
  await expect(planner(page).getByText(/Choose a relay-capable antenna/)).toBeVisible()
  await chooseEndpoint(page, 'b', 'RA-100')
  await expect(modeButton(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await exploreSignalAlignment(page, 90)
  await expect(metric(page, 'envelope-alignment-signal')).toHaveText('84.61%')
})

for (const viewport of [{ width: 320, height: 568 }, { width: 375, height: 812 }, { width: 667, height: 375 }, { width: 1280, height: 900 }, { width: 3440, height: 1440 }]) {
  test(`keeps both complexity modes and all tabs usable at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openPlanner(page)
    const content = planner(page).locator('.MuiDialogContent-root')
    for (const radio of ['Stock CommNet', 'Kerbalism + CommNet']) {
      await section(page, 'Network')
      await choose(page, 'Radio setup', radio)
      for (const mode of ['Basic', 'Advanced'] as const) {
        await setMode(page, mode)
        for (const name of ['Network', 'Deployment', 'Body data', 'Signals'] as const) {
          await section(page, name)
          await expect(modeButton(page, mode)).toBeInViewport({ ratio: 1 })
          await expect(button(page, 'Close')).toBeInViewport({ ratio: 1 })
          if (name === 'Network') {
            await expect(combo(page, 'Surface antenna')).toHaveText('Communotron 16')
            const antennaText = await combo(page, 'Surface antenna').evaluate(element => {
              const value = element.querySelector('span[aria-description]')
              if (!value) throw new Error('Surface antenna must display its selected name')
              const text = document.createRange()
              text.selectNodeContents(value)
              const bounds = text.getBoundingClientRect()
              const selectBounds = element.getBoundingClientRect()
              const style = getComputedStyle(element)
              return {
                left: bounds.left,
                right: bounds.right,
                contentLeft: selectBounds.left + parseFloat(style.paddingLeft),
                contentRight: selectBounds.right - parseFloat(style.paddingRight),
              }
            })
            expect(antennaText.left, `${radio} ${mode}: antenna text starts inside the select`).toBeGreaterThanOrEqual(antennaText.contentLeft - 1)
            expect(antennaText.right, `${radio} ${mode}: Communotron 16 fits without truncation`).toBeLessThanOrEqual(antennaText.contentRight + 1)
          }
          expect(await content.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(await content.evaluate(element => element.clientWidth + 1))
          expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))).toEqual(viewport)
        }
      }
    }
  })
}
