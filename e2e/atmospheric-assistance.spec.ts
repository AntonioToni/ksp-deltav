import { confirmPackSwitch, expectSystem, switchBaseSystem, managePlanetPacks } from './helpers/planetarySystem'
import { breakdownDisclosure, restoreMissionControls, setBreakdown } from './helpers/breakdownDisclosure'
import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { PlanetPack } from '../src/types/planner'
import { missionModeButton } from './helpers/missionMode'
import { atmosphereButton, atmosphereDialog, chooseAtmosphericBody, chooseLandingMethod, landingInput, landingMethod, captureSwitch, setCustomLanding, setIdealCapture } from './helpers/atmosphere'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const editor = atmosphereDialog
const state = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)
const allowance = landingInput
const apply = (page: Page) => editor(page).getByRole('button', { name: 'Apply', exact: true })
const panel = (page: Page) => page.getByRole('region', { name: 'Maneuver breakdown panel', exact: true })
const total = (page: Page) => page.getByTestId('route-total')

const arrow = (page: Page, from: string, to: string) => page.locator(
  `[data-aerobraking-edge][data-from="stock:${from}"][data-to="stock:${to}"]`,
)
const appliedArrows = (page: Page) => page.locator('[data-aerobraking-state="applied"]')

let browserErrors: string[]

test.beforeEach(async ({ page }) => {
  browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  await page.goto('./')
  await expect(atmosphereButton(page)).toBeVisible()
})

test.afterEach(() => {
  expect(browserErrors, 'Atmospheric options should not produce browser exceptions or console errors').toEqual([])
})

async function planDuna(page: Page) {
  await state(page, 'stock:kerbin:surface').click()
  await state(page, 'stock:duna:surface').click()
  await expect(total(page)).toHaveText('6,520 m/s')
}

async function openEditor(page: Page, body?: string) {
  await atmosphereButton(page).click()
  await expect(editor(page)).toBeVisible()
  if (body) await chooseAtmosphericBody(page, body)
}

async function dunaAssistance(page: Page) {
  await openEditor(page, 'Duna')
  await setIdealCapture(page, 'Duna')
  await setCustomLanding(page, 'Duna', '100')
  await apply(page).click()
  await expect(editor(page)).not.toBeVisible()
}

async function reserve(page: Page, percent: 0 | 20 | 100) {
  const slider = page.getByRole('slider', { name: 'Delta-V reserve', exact: true })
  await slider.focus()
  await slider.press(percent === 100 ? 'End' : 'Home')
  if (percent === 20) for (let index = 0; index < 4; index++) await slider.press('ArrowRight')
}

async function onScreen(locator: Locator, page: Page) {
  const bounds = await locator.boundingBox()
  const viewport = page.viewportSize()
  expect(bounds).not.toBeNull()
  expect(viewport).not.toBeNull()
  if (!bounds || !viewport) return
  expect(bounds.x).toBeGreaterThanOrEqual(-1)
  expect(bounds.y).toBeGreaterThanOrEqual(-1)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1)
}

async function pageFits(page: Page) {
  expect(await page.evaluate(() => ({
    width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
    viewportWidth: innerWidth, viewportHeight: innerHeight, x: scrollX, y: scrollY,
  }))).toEqual({
    width: page.viewportSize()!.width, height: page.viewportSize()!.height,
    viewportWidth: page.viewportSize()!.width, viewportHeight: page.viewportSize()!.height, x: 0, y: 0,
  })
}

test('shows only state and endpoints on atmospheric arrow tooltips', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  for (const { from, to, status } of [
    { from: 'kerbin:orbit', to: 'kerbin:surface', status: 'enabled' },
    { from: 'eve:encounter', to: 'eve:elliptical', status: 'available' },
  ]) {
    const marker = arrow(page, from, to)
    const endpoints = (await marker.getAttribute('aria-label'))!.split(': ')[1]
    await marker.locator('path').hover()
    const tooltip = page.getByRole('tooltip').filter({ hasText: `Atmospheric braking ${status}` })
    await expect(tooltip).toBeVisible()
    expect(await tooltip.innerText()).toBe(`Atmospheric braking ${status}\n${endpoints}`)
  }
})

