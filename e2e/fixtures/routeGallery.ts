import { join } from 'node:path'
import { type Page } from '@playwright/test'

// Optional capture from the same real journeys. Normal acceptance uses the
// unmodified project viewport. No scenario or assertion is skipped for photos.
export async function gallery(page: Page, mobile: boolean) {
  const directory = process.env.ROUTE_GALLERY
  if (directory) await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 })
  return async (name: string, anchor?: string) => {
    if (!directory) return
    if (anchor) await page.locator(anchor).first().evaluate(node => node.scrollIntoView({ block: 'center' }))
    await page.evaluate(() => document.fonts.ready)
    const file = (mobile ? 'phone-' : 'desktop-') + name + '.png'
    await page.screenshot({ scale: 'css', path: join(directory, file) })
  }
}
