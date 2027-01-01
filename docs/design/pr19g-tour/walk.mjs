import { test, expect } from '@playwright/test'
import { openAbout, aboutEntry, legacyCommnetLink } from '../../../e2e/helpers/about.ts'
import { markerKey } from './eligibility.mjs'
import { actionRow, calendarHints, calendarTopics, phoneTips, sequences, story } from './story.mjs'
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
async function start(page, option = 'c', visit = 'new', { blind, ...settings } = {}) {
  await page.goto('/study')
  await page.locator('[name=option]').selectOption(option)
  await page.locator('[name=visit]').selectOption(visit)
  if (blind) await page.locator('[name=blind]').check()
  for (const [name,value] of Object.entries(settings)) await page.locator('[name='+name+']').selectOption(value)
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
  await page.locator('[name=option]').selectOption('c')
  await page.locator('[name=blind]').check()
  await page.locator('[type=submit]').click()
  await expect(modal(page).locator('.caption')).toBeHidden()
  await press(page,'Skip tour')
  await outcome(page,'shown')
  await expect(current(page)).toBeFocused()
  expect(await page.evaluate(()=>window.counts.marker)).toBe(1)
})

for (const option of ['c','tb']) test((option === 'c' ? '' : 'tb · ')+'touch swipe, edge, vertical, pinch and cancellation', async ({page}) => {
  test.skip(!mobile(),'Touch project')
  await start(page,option)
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
  await expect(modal(page)).toHaveAccessibleName(option === 'c' ? 'Stay connected' : 'Plan a relay network')
  await touch('Start',[95,222])
  await touch('Move',[279,220])
  await touch('End')
  await expect(modal(page)).toHaveAccessibleName('Plan your route')
})