test('keeps landing assumptions collapsed and accessible from the keyboard', async ({ page }) => {
  await openEditor(page, 'Kerbin')
  const disclosure = editor(page).locator('summary').filter({ hasText: /^Assumptions and limits$/ })
  const limitation = editor(page).getByText(/Safe entry is outside the model/)
  await expect(limitation).toBeHidden()
  await disclosure.focus()
  await disclosure.press('Enter')
  await expect(limitation).toBeVisible()
  await expect(disclosure).toBeFocused()
  await disclosure.press('Space')
  await expect(limitation).toBeHidden()
})

test('shows enabled atmospheric assistance before planning a route', async ({ page }) => {
  const eveCapture = arrow(page, 'eve:encounter', 'eve:elliptical')
  const eveLanding = arrow(page, 'eve:orbit', 'eve:surface')
  const kerbinLanding = arrow(page, 'kerbin:orbit', 'kerbin:surface')
  await expect(kerbinLanding.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(eveCapture.locator('path')).toHaveAttribute('fill', '#F1F5F9')
  await expect(eveLanding.locator('path')).toHaveAttribute('fill', '#F1F5F9')

  await openEditor(page, 'Eve')
  await chooseLandingMethod(page, 'Eve', 'atmospheric')
  await setIdealCapture(page, 'Eve')
  await apply(page).click()
  await expect(total(page)).toHaveCount(0)
  await expect(appliedArrows(page)).toHaveCount(0)
  await expect(eveCapture).toHaveAttribute('aria-label', /^Atmospheric braking enabled:/)
  await expect(eveLanding).toHaveAttribute('aria-description', 'Enabled in Landing & Capture.')
  await expect(eveCapture.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(eveLanding.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(page.locator('[data-aerobraking-edge][data-from="stock:eve:surface"][data-to="stock:eve:orbit"]')).toHaveCount(0)

  await openEditor(page, 'Eve')
  await setCustomLanding(page, 'Eve', '0')
  await apply(page).click()
  await expect(eveLanding.locator('path')).toHaveAttribute('fill', '#F1F5F9')
  await expect(eveCapture.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(eveLanding).toHaveAttribute('aria-label', /^Atmospheric braking possible:/)

  const joolCapture = arrow(page, 'jool:encounter', 'jool:elliptical')
  const joolArrow = joolCapture.locator('path')
  await expect(joolArrow).toHaveAttribute('fill', '#F1F5F9')
  const { width, height } = await joolArrow.evaluate(path => {
    const bounds = (path as SVGPathElement).getBBox()
    return { width: bounds.width, height: bounds.height }
  })
  const joolConnection = page.locator(
    '[data-connection-id][data-from="stock:jool:encounter"][data-to="stock:jool:elliptical"],'
    + '[data-connection-id][data-from="stock:jool:elliptical"][data-to="stock:jool:encounter"]',
  )
  const strokeWidth = Number(await joolConnection.getAttribute('stroke-width'))
  expect(width).toBeCloseTo(16.1)
  expect(height).toBe(Math.min(12, strokeWidth))
  await openEditor(page, 'Jool')
  await setIdealCapture(page, 'Jool')
  await apply(page).click()
  await expect(joolCapture.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(joolCapture).toHaveAttribute('aria-label', /^Atmospheric braking enabled:/)
  await expect(total(page)).toHaveCount(0)

  await openEditor(page, 'Jool')
  await editor(page).getByRole('button', { name: 'Use map budgets', exact: true }).click()
  await apply(page).click()
  await expect(page.locator('[data-aerobraking-edge] path[fill="#39FF14"]')).toHaveCount(0)
  await expect(total(page)).toHaveCount(0)
})

test('keeps other-body reference budgets and applies only the selected ideal capture burns', async ({ page }) => {
  await planDuna(page)
  await expect(breakdownDisclosure(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(appliedArrows(page)).toHaveCount(0)
  const dunaCapture = arrow(page, 'duna:encounter', 'duna:elliptical')
  await expect(dunaCapture).toHaveAttribute('aria-label', /^Atmospheric braking possible:/)
  const shape = dunaCapture.locator('path')
  await expect(shape).toHaveAttribute('fill', '#F1F5F9')
  await expect(shape).not.toHaveAttribute('stroke', /.+/)
  const geometry = await shape.getAttribute('d')
  expect(geometry).toBeTruthy()
  await openEditor(page, 'Duna')
  await expect(await captureSwitch(page, 'Duna')).not.toBeChecked()
  await expect(landingMethod(page, 'reference')).toBeChecked()
  await setIdealCapture(page, 'Duna')
  await expect(total(page)).toHaveText('6,520 m/s')
  await apply(page).click()
  await expect(total(page)).toHaveText('5,910 m/s')
  await expect(appliedArrows(page)).toHaveCount(2)
  await expect(dunaCapture).toHaveAttribute('aria-label', /^Atmospheric braking applied:/)
  await expect(shape).toHaveAttribute('fill', '#39FF14')
  await expect(shape).not.toHaveAttribute('stroke', /.+/)
  expect(await shape.getAttribute('d')).toBe(geometry)
  await expect(arrow(page, 'duna:orbit', 'duna:surface')).toHaveAttribute('data-aerobraking-state', 'possible')
  await expect(page.getByTestId('atmospheric-reference')).toContainText('6,520')
  await expect(page.getByTestId('atmospheric-change')).toContainText('610')
  await setBreakdown(page, true)
  const rows = panel(page).getByRole('listitem')
  const capture = rows.filter({ hasText: 'Duna elliptical orbit' })
  await expect(capture).toContainText('0 m/s')
  await expect(capture).toHaveAttribute('aria-description', /^.+ · Ideal capture · Reference: 250 m\/s$/)
  await capture.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  const tooltip = page.getByRole('tooltip').filter({ hasText: 'Ideal capture · Reference: 250 m/s' })
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toHaveText(/^.+ · Ideal capture · Reference: 250 m\/s$/)
  await expect(rows.filter({ hasText: 'Duna low orbit' })).toContainText('0 m/s')
  await expect(rows.filter({ hasText: 'Duna surface' })).toContainText('1,450 m/s')
  await expect(panel(page).locator('[data-assisted="true"]')).toHaveCount(2)
  await expect(panel(page).getByRole('img', { name: 'Atmospheric assistance applied' })).toHaveCount(2)
  const highlighted = page.locator('[data-edge-id="stock:duna:encounter->stock:duna:elliptical"][data-route-edge="true"]')
  await expect(highlighted).toHaveAttribute('aria-description', /Atmospheric capture: 0 m\/s\. Reference: 250 m\/s/)
})

test('uses an entered landing allowance and applies the mission reserve once after assistance', async ({ page }) => {
  await planDuna(page)
  await dunaAssistance(page)
  await expect(total(page)).toHaveText('4,560 m/s')
  await expect(page.getByTestId('atmospheric-reference')).toContainText('6,520')
  await expect(page.getByTestId('atmospheric-change')).toContainText('1,960')
  await reserve(page, 20)
  await expect(total(page)).toHaveText('5,472 m/s')
  await expect(page.getByTestId('route-base')).toHaveText('4,560 base')
  await expect(page.getByTestId('route-margin')).toHaveText('+ 912 reserve')
  await setBreakdown(page, true)
  const descent = panel(page).getByRole('listitem').filter({ hasText: 'Duna surface' })
  await expect(descent).toContainText('100 m/s')
  await expect(descent).toHaveAttribute('data-assisted', 'true')
  await expect(descent.getByRole('img', { name: 'Atmospheric assistance applied' })).toHaveCount(0)
})

test('preserves the Duna ascent cost for return-only and round-trip missions', async ({ page }) => {
  await planDuna(page)
  await dunaAssistance(page)
  await missionModeButton(page, 'round-trip').click()
  await expect(total(page)).toHaveText('7,680 m/s')
  const dunaCapture = arrow(page, 'duna:encounter', 'duna:elliptical')
  const dunaDescent = arrow(page, 'duna:orbit', 'duna:surface')
  const kerbinDescent = arrow(page, 'kerbin:orbit', 'kerbin:surface')
  await expect(dunaCapture).toHaveAttribute('data-aerobraking-state', 'applied')
  await expect(dunaDescent).toHaveAttribute('data-aerobraking-state', 'possible')
  await expect(dunaDescent).toHaveAttribute('aria-description', /custom powered landing/)
  await expect(kerbinDescent).toHaveAttribute('data-aerobraking-state', 'applied')
  await expect(kerbinDescent.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(dunaDescent.locator('path')).toHaveAttribute('fill', '#F1F5F9')
  await setBreakdown(page, true)
  await page.getByRole('tab', { name: 'Return', exact: true }).click()
  await expect(page.getByTestId('leg-total')).toHaveText('3,120 m/s')
  await expect(panel(page).getByRole('listitem').first()).toContainText('1,450 m/s')
  await restoreMissionControls(page)
  await missionModeButton(page, 'return-only').click()
  await expect(total(page)).toHaveText('3,120 m/s')
  await expect(dunaCapture).toHaveAttribute('data-aerobraking-state', 'enabled')
  await expect(dunaCapture.locator('path')).toHaveAttribute('fill', '#39FF14')
  await expect(kerbinDescent).toHaveAttribute('data-aerobraking-state', 'applied')
  await restoreMissionControls(page)
  await button(page, 'Swap origin and destination').click()
  await expect(total(page)).toHaveText('4,560 m/s')
  await expect(dunaCapture).toHaveAttribute('data-aerobraking-state', 'applied')
  await expect(kerbinDescent).toHaveAttribute('data-aerobraking-state', 'enabled')
})

test('shows atmospheric landing at an intermediate stop only in the flown direction', async ({ page }) => {
  await state(page, 'stock:kerbin:surface').click()
  await state(page, 'stock:ike:surface').click()
  await button(page, 'Stops (0)').click()
  const stops = page.getByRole('dialog', { name: /^Mission stops\b/ })
  await stops.getByRole('combobox', { name: 'Choose a stop', exact: true }).fill('Duna surface')
  await page.getByRole('option', { name: 'Duna surface', exact: true }).click()
  await stops.getByRole('button', { name: 'Add stop', exact: true }).click()
  await stops.getByRole('button', { name: 'Done', exact: true }).click()
  const dunaDescent = arrow(page, 'duna:orbit', 'duna:surface')
  await expect(dunaDescent).toHaveAttribute('data-selected', 'true')
  await expect(dunaDescent).toHaveAttribute('data-aerobraking-state', 'possible')
  await openEditor(page, 'Duna')
  await chooseLandingMethod(page, 'Duna', 'atmospheric')
  await apply(page).click()
  await expect(dunaDescent).toHaveAttribute('data-aerobraking-state', 'applied')
  await expect(dunaDescent).toHaveAttribute('aria-description', /entry safety/i)
  await expect(page.locator('[data-aerobraking-edge][data-from="stock:duna:surface"][data-to="stock:duna:orbit"]')).toHaveCount(0)
  await expect(page.locator('[data-route-edge][data-from="stock:duna:surface"][data-to="stock:duna:orbit"]')).toHaveCount(1)
  await expect(appliedArrows(page)).toHaveCount(1)
})

test('requires an explicit finite landing allowance and supports both zero and larger user budgets', async ({ page }) => {
  await planDuna(page)
  await openEditor(page, 'Duna')
  await chooseLandingMethod(page, 'Duna', 'custom')
  await expect(allowance(page, 'Duna')).toHaveValue('')
  await expect(apply(page)).toBeDisabled()
  for (const value of ['-1', '1000001']) {
    await allowance(page, 'Duna').fill(value)
    await expect(apply(page)).toBeDisabled()
  }
  await allowance(page, 'Duna').fill('2000')
  await apply(page).click()
  await expect(total(page)).toHaveText('7,070 m/s')
  await expect(page.getByTestId('atmospheric-change')).toContainText('550')
  await openEditor(page, 'Duna')
  await allowance(page, 'Duna').fill('0')
  await apply(page).click()
  await expect(total(page)).toHaveText('5,070 m/s')
  await expect(arrow(page, 'duna:orbit', 'duna:surface')).toHaveAttribute('data-aerobraking-state', 'possible')
})

test('discards staged changes on Cancel and Escape and restores keyboard focus', async ({ page }) => {
  await planDuna(page)
  await atmosphereButton(page).focus()
  await atmosphereButton(page).press('Enter')
  await setIdealCapture(page, 'Duna')
  await editor(page).getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(total(page)).toHaveText('6,520 m/s')
  await openEditor(page, 'Duna')
  await expect(await captureSwitch(page, 'Duna')).not.toBeChecked()
  await setIdealCapture(page, 'Duna')
  await page.keyboard.press('Escape')
  await expect(editor(page)).not.toBeVisible()
  await expect(atmosphereButton(page)).toBeFocused()
  await expect(total(page)).toHaveText('6,520 m/s')
})

test('retains bundled moon-return transfer costs while replacing only the entered Kerbin landing allowance', async ({ page }) => {
  await state(page, 'stock:mun:surface').click()
  await state(page, 'stock:kerbin:surface').click()
  await expect(total(page)).toHaveText('1,720 m/s')
  await openEditor(page, 'Kerbin')
  await setIdealCapture(page, 'Kerbin')
  await apply(page).click()
  await expect(total(page)).toHaveText('1,720 m/s')
  await openEditor(page, 'Kerbin')
  await chooseLandingMethod(page, 'Kerbin', 'custom')
  await allowance(page, 'Kerbin').fill('100')
  await apply(page).click()
  await expect(total(page)).toHaveText('1,820 m/s')
  await setBreakdown(page, true)
  const transfer = panel(page).getByRole('listitem').filter({ hasText: 'Kerbin low orbit' })
  await expect(transfer).toContainText('860 m/s')
  await expect(transfer).not.toHaveAttribute('data-assisted', 'true')
  await expect(page.locator('[data-aerobraking-edge="stock:mun:encounter->stock:kerbin:orbit"]')).not.toHaveAttribute('data-assisted', 'true')
})

test('keeps atmospheric choices, trip mode and reserve after clearing a route and drops incompatible body choices on pack change', async ({ page }) => {
  await planDuna(page)
  await dunaAssistance(page)
  await switchBaseSystem(page, 'OPM')
  await expect(total(page)).toHaveText('4,560 m/s')
  await openEditor(page, 'Duna')
  await expect(await captureSwitch(page, 'Duna')).toBeChecked()
  await expect(allowance(page, 'Duna')).toHaveValue('100')
  await expect(await captureSwitch(page, 'Sarnus')).toBeVisible()
  await expect(editor(page).getByRole('radiogroup')).toHaveCount(0)
  await editor(page).getByRole('button', { name: 'Cancel', exact: true }).click()
  await missionModeButton(page, 'round-trip').click()
  await reserve(page, 20)
  await expect(total(page)).toHaveText('9,216 m/s')
  await button(page, 'Clear route').click()
  await expect(total(page)).toHaveCount(0)
  await expect(appliedArrows(page)).toHaveCount(0)
  await expect(arrow(page, 'duna:encounter', 'duna:elliptical')).toHaveAttribute('data-aerobraking-state', 'enabled')
  await expectSystem(page, 'OPM')
  await expect(missionModeButton(page, 'round-trip')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('slider', { name: 'Delta-V reserve' })).toHaveAttribute('aria-valuenow', '20')
  await openEditor(page, 'Duna')
  await expect(await captureSwitch(page, 'Duna')).toBeChecked()
  await expect(allowance(page, 'Duna')).toHaveValue('100')
  await editor(page).getByRole('button', { name: 'Cancel', exact: true }).click()
  await state(page, 'stock:kerbin:surface').click()
  await state(page, 'stock:duna:surface').click()
  await expect(total(page)).toHaveText('9,216 m/s')
  await switchBaseSystem(page, 'RSS')
  await switchBaseSystem(page, 'Stock')
  await openEditor(page, 'Duna')
  await expect(await captureSwitch(page, 'Duna')).not.toBeChecked()
})

test('exports source costs unchanged after applying atmospheric adjustments', async ({ page }) => {
  await planDuna(page)
  await dunaAssistance(page)
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  const downloading = page.waitForEvent('download')
  await manager.getByRole('button', { name: 'Export current pack', exact: true }).click()
  const download = await downloading
  const file = await download.path()
  expect(file).not.toBeNull()
  if (!file) throw new Error('Exported reference pack is missing')
  const pack = JSON.parse(await readFile(file, 'utf8')) as PlanetPack
  expect(pack.maneuvers.find(edge => edge.id === 'stock:duna:encounter->stock:duna:elliptical')?.deltaV).toBe(250)
  expect(pack.maneuvers.find(edge => edge.id === 'stock:duna:elliptical->stock:duna:orbit')?.deltaV).toBe(360)
  expect(pack.maneuvers.find(edge => edge.id === 'stock:duna:orbit->stock:duna:surface')?.deltaV).toBe(1450)
})

test('respects imported atmosphere support metadata without inventing assistance options', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8')) as PlanetPack
  pack.bodies = pack.bodies.map(body => body.id === 'example:haven'
    ? { ...body, hasAtmosphere: true, supportsAtmosphericBraking: false } : body)
  await managePlanetPacks(page)
  const manager = page.getByRole('dialog', { name: 'Planet packs', exact: true })
  await manager.getByLabel('Import planet pack', { exact: true }).setInputFiles({
    name: 'unsupported-atmosphere.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)),
  })
  await manager.getByRole('button', { name: `Use ${pack.name}`, exact: true }).click()
  await confirmPackSwitch(page)
  await openEditor(page)
  await expect(editor(page).getByRole('checkbox')).toHaveCount(0)
  await expect(editor(page).getByText('This pack has no separate atmospheric arrival or landing burns that these options can change.', { exact: true })).toBeVisible()
  await expect(apply(page)).toBeEnabled()
})

test('excludes unmodeled RSS atmospheres and applies an Earth landing allowance only on the return', async ({ page }) => {
  await switchBaseSystem(page, 'RSS')
  await state(page, 'rss:earth:surface').click()
  await state(page, 'rss:moon:surface').click()
  await expect(total(page)).toHaveText('14,660 m/s')
  await openEditor(page, 'Earth')
  await editor(page).getByRole('combobox', { name: 'Celestial body', exact: true }).click()
  await expect(page.getByRole('option', { name: 'Pluto', exact: true })).toHaveCount(0)
  await expect(page.getByRole('option', { name: 'Triton', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await chooseLandingMethod(page, 'Earth', 'custom')
  await allowance(page, 'Earth').fill('200')
  await apply(page).click()
  await expect(total(page)).toHaveText('14,660 m/s')
  await missionModeButton(page, 'return-only').click()
  await expect(total(page)).toHaveText('5,860 m/s')
})

for (const viewport of [
  { width: 320, height: 568 }, { width: 390, height: 844 },
  { width: 667, height: 375 }, { width: 700, height: 900 },
]) {
  test(`keeps atmospheric options and assisted mission controls within ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await planDuna(page)
    await openEditor(page, 'Duna')
    await onScreen(editor(page), page)
    for (const name of ['Apply', 'Cancel', 'Use map budgets', 'Restore defaults']) await onScreen(editor(page).getByRole('button', { name, exact: true }), page)
    await setIdealCapture(page, 'Duna')
    await chooseLandingMethod(page, 'Duna', 'custom')
    await allowance(page, 'Duna').fill('100')
    await apply(page).click()
    await expect(total(page)).toHaveText('4,560 m/s')
    await missionModeButton(page, 'round-trip').click()
    await reserve(page, 100)
    await setBreakdown(page, true)
    await onScreen(atmosphereButton(page), page)
    await onScreen(panel(page), page)
    const panelBounds = await panel(page).boundingBox()
    const headerBounds = await page.getByRole('banner').boundingBox()
    const footerBounds = await page.getByRole('contentinfo').boundingBox()
    expect(panelBounds).not.toBeNull()
    expect(headerBounds).not.toBeNull()
    expect(footerBounds).not.toBeNull()
    if (panelBounds && headerBounds && footerBounds) {
      expect(panelBounds.y).toBeGreaterThanOrEqual(headerBounds.y + headerBounds.height - 1)
      expect(panelBounds.y + panelBounds.height).toBeLessThanOrEqual(footerBounds.y + 1)
    }
    await restoreMissionControls(page)
    await onScreen(page.getByTestId('atmospheric-reference'), page)
    await onScreen(page.getByTestId('atmospheric-change'), page)
    const geometry = await page.locator('svg[aria-label$="system Delta-V state map"]').evaluate(element => {
      const bounds = element.getBoundingClientRect()
      return [...element.querySelectorAll('[data-node-id]')].map(node => {
        const rect = node.getBoundingClientRect()
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1
      })
    })
    expect(geometry).toHaveLength(50)
    expect(geometry.every(Boolean)).toBe(true)
    await pageFits(page)
    const favicon = page.locator('link[rel="icon"][type="image/svg+xml"]')
    const path = await favicon.getAttribute('href')
    expect(path).toBeTruthy()
    const response = await page.request.get(new URL(path!, page.url()).href)
    expect(response.status()).toBe(200)
    const svg = await response.text()
    expect(svg).toContain('KSP DeltaV Planner')
    expect(svg).not.toContain('#863bff')
  })
}
