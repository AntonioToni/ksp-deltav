import { stockPack } from '../src/data/stock'
import { expect, test, type Page } from '@playwright/test'
import { accessWorkingRecord as working } from './fixtures/workingRecords'
import { showNetworkView } from './helpers/networkWorkspace'
import { confirmPackSwitch, expectSystem, managePlanetPacks, switchBaseSystem } from './helpers/planetarySystem'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const altitude = (page: Page) => page.getByLabel('Orbit altitude', { exact: true })
const geometry = (page: Page) => page.getByRole('img', { name: /equatorial relay diagram/ })
const carrier = (page: Page) => page.getByTestId('deployment-diagram')
const details = (page: Page) => page.locator('[data-deployment-details] > summary')
const card = (page: Page) => page.locator('[data-network-card="deployment"]')
const setup = (page: Page) => page.getByRole('region', { name: 'Network setup' })
const results = (page: Page) => page.getByRole('region', { name: 'Network results' })
const center = (page: Page) => page.locator('[data-network-center]')

async function choose(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function stock(page: Page) {
  await page.goto('/network-deployment')
  await showNetworkView(page, 'Setup')
  await altitude(page).fill('600')
  await choose(page, 'Relay count', '4 relays')
}

const stockNetwork = {
  'relay-coverage': '100%',
  'relay-neighbor-distance': '1,697.1 km',
  'relay-period': '1h 13m 15s',
  'relay-neighbor-spacing': '90°',
  'relay-neighbor-signal': '73.26%',
  'relay-surface-worst-signal': '41.16%',
  'relay-surface-best-signal': '67.73%',
}
const stockDeployment = {
  'relay-release-interval': '54m 56s',
  'relay-deployment-duration': '2h 44m 49s',
  'relay-injection': '192.1 m/s',
  'relay-circularization': '192.1 m/s',
}

test('shares the Stock constellation and keeps full-width details transient', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stock(page)
  for (const [id, value] of Object.entries({ ...stockNetwork, ...stockDeployment })) {
    await expect(page.getByTestId(id)).toHaveText(value)
  }
  await expect(page.getByLabel('Orbit altitude', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('combobox', { name: 'Relay count', exact: true })).toHaveCount(1)
  await expect(page.getByRole('combobox', { name: 'Radio setup', exact: true })).toHaveCount(1)
  await expect(card(page)).not.toContainText('Deployment setup')
  await expect(page.getByTestId('relay-injection').locator('..')).toContainText('Retrograde')
  await expect(page.getByTestId('relay-circularization').locator('..')).toContainText('Prograde')
  const diagramBounds = await geometry(page).boundingBox()
  const carrierBounds = await carrier(page).boundingBox()
  const columnBounds = await Promise.all([setup(page).boundingBox(), results(page).boundingBox()])
  await expect.poll(async () => (await working(page))?.draft.inputs.relay?.satelliteCount).toBe(4)
  const before = await working(page)
  expect(Object.keys(before!.draft.inputs).sort()).toEqual(['mission', 'radio', 'relay'])
  await details(page).press('Enter')
  await expect(page.getByTestId('deployment-steps').getByRole('listitem')).toHaveCount(4)
  await expect(page.getByTestId('relay-periapsis')).toHaveText('181.2 km')
  const parameterColumns = page.locator('[data-deployment-details] dl')
  await expect(parameterColumns).toHaveCSS('grid-template-columns', /^(?:[\d.]+px ){3}[\d.]+px$/)
  const detailBounds = await page.locator('[data-deployment-details]').boundingBox()
  const summaryBounds = await page.locator('[data-deployment-overview]').boundingBox()
  expect(detailBounds!.width).toBeCloseTo(summaryBounds!.width)
  expect(detailBounds!.y).toBeGreaterThanOrEqual(summaryBounds!.y + summaryBounds!.height)
  expect(await geometry(page).boundingBox()).toEqual(diagramBounds)
  expect(await carrier(page).boundingBox()).toEqual(carrierBounds)
  expect(await Promise.all([setup(page).boundingBox(), results(page).boundingBox()])).toEqual(columnBounds)
  await details(page).press('Enter')
  await expect(details(page)).toBeFocused()
  expect(await working(page)).toEqual(before)

  await choose(page, 'Relay count', '5 relays')
  await expect(geometry(page).locator('[data-relay-satellite]')).toHaveCount(5)
  await expect(page.getByTestId('relay-release-interval')).not.toHaveText(stockDeployment['relay-release-interval'])
  expect(await geometry(page).boundingBox()).toEqual(diagramBounds)
  expect(await carrier(page).boundingBox()).toEqual(carrierBounds)
  await button(page, 'Higher carrier').click()
  await expect(carrier(page)).toHaveAttribute('data-deployment-mode', 'higher')
  await expect(page.getByTestId('relay-injection').locator('..')).toContainText('Prograde')
  await expect(page.getByTestId('relay-circularization').locator('..')).toContainText('Retrograde')
  await choose(page, 'Relay count', '4 relays')
  await button(page, 'Lower carrier').click()
  await altitude(page).fill('150')
  await expect(carrier(page)).toHaveAttribute('data-deployment-status', 'blocked')
  await expect(page.getByTestId('relay-deployment-status')).toHaveText('Deployment blocked')
  await expect(geometry(page)).toBeVisible()
  for (const id of Object.keys(stockDeployment)) await expect(page.getByTestId(id)).toHaveCount(0)
  await details(page).click()
  await expect(page.getByTestId('deployment-steps')).toHaveCount(0)
  await button(page, 'Edit target orbit').click()
  await expect(altitude(page)).toBeFocused()
  await altitude(page).fill('')
  await expect(carrier(page)).toHaveCount(0)
  for (const id of Object.keys(stockDeployment)) await expect(page.getByTestId(id)).toHaveCount(0)
})

test('retains the compact draft, rotation, focus and details without writing a revision', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await stock(page)
  await showNetworkView(page, 'Network')
  await button(page, 'Rotate relays').click()
  const relay = geometry(page).locator('[data-relay-satellite="0"]')
  const rotation = await relay.getAttribute('transform')
  await expect.poll(async () => (await working(page))?.draft.inputs.relay?.phase).toBe(15)
  const before = await working(page)
  await showNetworkView(page, 'Setup')
  await expect(altitude(page)).toHaveValue('600')
  await showNetworkView(page, 'Deployment')
  await expect(setup(page)).toBeHidden()
  await expect(geometry(page)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Back to Setup' })).toHaveCount(0)
  await details(page).press('Enter')
  await page.getByTestId('deployment-steps').scrollIntoViewIfNeeded()
  const offset = await center(page).evaluate(el => el.scrollTop)
  expect(offset).toBeGreaterThan(0)
  await showNetworkView(page, 'Results')
  await expect(page.getByTestId('relay-surface-worst-signal')).toHaveText('41.16%')
  await showNetworkView(page, 'Deployment')
  await expect.poll(() => center(page).evaluate(el => el.scrollTop)).toBe(offset)
  await details(page).press('Escape')
  await expect(button(page, 'Deployment')).toBeFocused()
  await expect(results(page)).toBeVisible()
  await showNetworkView(page, 'Network')
  await expect(relay).toHaveAttribute('transform', rotation!)
  await showNetworkView(page, 'Setup')
  await altitude(page).focus()
  await page.setViewportSize({ width: 390, height: 390 })
  await expect(altitude(page)).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(altitude(page)).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(altitude(page)).toBeFocused()
  expect(await working(page)).toEqual(before)
})

test('uses the existing array editor and Kerbalism rates in the dedicated route', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await stock(page)
  await choose(page, 'Radio setup', 'Probes Before Crew + Kerbalism')
  await button(page, 'Advanced').click()
  await choose(page, 'Relay antenna', 'Antenna array…')
  const array = page.getByRole('dialog', { name: 'Relay antenna array' })
  await array.getByRole('spinbutton', { name: 'Antenna count 1' }).fill('4')
  await array.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(array).toBeHidden()
  await expect(page.getByRole('combobox', { name: 'Relay antenna', exact: true })).toContainText('Array (4)')
  await expect(page.getByTestId('relay-neighbor-rate')).toHaveText('6.643 kB/s')
  await expect(page.getByTestId('relay-surface-worst-rate')).toHaveText('2.611 kB/s')
  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Relay antenna', exact: true })).toContainText('Array (4)')
  await expect(page.getByTestId('relay-neighbor-rate')).toHaveText('6.643 kB/s')
})

