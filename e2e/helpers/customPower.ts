import type { Locator } from '@playwright/test'

export async function fillCustomPowerMetres(editor: Locator, label: string, value: string) {
  const unit = editor.getByRole('combobox', { name: 'Power unit', exact: true })
  if (await unit.textContent() !== 'm') {
    await unit.click()
    await editor.page().getByRole('option', { name: 'm', exact: true }).click()
  }
  await editor.getByRole('textbox', { name: label, exact: true }).fill(value)
}

export const equivalentMetres = (editor: Locator) => editor.getByLabel('Equivalent antenna power in metres', { exact: true })
