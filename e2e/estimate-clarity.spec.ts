import { confirmPackSwitch, switchBaseSystem, managePlanetPacks } from './helpers/planetarySystem'
import { openAbout, openLegacyCommnet } from './helpers/about'
import { setBreakdown } from './helpers/breakdownDisclosure'
import { openRelayHelpTopic, preferAdvancedRelayMode } from './helpers/relayMode'
import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from './fixtures/returningPlayer'
import type { PlanetPack } from '../src/types/planner'
import { stockKcalbelohPack } from '../src/data/kcalbeloh'
import { missionModeButton } from './helpers/missionMode'
import { setCustomLanding, setIdealCapture } from './helpers/atmosphere'

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const state = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)
const total = (page: Page) => page.getByTestId('route-total')
const info = (page: Page) => page.getByRole('dialog', { name: 'About these estimates', exact: true })
const manager = (page: Page) => page.getByRole('dialog', { name: 'Planet packs', exact: true })
const atmosphere = (page: Page) => page.getByRole('dialog', { name: 'Landing & Capture', exact: true })
const links = (page: Page) => page.getByRole('dialog', { name: 'Link allowances', exact: true })
const relays = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const relayField = (page: Page, name: string | RegExp) => relays(page).getByLabel(name, { exact: true }).and(relays(page).locator('input:visible'))
const topic = (page: Page, title: string) => info(page).locator('summary').getByText(title, { exact: true })
const summary = (page: Page, kind: string) => info(page).locator(`[data-budget-summary-kind="${kind}"]`)
const rows = (page: Page) => page.getByRole('list', { name: 'Maneuver breakdown', exact: true }).getByRole('listitem')
const basisRows = (page: Page, kind: string) => rows(page).and(page.locator(`[data-budget-basis="${kind}"]`))
const wormhole = 'Jool low orbit ↔ Sera low orbit via wormhole'
const centralLink = 'Kcalbeloh reference ↔ Rouqea low orbit'
let browserErrors: string[]

test.beforeEach(async ({ page }) => {
  browserErrors = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  await preferAdvancedRelayMode(page)
  await page.goto('./')
  await expect(button(page, 'Planetary system, planet packs & add-ons')).toBeVisible()
})

test.afterEach(() => {
  expect(browserErrors, 'Budget explanations should not produce browser errors').toEqual([])
})

async function useKcalbeloh(page: Page) {
  await managePlanetPacks(page)
  await manager(page).getByRole('tab', { name: 'Add-ons', exact: true }).click()
  await manager(page).getByRole('button', { name: 'Use Stock + Kcalbeloh', exact: true }).click()
  await confirmPackSwitch(page)
  await expect(manager(page)).not.toBeVisible()
}

async function select(page: Page, id: string) {
  await expect(page.locator('[data-map-viewport]')).toBeVisible()
  if (await state(page, id).count() === 0) {
    const bodyId = id.slice(0, id.lastIndexOf(':'))
    const region = stockKcalbelohPack.mapRegions!.find(region => region.bodyIds.includes(bodyId))
    await page.getByRole('combobox', { name: 'Map view', exact: true }).click()
    await page.getByRole('option', { name: region?.label ?? 'Kerbol system', exact: true }).click()
  }
  await state(page, id).click()
}

async function plan(page: Page, from: string, to: string) {
  await select(page, from)
  await select(page, to)
}

async function openMissionInfo(page: Page) {
  await button(page, 'Budget assumptions').click()
  await expect(info(page).getByRole('tab', { name: 'This mission', exact: true })).toHaveAttribute('aria-selected', 'true')
}

async function expectSummary(page: Page, kind: string, amount: string, maneuvers: number) {
  await expect(summary(page, kind).getByText(`${amount} m/s`, { exact: true })).toBeVisible()
  await expect(summary(page, kind).getByText(`${maneuvers} ${maneuvers === 1 ? 'maneuver' : 'maneuvers'}`, { exact: true })).toBeVisible()
}

