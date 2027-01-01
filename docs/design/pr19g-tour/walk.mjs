import { test, expect } from '@playwright/test'
import { openAbout, aboutEntry, legacyCommnetLink } from '../../../e2e/helpers/about.ts'
import { markerKey } from './eligibility.mjs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const modal = page => page.locator('dialog.tour')
const button = (page, name) => modal(page).getByRole('button', { name, exact:true })
const press = (page, name) => button(page, name)[mobile() ? 'tap' : 'click']()
const mobile = () => test.info().project.name === 'mobile'
const first = 'Welcome to KSP Mission Planner'
const current = page => page.locator('nav [aria-current=page]')
const outcome = (page, name) => expect(page.locator('html')).toHaveAttribute('data-study', name)
const width = () => mobile() ? { width:390, height:844 } : { width:1440, height:900 }
async function image(page) {
  // Resize can detach the old element while it decodes. Require the new
  // composition before measuring that image and any parent animation.
  const layout = page.viewportSize().width < 600 ? 'phone' : 'desktop'
  const img = modal(page).locator('img')
  await expect(img).toHaveAttribute('src', new RegExp('^/art/' + layout + '-'))
  await img.evaluate(async img => {
    await document.fonts.ready
    await img.decode()
    await Promise.all(img.parentElement.getAnimations().map(anim => anim.finished))
  })
}
async function capture(page, name) {
  if (!process.env.GALLERY) return
  const path = join(process.env.GALLERY, (mobile() ? 'phone' : 'desktop') + '-' + name + '.webp')
  const png = await page.screenshot({ scale:'css', animations:'disabled' })
  execFileSync('magick', ['png:-','-quality','88',path], { input:png })
}
async function start(page, option = 'c', visit = 'new') {
  await page.goto('/study')
  await page.locator('[name=option]').selectOption(option)
  await page.locator('[name=visit]').selectOption(visit)
  await page.locator('[type=submit]').click()
  await page.waitForURL('/')
}

async function usable(page) {
  const box = modal(page)
  for (const selector of ['.primary','.close']) await expect(box.locator(selector)).toBeInViewport({ ratio:1 })
  const stats = await box.evaluate(el => [el, ...el.querySelectorAll('.reading,.tour-bottom,.tour-top,button:not([hidden])')]
    .filter(x => x.scrollWidth > x.clientWidth+1 || x.matches('button') && (x.offsetWidth < 44 || x.offsetHeight < 44))
    .map(x => x.className))
  expect(stats).toEqual([])
}
test.beforeEach(async ({ page }) => {
  await page.setViewportSize(width())
  await page.addInitScript(key => {
    const set = Storage.prototype.setItem
    window.counts = { marker:0, db:0 }
    Storage.prototype.setItem = function(k,v) {
      if (k === key) window.counts.marker++
      return set.call(this,k,v)
    }
    for (const op of ['add','put','delete','clear']) {
      const original = IDBObjectStore.prototype[op]
      IDBObjectStore.prototype[op] = function(...args) {
        window.counts.db++
        return original.apply(this,args)
      }
    }
  }, markerKey())
})

for (const option of ['a','b','c','h']) test(option + ' · five slides, detour and finish', async ({page}) => {
  await start(page, option, option === 'b' ? 'upgrade' : 'new')
  await outcome(page, 'shown')
  await expect(modal(page)).toHaveAccessibleName(first)
  await expect(button(page,'Show me around')).toBeFocused()
  const original = await page.evaluate(() => [location.href, navigation.currentEntry.index, window.counts.db])
  for (let n=1; n<=5; n++) {
    await image(page)
    await usable(page)
    await expect(modal(page).getByRole('img',{ name:'Step '+n+' of 5' })).toBeVisible()
    await expect(modal(page).locator('img')).toHaveAttribute('src', new RegExp('-'+n+'\\.webp$'))
    if (option !== 'h' || [3,4].includes(n)) await capture(page,option+'-'+n)
    if (n === 1 || n === 5) {
      await press(page,'What’s new')
      await image(page)
      await expect(modal(page)).toHaveAccessibleName('What’s new in v2.0.0')
      await expect(modal(page).locator('.steps')).toBeHidden()
      if (n === 1 && option === 'c') await capture(page,'news')
      if (n === 1) await page.goBack()
      else await press(page,'Back to tour')
      await expect(button(page,'What’s new')).toBeFocused()
      await expect(modal(page).locator('.steps')).toHaveAccessibleName('Step '+n+' of 5')
    }
    await press(page,n === 1 ? 'Show me around' : n === 5 ? 'Start planning' : 'Next')
  }
  await expect(modal(page)).toHaveCount(0)
  await expect(current(page)).toBeFocused()
  expect(await page.evaluate(() => [location.href,navigation.currentEntry.index+1,window.counts.db])).toEqual(original)
  expect(await page.evaluate(() => window.counts.marker)).toBe(1)
  await page.goBack()
  await expect(page).toHaveURL(/\/study$/)
})

