import { expect, type Page } from '@playwright/test'

export async function showNetworkView(page: Page, view: 'Network' | 'Setup' | 'Results' | 'Deployment') {
  await expect(page.locator('[data-network-workspace]')).toBeVisible()
  const views = page.getByRole('group', { name: 'Network views' })
  if (await views.isVisible()) {
    const button = views.getByRole('button', { name: view, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
}