async function openLinks(page: Page) {
  if (await button(page, 'Link allowances').isVisible()) await button(page, 'Link allowances').click()
  else {
    await managePlanetPacks(page)
    await manager(page).getByRole('tab', { name: 'Add-ons', exact: true }).click()
    await manager(page).getByRole('button', { name: 'Link allowances', exact: true }).click()
  }
  await expect(links(page)).toBeVisible()
}

function linkInput(page: Page, label: string, direction: 'Forward' | 'Reverse' = 'Forward') {
  return links(page).getByRole('spinbutton', { name: `${direction} allowance for ${label}`, exact: true })
}

async function applyLinks(page: Page) {
  await links(page).getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(links(page)).not.toBeVisible()
}

async function onScreen(locator: Locator, page: Page) {
  await expect(locator).toBeVisible()
  const bounds = await locator.boundingBox()
  const viewport = page.viewportSize()!
  expect(bounds).not.toBeNull()
  if (!bounds) return
  expect(bounds.x).toBeGreaterThanOrEqual(-1)
  expect(bounds.y).toBeGreaterThanOrEqual(-1)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1)
}

async function pageFits(page: Page) {
  expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, x: scrollX, y: scrollY })))
    .toEqual({ ...page.viewportSize()!, x: 0, y: 0 })
}

async function outputFits(locator: Locator) {
  const measured = await locator.evaluate(element => ({ overflow: element.scrollWidth - element.clientWidth, fontSize: Number.parseFloat(getComputedStyle(element).fontSize) }))
  expect(measured.overflow).toBeLessThanOrEqual(1)
  expect(measured.fontSize).toBeGreaterThanOrEqual(18)
}

