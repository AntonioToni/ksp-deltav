import { openLegacyCommnet } from './helpers/about'
import { fillCustomPowerMetres, fillCustomRateBytes } from './helpers/customPower'
import { expect, test, type Page } from './fixtures/returningPlayer'
import { test as unseeded } from '@playwright/test'
import { openSignalSimulation } from './helpers/signalGeometry'
import { expectMetricBesideHeading } from './helpers/envelopeHeading'
import { selectDuringMenuTransition } from './helpers/stationaryMenu'

const dialog = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const chart = (page: Page) => dialog(page).getByTestId('orbital-envelope-chart')
const slider = (page: Page) => dialog(page).getByRole('slider', { name: 'Explore orbital alignment', exact: true })
const endpoint = (page: Page, side: 'a' | 'b') => dialog(page).locator(`[data-signal-endpoint-config="${side}"]`).getByRole('combobox')
const mode = (page: Page, name: 'Basic' | 'Advanced') => dialog(page).getByRole('group', { name: 'Relay planner mode' }).getByRole('button', { name, exact: true })

async function openSignals(page: Page) {
  await page.goto('./')
  await openLegacyCommnet(page)
  await dialog(page).getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(chart(page)).toBeVisible()
}

async function option(page: Page, name: string) {
  await page.getByRole('option', { name, exact: true }).and(page.locator('[data-value]')).click()
}

test('starts with an orbital envelope, and graph input explores ranges independently of date', async ({ page }) => {
  await openSignals(page)
  const planner = dialog(page)
  for (const title of ['Link setup', 'Signal strength', 'Orbital signal range']) {
    await expect(planner.getByRole('heading', { name: title })).toBeVisible()
  }
  await expect(planner.getByTestId('signal-envelope-suitability')).toContainText('Full orbital range')
  await expect(planner.getByTestId('envelope-worst-signal')).toBeVisible()
  await expect(planner.getByTestId('envelope-best-signal')).toBeVisible()
  await expect(planner.getByTestId('signals-orbit-diagram')).toHaveCount(0)
  await expect(planner.getByRole('button', { name: 'In-game date', exact: true })).toHaveCount(0)
  const original = await planner.getByTestId('envelope-alignment-distance').textContent()
  const path = await chart(page).locator('path').first().getAttribute('d')
  await slider(page).focus()
  await slider(page).press('End')
  await expect(slider(page)).toHaveAttribute('aria-valuenow', '360')
  await expect(planner.getByTestId('envelope-alignment-distance')).toHaveText(original!)
  await chart(page).click({ position: { x: (await chart(page).boundingBox())!.width / 2, y: 30 } })
  await expect(planner.getByTestId('envelope-alignment-distance')).not.toHaveText(original!)
  await expect(chart(page).locator('path').first()).toHaveAttribute('d', path!)
  await mode(page, 'Advanced').click()
  await expect(planner.getByTestId('signals-orbit-diagram')).toHaveCount(0)
  await openSignalSimulation(page)
  await expect(planner.getByTestId('signals-orbit-diagram')).toBeVisible()
  const advancedPath = await chart(page).locator('path').first().getAttribute('d')
  await planner.getByRole('button', { name: 'In-game date', exact: true }).click()
  await expect(planner.getByTestId('signals-strength-chart')).toHaveAttribute('data-signal-position-mode', 'date')
  await expect(chart(page).locator('path').first()).toHaveAttribute('d', advancedPath!)
  await mode(page, 'Basic').click()
  await expect(planner.getByTestId('signals-strength-chart')).toHaveCount(0)
  await expect(chart(page).locator('path').first()).toHaveAttribute('d', path!)
  await mode(page, 'Advanced').click()
  await expect(planner.getByTestId('signals-strength-chart')).toHaveAttribute('data-signal-position-mode', 'date')
})

