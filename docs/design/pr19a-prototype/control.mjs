// Production control only. Each size gets a fresh disposable browser profile.
import { chromium } from '@playwright/test'
import { career, restore, manual } from '../../../e2e/fixtures/timeline.ts'

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? '/usr/bin/chromium' })
try {
  for (const [width, height] of [[1440,900],[390,844],[1280,720]]) {
    const page = await browser.newPage({ viewport: {width,height}, hasTouch: width < 500 })
    page.setDefaultTimeout(7500)
    for (const route of ['','network-deployment','signals','timeline']) {
      await page.goto('http://127.0.0.1:4218/'+route)
      if (route === 'timeline') {
        await restore(page,career())
        await manual(page)
        await page.locator('.cue').waitFor()
      }
      await page.evaluate(()=>document.fonts.ready)
      await page.waitForTimeout(500)
      if (!route) console.log(width,await page.getByLabel('Interactive Delta-V map').boundingBox())
      if (route === 'timeline') console.log(width,await page.evaluate(()=>{
        const $ = s => document.querySelector(s), rect = e => e.getBoundingClientRect()
        const queue = $('.queue'), ruler = $('.ruler .track'), heading = $('.section-title')
        const top = Math.max(queue ? rect(queue).top : 0, heading ? rect(heading).bottom : 0)
        return {
          rows: queue && [...queue.querySelectorAll('.event')].filter(row =>
            rect(row).y>=top-.1 && rect(row).bottom<=Math.min(rect(queue).bottom,rect($('.body')).bottom)+.1).length,
          plot: ruler && [rect(ruler).width,rect($('.lane-scroll')).bottom-rect(ruler).bottom],
        }
      }))
      if (process.env.REVIEW_OUTPUT) await page.screenshot({path:process.env.REVIEW_OUTPUT+'/'+(route||'mission')+width+'.png'})
    }
    await page.close()
  }
} finally { await browser.close() }
