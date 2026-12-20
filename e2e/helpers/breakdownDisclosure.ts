import { expect, type Page } from '@playwright/test'

export const breakdownDisclosure = (page: Page) =>
  page.getByRole('button', { name: /^(Show|Hide) breakdown$/ })

export async function setBreakdown(page: Page, open: boolean) {
  const disclosure = breakdownDisclosure(page)
  if (await disclosure.getAttribute('aria-expanded') !== String(open)) {
    await disclosure.click()
  }
  await expect(disclosure).toHaveAttribute('aria-expanded', String(open))
}

// Compact Mission temporarily gives the configuration space to results.
export async function restoreMissionControls(page: Page) {
  if (await page.locator('[data-configuration]').isHidden()) await setBreakdown(page, false)
}