test('edits array and custom antennas in Basic with draft validation, cancellation and rate metrics', async ({ page }) => {
  await openSignals(page)
  const planner = dialog(page)
  await planner.getByRole('combobox', { name: 'Radio setup' }).click()
  await option(page, 'Probes Before Crew + Kerbalism')
  await endpoint(page, 'a').click()
  const options = page.locator('[role="option"][data-value]')
  await expect(options.nth(await options.count() - 2)).toHaveText('Antenna array…')
  await expect(options.last()).toHaveText('Custom antenna…')
  await option(page, 'Antenna array…')
  const array = page.getByRole('dialog', { name: 'Endpoint A antenna array' })
  await array.getByRole('spinbutton', { name: 'Antenna count 1' }).fill('2')
  await array.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(endpoint(page, 'a')).toHaveText('Array (2)')
  await endpoint(page, 'a').click()
  await option(page, 'Custom antenna…')
  const custom = page.getByRole('dialog', { name: /^Custom antenna/ })
  const power = custom.getByRole('textbox', { name: 'Effective antenna power' })
  await power.fill('0')
  await expect(custom.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled()
  await custom.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(endpoint(page, 'a')).toHaveText('Array (2)')
  await endpoint(page, 'a').click()
  await option(page, 'Custom antenna…')
  await fillCustomPowerMetres(custom, 'Effective antenna power', '100000000000')
  await fillCustomRateBytes(custom, 'Science rate', '1000')
  await custom.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(endpoint(page, 'a')).toHaveText('Custom antenna')
  await expect(mode(page, 'Basic')).toHaveAttribute('aria-pressed', 'true')
  await planner.getByRole('button', { name: 'Efficiency', exact: true }).click()
  await expect(chart(page)).toHaveAttribute('data-metric', 'efficiency')
  await planner.getByRole('button', { name: 'Science', exact: true }).click()
  await expect(chart(page)).toHaveAttribute('data-metric', 'science')
  await expect(planner.getByTestId('envelope-alignment-science')).toContainText('B/s')
  await endpoint(page, 'b').click()
  await option(page, 'Communotron 16')
  await expect(planner.getByTestId('signal-receiver-warning')).toBeVisible()
  await expect(chart(page)).toHaveCount(0)
  await planner.getByRole('button', { name: 'Use RA-100' }).click()
  await expect(chart(page)).toBeVisible()
  await planner.getByRole('tab', { name: 'Network', exact: true }).click()
  await planner.getByRole('tab', { name: 'Signals', exact: true }).click()
  await expect(endpoint(page, 'a')).toHaveText('Custom antenna')
})

test('keeps Custom antenna under a stationary pointer while its reopened menu animates', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await openSignals(page)
  await dialog(page).getByRole('combobox', { name: 'Radio setup' }).click()
  await option(page, 'Probes Before Crew + Kerbalism')
  const picker = endpoint(page, 'a')
  const customOption = page.getByRole('option', { name: 'Custom antenna…', exact: true })
  const custom = page.getByRole('dialog', { name: /^Custom antenna/ })
  const menu = page.locator('.MuiMenu-paper').filter({ has: page.locator('[data-value="custom"]') })
  await picker.press('Enter')
  await customOption.press('Enter')
  await custom.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(menu).toBeHidden()

  await selectDuringMenuTransition(picker, customOption)
  await expect(custom).toBeVisible()
})

for (const viewport of [{ width: 1920, height: 980 }, { width: 2560, height: 1340 }, { width: 1280, height: 720 }, { width: 375, height: 780 }]) {
  test(`fits planning essentials at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openSignals(page)
    await dialog(page).getByRole('combobox', { name: 'Radio setup' }).click()
    await option(page, 'Kerbalism + CommNet')
    const content = dialog(page).locator('.MuiDialogContent-root')
    expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    if (viewport.width >= 1920) {
      await expect(chart(page)).toBeInViewport({ ratio: 1 })
      await expect(dialog(page).getByTestId('envelope-alignment-control')).toBeInViewport({ ratio: 1 })
      expect(await content.evaluate(element => element.scrollHeight <= element.clientHeight + 1)).toBe(true)
    } else {
      await chart(page).scrollIntoViewIfNeeded()
      await expect(chart(page)).toBeInViewport()
    }
    await expectMetricBesideHeading(dialog(page), 'Envelope metric', viewport.width >= 1920)
    await expect(dialog(page).getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  })
}

unseeded('keeps Signals controls and results reachable across the layout breakpoints', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/commnet')
  const planner = dialog(page)
  await planner.getByRole('tab', { name: 'Signals', exact: true }).click()
  const setup = planner.getByRole('heading', { name: 'Link setup', exact: true })
  const results = planner.getByRole('region', { name: 'Signal results' })
  const shortcut = planner.getByRole('button', { name: 'View results', exact: true })
  const antenna = planner.getByRole('combobox', { name: 'Duna antenna', exact: true })
  await expect(antenna).toHaveText('RA-100')
  expect((await antenna.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await antenna.press('Enter')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(antenna).toBeFocused()
  await shortcut.press('Enter')
  await expect(results).toBeFocused()
  await expect(results.getByRole('heading', { name: 'Signal strength', exact: true })).toBeInViewport()

  for (const [width, height] of [[599, 812], [600, 812], [667, 375], [849, 768], [850, 768]]) {
    await page.setViewportSize({ width, height })
    await expect(setup).toBeVisible()
    await expect(results.getByRole('heading', { name: 'Signal strength', exact: true })).toBeVisible()
    const content = planner.locator('.MuiDialogContent-root')
    expect(await content.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    if (width === 599 || height === 375) {
      for (const name of ['Radio setup', 'Transmitter body', 'Receiver body', 'Kerbin antenna', 'Duna antenna']) {
        expect((await planner.getByRole('combobox', { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
    }
    if (width < 850) await expect(shortcut).toBeVisible()
    else await expect(shortcut).toBeHidden()
  }
})

test('centers Signals on desktop for sampled links, relay routes, and conservative bounds', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openSignals(page)
  const planner = dialog(page)
  const expectCentered = async () => {
    await expect.poll(async () => planner.evaluate(paper => {
      const { top, bottom } = paper.getBoundingClientRect()
      return Math.abs(top - (window.innerHeight - bottom))
    })).toBeLessThan(2)
  }
  await expect(chart(page)).toBeVisible()
  await expectCentered()
  await page.setViewportSize({ width: 1440, height: 1000 })
  await planner.getByRole('combobox', { name: 'Receiver body' }).click()
  await option(page, 'Jool')
  await planner.getByRole('button', { name: 'Add relay', exact: true }).click()
  await expect(planner.getByTestId('signal-path-envelope-chart')).toBeVisible()
  await expectCentered()
  await page.setViewportSize({ width: 1920, height: 1080 })
  await planner.getByRole('combobox', { name: 'Receiver body' }).click()
  await option(page, 'Ike')
  await expect(planner.getByTestId('signal-hierarchical-bounds')).toBeVisible()
  await expectCentered()
})
