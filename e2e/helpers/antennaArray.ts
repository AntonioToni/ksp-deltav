import { expect, type Locator } from '@playwright/test'

export async function exactPower(dialog: Locator) {
  const output = dialog.getByTestId('antenna-array-power')
  const metres = await output.getAttribute('aria-description')
  expect(metres, 'The antenna array must expose its exact effective power in metres').toMatch(/^\d{1,3}(?:,\d{3})*(?:\.\d+)? m$/)
  return Number(metres!.slice(0, -2).replaceAll(',', ''))
}