test('long changes, delayed module and early interaction', async ({page}) => {
  await page.goto('/study')
  await page.locator('[name=option]').selectOption('c')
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

const lengths = ['5','6','7']
const calendar = ['ta','tb','tc']
const passive = 'a,button,input,select,textarea,[role=button],[role=link],[tabindex]:not([tabindex="-1"])'
async function tip(page, mode, topic) {
  const hint = modal(page).locator('.tip')
  const agenda = page.viewportSize().width < 600 && calendarTopics.includes(topic)
  const expected = agenda ? phoneTips[mode] : calendarHints[mode][topic]
  if (!expected) return expect(hint).toBeHidden()
  await expect(hint).toBeVisible()
  await expect(hint).toContainText(expected)
  await expect(hint).not.toContainText(/long.press|place orbital relay/i)
  if (mode === 'touch') await expect(hint).not.toContainText(/right.click|shift/i)
  if (mode === 'keyboard') await expect(hint).not.toContainText(/right.click|tap/i)
  if (agenda) await expect(hint).toContainText('Timeline')
}
async function detour(page, option, n, scroll = false, mode) {
  const box = modal(page)
  const bounds = await box.boundingBox()
  const reading = box.locator('.reading')
  const invoker = await button(page,'What’s new').elementHandle()
  const top = await reading.evaluate((el, scroll) => {
    if (scroll) el.scrollTop = el.scrollHeight
    return el.scrollTop
  }, scroll)
  if (scroll) expect(top).toBeGreaterThan(0)
  await press(page,'What’s new')
  await expect(box).toHaveAccessibleName('What’s new in v2.0.0')
  await expect(box.locator('.steps')).toBeHidden()
  await expect(reading).toHaveJSProperty('scrollTop',0)
  if (option !== 'h') {
    const pictures = box.locator('dl img')
    await expect(pictures).toHaveCount(mode ? 4 : 3)
    await pictures.evaluateAll(images => Promise.all(images.map(img => img.decode())))
    await expect(reading.locator(passive)).toHaveCount(0)
    if (mode) {
      expect(await box.boundingBox()).toEqual(bounds)
      await expect(box.locator('dt').last()).toHaveText(actionRow[mode][0])
      await expect(box.locator('dd').last()).toHaveText(actionRow[mode][1])
      const variant = mode === 'touch' ? 'phone' : 'desktop'
      await expect(pictures.last()).toHaveAttribute('src','/art/'+variant+'-update-4.webp')
    }
  }
  await usable(page)
  if (n === 1) await page.goBack()
  else await press(page,'Back to tour')
  await expect(button(page,'What’s new')).toBeFocused()
  expect(await invoker.evaluate(el => document.activeElement === el)).toBe(true)
  await image(page)
  await expect(box.locator('.steps')).toHaveAccessibleName('Step '+n+' of '+sequences[option].length)
  await expect(reading).toHaveJSProperty('scrollTop',top)
}

for (const option of [...lengths,...calendar]) {
  const isCalendar = calendar.includes(option)
  const count = isCalendar ? (option === 'tb' ? 7 : 6) : Number(option)
  test(option+' · refined slides, both changes detours and finish', async ({page}) => {
    await start(page, option, option === '6' || option === 'tb' ? 'upgrade' : 'new')
    await outcome(page,'shown')
    const box = modal(page)
    await expect(button(page,'Show me around')).toBeFocused()
    const initial = await page.evaluate(() => [location.href, navigation.currentEntry.index, window.counts.db])
    const mode = isCalendar ? (mobile() ? 'touch' : 'mouse') : undefined
    const layout = mobile() ? 'phone' : isCalendar ? 'desktop-wide' : 'desktop'
    let position
    for (let n=1; n<=count; n++) {
      const topic = sequences[option][n-1]
      const [title, sentence, alt] = story[topic]
      await image(page)
      await usable(page)
      await expect(box).toHaveAccessibleName(title)
      await expect(box.locator('.caption p')).toHaveText(sentence)
      const img = box.locator('figure img')
      await expect(img).toHaveAttribute('src','/art/'+layout+'-'+topic+'.webp')
      await expect(img).toHaveAccessibleName(alt)
      await expect(img).toHaveJSProperty('draggable',false)
      await expect(box.locator('figure').locator(passive)).toHaveCount(0)
      if (isCalendar) {
        await tip(page,mode,topic)
        const geometry = await box.evaluate(el => {
          const {width,height} = el.getBoundingClientRect()
          const {right,bottom} = el.querySelector('.primary').getBoundingClientRect()
          return {width,height,right,bottom}
        })
        position ??= geometry
        expect(geometry).toEqual(position)
        if (n === 5 && !mobile()) {
          await page.evaluate(() => window.addEventListener('contextmenu', e => { window.menu = e }, { once:true }))
          await box.locator('figure').click({button:'right'})
          expect(await page.evaluate(() => window.menu?.defaultPrevented)).toBe(false)
        }
      }
      await box.locator('figure')[mobile()?'tap':'click']()
      await expect(box.locator('.steps')).toHaveAccessibleName('Step '+n+' of '+count)
      await expect(box.locator('.steps span')).toHaveCount(count)
      await expect(box.locator('.steps span').nth(n-1)).toHaveClass('active')
      if (n === 1 || n === count) await detour(page,option,n,false,mode)
      await press(page,n === 1 ? 'Show me around' : n === count ? 'Start planning' : 'Next')
    }
    await expect(box).toHaveCount(0)
    await expect(current(page)).toBeFocused()
    expect(await page.evaluate(() => [location.href,navigation.currentEntry.index+1,window.counts.db])).toEqual(initial)
    expect(await page.evaluate(() => window.counts.marker)).toBe(1)
    if (option === 'tb') {
      await page.reload()
      await outcome(page,'suppressed')
      expect(await page.evaluate(() => performance.getEntriesByType('resource').filter(r=>/\/art\/|\/dialog-/.test(r.name)))).toEqual([])
    }
  })

  test(option+' · hidden captions, keyboard, static art and early exit', async ({page}) => {
    await start(page, option, 'new', {blind:true, motion:isCalendar ? 'on' : 'off'})
    await outcome(page,'shown')
    const box = modal(page)
    await page.keyboard.press('Tab')
    await expect(button(page,'Skip tour')).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(box.locator('.steps')).toHaveAccessibleName('Step 2 of '+count)
    if (option === '5' || option === 'ta') await page.keyboard.press('Escape')
    else await press(page,option === '6' || option === 'tb' ? 'Skip tour' : 'Close')
    await expect(current(page)).toBeFocused()
    expect(await page.evaluate(() => window.counts.marker)).toBe(1)
    const launcher = await openAbout(page,mobile() ? 'tap' : 'keyboard')
    await page.getByRole('button',{name:'Welcome tour',exact:true})[mobile()?'tap':'click']()
    for (let n=1; n<=count; n++) {
      await image(page)
      await expect(box.locator('.steps')).toHaveAccessibleName('Step '+n+' of '+count)
      await expect(box.locator('.caption')).toBeHidden()
      expect(await box.evaluate(el => el.getAnimations({subtree:true}).length)).toBe(0)
      if (n < count) await page.keyboard.press('ArrowRight')
    }
    await page.keyboard.press('ArrowLeft')
    await expect(box.locator('.steps')).toHaveAccessibleName('Step '+(count-1)+' of '+count)
    await page.goBack()
    await expect(launcher).toBeFocused()
    expect(await page.evaluate(() => window.counts.marker)).toBe(1)
  })
}

for (const option of ['h',...lengths,'tb']) test(option+' · restore scroll and invoker at 200% text', async ({page}) => {
  const mode = option === 'tb' ? 'keyboard' : undefined
  await start(page,option,'new',mode ? {input: mode} : {})
  await outcome(page,'shown')
  await page.setViewportSize({width:320,height:568})
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px' })
  const count = sequences[option].length
  for (let n=1; n<=count; n++) {
    await image(page)
    await usable(page)
    await expect(modal(page).locator('.steps')).toBeInViewport({ratio:1})
    if (mode) await tip(page,mode,sequences[option][n-1])
    if (n === 1 || n === count) await detour(page,option,n,true,mode)
    else await expect(modal(page).locator('.reading')).toHaveJSProperty('scrollTop',0)
    if (n < count) await page.keyboard.press('ArrowRight')
  }
  if (option === '7' || option === 'tb') {
    await page.setViewportSize({width:844,height:390})
    await image(page)
    await usable(page)
    await expect(modal(page).locator('.steps')).toHaveAccessibleName('Step 7 of 7')
    await expect(modal(page).locator('.steps')).toBeInViewport({ratio:1})
  }
  await press(page,'Start planning')
  await expect(current(page)).toBeFocused()
})

test('tb · pointer capabilities change independently of viewport, keys and taps', async ({page}) => {
  // Simulate adding and removing hardware, leaving actual layout media queries untouched.
  await page.addInitScript(() => {
    const native = window.matchMedia.bind(window)
    const queries = new Set()
    let device = {}
    Object.defineProperty(navigator,'maxTouchPoints',{get:() => device.points || 0})
    window.matchMedia = query => {
      const list = native(query)
      const pointer = /^\(any-pointer:\s*(fine|coarse)\)$/.exec(query)?.[1]
      if (pointer) {
        Object.defineProperty(list,'matches',{get:() => !!device[pointer]})
        queries.add(list)
      }
      return list
    }
    window.hardware = next => {
      device = next
      for (const list of queries) list.dispatchEvent(new MediaQueryListEvent('change',list))
    }
  })
  await start(page,'tb')
  await outcome(page,'shown')
  await page.keyboard.press('Enter')
  await tip(page,'keyboard','route')
  await page.setViewportSize(mobile() ? {width:1440,height:900} : {width:390,height:844})
  const devices = [
    ['mouse',{fine:true}], ['hybrid',{fine:true,coarse:true}],
    ['hybrid',{fine:true,points:5}], ['touch',{coarse:true}], ['keyboard',{}],
  ]
  for (const topic of ['route','network','signals','overview']) {
    await image(page)
    for (const [mode,device] of devices) {
      await page.evaluate(value => window.hardware(value),device)
      await tip(page,mode,topic)
    }
    await press(page,'Next')
  }
  await tip(page,'keyboard','connect')
  await page.keyboard.press('Escape')
  await expect(current(page)).toBeFocused()
})

test('tb · Mission-only discovery, no hints and original desktop width', async ({page}) => {
  for (const hints of ['mission','none']) {
    await start(page,'tb','upgrade',{hints,input:'hybrid',size:'original'})
    await outcome(page,'shown')
    if (!mobile()) expect((await modal(page).boundingBox()).width).toBe(858)
    for (const topic of ['route','network','signals','overview','connect']) {
      await page.keyboard.press('ArrowRight')
      await expect(modal(page)).toHaveAccessibleName(story[topic][0])
      if (hints === 'mission' && topic === 'route') await tip(page,'hybrid',topic)
      else await expect(modal(page).locator('.tip')).toBeHidden()
    }
    await press(page,'Skip tour')
    await expect(current(page)).toBeFocused()
  }
})

test('interrupt the welcome trace, reduce motion during Next and dismiss mid-transition', async ({page}) => {
  // Keep the real animation running across Playwright calls. Track detached targets too.
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    window.effects = []
    Element.prototype.animate = function(...args) {
      const effect = animate.apply(this,args)
      if (this.closest('dialog.tour')) {
        effect.playbackRate = .01
        window.effects.push(effect)
      }
      return effect
    }
  })
  const active = () => page.evaluate(() => window.effects.filter(a => a.playState !== 'idle' && a.playState !== 'finished')
    .map(a => [a.effect.target.localName,a.effect.getTiming().duration]))
  await start(page,'6','new',{motion:'on'})
  await outcome(page,'shown')
  await expect.poll(active).toEqual([['path',560]])
  await press(page,'Show me around')
  await expect.poll(active).toEqual([['figure',180]])
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect.poll(active).toEqual([])
  await press(page,'Back')
  await image(page)
  await press(page,'Show me around')
  await image(page)
  expect(await page.evaluate(() => window.effects.length)).toBe(2)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await press(page,'Next')
  await expect.poll(active).toEqual([['figure',180]])
  await page.keyboard.press('Escape')
  await expect(current(page)).toBeFocused()
  expect(await active()).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})

