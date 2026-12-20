import { expect, type Page } from '@playwright/test'

export const aboutEntry = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^(About|More options)$/ })

export async function openAbout(page: Page, method: 'click' | 'tap' | 'keyboard' = 'click') {
  const launcher = aboutEntry(page)
  if (method === 'keyboard') await launcher.press('Enter')
  else await launcher[method]()

  // A resize can swap the launcher before activation. Follow the surface it opened.
  const dialog = page.getByRole('dialog', { name: 'About these estimates', exact: true })
  const item = page.getByRole('menu', { name: 'More options', exact: true })
    .getByRole('menuitem', { name: 'About', exact: true })
  await expect(dialog.or(item).first()).toBeVisible()
  if (await item.isVisible()) {
    if (method === 'keyboard') await item.press('Enter')
    else await item[method]()
  }
  await expect(dialog).toBeVisible()
  return launcher
}

export const legacyCommnetLink = (page: Page) => page.getByRole('link', { name: 'Legacy CommNet planner', exact: true })

export async function openLegacyCommnet(page: Page, method: 'click' | 'tap' | 'keyboard' = 'click') {
  await openAbout(page, method)
  const link = legacyCommnetLink(page)
  if (method === 'keyboard') await link.press('Enter')
  else await link[method]()
}