test('identifies flown Stock map figures and opens sources from the existing information control', async ({ page }) => {
  await plan(page, 'stock:kerbin:surface', 'stock:mun:surface')
  await expect(total(page)).toHaveText('5,120 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'reference', '5,120', 4)
  await expect(info(page).locator('[data-budget-summary-kind]')).toHaveCount(1)
  await expect(info(page).getByTestId('estimate-reserve')).toHaveText('0 m/s')
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await setBreakdown(page, true)
  await expect(rows(page)).toHaveCount(4)
  await expect(basisRows(page, 'reference')).toHaveCount(4)
  await openAbout(page)
  await expect(info(page).getByRole('tab', { name: 'Sources & assumptions', exact: true })).toHaveAttribute('aria-selected', 'true')
  await topic(page, 'Data sources').click()
  await expect(info(page).getByRole('link')).not.toHaveCount(0)
})

test('opens the requested estimate tab and keeps privacy collapsed and keyboard accessible', async ({ page }) => {
  const launcher = await openAbout(page)
  const sourcesTab = info(page).getByRole('tab', { name: 'Sources & assumptions', exact: true })
  const sources = info(page).getByRole('tabpanel', { name: 'Sources & assumptions' })
  const privacyToggle = topic(page, 'Privacy')
  const privacy = privacyToggle.locator('..')
  await expect(sourcesTab).toHaveAttribute('aria-selected', 'true')
  await expect(info(page).getByRole('tab')).toHaveCount(2)
  await sourcesTab.focus()
  await sourcesTab.press('ArrowLeft')
  const missionTab = info(page).getByRole('tab', { name: 'This mission', exact: true })
  await expect(missionTab).toBeFocused()
  await missionTab.press('ArrowRight')
  await expect(sourcesTab).toBeFocused()
  await expect(sources.locator('details > summary')).toHaveText([
    'Data sources', 'General assumptions', 'Calculation methodology', 'Planetary system limitations', 'About the planner', 'Artwork attribution', 'Privacy',
  ])
  await expect(sources.locator('details[open]')).toHaveCount(0)
  await expect(sources.getByRole('link', { name: 'Cloudflare’s privacy policy' })).toHaveCount(0)
  await topic(page, 'Data sources').click()
  await expect(sources.getByRole('link').first()).toHaveAttribute('href', /^https:/)
  await privacyToggle.focus()
  await privacyToggle.press('Enter')
  await expect(privacy).toHaveAttribute('open', '')
  await expect(privacyToggle).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(privacy.getByRole('link', { name: 'Cloudflare’s privacy policy' })).toBeFocused()
  await expect(privacy.getByRole('link', { name: 'Cloudflare’s privacy policy' })).toHaveAttribute('href', 'https://www.cloudflare.com/privacypolicy/')
  await expect(privacy.getByRole('link', { name: 'Cloudflare’s RUM documentation' })).toHaveAttribute('href', 'https://developers.cloudflare.com/speed/observatory/rum-beacon/')
  await expect(privacy.getByRole('link', { name: 'site maintainer' })).toHaveAttribute('href', 'https://github.com/AntonioToni')
  await expect(privacy).toContainText('EEA, UK or Switzerland')
  await expect(privacy).toContainText('no custom analytics events')
  await expect(privacy).toContainText('Your working plan and named saved plans, including the names you enter, are stored in this browser’s IndexedDB.')
  await expect(privacy).toContainText('Clearing site data removes those plans.')
  await expect(privacy).toContainText('Export packs before clearing site data')
  await privacyToggle.press('Space')
  await expect(privacy).not.toHaveAttribute('open', '')
  await expect(privacy.getByRole('link')).toHaveCount(0)
  await info(page).getByRole('tab', { name: 'This mission', exact: true }).click()
  await expect(info(page).getByRole('tabpanel', { name: 'This mission' })).toContainText('Choose an origin and destination')
  await page.keyboard.press('Escape')
  await expect(launcher).toBeFocused()
  await plan(page, 'stock:kerbin:surface', 'stock:mun:surface')
  await openMissionInfo(page)
  await expect(info(page).getByTestId('estimate-planning-total')).toHaveText('5,120 m/s')
  await expect(info(page).getByTestId('estimate-base')).toHaveText('5,120 m/s')
})

test('distinguishes the retained Stock map escape from OPM modeled transfers and capture', async ({ page }) => {
  await switchBaseSystem(page, 'OPM')
  await plan(page, 'stock:kerbin:orbit', 'opm:sarnus:orbit')
  await expect(total(page)).toHaveText('4,070 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'reference', '930', 1)
  await expectSummary(page, 'model', '3,140', 3)
  await expect(topic(page, 'Estimate limitations').locator('..')).not.toHaveAttribute('open', '')
  await topic(page, 'Estimate limitations').click()
  await expect(info(page).getByText(/Calculated estimates use simplified orbits/)).toBeVisible()
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await setBreakdown(page, true)
  await expect(basisRows(page, 'model')).toHaveCount(3)
  await expect(basisRows(page, 'reference')).toHaveCount(1)
  const modeled = basisRows(page, 'model').first()
  await modeled.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(modeled).toHaveAttribute('aria-description', /^.+ · Calculated estimate$/)
  const explanation = (await modeled.getAttribute('aria-description'))!
  const tooltip = page.getByRole('tooltip', { name: explanation, exact: true })
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toHaveText(/^.+ · Calculated estimate$/)
  await expect(total(page)).toHaveText('4,070 m/s')
})

test('keeps an equal-valued personal landing distinct from the atmospheric placeholder', async ({ page }) => {
  await plan(page, 'stock:kerbin:surface', 'stock:duna:surface')
  await expect(total(page)).toHaveText('6,520 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'reference', '5,070', 5)
  await expectSummary(page, 'placeholder', '1,450', 1)
  await expect(info(page).getByText(/not a verified landing cost or guaranteed maximum/)).toBeVisible()
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await button(page, 'Landing & Capture').click()
  await setCustomLanding(page, 'Duna', '1450')
  await atmosphere(page).getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(total(page)).toHaveText('6,520 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'user', '1,450', 1)
  await expect(summary(page, 'placeholder')).toHaveCount(0)
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await setBreakdown(page, true)
  const descent = basisRows(page, 'user').filter({ hasText: 'Duna surface' })
  await expect(descent).toContainText('Your allowance')
  await expect(descent).toHaveAttribute('aria-description', /^.+ · Your allowance$/)
})

test('counts explicit zero ideal capture maneuvers separately from map values', async ({ page }) => {
  await plan(page, 'stock:kerbin:surface', 'stock:duna:surface')
  await button(page, 'Landing & Capture').click()
  await setIdealCapture(page, 'Duna')
  await atmosphere(page).getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(total(page)).toHaveText('5,910 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'ideal', '0', 2)
  await expectSummary(page, 'reference', '4,460', 3)
  await expectSummary(page, 'placeholder', '1,450', 1)
  await expect(topic(page, 'Estimate limitations').locator('..')).not.toHaveAttribute('open', '')
  await topic(page, 'Estimate limitations').click()
  await expect(info(page).getByText(/A percentage reserve adds no Delta-V to a 0 m\/s burn/)).toBeVisible()
})

test('treats zero and directional Kcalbeloh allowances as personal inputs rather than verified costs', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await useKcalbeloh(page)
  await plan(page, 'kcalbeloh:kcalbeloh:reference', 'kcalbeloh:rouqea:orbit')
  await openLinks(page)
  await linkInput(page, centralLink).fill('0')
  await linkInput(page, centralLink, 'Reverse').fill('25')
  const row = links(page).locator('[data-allowance-id="kcalbeloh:connect-black-hole"]')
  await expect(row).toContainText('Kcalbeloh 28.46 Gm reference orbit')
  await expect(row).toContainText('Rouqea low orbit')
  await onScreen(links(page).getByRole('button', { name: 'Apply', exact: true }), page)
  await applyLinks(page)
  await expect(total(page)).toHaveText('0 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'user', '0', 1)
  await expect(summary(page, 'reference')).toHaveCount(0)
  await expect(topic(page, 'Estimate limitations').locator('..')).not.toHaveAttribute('open', '')
  await topic(page, 'Estimate limitations').click()
  await expect(info(page).getByText(/Source links explain the route but do not verify your numbers/)).toBeVisible()
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await missionModeButton(page, 'return-only').click()
  await expect(total(page)).toHaveText('25 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'user', '25', 1)
})

test('labels a mixed personal plan before atmosphere and retains its landing notice', async ({ page }) => {
  await useKcalbeloh(page)
  await plan(page, 'stock:kerbin:surface', 'kcalbeloh:sera:surface')
  await openLinks(page)
  await linkInput(page, wormhole).fill('1000')
  await applyLinks(page)
  await expect(total(page)).toHaveText('12,880 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'reference', '8,250', 5)
  await expectSummary(page, 'user', '1,000', 1)
  await expectSummary(page, 'placeholder', '3,630', 1)
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await button(page, 'Landing & Capture').click()
  await setCustomLanding(page, 'Sera', '100')
  await atmosphere(page).getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(total(page)).toHaveText('9,350 m/s')
  await expect(page.getByTestId('atmospheric-reference')).toContainText('12,880')
  const landingSummary = button(page, 'Edit landing and capture at Sera')
  await expect(landingSummary).toHaveAccessibleDescription(/Sera.*100 m\/s/)
  await expect(landingSummary).toHaveAccessibleDescription(/custom powered landing/i)
  await expect(page.getByRole('group', { name: 'Landing and capture budget' })).toContainText('12,880 m/s reference')
  await openMissionInfo(page)
  await expectSummary(page, 'user', '1,100', 2)
  await expect(summary(page, 'placeholder')).toHaveCount(0)
})

test('keeps imported source declarations separate from independently checked built-in figures', async ({ page }) => {
  const pack = JSON.parse(await readFile('docs/examples/custom-pack.json', 'utf8')) as PlanetPack
  pack.sources[0]!.budgetType = 'reference'
  pack.maneuvers.find(edge => edge.id === 'example:haven-ascent')!.id = 'allowance:author-supplied:forward'
  await managePlanetPacks(page)
  await manager(page).getByRole('tab', { name: 'Custom packs', exact: true }).click()
  await manager(page).getByLabel('Import planet pack', { exact: true }).setInputFiles({ name: 'declared-reference.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) })
  await manager(page).getByRole('button', { name: `Use ${pack.name}`, exact: true }).click()
  await confirmPackSwitch(page)
  await plan(page, 'example:haven:surface', 'example:haven:orbit')
  await expect(total(page)).toHaveText('400 m/s')
  await expect(page.getByTestId('route-status')).not.toContainText('Includes your link allowances')
  await openMissionInfo(page)
  await expectSummary(page, 'imported', '400', 1)
  await expect(summary(page, 'reference')).toHaveCount(0)
  await expect(topic(page, 'Estimate limitations').locator('..')).not.toHaveAttribute('open', '')
  await topic(page, 'Estimate limitations').click()
  await expect(info(page).getByText(/sources and methods have not been independently checked/)).toBeVisible()
  await info(page).getByRole('button', { name: 'Close', exact: true }).click()
  await setBreakdown(page, true)
  await expect(basisRows(page, 'imported')).toHaveAccessibleDescription(/Imported/)
  await expect(page.getByText('Pack data', { exact: true })).toBeVisible()
})

test('shows whole-number rounding separately from a zero-percent reserve', async ({ page }) => {
  await useKcalbeloh(page)
  await plan(page, 'kcalbeloh:kcalbeloh:reference', 'kcalbeloh:rouqea:orbit')
  await openLinks(page)
  await linkInput(page, centralLink).fill('0.25')
  await applyLinks(page)
  await expect(total(page)).toHaveText('1 m/s')
  await openMissionInfo(page)
  await expectSummary(page, 'user', '0.25', 1)
  await expect(info(page).getByTestId('estimate-reserve')).toHaveText('0 m/s')
  await expect(info(page).getByTestId('estimate-rounding')).toHaveText('0.75 m/s')
})

test('keeps a large built-in Kcalbeloh round-trip total readable at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await useKcalbeloh(page)
  await openLinks(page)
  for (const input of await links(page).getByRole('spinbutton').all()) await input.fill('1000000')
  await applyLinks(page)
  await plan(page, 'stock:kerbin:surface', 'kcalbeloh:rouqea:surface')
  await button(page, /^Stops \(\d+\)$/).click()
  const stops = page.getByRole('dialog', { name: 'Mission stops', exact: true })
  for (const name of ['Suluco surface', 'Mehtna surface', 'Efil surface', 'Onrefni surface']) {
    await stops.getByRole('combobox', { name: 'Choose a stop', exact: true }).fill(name)
    await page.getByRole('option', { name, exact: true }).click()
    await stops.getByRole('button', { name: 'Add stop', exact: true }).click()
  }
  await stops.getByRole('button', { name: 'Done', exact: true }).click()
  await missionModeButton(page, 'round-trip').click()
  const reserve = page.getByRole('slider', { name: 'Delta-V reserve', exact: true })
  await reserve.focus()
  await reserve.press('End')
  expect(Number((await total(page).innerText()).replace(/[^\d]/g, ''))).toBeGreaterThanOrEqual(10_000_000)
  await outputFits(total(page))
  await onScreen(button(page, 'Budget assumptions'), page)
  await pageFits(page)
})

for (const viewport of [{ width: 320, height: 568 }, { width: 700, height: 900 }]) {
  test(`shows complete relay physics and identifies the RSS radio setup at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await useKcalbeloh(page)
    await openLegacyCommnet(page)
    await relays(page).getByRole('combobox', { name: 'Relay body', exact: true }).click()
    await page.getByRole('option', { name: 'Suluco', exact: true }).click()
    await relays(page).getByRole('tab', { name: 'Body data', exact: true }).click()
    for (const name of ['Gravitational parameter', 'Sphere of influence']) {
      const input = relayField(page, name)
      await input.scrollIntoViewIfNeeded()
      const size = await input.evaluate(element => {
        const field = element as HTMLInputElement
        const style = getComputedStyle(field)
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')!
        context.font = style.font
        return { text: context.measureText(field.value).width, available: field.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) }
      })
      expect(size.text, `${name} should fit without horizontal input scrolling`).toBeLessThan(size.available - 2)
    }
    await expect(relayField(page, 'Gravitational parameter')).toHaveValue('2,253,960,436,000')
    await relayField(page, 'Body radius').focus()
    await page.keyboard.press('Tab')
    await expect(relayField(page, 'Atmosphere height')).toBeFocused()
    await onScreen(relays(page).getByRole('button', { name: 'Close', exact: true }), page)
    await relays(page).getByRole('button', { name: 'Close', exact: true }).click()
    await switchBaseSystem(page, 'RSS')
    await openLegacyCommnet(page)
    await expect(relays(page).getByText('RSS body data', { exact: true })).toBeVisible()
    await expect(relays(page).getByRole('combobox', { name: 'Radio setup', exact: true })).toHaveText('RSS CommNet (without CBK)')
    await relays(page).getByRole('tab', { name: 'Body data', exact: true }).click()
    await openRelayHelpTopic(relays(page), 'Body field guide', 'Signal and orbit limits')
    await expect(relays(page).getByText(/RealAntennas and RemoteTech are not simulated/)).toBeVisible()
    await onScreen(relays(page).getByRole('button', { name: 'Close', exact: true }), page)
    await relays(page).getByRole('button', { name: 'Close', exact: true }).click()
    await pageFits(page)
  })
}

for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }, { width: 700, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`keeps budget explanations and fixed actions usable at ${viewport.width}×${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport)
    await plan(page, 'stock:kerbin:surface', 'stock:mun:surface')
    await outputFits(total(page))
    await openMissionInfo(page)
    await expectSummary(page, 'reference', '5,120', 4)
    for (const control of [info(page), info(page).getByRole('tab', { name: 'This mission', exact: true }), info(page).getByRole('tab', { name: 'Sources & assumptions', exact: true }), info(page).getByRole('button', { name: 'Close', exact: true })]) await onScreen(control, page)
    if (viewport.width <= 599 || viewport.height <= 500) {
      expect((await info(page).getByRole('button', { name: 'Close', exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await info(page).getByRole('tab', { name: 'Sources & assumptions', exact: true }).click()
    await topic(page, 'Data sources').click()
    await info(page).getByRole('link').last().scrollIntoViewIfNeeded()
    await onScreen(info(page).getByRole('button', { name: 'Close', exact: true }), page)
    await topic(page, 'Artwork attribution').click()
    await topic(page, 'Privacy').click()
    const artworkText = topic(page, 'Artwork attribution').locator('..').locator('p').first()
    const privacyText = topic(page, 'Privacy').locator('..').locator('p')
    await expect(privacyText).toHaveCount(4)
    const supportingStyle = await artworkText.evaluate(element => {
      const { fontSize, lineHeight, color } = getComputedStyle(element)
      return { fontSize, lineHeight, color }
    })
    for (const paragraph of await privacyText.all()) {
      await expect(paragraph).toHaveCSS('font-size', supportingStyle.fontSize)
      await expect(paragraph).toHaveCSS('line-height', supportingStyle.lineHeight)
      await expect(paragraph).toHaveCSS('color', supportingStyle.color)
    }
    await info(page).getByRole('link', { name: 'site maintainer' }).scrollIntoViewIfNeeded()
    await onScreen(info(page).getByRole('button', { name: 'Close', exact: true }), page)
    const content = info(page).locator('.MuiDialogContent-root')
    expect(await content.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
    await info(page).getByRole('tab', { name: 'This mission', exact: true }).click()
    await info(page).getByTestId('estimate-reserve').scrollIntoViewIfNeeded()
    if (viewport.width === 320 && testInfo.project.name === 'desktop') await page.screenshot({ path: '/tmp/estimate-clarity-budget-320.png', animations: 'disabled' })
    await info(page).getByRole('button', { name: 'Close', exact: true }).click()
    await pageFits(page)
  })
}