for (const option of ['7','tb']) test((option === '7' ? '' : 'tb · ')+'rotate during decode, navigate rapidly and recover from failed art', async ({page}) => {
  const layout = mobile() ? 'phone' : option === 'tb' ? 'desktop-wide' : 'desktop'
  const welcome = '**/art/'+layout+'-welcome.webp'
  const pending = page.waitForRequest(welcome)
  const gate = Promise.withResolvers()
  await page.route(welcome,async route => { await gate.promise; await route.continue() })
  await start(page,option)
  await outcome(page,'shown')
  await pending
  const box = modal(page)
  await box.locator('figure img').evaluate(img => {
    // Replacing a source can either finish or cancel its pending decode.
    window.pendingDecode = Promise.allSettled([img.decode()])
  })
  await page.setViewportSize(mobile() ? {width:844,height:390} : {width:390,height:844})
  await image(page)
  for (const key of ['ArrowRight','ArrowRight','ArrowRight','ArrowLeft']) await page.keyboard.press(key)
  await page.setViewportSize(width())
  gate.resolve()
  await page.unrouteAll({behavior:'wait'})
  await page.evaluate(() => window.pendingDecode)
  await image(page)
  const topic = sequences[option][2]
  await expect(box.locator('figure img')).toHaveAttribute('src','/art/'+layout+'-'+topic+'.webp')
  await expect(box.locator('.steps')).toHaveAccessibleName('Step 3 of 7')
  await expect(box.locator('figure svg')).toHaveCount(0)
  await page.route('**/art/*-route.webp', route => route.abort())
  await press(page,'Back')
  await expect(box.locator('figure')).toHaveText(story.route[2])
  await usable(page)
  await press(page,'Next')
  await image(page)
  await press(page,'Skip tour')
  await expect(current(page)).toBeFocused()
  expect(await page.pageErrors()).toEqual([])
})

