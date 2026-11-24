import { expect, type Locator } from '@playwright/test'

export async function exactPower(dialog: Locator) {
  const output = dialog.getByTestId('antenna-array-power')
  // Signals exposes the exact value as a description. Network uses a title.
  const metres = await output.getAttribute('aria-description') ?? await output.getAttribute('title')
  expect(metres, 'The antenna array must expose its exact effective power in metres').toMatch(/^\d{1,3}(?:,\d{3})*(?:\.\d+)? m$/)
  return Number(metres!.slice(0, -2).replaceAll(',', ''))
}
