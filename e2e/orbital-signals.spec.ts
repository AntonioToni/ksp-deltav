import { openSignalSimulation } from './helpers/signalGeometry'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { getSignalOrbitalCatalog } from '../src/data/signalOrbitalCatalog'
import { stockPack } from '../src/data/stock'
import { calculateOrbitalSignal } from '../src/utils/orbitalSignals'
import type { PlanetPack } from '../src/types/planner'

const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const signals = (page: Page) => planner(page).getByTestId('interplanetary-planner')
const metric = (page: Page, id: string) => planner(page).getByTestId(id)
const field = (page: Page, name: string) => planner(page).getByLabel(name, { exact: true }).and(planner(page).locator('input:visible'))
const combo = (page: Page, name: string) => /^Planet [AB]$/.test(name)
  ? planner(page).locator(`[data-signal-body="${name.at(-1)!.toLowerCase()}"]`).getByRole('combobox')
  : /^Antenna [AB]$/.test(name)
  ? planner(page).locator(`[data-signal-endpoint-config="${name.at(-1)!.toLowerCase()}"]`).getByRole('combobox')
  : planner(page).getByRole('combobox', { name, exact: true })
const modeGroup = (page: Page) => planner(page).getByRole('group', { name: 'Relay planner mode', exact: true })
const positions = (page: Page) => planner(page).getByRole('group', { name: 'Planet position mode', exact: true })
const phase = (page: Page) => planner(page).getByRole('slider', { name: 'Planet positions', exact: true })
const orbitPosition = (page: Page, body: string) => planner(page).getByRole('slider', { name: `${body} position`, exact: true })
let browserErrors: string[]

test.beforeEach(async ({ page }) => {
  browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  await page.goto('./')
})

test.afterEach(() => expect(browserErrors, 'Orbital planning should not produce browser errors').toEqual([]))

async function openSignals(page: Page) {
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  await planner(page).getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(signals(page)).toBeVisible()
}

