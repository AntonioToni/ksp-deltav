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
    await customNetworkField(editor, `${role} power`).fill(power)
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

for (const [width, height] of [[2560, 1440], [1920, 980], [1366, 768], [375, 812], [320, 568], [667, 375]]) {
  test(`keeps Network configuration and rotating links usable at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const planner = await openNetwork(page)
    const diagram = planner.getByRole('img', { name: 'Kerbin equatorial relay diagram' })
    const rotate = planner.getByRole('button', { name: 'Rotate relays' })
    await expect(planner.getByRole('heading', { name: 'Constellation setup' })).toBeVisible()
    await expect(planner.getByRole('heading', { name: 'Link performance' })).toBeVisible()
    await expect(planner.getByRole('heading', { name: 'Relay geometry' })).toBeVisible()
    await expect(diagram.locator('title')).toHaveCount(0)
    const content = planner.locator('.MuiDialogContent-root')
    if (width >= 1920) {
      await expect(rotate).toBeInViewport({ ratio: 1 })
      await expect(diagram).toBeInViewport({ ratio: 1 })
      expect(await content.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
    }
    await choose(page, 'Radio setup', 'Kerbalism + CommNet')
    const editor = await openCustomNetworkAntenna(page, 'Surface')
    await customNetworkField(editor, 'Surface power').fill('500000')
    await customNetworkField(editor, 'Surface full-strength rate').fill('100000000000000000')
    await saveCustomNetworkAntenna(editor)
    const performance = planner.getByTestId('network-link-performance')
    const initial = await performance.boundingBox()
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
      const valueFits = await stationRate.evaluate(element => element.scrollWidth <= element.clientWidth + 1)
      expect(valueFits).toBe(true)
    }
    await expect(signal).toHaveText('49.11%')
    expect(await content.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expect(planner.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  })
}
