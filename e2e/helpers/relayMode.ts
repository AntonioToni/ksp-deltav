import type { Locator, Page } from '@playwright/test'

/** Existing technical regressions exercise the complete planner surface. */
export async function preferAdvancedRelayMode(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('ksp-deltav:relay-planner-mode', 'advanced')
  })
}

export async function openRelayHelpTopic(planner: Locator, guide: string, topic: string) {
  for (const title of [guide, topic]) {
    const summary = planner.locator('summary').and(planner.getByText(title, { exact: true }))
    if (!await summary.evaluate(element => (element.parentElement as HTMLDetailsElement).open)) await summary.click()
  }
}
