import { switchBaseSystem, managePlanetPacks } from './helpers/planetarySystem'
import { openAbout } from './helpers/about'
import { restoreMissionControls, setBreakdown } from './helpers/breakdownDisclosure'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from './fixtures/returningPlayer'
import type { PlanetPack } from '../src/types/planner'
import { missionModeButton } from './helpers/missionMode'
import { setCustomLanding, setIdealCapture } from './helpers/atmosphere'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const state = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)
const total = (page: Page) => page.getByTestId('route-total')
const atmosphere = (page: Page) => page.getByRole('dialog', { name: 'Landing & Capture', exact: true })
const breakdown = (page: Page) => page.getByRole('list', { name: 'Maneuver breakdown', exact: true }).getByRole('listitem')
let browserErrors: string[]

test.beforeEach(async ({ page }) => {
  browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  await page.goto('./')
  await switchBaseSystem(page, 'OPM')
})

test.afterEach(() => {
  expect(browserErrors, 'Modern OPM planning should not produce browser errors').toEqual([])
})

async function plan(page: Page, from: string, to: string) {
  await state(page, from).click()
  await state(page, to).click()
}

async function idealTektoArrival(page: Page) {
  await button(page, 'Landing & Capture').click()
  await setIdealCapture(page, 'Sarnus')
  await setIdealCapture(page, 'Tekto')
  await setCustomLanding(page, 'Tekto', '100')
  await atmosphere(page).getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(atmosphere(page)).not.toBeVisible()
}

test('exposes modern parking altitudes above the affected atmospheres', async ({ page }) => {
  for (const [id, altitude] of [['sarnus', 600], ['urlum', 350], ['neidon', 280], ['thatmo', 50], ['tekto', 120]] as const) {
    await expect(state(page, `opm:${id}:orbit`)).toHaveAccessibleDescription(`${altitude} km`)
  }
  await expect(state(page, 'stock:eeloo:orbit')).toHaveAccessibleDescription('10 km')
  await expect(page.locator('[data-node-id]')).toHaveCount(96)
})

test('explains the analytic model and the atmospheric allowances behind the source notice', async ({ page }) => {
  const phone = page.viewportSize()!.width < 600
  if (phone) await openAbout(page)
  else await button(page, 'Calculated estimates').click()
  const info = page.getByRole('dialog', { name: 'About these estimates', exact: true })
  await expect(info).toBeVisible()
  if (phone) await expect(info.getByText('Calculated estimates', { exact: true })).toBeVisible()
  for (const title of ['Calculation methodology', 'Planetary system limitations']) {
    await info.locator('summary').getByText(title, { exact: true }).click()
  }
  await expect(info).toContainText('OPM 2.2.12')
  await expect(info).toContainText("Thatmo's backward orbit")
  await expect(info).toContainText('half the nominal sphere-of-influence radius')
  await expect(info).toContainText('Tekto and Thatmo use older atmospheric launch/landing allowances of 2600 and 950 m/s')
  await expect(info).toContainText('are not verified landing costs or guaranteed maximums')
  await info.locator('summary').getByText('Data sources', { exact: true }).click()
  await expect(info.getByRole('link', { name: /Official OPM 2.2.12/ })).toHaveAttribute('href', /ffedf02e23d2d620e1018d1467f5e485f7950fa0/)
})

test('shows the recalculated Kerbin increment and separate high-ellipse capture burns', async ({ page }) => {
  await plan(page, 'stock:kerbin:orbit', 'opm:sarnus:orbit')
  await expect(total(page)).toHaveText('4,070 m/s')
  const edge = (id: string) => page.locator(`[data-route-edge="true"][data-edge-id="${id}"]`)
  await expect(edge('stock:kerbin:orbit->stock:kerbin:encounter')).toHaveAttribute('aria-description', /930 m\/s$/)
  await expect(edge('stock:kerbin:encounter->opm:sarnus:encounter')).toHaveAttribute('aria-description', /1,325 m\/s$/)
  await expect(edge('opm:sarnus:encounter->opm:sarnus:elliptical')).toHaveAttribute('aria-description', /281 m\/s$/)
  await expect(edge('opm:sarnus:elliptical->opm:sarnus:orbit')).toHaveAttribute('aria-description', /1,534 m\/s$/)
  await setBreakdown(page, true)
  await expect(breakdown(page)).toHaveCount(4)
  await expect(breakdown(page).last()).toContainText('1,534 m/s')
  await restoreMissionControls(page)
  await missionModeButton(page, 'round-trip').click()
  // The selected Kerbin–Sarnus itinerary returns along its own reference branch.
  await expect(total(page)).toHaveText('8,140 m/s')
  await expect(page.locator('[data-route-edge="true"][data-edge-id*="stock:jool:"]')).toHaveCount(0)
})

