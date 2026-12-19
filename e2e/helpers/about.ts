import type { Page } from '@playwright/test'

export const aboutEntry = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^(About|More options)$/ })

export async function openAbout(page: Page, method: 'click' | 'tap' | 'keyboard' = 'click') {
  const launcher = aboutEntry(page)
  const more = await launcher.getAttribute('aria-haspopup') === 'menu'
  if (method === 'keyboard') await launcher.press('Enter')
  else await launcher[method]()
  if (more) {
    const item = page.getByRole('menuitem', { name: 'About', exact: true })
    if (method === 'keyboard') await item.press('Enter')
    else await item[method]()
  }
  return launcher
}

export const legacyCommnetLink = (page: Page) => page.getByRole('link', { name: 'Legacy CommNet planner', exact: true })

export async function openLegacyCommnet(page: Page, method: 'click' | 'tap' | 'keyboard' = 'click') {
  await openAbout(page, method)
  const link = legacyCommnetLink(page)
  if (method === 'keyboard') await link.press('Enter')
  else await link[method]()
}