test('keeps Body data limited to calculation inputs without changing the constellation', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await stock(page)
  await button(page, 'Rotate relays').click()
  const marker = geometry(page).locator('[data-relay-satellite="0"]')
  const rotation = await marker.getAttribute('transform')
  await expect.poll(async () => (await working(page))?.draft.inputs.relay?.phase).toBe(15)
  const before = await working(page)
  const oldBounds = await geometry(page).boundingBox()

  await button(page, 'Body data').press('Enter')
  await expect(setup(page).getByRole('heading', { name: 'Body data', exact: true })).toBeFocused()
  const selector = setup(page).getByRole('combobox', { name: 'Celestial body', exact: true })
  await expect(selector).toContainText('Kerbin')
  await expect(selector.locator('img')).toHaveAttribute('width', '28')
  await expect(setup(page).locator('img')).toHaveCount(1)
  await expect(setup(page).getByRole('heading', { name: /Physical characteristics|Orbital characteristics|Natural satellites/ })).toHaveCount(0)
  await expect(setup(page).getByText('Parent body', { exact: true })).toHaveCount(0)
  for (const [field, value] of [['radius', '600 km'], ['atmosphere', '70 km'], ['soi', '84,159.3 km']]) {
    await expect(setup(page).getByTestId(`relay-body-reference-${field}`)).toHaveText(value)
  }
  await expect(setup(page).getByTestId('relay-body-reference-mu')).toHaveAccessibleDescription(/Full value: 3531600000000/)
  await expect(setup(page).getByText('Reviewed preset ·', { exact: false })).toBeVisible()
  await expect(setup(page).getByRole('link')).toHaveCount(1)
  await button(page, 'Edit in Advanced mode').press('Enter')
  await expect(page.getByLabel('Body radius', { exact: true })).toBeFocused()
  await expect(page.getByLabel('Body radius', { exact: true })).toHaveValue('600')
  await expect(setup(page).locator('img')).toHaveCount(1)
  await button(page, 'Back to constellation setup').press('Enter')
  await expect(button(page, 'Body data')).toBeFocused()
  await expect(altitude(page)).toHaveValue('600')
  await expect(marker).toHaveAttribute('transform', rotation!)
  expect(await geometry(page).boundingBox()).toEqual(oldBounds)
  for (const [id, value] of Object.entries(stockDeployment)) await expect(page.getByTestId(id)).toHaveText(value)
  expect(Object.keys(before!.draft.inputs).sort()).toEqual(['mission', 'radio', 'relay'])
  expect(await working(page)).toEqual(before)
})

