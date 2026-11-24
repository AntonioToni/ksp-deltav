import { expect, type Locator, type Page } from '@playwright/test'

export async function openCustomNetworkAntenna(page: Page, role: 'Relay' | 'Surface') {
  await page.getByRole('combobox', { name: `${role} antenna`, exact: true }).click()
  await page.getByRole('option', { name: 'Custom antenna…', exact: true }).click()
  const editor = page.getByRole('dialog', { name: `Custom antenna · ${role}`, exact: true })
  await expect(editor).toBeVisible()
  return editor
}

export const customNetworkField = (editor: Locator, name: string) => editor.getByRole('spinbutton', { name, exact: true })

export async function saveCustomNetworkAntenna(editor: Locator) {
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(editor).toBeHidden()
}