async function choose(page: Page, label: string, option: string) {
  await combo(page, label).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function complexity(page: Page, mode: 'Basic' | 'Advanced') {
  await modeGroup(page).getByRole('button', { name: mode, exact: true }).click()
  if (mode === 'Advanced') await openSignalSimulation(page)
}

async function positionMode(page: Page, mode: 'Relative phase' | 'Orbital positions' | 'In-game date') {
  await complexity(page, 'Advanced')
  await positions(page).getByRole('button', { name: mode, exact: true }).click()
}

async function openDetails(page: Page, text: string) {
  const summary = planner(page).locator('summary:visible').filter({ hasText: text })
  if (!await summary.evaluate(element => element.parentElement!.hasAttribute('open'))) await summary.click()
}

async function configureDresRadio(page: Page) {
  await complexity(page, 'Advanced')
  await choose(page, 'Radio setup', 'Probes Before Crew + Kerbalism')
  await choose(page, 'Planet B', 'Dres')
  await choose(page, 'Antenna A', 'DSN level 3')
  await choose(page, 'Antenna B', 'Antenna array…')
  const array = page.getByRole('dialog', { name: 'Endpoint B antenna array', exact: true })
  await array.getByRole('combobox', { name: 'Antenna 1', exact: true }).click()
  await page.getByRole('option', { name: 'Communotron HG-55', exact: true }).click()
  await array.getByRole('spinbutton', { name: 'Antenna count 1', exact: true }).fill('2')
  await array.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(array).not.toBeVisible()
  await expect(field(page, 'DSN modifier')).toHaveValue('1')
  await expect(field(page, 'Range multiplier')).toHaveValue('1')
  await expect(metric(page, 'signal-power-b')).toHaveText('Effective power 42.045 Gm')
  await expect(metric(page, 'signal-range')).toHaveText('102.524 Gm')
  await expect(metric(page, 'signal-full-strength-rate')).toHaveText('300 kB/s')
}

function distanceInMetres(text: string) {
  const match = /([\d,.]+)\s+(Tm|Gm|Mm|km|m)/.exec(text)
  if (!match) throw new Error(`No displayed distance in ${text}`)
  return Number(match[1]!.replaceAll(',', '')) * ({ Tm: 1e12, Gm: 1e9, Mm: 1e6, km: 1e3, m: 1 }[match[2]!] ?? NaN)
}

test('defaults Basic Signals to actual 3D orbits and keeps the phase configuration exploratory', async ({ page }) => {
  await openSignals(page)
  await expect(modeGroup(page).getByRole('button', { name: 'Basic', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(signals(page)).toHaveAttribute('data-signal-geometry', 'actual')
  await expect(signals(page)).toHaveAttribute('data-signal-position-mode', 'phase')
  await expect(positions(page)).toHaveCount(0)
  await expect(metric(page, 'orbital-envelope-chart')).toBeVisible()
  await expect(combo(page, 'Signal geometry')).toHaveCount(0)
  await choose(page, 'Planet B', 'Dres')
  await complexity(page, 'Advanced')
  // At the default 90° sweep Dres happens to cross its reference plane
  // (argument of periapsis 90°). Move off that node before inspecting z.
  const dres = orbitPosition(page, 'Dres')
  const kerbin = orbitPosition(page, 'Kerbin')
  await dres.press('ArrowRight')
  await expect(dres).toHaveAttribute('aria-valuenow', '91')
  await expect(kerbin).toHaveAttribute('aria-valuenow', '0')
  const orbit = metric(page, 'signals-orbit-diagram')
  await expect(orbit).toHaveAttribute('data-signal-geometry', 'actual')
  await expect(orbit).toHaveAttribute('data-signal-phase', '91')
  const z = Number(await orbit.locator('[data-signal-endpoint="b"]').getAttribute('data-position-z-m'))
  expect(Math.abs(z)).toBeGreaterThan(1_000_000)
  await expect(orbit.locator('[data-signal-orbit-body="stock:dres"]')).toHaveAttribute('data-signal-orbit-parent', 'stock:kerbol')
  await expect(metric(page, 'signals-strength-chart').locator('[data-signal-curve]')).toHaveCount(1)
  await expect(orbit).toHaveAccessibleDescription(/3D geometry projected into 2D.*one common scale.*markers are enlarged/)
  await expect(planner(page).getByText('Signal strength over orbit', { exact: true })).toBeVisible()
  await openDetails(page, 'Signal assumptions and sources')
  await openDetails(page, 'In-game date and orbital simulation')
  await expect(planner(page).getByText(/Relative phase does not predict an in-game date/)).toBeVisible()
  await planner(page).getByText('Signal assumptions and sources', { exact: true }).click()
  await complexity(page, 'Advanced')
  await expect(field(page, 'Kerbin angle')).toHaveCount(0)
  const original = await metric(page, 'signal-distance').textContent()
  await kerbin.press('PageUp')
  await expect(kerbin).toHaveAttribute('aria-valuenow', '10')
  await expect(dres).toHaveAttribute('aria-valuenow', '91')
  await expect(orbit).toHaveAttribute('data-signal-phase', '81')
  await expect(metric(page, 'signal-distance')).not.toHaveText(original!)
  await complexity(page, 'Basic')
  await expect(metric(page, 'signal-distance')).toHaveCount(0)
  await expect(metric(page, 'orbital-envelope-chart')).toBeVisible()
  await expect(planner(page).getByRole('button', { name: 'View settings', exact: true })).toBeVisible()
  // The hidden reference UT also changes ancestor/occluder positions in phase
  // exploration, even after the reference-angle override is restored.
  await complexity(page, 'Advanced')
  await kerbin.press('Home')
  await openDetails(page, 'Reference settings')
  await field(page, 'Reference time (UT)').fill('123456.125')
  await expect(orbit).toHaveAttribute('data-signal-ut', '123456.125')
  await planner(page).getByText('Reference settings · Modified time', { exact: true }).click()
  await expect(field(page, 'Reference time (UT)')).toHaveCount(0)
  await positionMode(page, 'In-game date')
  await expect(field(page, 'Universal time')).toHaveValue('0')
  await field(page, 'Universal time').fill('21600.25')
  await expect(field(page, 'In-game day')).toHaveValue('2')
  await positionMode(page, 'Orbital positions')
  await expect(orbit).toHaveAttribute('data-signal-ut', '123456.125')
  await complexity(page, 'Basic')
  await expect(planner(page).getByRole('button', { name: 'View settings', exact: true })).toBeVisible()
  await complexity(page, 'Advanced')
  await openDetails(page, 'Reference settings')
  await expect(field(page, 'Reference time (UT)')).toHaveValue('123,456.125')
  await field(page, 'Reference time (UT)').fill('0')
  await complexity(page, 'Basic')
  await expect(planner(page).getByRole('button', { name: 'View settings', exact: true })).toHaveCount(0)
})

test('reproduces the PBC two-HG-55 Dres comparison from an exact manual link distance', async ({ page }) => {
  await openSignals(page)
  await configureDresRadio(page)
  await choose(page, 'Signal geometry', 'Manual link distance')
  await field(page, 'Link distance').fill('23')
  await expect(signals(page)).toHaveAttribute('data-signal-geometry', 'manual-distance')
  await expect(metric(page, 'signal-distance')).toHaveText('23 Gm')
  await expect(metric(page, 'signal-strength')).toHaveText('87.16%')
  await expect(metric(page, 'signal-transmission-efficiency')).toHaveText('43.79%')
  await expect(metric(page, 'signal-science-rate')).toHaveText('131.363 kB/s')
  await expect(metric(page, 'signals-orbit-diagram')).toHaveCount(0)
  await expect(metric(page, 'signals-strength-chart')).toHaveCount(0)
  await expect(positions(page)).toHaveCount(0)
  await expect(metric(page, 'signal-best')).toHaveCount(0)
  await expect(metric(page, 'signal-worst')).toHaveCount(0)
  await expect(planner(page).getByText(/Distance alone cannot determine body blocking/)).toBeVisible()
  await complexity(page, 'Basic')
  await expect(metric(page, 'signal-science-rate')).toHaveText('131.363 kB/s')
  await expect(metric(page, 'signals-strength-chart')).toHaveCount(0)
  await complexity(page, 'Advanced')
  await expect(field(page, 'Link distance')).toHaveValue('23')
})

test('naturally matches Year 8 Day 214 near Dres periapsis using the pinned orbital elements', async ({ page }) => {
  await openSignals(page)
  await configureDresRadio(page)
  await complexity(page, 'Basic')
  await positionMode(page, 'In-game date')
  await expect(planner(page).getByRole('textbox', { name: 'In-game time', exact: true })).toHaveValue('00:00:00')
  await field(page, 'In-game year').fill('8')
  await field(page, 'In-game day').fill('214')
  await planner(page).getByRole('textbox', { name: 'In-game time', exact: true }).fill('01:58:00')
  await expect(signals(page)).toHaveAttribute('data-signal-position-mode', 'date')
  await expect(metric(page, 'signals-orbit-diagram')).toHaveAttribute('data-signal-ut', '69019080')
  await expect(metric(page, 'signal-distance')).toHaveText('23.002 Gm')
  await expect(metric(page, 'signal-strength')).toHaveText('87.16%')
  await expect(metric(page, 'signal-transmission-efficiency')).toHaveText('43.78%')
  await expect(metric(page, 'signal-science-rate')).toHaveText('131.349 kB/s')
  await expect(metric(page, 'signal-best-rate')).toBeVisible()
  await expect(metric(page, 'signal-worst-rate')).toBeVisible()
  const chart = metric(page, 'signals-strength-chart')
  await expect(chart).toHaveAttribute('aria-label', 'Signal strength by in-game time')
  await expect(chart).toHaveAttribute('data-signal-position-mode', 'date')
  await expect(chart.locator('[data-signal-time-marker]')).toHaveAttribute('data-signal-time-marker', '69019080')
  await expect(chart.locator('[data-signal-curve]')).toHaveCount(2)
  await complexity(page, 'Advanced')
  await expect(field(page, 'Universal time')).toHaveValue('69,019,080')
  await field(page, 'Universal time').fill('69019260')
  await expect(planner(page).getByRole('textbox', { name: 'In-game time', exact: true })).toHaveValue('02:01:00')
  await expect(metric(page, 'signals-orbit-diagram')).toHaveAttribute('data-signal-ut', '69019260')
})

test('navigates the calculated phase and date extrema without presenting them as global orbital limits', async ({ page }) => {
  await openSignals(page)
  await choose(page, 'Planet B', 'Dres')
  await complexity(page, 'Advanced')
  const kerbin = orbitPosition(page, 'Kerbin')
  const dres = orbitPosition(page, 'Dres')
  const orbit = metric(page, 'signals-orbit-diagram')
  await kerbin.press('PageUp')
  const initialAngle = await dres.getAttribute('aria-valuenow')
  await planner(page).getByRole('button', { name: 'Closest', exact: true }).click()
  await expect(dres).not.toHaveAttribute('aria-valuenow', initialAngle!)
  const closestPhase = Number(await orbit.getAttribute('data-signal-phase'))
  expect(Math.abs(closestPhase)).toBeGreaterThan(.1)
  const closest = distanceInMetres(await metric(page, 'signal-distance').textContent() ?? '')
  const best = distanceInMetres(await metric(page, 'signal-best').locator('..').textContent() ?? '')
  expect(closest).toBeCloseTo(best, -5)
  await planner(page).getByRole('button', { name: 'Farthest', exact: true }).click()
  const farthestPhase = Number(await orbit.getAttribute('data-signal-phase'))
  expect(Math.abs(farthestPhase - 180)).toBeGreaterThan(.1)
  const farthest = distanceInMetres(await metric(page, 'signal-distance').textContent() ?? '')
  expect(farthest).toBeGreaterThan(closest)
  await expect(metric(page, 'signal-extrema-scope')).toHaveText('Range-only signal · Selected orbital sweep')
  const chart = metric(page, 'signals-strength-chart')
  await chart.press('ArrowRight')
  await expect(kerbin).toHaveAttribute('aria-valuenow', '10')
  await expect.poll(async () => Number(await dres.getAttribute('aria-valuenow'))).toBeCloseTo((Math.min(360, farthestPhase + 1) + 10) % 360, 5)
  await positionMode(page, 'In-game date')
  await expect(planner(page).getByText('Signal strength over time', { exact: true })).toBeVisible()
  await expect(planner(page).getByText('One synodic period around the selected date', { exact: true })).toBeVisible()
  const interval = await chart.evaluate(element => [element.getAttribute('data-signal-interval-start'), element.getAttribute('data-signal-interval-end')])
  expect(Number(interval[1])).toBeGreaterThan(Number(interval[0]))
  await planner(page).getByRole('button', { name: 'Closest', exact: true }).click()
  await expect(chart).toHaveAttribute('data-signal-interval-start', interval[0]!)
  await expect(chart).toHaveAttribute('data-signal-interval-end', interval[1]!)
  await planner(page).getByRole('button', { name: 'Farthest', exact: true }).click()
  await expect(chart).toHaveAttribute('data-signal-interval-start', interval[0]!)
  await expect(chart).toHaveAttribute('data-signal-interval-end', interval[1]!)
  await expect(metric(page, 'signal-extrema-scope')).toBeVisible()
  await expect(metric(page, 'signal-extrema-scope')).toHaveText('Range-only signal · Selected time window')
  await expect(chart).toHaveAccessibleDescription(/not absolute long-term extrema/)
})

test('resolves moons around different parents into common three-dimensional coordinates', async ({ page }) => {
  await openSignals(page)
  await choose(page, 'Planet A', 'Mun')
  await choose(page, 'Planet B', 'Ike')
  await positionMode(page, 'In-game date')
  const orbit = metric(page, 'signals-orbit-diagram')
  await expect(orbit.locator('[data-signal-orbit-body="stock:mun"]')).toHaveAttribute('data-signal-orbit-parent', 'stock:kerbin')
  await expect(orbit.locator('[data-signal-orbit-body="stock:ike"]')).toHaveAttribute('data-signal-orbit-parent', 'stock:duna')
  const points = await orbit.locator('[data-signal-endpoint]').evaluateAll(elements => elements.map(element => ({
    x: Number(element.getAttribute('data-position-x-m')),
    y: Number(element.getAttribute('data-position-y-m')),
    z: Number(element.getAttribute('data-position-z-m')),
  })))
  expect(points).toHaveLength(2)
  for (const point of points) expect(Math.hypot(point.x, point.y, point.z)).toBeGreaterThan(1e9)
  expect(distanceInMetres(await metric(page, 'signal-distance').textContent() ?? '')).toBeGreaterThan(1e9)
  await positionMode(page, 'Relative phase')
  await expect(combo(page, 'Planet A')).toHaveText('Mun')
  await expect(combo(page, 'Planet B')).toHaveText('Ike')
})

test('preserves the selected three-dimensional configuration when reversing an Actual link', async ({ page }) => {
  await openSignals(page)
  await choose(page, 'Planet B', 'Dres')
  await complexity(page, 'Advanced')
  const kerbin = orbitPosition(page, 'Kerbin')
  const dres = orbitPosition(page, 'Dres')
  const orbit = metric(page, 'signals-orbit-diagram')
  await dres.press('Home')
  const seamDistance = await metric(page, 'signal-distance').textContent()
  await dres.press('End')
  await expect(dres).toHaveAttribute('aria-valuenow', '360')
  await expect(orbit).toHaveAttribute('data-signal-phase', '0')
  await expect(metric(page, 'signal-distance')).toHaveText(seamDistance!)
  await kerbin.press('End')
  await kerbin.press('ArrowLeft')
  await expect(kerbin).toHaveAttribute('aria-valuenow', '359')
  await expect(dres).toHaveAttribute('aria-valuenow', '360')
  await expect(orbit).toHaveAttribute('data-signal-phase', '1')
  const coordinates = () => orbit.locator('[data-signal-endpoint]').evaluateAll(elements => elements.map(element => [
    Number(element.getAttribute('data-position-x-m')),
    Number(element.getAttribute('data-position-y-m')),
    Number(element.getAttribute('data-position-z-m')),
  ]))
  await openDetails(page, 'Reference settings')
  await field(page, 'Kerbin angle').fill('37.25')
  await field(page, 'Dres angle').fill('128.5')
  await expect(orbit).toHaveAttribute('data-signal-phase', '91.25')
  const original = calculateOrbitalSignal({
    bodies: getSignalOrbitalCatalog(stockPack).bodies, bodyAId: 'stock:kerbin', bodyBId: 'stock:dres',
    geometry: 'actual', positionMode: 'phase', referenceTrueAnomalyDeg: 37.25, phaseDeg: 91.25, utS: 0,
    powerA: 1e11, powerB: 1e11, rangeMultiplier: 1, occlusionFactor: 1,
  })
  if (original.status !== 'success') throw new Error(original.errors.join(', '))
  const before = await coordinates()
  for (const [index, point] of [original.pointA!, original.pointB!].entries()) {
    expect(Math.hypot(point.x - before[index]![0]!, point.y - before[index]![1]!, point.z - before[index]![2]!)).toBeLessThan(.001)
  }
  await expect(metric(page, 'signal-strength')).toHaveText(`${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(original.signalStrength * 100)}%`)
  const alignment = planner(page).getByRole('slider', { name: 'Explore orbital alignment', exact: true })
  await alignment.focus()
  await alignment.press('ArrowRight')
  const selectedAlignment = await alignment.getAttribute('aria-valuenow')
  const distance = await metric(page, 'signal-distance').textContent()
  const signal = await metric(page, 'signal-strength').textContent()
  await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
  await expect(planner(page).getByRole('combobox', { name: 'Transmitter body' })).toHaveText('Dres')
  await expect(planner(page).getByRole('combobox', { name: 'Receiver body' })).toHaveText('Kerbin')
  await expect(metric(page, 'signal-distance')).toHaveText(distance!)
  await expect(metric(page, 'signal-strength')).toHaveText(signal!)
  await expect(orbit).toHaveAttribute('data-signal-phase', '91.25')
  await expect(kerbin).toHaveAttribute('aria-valuenow', '37.25')
  await expect(dres).toHaveAttribute('aria-valuenow', '128.5')
  await expect(alignment).toHaveAttribute('aria-valuenow', selectedAlignment!)
  await expect(metric(page, 'orbital-envelope-chart')).toHaveAccessibleDescription(/transmitter minus receiver projected longitude/)
  const after = await coordinates()
  expect(after).toHaveLength(2)
  for (const [index, point] of after.entries()) {
    expect(Math.hypot(...point.map((value, axis) => value - before[index]![axis]!))).toBeLessThan(.001)
  }
})

test('preserves Advanced orbital edits in Basic and restores the pinned data without changing radio settings', async ({ page }) => {
  await openSignals(page)
  await choose(page, 'Planet B', 'Dres')
  await complexity(page, 'Advanced')
  await openDetails(page, 'Orbital elements and overrides')
  await choose(page, 'Orbital data body', 'B · Dres')
  await expect(field(page, 'Eccentricity')).toHaveValue('0.145')
  await expect(field(page, 'Argument of periapsis')).toHaveValue('90')
  const original = await metric(page, 'signal-distance').textContent()
  await field(page, 'Eccentricity').fill('0.2')
  await expect(metric(page, 'signal-distance')).not.toHaveText(original!)
  const editedDistance = await metric(page, 'signal-distance').textContent()
  const simulation = metric(page, 'signal-simulation').locator(':scope > summary')
  await simulation.press('Enter')
  await expect(metric(page, 'signal-distance')).toHaveCount(0)
  await simulation.press('Space')
  await expect(metric(page, 'signal-distance')).toHaveText(editedDistance!)
  const radioSettings = planner(page).getByText('Radio and signal settings', { exact: true })
  await radioSettings.press('Enter')
  await expect(combo(page, 'Signal geometry')).toBeHidden()
  await radioSettings.press('Space')
  await expect(combo(page, 'Signal geometry')).toHaveText('Actual orbits')
  await expect(field(page, 'Eccentricity')).toHaveValue('0.2')
  const customized = await metric(page, 'envelope-worst-signal').textContent()
  await complexity(page, 'Basic')
  await expect(metric(page, 'envelope-worst-signal')).toHaveText(customized!)
  await planner(page).getByRole('button', { name: 'View settings', exact: true }).click()
  await openDetails(page, 'Orbital elements and overrides')
  await expect(field(page, 'Eccentricity')).toHaveValue('0.2')
  await field(page, 'Eccentricity').fill('1')
  await expect(field(page, 'Eccentricity')).toHaveAttribute('aria-invalid', 'true')
  await expect(metric(page, 'signal-strength')).toHaveCount(0)
  await planner(page).getByRole('button', { name: 'Restore this body', exact: true }).click()
  await expect(field(page, 'Eccentricity')).toHaveValue('0.145')
  await expect(metric(page, 'signal-distance')).toHaveText(original!)
  await expect(combo(page, 'Radio setup')).toHaveText('Stock CommNet')
})

async function importSignalsPack(page: Page, pack: PlanetPack) {
  await page.getByRole('button', { name: 'Planetary system, planet packs & add-ons', exact: true }).click()
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await manager.getByRole('tab', { name: 'Custom packs', exact: true }).click()
  await manager.getByLabel('Import planet pack', { exact: true }).setInputFiles({
    name: 'signals-pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  })
  await manager.getByRole('button', { name: `Use ${pack.name}`, exact: true }).click()
}

test('keeps missing custom-pack data unknown and offers exact distance entry without invented orbits', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8')) as PlanetPack
  await importSignalsPack(page, pack)
  await openSignals(page)
  await expect(metric(page, 'signal-strength')).toHaveCount(0)
  await expect(metric(page, 'signals-orbit-diagram')).toHaveCount(0)
  await expect(planner(page).getByText(/Reference orbits are unavailable for this pair/)).toBeVisible()
  await planner(page).getByRole('button', { name: 'Edit in Advanced mode', exact: true }).click()
  await expect(combo(page, 'Signal geometry')).toHaveText('Manual orbits')
  await choose(page, 'Signal geometry', 'Manual link distance')
  await field(page, 'Link distance').fill('25')
  await expect(metric(page, 'signal-strength')).toHaveText('84.38%')
  await expect(metric(page, 'signals-orbit-diagram')).toHaveCount(0)
  await expect(metric(page, 'signals-strength-chart')).toHaveCount(0)
})

test('keeps authored body IDs distinct from orbital editor endpoint shortcuts', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8')) as PlanetPack
  const moon = pack.bodies.find(body => body.id === 'example:pebble')!
  pack.bodies.push({ ...moon, id: 'a', name: 'Authored A' }, { ...moon, id: 'b', name: 'Authored B' })
  await importSignalsPack(page, pack)
  await openSignals(page)
  await modeGroup(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await choose(page, 'Signal geometry', 'Actual orbits')
  await choose(page, 'Planet A', 'Haven')
  await choose(page, 'Planet B', 'Pebble')
  await openDetails(page, 'Orbital elements and overrides')

  await choose(page, 'Orbital data body', 'Authored A')
  await field(page, 'Eccentricity').fill('0')
  await choose(page, 'Orbital data body', 'A · Haven')
  await expect(field(page, 'Eccentricity')).toHaveValue('')
  await choose(page, 'Orbital data body', 'Authored B')
  await field(page, 'Reference epoch').fill('0')
  await choose(page, 'Orbital data body', 'B · Pebble')
  await expect(field(page, 'Reference epoch')).toHaveValue('')
  await choose(page, 'Orbital data body', 'Authored A')
  await expect(field(page, 'Eccentricity')).toHaveValue('0')
  await planner(page).getByRole('button', { name: 'Restore this body', exact: true }).click()
  await expect(field(page, 'Eccentricity')).toHaveValue('')
  await choose(page, 'Orbital data body', 'Authored B')
  await expect(field(page, 'Reference epoch')).toHaveValue('0')
  await planner(page).getByRole('button', { name: 'Restore all orbital data', exact: true }).click()
  await expect(field(page, 'Reference epoch')).toHaveValue('')
})

test('edits and clears orbit settings for an imported body with a property-name ID', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8')) as PlanetPack
  const planet = pack.bodies.find(body => body.id === pack.transferHubBodyId)!
  pack.bodies.push({ ...planet, id: 'constructor', name: 'Outer planet' })
  await importSignalsPack(page, pack)
  await openSignals(page)
  await modeGroup(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await choose(page, 'Signal geometry', 'Actual orbits')
  await choose(page, 'Planet A', 'Outer planet')
  await choose(page, 'Planet B', 'Pebble')
  await expect(combo(page, 'Planet A')).toHaveText('Outer planet')

  await openDetails(page, 'Orbital elements and overrides')
  await choose(page, 'Orbital data body', 'A · Outer planet')
  const restore = planner(page).getByRole('button', { name: 'Restore this body', exact: true })
  await expect(restore).toBeDisabled()
  await expect(field(page, 'Eccentricity')).toHaveValue('')
  await field(page, 'Eccentricity').fill('0')
  await expect(restore).toBeEnabled()
  await expect(field(page, 'Eccentricity')).toHaveValue('0')
  await restore.click()
  await expect(restore).toBeDisabled()
  await expect(field(page, 'Eccentricity')).toHaveValue('')

  await openSignalSimulation(page)
  await choose(page, 'Orbit to sweep', 'Pebble around Haven')
  await openDetails(page, 'Set fixed orbital angles')
  const angle = field(page, 'Outer planet around Ember')
  await expect(angle).toHaveValue('')
  await angle.fill('0')
  await expect(angle).toHaveValue('0')
  await angle.fill('')
  await expect(angle).toHaveValue('')

  await choose(page, 'Signal geometry', 'Manual link distance')
  await field(page, 'Link distance').fill('25')
  await expect(metric(page, 'signal-strength')).toHaveText('84.38%')
  await planner(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Planetary system, planet packs & add-ons', exact: true })).toHaveAttribute('aria-description', pack.name)
})

test('uses the RSS Earth epoch and leap-day calendar for exact universal-time entry', async ({ page }) => {
  await page.getByRole('button', { name: 'RSS', exact: true }).click()
  await openSignals(page)
  await positionMode(page, 'In-game date')
  await expect(field(page, 'In-game year')).toHaveValue('1951')
  await expect(field(page, 'In-game day')).toHaveValue('1')
  await expect(planner(page).getByRole('textbox', { name: 'In-game time', exact: true })).toHaveValue('00:00:00')
  await field(page, 'In-game year').fill('1952')
  await field(page, 'In-game day').fill('60')
  await planner(page).getByRole('textbox', { name: 'In-game time', exact: true }).fill('12:34:56')
  await complexity(page, 'Advanced')
  await expect(field(page, 'Universal time')).toHaveValue('36,678,896')
  await field(page, 'Universal time').fill('0')
  await expect(field(page, 'In-game year')).toHaveValue('1951')
  await expect(field(page, 'In-game day')).toHaveValue('1')
  await field(page, 'Universal time').fill('-31536000')
  await expect(field(page, 'In-game year')).toHaveValue('1950')
  await expect(field(page, 'In-game day')).toHaveValue('1')
  const chart = metric(page, 'signals-strength-chart')
  await expect(chart.locator('[data-signal-time-marker]')).toHaveAttribute('data-signal-time-marker', '-31536000')
  const interval = await chart.evaluate(element => [element.getAttribute('data-signal-interval-start'), element.getAttribute('data-signal-interval-end')])
  await chart.focus()
  await chart.press('ArrowRight')
  await expect.poll(async () => Number((await field(page, 'Universal time').inputValue()).replaceAll(',', ''))).toBeGreaterThan(-31536000)
  expect(Number((await field(page, 'Universal time').inputValue()).replaceAll(',', ''))).toBeLessThan(0)
  await expect(field(page, 'In-game year')).toHaveValue('1950')
  await expect(chart).toHaveAttribute('data-signal-interval-start', interval[0]!)
  await expect(chart).toHaveAttribute('data-signal-interval-end', interval[1]!)
})

for (const viewport of [{ width: 320, height: 660 }, { width: 375, height: 812 }, { width: 1280, height: 900 }]) {
  test(`keeps actual/date/manual geometry controls and footer usable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openSignals(page)
    const content = planner(page).locator('.MuiDialogContent-root')
    if (viewport.width === 320) {
      await complexity(page, 'Advanced')
      await openDetails(page, 'Orbital elements and overrides')
      const epoch = field(page, 'Reference epoch')
      await epoch.scrollIntoViewIfNeeded()
      await expect(epoch).toBeInViewport()
      await expect(epoch).toHaveValue('0')
      expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    }
    for (const position of ['Orbital positions', 'In-game date'] as const) {
      await positionMode(page, position)
      await metric(page, 'signals-strength-chart').scrollIntoViewIfNeeded()
      await expect(metric(page, 'signals-strength-chart')).toBeInViewport()
      await expect(planner(page).getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
      expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    }
    await complexity(page, 'Advanced')
    await choose(page, 'Signal geometry', 'Manual link distance')
    await field(page, 'Link distance').fill('23')
    await expect(metric(page, 'signal-distance')).toHaveText('23 Gm')
    await expect(metric(page, 'signals-strength-chart')).toHaveCount(0)
    const raw = await metric(page, 'signal-strength').textContent()
    await planner(page).getByRole('button', { name: 'Reverse link', exact: true }).click()
    await expect(planner(page).getByRole('region', { name: 'Transmitter', exact: true })).toContainText('Endpoint B')
    await expect(field(page, 'Link distance')).toHaveValue('23')
    await expect(metric(page, 'signal-distance')).toHaveText('23 Gm')
    await expect(metric(page, 'signal-strength')).toHaveText(raw!)
    await expect(planner(page).getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
    await planner(page).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(planner(page)).not.toBeVisible()
  })
}

test('keeps Advanced under a stationary pointer while the orbital envelope loads', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  // Hold the sampling timer until input has started, then let the chart render
  // before release. Keyboard navigation can open the dialog with its clock paused.
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 60_000)))
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).press('Enter')
  const dialog = planner(page)
  await dialog.getByRole('tab', { name: 'Signals', exact: true }).press('Enter')
  await expect(dialog.getByText('Calculating orbital configurations…', { exact: true })).toBeVisible()

  const advanced = modeGroup(page).getByRole('button', { name: 'Advanced', exact: true })
  const bounds = (await advanced.boundingBox())!
  const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
  const touch = hasTouch ? await page.context().newCDPSession(page) : null
  if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  else {
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
  }

  await page.clock.resume()
  await expect(metric(page, 'orbital-envelope-chart')).toBeVisible()
  if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  else await page.mouse.up()
  await expect(advanced).toHaveAttribute('aria-pressed', 'true')
})

test('renders reference circles top-down and selects the same link with the slider or orbit track', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await openSignals(page)
  await choose(page, 'Planet B', 'Dres')
  await complexity(page, 'Advanced')
  const orbit = metric(page, 'signals-orbit-diagram')
  const track = orbit.locator('[data-signal-orbit-body="stock:dres"]')
  const dimensions = () => track.evaluate(element => {
    const { width, height } = (element as SVGGraphicsElement).getBBox()
    return { width, height }
  })
  await expect(orbit).toHaveAttribute('data-orbit-projection', 'tilted')
  const actual = await dimensions()
  expect(Math.abs(actual.width - actual.height)).toBeGreaterThan(5)

  await openDetails(page, 'Radio and signal settings')
  await choose(page, 'Signal geometry', 'Circular reference orbits')
  await expect(orbit).toHaveAttribute('data-orbit-projection', 'top-down')
  await expect(orbit).toHaveAccessibleDescription(/Top-down view of circular reference orbits/)
  const circular = await dimensions()
  expect(circular.width).toBeCloseTo(circular.height, 1)

  await phase(page).press('Home')
  await planner(page).getByRole('button', { name: 'Opposite', exact: true }).click()
  await expect(phase(page)).toHaveAttribute('aria-valuenow', '180')
  const separation = await metric(page, 'signal-distance').innerText()
  expect(distanceInMetres(separation)).toBeCloseTo(54.44e9, -7)
  const strength = await metric(page, 'signal-strength').innerText()
  const hit = await orbit.locator('[data-signal-endpoint="b"] circle').first().evaluate(marker => ({
    x: Number(marker.getAttribute('cx')), y: Number(marker.getAttribute('cy')),
  }))

  await phase(page).press('Home')
  await orbit.scrollIntoViewIfNeeded()
  const screen = await orbit.evaluate((element, point) => {
    const position = new DOMPoint(point.x, point.y).matrixTransform((element as SVGSVGElement).getScreenCTM()!)
    return { x: position.x, y: position.y }
  }, hit)
  await page.mouse.click(screen.x, screen.y)
  await expect(phase(page)).toHaveAttribute('aria-valuenow', '180')
  await expect(metric(page, 'signal-distance')).toHaveText(separation)
  await expect(metric(page, 'signal-strength')).toHaveText(strength)
})
