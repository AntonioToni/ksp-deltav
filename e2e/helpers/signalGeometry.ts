import { expect, type Page } from '@playwright/test'

/** Preserve the established circular numerical fixtures now that Actual is the
 * normal UI default. This is an explicit UI choice, not a hidden test override.
 * Manual configurations and an already-selected circular reference stay intact.
 */
export async function selectCircularSignalReference(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
  const signals = dialog.getByTestId('interplanetary-planner')
  if (await signals.getAttribute('data-signal-geometry') !== 'actual') return
  const modes = dialog.getByRole('group', { name: 'Relay planner mode', exact: true })
  const basic = modes.getByRole('button', { name: 'Basic', exact: true })
  const wasBasic = await basic.getAttribute('aria-pressed') === 'true'
  if (wasBasic) await modes.getByRole('button', { name: 'Advanced', exact: true }).click()
  // Results above the select can finish sampling during a pointer press in
  // a short scrolling dialog. Activate the focused select without coordinates.
  const geometry = dialog.getByRole('combobox', { name: 'Signal geometry', exact: true })
  await geometry.press('Enter')
  const menu = page.getByRole('listbox')
  await expect(menu).toBeVisible()
  const circular = menu.getByRole('option', { name: 'Circular reference orbits', exact: true })
  await expect(circular).toBeVisible()
  if (await circular.isEnabled()) {
    await circular.click()
    await expect(signals).toHaveAttribute('data-signal-geometry', 'reference')
  } else await page.keyboard.press('Escape')
  if (wasBasic) await basic.click()
}

/** Open the Advanced simulation. Generic tab helpers may be in Basic or on another tab. */
export async function openSignalSimulation(page: Page, { ifAvailable = false } = {}) {
  const dialog = page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
  const advanced = dialog.getByRole('group', { name: 'Relay planner mode', exact: true }).getByRole('button', { name: 'Advanced', exact: true })
  if (ifAvailable && (await advanced.getAttribute('aria-pressed') !== 'true'
    || !await dialog.getByRole('tab', { name: 'Signals', exact: true, selected: true }).isVisible())) return

  await expect(advanced).toHaveAttribute('aria-pressed', 'true')
  const signals = dialog.getByRole('tabpanel', { name: 'Signals', exact: true }).getByTestId('interplanetary-planner')
  if (await signals.getAttribute('data-signal-geometry') === 'manual-distance') return

  const simulation = signals.getByTestId('signal-simulation')
  const summary = simulation.locator(':scope > summary')
  await expect(summary).toBeVisible()
  // Orbital results can expand above the disclosure between pointer down and up.
  if (!await simulation.evaluate(element => (element as HTMLDetailsElement).open)) await summary.press('Enter')
  await expect(simulation).toHaveJSProperty('open', true)
}

export async function chooseSignalAntennaOption(page: Page, option: string) {
  if (option === 'Custom power') {
    await page.getByRole('option', { name: 'Custom antenna…', exact: true }).click()
    const editor = page.getByRole('dialog', { name: /^Custom antenna ·/ })
    const power = editor.getByRole('textbox', { name: 'Effective antenna power' })
    if (!await power.inputValue()) await power.fill('100000000000')
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  } else {
    await page.getByRole('option', { name: option, exact: true }).and(page.locator('[data-value]')).click()
  }
}

export async function exploreSignalAlignment(page: Page, angle: 0 | 90) {
  const slider = page.getByRole('slider', { name: 'Explore orbital alignment', exact: true })
  await slider.focus()
  await slider.press('Home')
  if (angle === 90) for (let step = 0; step < 9; step++) await slider.press('PageUp')
}
