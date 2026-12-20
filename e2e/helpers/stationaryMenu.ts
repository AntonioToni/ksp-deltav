import { expect, type Locator } from '@playwright/test'

export async function selectDuringMenuTransition(picker: Locator, option: Locator, input: 'mouse' | 'touch' = 'mouse', progress = .5) {
  const page = picker.page()
  const menu = page.locator('.MuiMenu-paper').filter({ has: option })
  // Hold the CSS transition so we can advance it between press and release.
  const style = await page.addStyleTag({ content: '.MuiMenu-paper { transition-duration: 60s !important }' })
  const touch = input === 'touch' ? await page.context().newCDPSession(page) : null
  try {
    if (touch) await picker.tap()
    else await picker.click()
    await expect.poll(() => menu.evaluate(paper => paper.getAnimations().length)).toBeGreaterThan(0)
    await menu.evaluate((paper, progress) => {
      for (const animation of paper.getAnimations()) {
        animation.pause()
        animation.currentTime = Number(animation.effect!.getComputedTiming().endTime) * progress
      }
    }, progress)
    const bounds = (await option.boundingBox())!
    const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    } else {
      await page.mouse.move(point.x, point.y)
      await page.mouse.down()
    }
    await menu.evaluate(async paper => {
      for (const animation of paper.getAnimations()) animation.finish()
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })
    if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.up()
  } finally {
    await touch?.detach()
    await style.evaluate(element => element.remove())
  }
}