test('applies a suggested preset only after explicit adoption in the dedicated workspace', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/network-deployment')
  await managePlanetPacks(page)
  const dialog = page.getByRole('dialog', { name: 'Planet packs' })
  await dialog.getByRole('tab', { name: 'Custom packs' }).click()
  await dialog.getByLabel('Import planet pack').setInputFiles({
    name: 'matching-stock.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...stockPack, id: 'matching-stock', name: 'Matching custom Stock' })),
  })
  await button(page, 'Use Matching custom Stock').click()
  await confirmPackSwitch(page)
  await expectSystem(page, 'Matching custom Stock')
  await showNetworkView(page, 'Setup')
  await button(page, 'Advanced').click()
  const radius = page.getByLabel('Body radius', { exact: true })
  await expect(radius).toHaveValue('')
  await radius.fill('610')
  await expect(radius).toHaveValue('610')
  await button(page, 'Use matching built-in preset').click()
  await expect(radius).toHaveValue('600')
  await expect(setup(page).getByText(/Preset source · Stock/)).toBeVisible()
  await radius.fill('620')
  await expect(setup(page).getByRole('heading', { name: 'Effective body overrides' })).toBeVisible()
  await button(page, 'Basic').click()
  await expect(setup(page).getByTestId('relay-body-reference-radius')).toHaveText('620 km')
  await expect(setup(page).getByText(/Baseline preset ·/)).toBeVisible()
  await button(page, 'Edit in Advanced mode').click()
  await button(page, 'Restore matching built-in preset').click()
  await expect(radius).toHaveValue('600')
  await button(page, 'Back to constellation setup').click()
  await expect(button(page, 'Body data')).toBeFocused()
})

test('keeps reviewed presets and manual custom body data in Setup', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/network-deployment')
  await switchBaseSystem(page, 'OPM')
  await expectSystem(page, 'OPM')
  await showNetworkView(page, 'Setup')
  await choose(page, 'Relay body', 'Tekto')
  await button(page, 'Body data').click()
  await button(page, 'Advanced').click()
  await expect(page.getByRole('heading', { name: 'Reference body preset' })).toBeVisible()
  const radius = page.getByLabel('Body radius', { exact: true })
  const preset = await radius.inputValue()
  await radius.fill('321.125')
  await button(page, 'Restore preset').click()
  await expect(radius).toHaveValue(preset)

  await managePlanetPacks(page)
  const dialog = page.getByRole('dialog', { name: 'Planet packs' })
  await dialog.getByRole('tab', { name: 'Custom packs' }).click()
  await dialog.getByLabel('Import planet pack').setInputFiles('docs/examples/custom-pack.json')
  await button(page, 'Use Haven example system').click()
  await confirmPackSwitch(page)
  await expectSystem(page, 'Haven example system')
  await expect(radius).toHaveValue('')
  await radius.fill('600.125')
  await page.getByLabel('Atmosphere height', { exact: true }).fill('0')
  await showNetworkView(page, 'Deployment')
  await expect(page.getByTestId('relay-deployment-status')).toHaveText('Deployment blocked')
  await expect(page.getByTestId('relay-release-interval')).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit in Advanced mode', exact: true }).click()
  await expect(page.getByLabel('Gravitational parameter', { exact: true })).toBeFocused()
  await expect(radius).toHaveValue('600.125')
  await expect(page.getByLabel('Atmosphere height', { exact: true })).toHaveValue('0')
})

for (const [width, height] of [
  [320, 568], [390, 844], [430, 932], [667, 375], [768, 1024],
  [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440],
]) {
  test(`fits all Network panels at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/network-deployment')
    for (const view of ['Setup', 'Results', 'Network', 'Deployment'] as const) {
      await showNetworkView(page, view)
      const element = { Setup: setup(page), Results: results(page), Network: geometry(page), Deployment: card(page) }[view]
      await expect(element).toBeVisible()
      expect(await element.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await details(page).press('Enter')
    const bounds = await page.locator('[data-deployment-details]').boundingBox()
    expect(bounds!.width).toBeGreaterThan((await card(page).boundingBox())!.width - 32)
  })
}
