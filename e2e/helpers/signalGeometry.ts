import type { Page } from '@playwright/test'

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
  await dialog.getByRole('combobox', { name: 'Signal geometry', exact: true }).click()
  const circular = page.getByRole('option', { name: 'Circular reference orbits', exact: true })
  if (await circular.isEnabled()) await circular.click()
  else await page.keyboard.press('Escape')
  if (wasBasic) await basic.click()
}

/** Specific-position fixtures now live in the expanded Advanced simulation. */
export async function openSignalSimulation(page: Page) {
  const summary = page.locator('#relay-signals-panel summary:visible').filter({ hasText: 'Simulate specific orbital positions' })
  if (await summary.count() && !await summary.evaluate(element => element.parentElement?.hasAttribute('open'))) await summary.click()
}

export async function chooseSignalAntennaOption(page: Page, option: string) {
  if (option === 'Custom power') {
    await page.getByRole('option', { name: 'Custom antenna…', exact: true }).click()
    const editor = page.getByRole('dialog', { name: /^Custom antenna ·/ })
    const power = editor.getByRole('spinbutton', { name: 'Effective antenna power' })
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
