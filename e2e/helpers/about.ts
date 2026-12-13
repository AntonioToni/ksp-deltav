import type { Page } from '@playwright/test'

export async function openAbout(page: Page) {
  const mobile = page.viewportSize()!.width < 600
  const launcher = page.getByRole('button', { name: mobile ? 'More options' : 'Model assumptions and data sources', exact: true })
  await launcher.click()
  if (mobile) await page.getByRole('menuitem', { name: 'About', exact: true }).click()
  return launcher
}
