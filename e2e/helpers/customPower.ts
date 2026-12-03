import type { Locator } from '@playwright/test'

async function fillInUnit(editor: Locator, unitLabel: string, unitName: string, label: string, value: string) {
  const unit = editor.getByRole('combobox', { name: unitLabel, exact: true })
  if (await unit.textContent() !== unitName) {
    await unit.click()
    await editor.page().getByRole('option', { name: unitName, exact: true }).click()
  }
  await editor.getByRole('textbox', { name: label, exact: true }).fill(value)
}

export const fillCustomPowerMetres = (editor: Locator, label: string, value: string) => fillInUnit(editor, 'Power unit', 'm', label, value)
export const fillCustomRateBytes = (editor: Locator, label: string, value: string) => fillInUnit(editor, 'Rate unit', 'B/s', label, value)

export const equivalentMetres = (editor: Locator) => editor.getByLabel('Equivalent antenna power in metres', { exact: true })