test('uses the retrograde Thatmo capture while retaining its explicitly separate surface allowance', async ({ page }) => {
  await plan(page, 'stock:kerbin:surface', 'opm:thatmo:surface')
  await expect(total(page)).toHaveText('9,677 m/s')
  await expect(page.locator('[data-route-edge="true"][data-edge-id="opm:thatmo:encounter->opm:thatmo:orbit"]')).toHaveAttribute('aria-description', /641 m\/s$/)
  await setBreakdown(page, true)
  await expect(breakdown(page).filter({ hasText: 'Thatmo low orbit' })).toContainText('641 m/s')
  await expect(breakdown(page).filter({ hasText: 'Thatmo surface' })).toContainText('950 m/s')
  await restoreMissionControls(page)
  await missionModeButton(page, 'return-only').click()
  await expect(total(page)).toHaveText('6,277 m/s')
})

test('applies optional atmospheric choices to modern captures without discounting the return ascent', async ({ page }) => {
  await plan(page, 'stock:kerbin:surface', 'opm:tekto:surface')
  await expect(total(page)).toHaveText('11,927 m/s')
  await idealTektoArrival(page)
  // Remove Sarnus capture281+1534, Tekto capture464, then replace2600 with100.
  await expect(total(page)).toHaveText('7,148 m/s')
  await expect(page.getByTestId('atmospheric-reference')).toContainText('11,927')
  await expect(page.getByTestId('atmospheric-change')).toContainText('4,779')
  await missionModeButton(page, 'round-trip').click()
  await expect(total(page)).toHaveText('15,675 m/s')
  await missionModeButton(page, 'return-only').click()
  await expect(total(page)).toHaveText('8,527 m/s')
  await setBreakdown(page, true)
  await expect(breakdown(page).first()).toContainText('2,600 m/s')
})

test('exports modern source costs independently of assistance and preserves the requested Stock Eeloo itinerary', async ({ page }) => {
  await plan(page, 'stock:kerbin:surface', 'opm:tekto:surface')
  await idealTektoArrival(page)
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  const downloading = page.waitForEvent('download')
  await manager.getByRole('button', { name: 'Export current pack', exact: true }).click()
  const file = await (await downloading).path()
  if (!file) throw new Error('Exported OPM reference pack is missing')
  const pack = JSON.parse(await readFile(file, 'utf8')) as PlanetPack
  expect(pack.version).toBe('2.2.12-analytic.4')
  expect(pack.nodes.find(node => node.id === 'opm:sarnus:orbit')?.altitudeKm).toBe(600)
  expect(pack.nodes.find(node => node.id === 'opm:thatmo:orbit')?.altitudeKm).toBe(50)
  expect(pack.maneuvers.find(edge => edge.id === 'opm:tekto:encounter->opm:tekto:orbit')?.deltaV).toBe(464)
  expect(pack.maneuvers.find(edge => edge.id === 'opm:tekto:orbit->opm:tekto:surface')?.deltaV).toBe(2600)
  expect(pack.maneuvers.filter(edge => edge.sourceId === 'kowgan-opm-1.8.1')).toHaveLength(4)
  await manager.getByRole('button', { name: 'Done', exact: true }).click()
  await switchBaseSystem(page, 'Stock')
  await button(page, 'Clear route').click()
  await plan(page, 'stock:kerbin:surface', 'stock:eeloo:surface')
  await expect(total(page)).toHaveText('7,460 m/s')
  await expect(page.locator('[data-route-edge="true"][data-edge-id*="stock:jool:"]')).toHaveCount(0)
  await expect(page.locator('[data-route-edge="true"][data-edge-id*="stock:duna:"]')).toHaveCount(0)
  await expect(button(page, 'Calculated estimates')).toHaveCount(0)
})