test('keyboard, no click-through, Back, Forward and replay at the breakpoint', async ({ page }) => {
  await start(page,'b')
  await outcome(page,'shown')
  await page.keyboard.press('Tab')
  await expect(button(page,'Skip tour')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(modal(page)).toHaveAccessibleName('Plan your route')
  for (const key of ['ArrowRight','ArrowRight','ArrowLeft','ArrowLeft']) await page.keyboard.press(key)
  await expect(modal(page)).toHaveAccessibleName('Plan your route')
  await press(page,'Back')
  await expect(modal(page)).toHaveAccessibleName(first)
  await page.mouse.click(1,1)
  await expect(modal(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(current(page)).toBeFocused()
  const index = await page.evaluate(() => navigation.currentEntry.index)
  await page.goForward()
  await expect.poll(() => page.evaluate(() => navigation.currentEntry.index)).toBe(index)
  await expect(modal(page)).toHaveCount(0)
  await expect(page).toHaveURL('/')
  await page.reload()
  await outcome(page,'suppressed')
  expect(await page.evaluate(() => performance.getEntriesByType('resource').filter(r=>/\/art\/|\/dialog-/.test(r.name)))).toEqual([])
  if (!mobile()) {
    await page.setViewportSize({width:1920,height:1080})
    await expect(aboutEntry(page)).toHaveAccessibleName('About')
  }
  if (mobile()) {
    await aboutEntry(page).tap()
    await expect(page.getByRole('menuitem',{name:'About'})).toBeVisible()
    await capture(page,'more')
    await page.keyboard.press('Escape')
  }
  await openAbout(page, mobile() ? 'tap' : 'keyboard')
  await expect(legacyCommnetLink(page)).toBeVisible()
  await expect(page.getByText('Sources & assumptions',{exact:true}).first()).toBeVisible()
  await capture(page,'about')
  await page.getByRole('button',{name:'Welcome tour'}).click()
  await expect(modal(page)).toBeVisible()
  await page.setViewportSize(mobile() ? {width:844,height:390} : {width:1280,height:720})
  await image(page)
  await usable(page)
  await page.goBack()
  await expect(aboutEntry(page)).toBeFocused()
  expect(await page.evaluate(()=>window.counts.marker)).toBe(0)
})

test('pending art, broken art, dismissals and refresh', async ({ page }) => {
  let resume
  const gate = new Promise(resolve => { resume = resolve })
  await page.route('**/art/*-c-1.webp', async route => { await gate; await route.abort() })
  await start(page)
  await outcome(page,'shown')
  const before = await button(page,'Skip tour').boundingBox()
  await press(page,'Show me around')
  await image(page)
  await press(page,'Back')
  resume()
  await expect(modal(page).locator('figure')).toContainText('highlighted Mission')
  expect(await button(page,'Skip tour').boundingBox()).toEqual(before)
  await press(page,'Skip tour')
  await expect(current(page)).toBeFocused()
  await page.unrouteAll({behavior:'wait'})
  await start(page,'a')
  await outcome(page,'shown')
  await press(page,'What’s new')
  await press(page,'Close')
  await expect(current(page)).toBeFocused()
  await page.goBack()
  await expect(page).toHaveURL(/\/study$/)
  await start(page)
  await outcome(page,'shown')
  await page.reload()
  await outcome(page,'suppressed')
  await expect(modal(page)).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/study$/)
})

test('suppressed, deferred and session-only launches', async ({ page }) => {
  for (const [visit,result] of [['suppressed','suppressed'],['deferred','deferred'],['denied','shown']]) {
    await start(page,'a',visit)
    await outcome(page,result)
    if (visit !== 'denied') await expect(modal(page)).toHaveCount(0)
    if (visit === 'denied') {
      expect(await page.evaluate(key=>[localStorage.getItem(key),sessionStorage.getItem(key)],markerKey())).toEqual([null,'1'])
      await page.reload()
      await outcome(page,'suppressed')
    }
  }
  await page.goto('/study') // exercise a launch, not a hashchange in the suppressed document
  await page.goto('/#plan=invalid')
  await expect(page.getByRole('dialog',{ name:'Shared plan' })).toBeVisible()
  await outcome(page,'deferred')
  await expect(modal(page)).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe('#plan=invalid')
})

test('short screens, zoom, focus and reduced motion', async ({page}) => {
  await page.emulateMedia({ reducedMotion:'reduce' })
  await start(page,'b')
  await outcome(page,'shown')
  for (const [w,h,scale] of [[320,568,1],[412,839,1],[667,375,1],[1280,720,1],[1920,1080,1],[390,590,2],[320,568,2],[844,390,2]]) {
    await page.setViewportSize({width:w,height:h})
    await page.evaluate(scale => { document.documentElement.style.fontSize=16*scale+'px' },scale)
    await image(page)
    await page.keyboard.press('ArrowRight')
    await image(page)
    expect(await modal(page).locator('figure').evaluate(el=>el.getAnimations().length)).toBe(0)
    await usable(page)
    await page.keyboard.press('ArrowLeft')
    await image(page)
    await usable(page)
    if (scale === 1) await expect(modal(page).locator('p')).toBeInViewport({ratio:1})
    if (mobile() && w === 320 && scale === 1) await capture(page,'short')
    if (mobile() && w === 667) await capture(page,'landscape')
  }
})

test('rapid dismissal still records presentation and no hidden words in recognition mode', async ({page}) => {
  await page.goto('/study')
  await page.locator('[name=blind]').check()
  await page.locator('[type=submit]').click()
  await expect(modal(page).locator('.caption')).toBeHidden()
  await press(page,'Skip tour')
  await outcome(page,'shown')
  await expect(current(page)).toBeFocused()
  expect(await page.evaluate(()=>window.counts.marker)).toBe(1)
})

test('touch swipe, edge, vertical, pinch and cancellation', async ({page}) => {
  test.skip(!mobile(),'Touch project')
  await start(page)
  await outcome(page,'shown')
  await press(page,'Show me around')
  await image(page)
  const dev = await page.context().newCDPSession(page)
  const touch = (type, ...points) => dev.send('Input.dispatchTouchEvent',{ type:'touch'+type,touchPoints:points.map(([x,y])=>({x,y})) })
  for (const [x,y,kind] of [[21,204,'edge'],[155,237,'scroll'],[220,230,'pinch'],[165,191,'cancel']]) {
    await touch('Start',[x,y])
    if (kind === 'pinch') await touch('Start',[x,y],[300,y])
    await touch('Move',[x+107,kind === 'scroll'? y+94 : y])
    await touch(kind === 'cancel' ? 'Cancel':'End')
    await expect(modal(page)).toHaveAccessibleName('Plan your route')
  }
  await touch('Start',[293,212])
  await touch('Move',[130,214])
  await touch('End')
  await expect(modal(page)).toHaveAccessibleName('Stay connected')
  await touch('Start',[95,222])
  await touch('Move',[279,220])
  await touch('End')
  await expect(modal(page)).toHaveAccessibleName('Plan your route')
})

test('long changes, delayed module and early interaction', async ({page}) => {
  await page.goto('/study')
  await page.locator('[name=long]').check()
  await page.locator('[type=submit]').click()
  await outcome(page,'shown')
  await press(page,'What’s new')
  await expect(modal(page).locator('dt')).toHaveCount(5)
  await modal(page).locator('dd').last().scrollIntoViewIfNeeded()
  await usable(page)
  await press(page,'Back to tour')
  await press(page,'Close')
  await expect(current(page)).toBeFocused()
  let resume
  const gate = new Promise(resolve => { resume = resolve })
  const pending = page.waitForRequest('**/lab/assets/dialog-*.js')
  await page.route('**/lab/assets/dialog-*.js', async route => { await gate; await route.continue() })
  await start(page)
  await pending
  await page.keyboard.press('Tab')
  const target = await page.evaluateHandle(()=>document.activeElement)
  resume()
  await outcome(page,'failed')
  expect(await page.evaluate(el=>document.activeElement === el,target)).toBe(true)
  expect(await page.evaluate(()=>window.counts.marker)).toBe(0)
  await expect(modal(page)).toHaveCount(0)
})
