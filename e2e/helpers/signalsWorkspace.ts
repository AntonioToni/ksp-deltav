import { expect, type Page } from '@playwright/test'

export async function showSignalsView(page: Page, view: 'Setup' | 'Analysis' | 'Results') {
  await expect(page.locator('[data-signals-workspace]')).toBeVisible()
  const views = page.getByRole('group', { name: 'Signals views', exact: true })
  if (await views.isVisible()) {
    const button = views.getByRole('button', { name: view, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
}
