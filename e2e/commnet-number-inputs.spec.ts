import { openLegacyCommnet } from './helpers/about'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { test as returningPlayer } from './fixtures/returningPlayer'
import { equivalentMetres } from './helpers/customPower'
import { openSignalSimulation } from './helpers/signalGeometry'

const planner = (page: Page) => page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
const input = (scope: Locator, name: string) => scope.getByRole('textbox', { name, exact: true })
const tab = (page: Page, name: string) => planner(page).getByRole('tab', { name, exact: true })

async function select(scope: Locator, label: string, name: string) {
  await scope.getByRole('combobox', { name: label, exact: true }).click()
  await scope.page().getByRole('option', { name, exact: true }).click()
}

async function openCustom(scope: Locator, antenna: string) {
  await select(scope, antenna, 'Custom antenna…')
  return scope.page().getByRole('dialog', { name: /^Custom antenna ·/ })
}

test('pastes grouped body values, edits every digit, and retains exact calculation inputs across tabs', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/commnet')
  await planner(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await tab(page, 'Body data').click()
  const gm = input(planner(page), 'Gravitational parameter')
  const soi = input(planner(page), 'Sphere of influence')
  await expect(gm).toHaveValue('3,531,600,000,000')
  await expect(soi).toHaveValue('84,159.2864796305')
  await gm.focus()
  await expect(gm).toHaveValue('3531600000000')
  await expect(gm).toHaveAttribute('inputmode', 'decimal')
  await gm.press('ControlOrMeta+A')
  await page.evaluate(() => navigator.clipboard.writeText('3,531,600,000,000.125'))
  await gm.press('ControlOrMeta+V')
  await expect(gm).toHaveValue('3531600000000.125')
  await expect.poll(() => gm.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(17)
  await gm.evaluate((el: HTMLInputElement) => el.setSelectionRange(14, 17))
  await page.keyboard.insertText('625')
  await expect(gm).toHaveValue('3531600000000.625')
  await gm.press('Tab')
  await expect(gm).toHaveValue('3,531,600,000,000.625')
  await expect(soi).toBeFocused()
  await expect(soi).toHaveValue('84159.2864796305')
  await soi.fill('')
  await expect(planner(page).getByText('Sphere of influence unknown. Outer orbit limit unchecked.')).toBeVisible()
  await soi.fill('9,203,544.617501413')
  await tab(page, 'Network').click()
  const altitude = input(planner(page), 'Orbit altitude')
  await altitude.fill('1,500.125')
  const readout = planner(page).getByTestId('relay-neighbor-distance')
  await expect(readout).toHaveText('3,637.5 km')
  await tab(page, 'Deployment').click()
  await expect(input(planner(page), 'Target orbit altitude')).toHaveValue('1,500.125')
  await tab(page, 'Body data').click()
  await expect(gm).toHaveValue('3,531,600,000,000.625')
  await expect(soi).toHaveValue('9,203,544.617501413')
  await soi.fill('8,203,544.617501413')
  await expect(soi).toHaveValue('8203544.617501413')
  await soi.press('Tab')
  await expect(soi).toHaveValue('8,203,544.617501413')
})

test('supports partial signed and scientific drafts in Signals and uses the exact UT', async ({ page }) => {
  await page.goto('/commnet')
  await tab(page, 'Signals').click()
  await planner(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  await openSignalSimulation(page)
  await planner(page).getByRole('button', { name: 'In-game date', exact: true }).click()
  const time = input(planner(page), 'Universal time')
  await time.fill('-')
  await expect(time).toHaveValue('-')
  await expect(time).toHaveAttribute('aria-invalid', 'true')
  await time.fill('1.23456789e')
  await expect(time).toHaveValue('1.23456789e')
  await time.press('End')
  await page.keyboard.insertText('6')
  await expect(time).toHaveAttribute('aria-invalid', 'false')
  await expect(planner(page).getByTestId('signals-orbit-diagram')).toHaveAttribute('data-signal-ut', '1234567.89')
  await time.fill('1,234,567.89125')
  await time.press('Tab')
  await expect(time).toHaveValue('1,234,567.89125')
  await expect(planner(page).getByTestId('signals-orbit-diagram')).toHaveAttribute('data-signal-ut', '1234567.89125')
})

test('keeps exact metre ratings through prefix changes, cancellation, application, and reopening', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/commnet')
  await tab(page, 'Signals').click()
  const antenna = planner(page).getByRole('combobox', { name: 'Kerbin antenna', exact: true })
  const editor = await openCustom(planner(page), 'Kerbin antenna')
  await expect(editor.getByRole('heading', { name: 'Custom antenna - Kerbin', exact: true })).toBeVisible()
  const power = input(editor, 'Effective antenna power')
  const unit = editor.getByRole('combobox', { name: 'Power unit', exact: true })
  await expect(unit).toHaveText('Gm')
  await expect(power).toHaveValue('100')
  await expect(equivalentMetres(editor)).toHaveText('100,000,000,000 m')
  const apply = editor.getByRole('button', { name: 'Apply', exact: true })
  await power.fill('1000000000')
  await expect(apply).toBeEnabled()
  await power.fill('1000000001')
  await expect(apply).toBeDisabled()
  await expect(power).toHaveAccessibleDescription(/up to 10¹⁸ m/)
  await power.fill('100.000000000123456789')
  for (const [prefix, shown] of [
    ['m', '100,000,000,000.123456789'], ['km', '100,000,000.000123456789'],
    ['Mm', '100,000.000000123456789'], ['Tm', '0.100000000000123456789'], ['Gm', '100.000000000123456789'],
  ]) {
    await select(editor, 'Power unit', prefix)
    await expect(power).toHaveValue(shown)
    await expect(equivalentMetres(editor)).toHaveText('100,000,000,000.123456789 m')
  }
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(antenna).toHaveText('RA-100')
  await openCustom(planner(page), 'Kerbin antenna')
  await expect(power).toHaveValue('100')
  await power.fill('125.000000000123456789')
  await apply.click()
  await expect(antenna).toHaveText('Custom antenna')
  await expect(planner(page).getByTestId('signal-power-a')).toHaveText('Effective power 125 Gm')
  await openCustom(planner(page), 'Kerbin antenna')
  await expect(unit).toHaveText('Gm')
  await expect(equivalentMetres(editor)).toHaveText('125,000,000,000.123456789 m')
})

returningPlayer('preserves exact custom science rates across unit changes, cancellation, and reopening', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await openLegacyCommnet(page)
  await tab(page, 'Network').click()
  await select(planner(page), 'Radio setup', 'Kerbalism + CommNet')
  const editor = await openCustom(planner(page), 'Surface antenna')
  await expect(editor.getByRole('heading', { name: 'Custom antenna - Surface', exact: true })).toBeVisible()
  await input(editor, 'Surface power').fill('500000')
  const rate = input(editor, 'Science rate')
  const unit = editor.getByRole('combobox', { name: 'Rate unit', exact: true })
  const apply = editor.getByRole('button', { name: 'Apply', exact: true })
  await expect(rate).toHaveValue('')
  await expect(unit).toHaveText('B/s')
  await expect(rate).toHaveAccessibleDescription(/Optional.*before Antenna speed and damping/)
  for (const control of [rate, unit, apply]) expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await rate.fill('1,234,567,890.123456789')
  for (const [prefix, shown] of [
    ['kB/s', '1,234,567.890123456789'], ['MB/s', '1,234.567890123456789'],
    ['GB/s', '1.234567890123456789'], ['B/s', '1,234,567,890.123456789'],
  ]) {
    await select(editor, 'Rate unit', prefix)
    await expect(rate).toHaveValue(shown)
  }
  await apply.click()
  await openCustom(planner(page), 'Surface antenna')
  await expect(unit).toHaveText('GB/s')
  await expect(rate).toHaveValue('1.234567890123456789')
  for (const invalid of ['-1', '1e-', '125000001']) {
    await rate.fill(invalid)
    await expect(apply).toBeDisabled()
    await expect(rate).toHaveAccessibleDescription('Enter 0–1.25 × 10¹⁷ B/s.')
  }
  await rate.fill('125000000')
  await expect(apply).toBeEnabled()
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await openCustom(planner(page), 'Surface antenna')
  await expect(rate).toHaveValue('1.234567890123456789')
  await rate.fill('0')
  await apply.click()
  await openCustom(planner(page), 'Surface antenna')
  await expect(rate).toHaveValue('0')
  await expect(unit).toHaveText('B/s')
  await rate.fill('')
  await apply.click()
  await openCustom(planner(page), 'Surface antenna')
  await expect(rate).toHaveValue('')
  const menu = page.getByRole('listbox')
  await unit.press('Enter')
  await expect(menu.getByRole('option', { name: 'GB/s', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(unit).toBeFocused()
  await unit.press('Enter')
  await expect(menu).toBeVisible()
  await page.goBack()
  await expect(menu).toBeHidden()
  await expect(editor).toBeHidden()
  await page.goForward()
  await expect(tab(page, 'Network')).toHaveAttribute('aria-selected', 'true')
  await expect(editor).toBeHidden()
})

test('shows sending and receiving power for a mixed receiver array', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('/commnet')
  await tab(page, 'Signals').click()
  await select(planner(page), 'Duna antenna', 'Antenna array…')
  const editor = page.getByRole('dialog', { name: 'Endpoint B antenna array', exact: true })
  await select(editor, 'Antenna 1', 'Communotron HG-55')
  await expect(editor.getByText('Add a relay-capable antenna to receive this link.', { exact: true })).toBeVisible()
  await editor.getByRole('button', { name: 'Add antenna', exact: true }).click()
  await select(editor, 'Antenna 2', 'HG-5')
  await expect(editor.getByLabel('Receiving power', { exact: true })).toHaveText('5 Mm')
  await expect(editor.getByTestId('antenna-array-power')).toHaveText('15 Gm')
  await expect(editor.getByText('Power 15 Gm', { exact: true })).toBeVisible()
  for (const control of [
    editor.getByRole('combobox', { name: 'Antenna 2', exact: true }),
    editor.getByRole('spinbutton', { name: 'Antenna count 2', exact: true }),
    editor.getByRole('button', { name: 'Remove antenna 2', exact: true }),
  ]) expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(planner(page).getByTestId('signal-power-b')).toHaveText('Effective power 5 Mm')
  await expect(planner(page).getByText(/1 direct antenna retained for sending/)).toBeVisible()
})

test('keeps Network power, body and deployment controls at least 44 px on phones and short landscape', async ({ page }) => {
  await page.goto('/commnet')
  await planner(page).getByRole('button', { name: 'Advanced', exact: true }).click()
  for (const [width, height] of [[320, 568], [667, 375]]) {
    await page.setViewportSize({ width, height })
    await tab(page, 'Network').click()
    const controls = [input(planner(page), 'Orbit altitude'), planner(page).getByRole('combobox', { name: 'Relay antenna', exact: true })]
    for (const control of controls) expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    const editor = await openCustom(planner(page), 'Relay antenna')
    const power = input(editor, 'Relay power')
    await select(editor, 'Power unit', 'Mm')
    await power.fill('12.345678123456789')
    await expect(equivalentMetres(editor)).toHaveText('12,345,678.123456789 m')
    for (const control of [power, editor.getByRole('combobox', { name: 'Power unit' })]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
    await openCustom(planner(page), 'Relay antenna')
    await expect(power).toHaveValue('12.345678123456789')
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
    for (const [tabName, field] of [['Body data', 'Sphere of influence'], ['Deployment', 'Target orbit altitude']]) {
      await tab(page, tabName).click()
      expect((await input(planner(page), field).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      const content = planner(page).locator('.MuiDialogContent-root')
      expect(await content.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    }
  }
})
