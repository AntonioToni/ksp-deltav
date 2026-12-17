import type { Page } from '@playwright/test'

export async function openAbout(page: Page) {
  const launcher = page.getByRole('button', { name: 'More options', exact: true })
  await launcher.click()
  await page.getByRole('menuitem', { name: 'About', exact: true }).click()
  return launcher
}