for (const option of ['6','tb']) test((option === '6' ? '' : 'tb · ')+'Forward after leaving changes keeps the active slide and a single Back exit', async ({page}) => {
  await start(page,option,'upgrade')
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('pr19g-tour:controls')).motion)).toBe('off')
  await outcome(page,'shown')
  await press(page,'What’s new')
  await press(page,'Back to tour')
  await expect(button(page,'What’s new')).toBeFocused()
  await page.goForward()
  await expect.poll(() => page.evaluate(() => history.state.studyDepth)).toBe(1)
  await expect(modal(page).locator('.steps')).toHaveAccessibleName(option === '6' ? 'Step 1 of 6' : 'Step 1 of 7')
  await page.goBack()
  await expect(current(page)).toBeFocused()
  await page.goForward()
  await expect.poll(() => page.evaluate(() => history.state?.studyDepth ?? 0)).toBe(0)
  await expect(modal(page)).toHaveCount(0)
  expect(await page.evaluate(() => window.counts.marker)).toBe(1)
})

test('tb · short viewport shows the shortcut before scrolling through the art', async ({page}) => {
  await start(page,'tb')
  await outcome(page,'shown')
  const box = modal(page)
  for (const viewport of [{width:320,height:568},{width:667,height:375}]) {
    await page.setViewportSize(viewport)
    await image(page)
    await page.keyboard.press('ArrowRight')
    await image(page)
    await expect(box.locator('.tip')).toBeInViewport({ratio:1})
    // A geometrically visible hint can still be painted over by the artwork
    // when the caption flex item shrinks below its text height.
    await expect.poll(() => box.evaluate(el => el.querySelector('.tip').getBoundingClientRect().bottom
      <= el.querySelector('figure').getBoundingClientRect().top)).toBe(true)
    await box.locator('.reading').evaluate(el => { el.scrollTop = el.scrollHeight })
    await expect.poll(() => box.evaluate(el => el.querySelector('figure').getBoundingClientRect().bottom
      <= el.querySelector('.tour-bottom').getBoundingClientRect().top)).toBe(true)
    await usable(page)
    await page.keyboard.press('ArrowLeft')
  }
  await press(page,'Skip tour')
  await expect(current(page)).toBeFocused()
})
