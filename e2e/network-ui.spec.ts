import { fillCustomPowerMetres, fillCustomRateBytes } from './helpers/customPower'
import { expect, test, type Page } from '@playwright/test'
import { exactPower } from './helpers/antennaArray'
import { customNetworkField, openCustomNetworkAntenna, saveCustomNetworkAntenna } from './helpers/networkAntenna'

async function openNetwork(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  return page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
}

const choose = async (page: Page, field: string, option: string) => {
  await page.getByRole('combobox', { name: field, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

test('edits both antenna loadouts in Basic and distinguishes equatorial coverage from neighbor connectivity', async ({ page }) => {
  const planner = await openNetwork(page)
  const basic = planner.getByRole('button', { name: 'Basic', exact: true })
  await expect(basic).toHaveAttribute('aria-pressed', 'true')
  for (const role of ['Relay', 'Surface'] as const) {
    await planner.getByRole('combobox', { name: `${role} antenna` }).click()
    const options = page.getByRole('option')
    await expect(options.nth(await options.count() - 2)).toHaveText('Antenna array…')
    await expect(options.last()).toHaveText('Custom antenna…')
    await page.getByRole('option', { name: 'Antenna array…' }).click()
    const editor = page.getByRole('dialog', { name: `${role} antenna array`, exact: true })
    await editor.getByRole('spinbutton', { name: 'Antenna count 1' }).fill('2')
    expect(await exactPower(editor)).toBe(role === 'Relay' ? 8408964.153 : 1000000)
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(basic).toHaveAttribute('aria-pressed', 'true')
    await expect(planner.getByRole('combobox', { name: `${role} antenna` })).toHaveText('Array (2)')
  }
  const relay = await openCustomNetworkAntenna(page, 'Relay')
  const relayPower = customNetworkField(relay, 'Relay power')
  await relayPower.fill('0')
  await expect(relay.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled()
  await relay.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(planner.getByRole('combobox', { name: 'Relay antenna' })).toHaveText('Array (2)')
  for (const [role, power] of [['Relay', '1000000'], ['Surface', '100000000']] as const) {
    const editor = await openCustomNetworkAntenna(page, role)
    await fillCustomPowerMetres(editor, `${role} power`, power)
    await saveCustomNetworkAntenna(editor)
  }
  await expect(planner.getByTestId('relay-coverage')).toHaveText('100%')
  await expect(planner.getByTestId('relay-coverage-status')).toHaveText('Full equatorial coverage')
  await expect(planner.getByTestId('relay-ring-status')).toHaveText('Out of range')
  await expect(planner.getByTestId('relay-neighbor-signal')).toHaveText('0%')
  await expect(planner.getByTestId('relay-rotation-status')).toHaveText('Available')
  await expect(planner.getByTestId('relay-neighbor-rate')).toHaveCount(0)
  await expect(planner.getByTestId('relay-station-transmission-efficiency')).toHaveCount(0)
})

test('updates rotational extrema with inputs and keeps an outage distinct from an unknown science rate', async ({ page }) => {
  const planner = await openNetwork(page)
  const metric = (name: string) => planner.getByTestId(`relay-surface-${name}`)
  await expect(metric('worst-signal')).toHaveText('13.5%')
  await expect(metric('best-signal')).toHaveText('49.11%')
  await expect(metric('worst-efficiency')).toHaveCount(0)
  await expect(metric('worst-rate')).toHaveCount(0)
  await choose(page, 'Radio setup', 'Kerbalism + CommNet')
  await expect(metric('worst-rate')).toHaveText('0.125 B/s')
  await expect(metric('best-rate')).toHaveText('45.968 B/s')
  const custom = await openCustomNetworkAntenna(page, 'Surface')
  await fillCustomPowerMetres(custom, 'Surface power', '350000')
  await saveCustomNetworkAntenna(custom)
  await expect(planner.getByTestId('relay-coverage')).toHaveText('100%')
  await expect(metric('warning')).toHaveText('Weak worst-case surface signal.')
  await expect(metric('worst-rate')).toHaveText('Unavailable')
  await expect(metric('rate-unavailable')).toBeVisible()
  await choose(page, 'Relay count', '2 relays')
  await expect(metric('worst-signal')).toHaveText('0%')
  await expect(metric('worst-efficiency')).toHaveText('0%')
  await expect(metric('worst-rate')).toHaveText('0 B/s')
  await expect(metric('best-rate')).toHaveText('Unavailable')
  await expect(metric('warning')).toContainText('may be interrupted')
  await planner.getByRole('textbox', { name: 'Orbit altitude' }).fill('1500')
  await expect(metric('best-signal')).toHaveText('0%')
  await expect(metric('best-rate')).toHaveText('0 B/s')
  await expect(metric('warning')).toHaveText('No usable surface link at any rotation.')
  await expect(metric('rate-unavailable')).toHaveCount(0)
  await choose(page, 'Relay body', 'Jool')
  await expect(metric('worst-signal')).toHaveCount(0)
  await expect(metric('best-signal')).toHaveCount(0)
  await expect(metric('extrema')).toContainText('This body has no modeled surface link.')
})

for (const [width, height] of [[2560, 1440], [1920, 980], [1366, 768], [768, 1024], [375, 812], [320, 568], [667, 375]]) {
  test(`keeps Network configuration and rotating links usable at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const planner = await openNetwork(page)
    const diagram = planner.getByRole('img', { name: 'Kerbin equatorial relay diagram' })
    const rotate = planner.getByRole('button', { name: 'Rotate relays' })
    await expect(planner.getByRole('heading', { name: 'Constellation setup' })).toBeVisible()
    await expect(planner.getByRole('heading', { name: 'Link performance' })).toBeVisible()
    await expect(planner.getByRole('heading', { name: 'Relay geometry' })).toBeVisible()
    await expect(diagram.locator('title')).toHaveCount(0)
    const primarySize = width < 600 ? '24px' : '28px'
    await expect(planner.getByTestId('relay-neighbor-signal')).toHaveCSS('font-size', primarySize)
    await expect(planner.getByTestId('relay-surface-worst-signal')).toHaveCSS('font-size', primarySize)
    const content = planner.locator('.MuiDialogContent-root')
    if (width >= 1920) {
      await expect(rotate).toBeInViewport({ ratio: 1 })
      await expect(diagram).toBeInViewport({ ratio: 1 })
      expect(await content.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
    }
    await choose(page, 'Radio setup', 'Kerbalism + CommNet')
    const relayEditor = await openCustomNetworkAntenna(page, 'Relay')
    await fillCustomPowerMetres(relayEditor, 'Relay power', '5000000')
    await fillCustomRateBytes(relayEditor, 'Relay full-strength rate', '100000000000000000')
    await saveCustomNetworkAntenna(relayEditor)
    const neighborRate = planner.getByTestId('relay-neighbor-rate')
    await expect(neighborRate).toHaveText(/GB\/s$/)
    expect(await neighborRate.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    expect(await neighborRate.getByText('GB/s', { exact: true }).evaluate(element => element.getClientRects().length)).toBe(1)
    const editor = await openCustomNetworkAntenna(page, 'Surface')
    await fillCustomPowerMetres(editor, 'Surface power', '500000')
    await fillCustomRateBytes(editor, 'Surface full-strength rate', '100000000000000000')
    await saveCustomNetworkAntenna(editor)
    const performance = planner.getByTestId('network-link-performance')
    const initial = await performance.boundingBox()
    const currentSurface = planner.getByTestId('relay-current-surface')
    const currentHeight = (await currentSurface.boundingBox())!.height
    const extrema = planner.getByTestId('relay-surface-extrema')
    const fixedMetrics = await extrema.innerText()
    const signal = planner.getByTestId('relay-station-signal')
    const stationRate = planner.getByTestId('relay-station-rate')
    await expect(signal).toHaveText('49.11%')
    await expect(stationRate).toHaveText(/GB\/s$/)
    await rotate.press('Enter')
    await expect(signal).not.toHaveText('49.11%')
    for (let step = 1; step <= 24; step++) {
      if (step > 1) await rotate.evaluate((button: HTMLElement) => button.click())
      const dimensions = (await performance.boundingBox())!
      expect(dimensions.height).toBe(initial!.height)
      expect(dimensions.width).toBe(initial!.width)
      expect((await currentSurface.boundingBox())!.height).toBe(currentHeight)
      expect(await extrema.innerText()).toBe(fixedMetrics)
      const valueFits = await stationRate.evaluate(element => element.scrollWidth <= element.clientWidth + 1)
      expect(valueFits).toBe(true)
    }
    for (const side of ['worst', 'best']) {
      const rate = planner.getByTestId(`relay-surface-${side}-rate`)
      await expect(rate).toHaveText(/GB\/s$/)
      const unit = rate.getByText('GB/s', { exact: true })
      expect(await unit.evaluate(element => element.getClientRects().length)).toBe(1)
      expect(await rate.evaluate(element => element.closest('td')!.scrollWidth <= element.closest('td')!.clientWidth + 1)).toBe(true)
    }
    await expect(signal).toHaveText('49.11%')
    expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expect(planner.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  })
}
