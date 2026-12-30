// Run from the repo root, against a separate, local archive study.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
const url = process.env.STUDY_URL ?? 'http://127.0.0.1:4219'
assert.equal(new URL(url).hostname, '127.0.0.1')
const out = process.env.REVIEW_OUTPUT
assert(out)
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const errors = []
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const pop = p => p.locator('[data-popup]')
const action = (p, name) => pop(p).locator('[data-command="' + name + '"]')
const orbit = '[data-node-id="stock:duna:orbit"]'
const mun = '[data-node-id="stock:mun:orbit"]'
const relay = '[data-chain-node="relay:1"]'
const map = '[data-testid="signal-orbit-map"]'
const graph = '[data-testid="dated-signal-chart"] svg[role=img]'
const diagram = '[data-relay-body-radius]'
const field = p => p.getByRole('searchbox')
const plot = p => p.locator('[data-map-viewport], ' + map).first()
const close = async p => {
  await p.keyboard.press('Escape')
  await expect(pop(p)).toHaveCount(0)
}
async function open(host, design, width = 1440, height = 900, scenario = '') {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1000, isMobile: width < 600, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { if (!r.url().startsWith(url + '/') && !/^(data:|blob:)/.test(r.url())) errors.push(r.url()) })
  await page.addInitScript(() => {
    window.opens = 0
    for (const [obj, method] of [[IDBFactory.prototype, 'open'], [Storage.prototype, 'getItem'], [Storage.prototype, 'setItem']]) {
      const original = obj[method]
      obj[method] = function (...args) { window.opens++; return original.apply(this, args) }
    }
    window.last = null
    document.addEventListener('contextmenu', e => {
      window.last = e
    }, true)
  })
  await page.goto(url + '/?host=' + host + '&design=' + design + '&case=' + scenario)
  await page.evaluate(() => document.fonts.ready)
  if (host === 'signals' && width < 1000) await btn(page, 'Analysis').click()
  const ready = host === 'mission' ? orbit : host === 'network' ? diagram : host === 'bodies' ? '.body-choice' : map
  await expect(page.locator(ready).first()).toBeVisible()
  if (host === 'signals' && scenario !== 'phase') {
    await expect(page.locator('[data-testid=signal-inspection]')).toHaveAttribute('data-playing', 'false')
    await expect(page.getByText('Sampling the selected window…', { exact: true })).toHaveCount(0)
  }
  return page
}
async function done(page) {
  assert.deepEqual(await page.evaluate(() => [window.opens, localStorage.length, sessionStorage.length]), [0,0,0])
  assert.deepEqual(errors, [])
  await page.close()
}
async function coords(page, selector, fx = .5, fy = .5) {
  return page.locator(selector).first().evaluate((el, [u, v]) => {
    const rect = (el.matches('g') && el.querySelector('circle') || el).getBoundingClientRect()
    return [rect.left + rect.width * u, rect.top + rect.height * v]
  }, [fx, fy])
}
async function right(page, xy, handled = true) {
  await page.mouse.click(...xy, { button: 'right' })
  assert.deepEqual(await page.evaluate(() => ({ trusted: window.last.isTrusted, handled: window.last.defaultPrevented })), { trusted: true, handled }, 'contextmenu at ' + xy)
  if (handled) await expect(pop(page)).toBeVisible()
}
async function tap(page, xy) {
  await btn(page, 'Pick target').tap()
  await page.touchscreen.tap(...xy)
  await expect(pop(page)).toBeVisible()
}
async function check(page, label) {
  const bounds = await pop(page).evaluate(el => {
    const r = el.getBoundingClientRect(), g = document.querySelector('.act-guide').getBoundingClientRect()
    const x = g.left + g.width / 2, y = g.top + g.height / 2
    return { title: el.getAttribute('aria-label'), width: Math.round(r.width), height: Math.round(r.height),
      overflow: Math.max(document.documentElement.scrollWidth - innerWidth, el.scrollWidth - el.clientWidth,
        -r.left, r.right - innerWidth, -r.top, r.bottom - innerHeight),
      minHit: Math.min(...[...el.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)),
      covered: r.left < x && r.right > x && r.top < y && r.bottom > y,
      scroll: el.scrollHeight > el.clientHeight }
  })
  console.log(label, JSON.stringify(bounds))
  assert(bounds.overflow <= 1 && bounds.minHit >= 44)
  await expect(page.locator('.act-guide')).toHaveCount(1)
}
async function shot(page, label) {
  await check(page, label)
  await page.screenshot({path: out + '/' + label + '.png'})
}
async function gallery(host, design, phone) {
  const suffix = host + '-' + (phone ? 'phone-' : 'desktop-') + design
  const p = await open(host, design, ...phone ? [390,844] : [1440,900])
  const xy = await coords(p, host === 'mission' ? orbit : relay)
  const before = await plot(p).boundingBox()
  if (phone) await tap(p, xy)
  else await right(p, xy)
  assert.deepEqual(await plot(p).boundingBox(), before)
  console.log(suffix, 'plot', before.width, before.height)
  await expect(action(p, host === 'mission' ? 'Add stop' : 'Edit orbit')).toBeVisible()
  await shot(p, suffix)
  if (host === 'mission') {
    await action(p, 'Add stop').click()
    await expect(action(p, 'Apply stop')).toBeVisible()
    if (phone && design === 'b') await shot(p, 'mission-review')
    await btn(p, 'Cancel').click()
    await expect(btn(p, 'Stops (0)')).toBeVisible()
    await right(p, xy)
    await action(p, 'Add stop').click()
    await action(p, 'Apply stop').click()
    await expect(btn(p, 'Stops (1)')).toBeVisible()
    await btn(p, 'Undo').click()
    await expect(btn(p, 'Stops (0)')).toBeVisible()
  } else {
    await action(p, 'Edit orbit').click()
    await expect(p.getByRole('group',{name:'Orbital relay placement'})).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(p.getByRole('group',{name:'Orbital relay placement'})).toHaveCount(0)
    await expect(p.locator(relay)).toHaveCount(1)
  }
  await done(p)
}
async function run() {
  console.log('Chromium', browser.version())
  const group = process.argv[2] ?? 'all'
  if (group === 'all' || group === 'gallery')
    for (const host of ['mission','signals']) for (const design of ['a','b']) for (const phone of [false,true]) await gallery(host, design, phone)
  if (group === 'all' || group === 'edges') await edges()
  if (group === 'all' || group === 'flows') await flows()
  if (group === 'all' || group === 'pan') await pan()
  if (group === 'all' || group === 'controls') await controls()
  if (group === 'all' || group === 'perf') await perf()
  assert.deepEqual(errors, [])
}
try { await run() } catch (e) {
  const page = browser.contexts().at(-1)?.pages().at(-1)
  if (page) await page.screenshot({path: out + '/diagnostic.png'})
  console.log(errors)
  throw e
} finally { await browser.close() }

async function edges() {
  const cases = [[1280,720],[1920,1080],[2560,1440],[320,568],[667,375],[768,1024],[412,839],[390,494]]
  for (const [width, height] of cases) {
    const p = await open('mission', 'b', width, height, 'visits')
    if (height === 494) await p.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    const xy = await coords(p, orbit)
    if (width < 1000) await tap(p, xy)
    else await right(p, xy)
    await expect(pop(p)).toHaveAttribute('aria-label','Duna low orbit')
    const label = 'edge-' + width
    if ([320,667,390].includes(width)) await shot(p, label)
    else await check(p, label)
    if (height === 494 || width === 667) {
      await action(p,'View body information').tap()
      await expect(pop(p)).toContainText('Reference radius')
    }
    await close(p)
    await expect(p.locator(orbit)).toBeFocused()
    await done(p)
  }
  for (const design of ['a','b']) {
    const p = await open('mission', design, 1440,900,'visits')
    const duna = p.locator(orbit)
    const kerbin = '[data-node-id="stock:kerbin:surface"]'
    for (const target of [mun, orbit, kerbin]) {
      const xy = await coords(p, target)
      await right(p, xy)
      await expect(pop(p)).toHaveAttribute('data-popup',await p.locator(target).getAttribute('data-node-id'))
      await expect(action(p,'Manage visits')).toHaveCount(target === mun ? 1 : 0)
      await expect(action(p,'Set origin')).toHaveAttribute('aria-disabled', String(target === kerbin))
      await expect(action(p,'Set origin')).toBeFocused()
      await check(p,'retarget ' + design)
      const g = await p.locator('.act-guide').boundingBox()
      assert(Math.abs(g.x+g.width/2-xy[0])<2 && Math.abs(g.y+g.height/2-xy[1])<2)
    }
    await right(p,await coords(p,'.act-heading'))
    await expect(pop(p)).toHaveAttribute('data-popup','stock:kerbin:surface')
    await close(p)
    await expect(p.locator(kerbin)).toBeFocused()
    await duna.press('Shift+F10')
    await p.keyboard.press('End')
    await expect(action(p,'View body information')).toBeFocused()
    await p.keyboard.press('Home')
    if (design === 'b') await p.keyboard.press('ArrowDown')
    await p.keyboard.press('ArrowDown')
    await expect(action(p,'Set destination')).toBeFocused()
    await p.keyboard.press('Enter')
    await expect(action(p,'Apply destination')).toBeFocused()
    await btn(p,'Back').click()
    await expect(action(p,'Set destination')).toBeFocused()
    await close(p)
    await duna.press('ContextMenu')
    await expect(pop(p)).toBeVisible()
    await p.keyboard.press('Tab')
    if (design === 'b') await close(p)
    else await expect(pop(p)).toHaveCount(0)
    await duna.press('Shift+F10')
    await p.mouse.click(...await coords(p, mun))
    await expect(pop(p)).toHaveCount(0)
    await expect(btn(p,'Stops (3)')).toBeVisible()
    await right(p,await coords(p,mun))
    await right(p,await coords(p,'h1'),false)
    await expect(pop(p)).toHaveCount(0)
    await p.keyboard.down('Shift')
    await right(p,await coords(p,orbit),false)
    await p.keyboard.up('Shift')
    await right(p,await coords(p,orbit))
    await p.setViewportSize({width:1280,height:720})
    await expect(pop(p)).toHaveCount(0)
    await btn(p,'Pick target').click()
    await p.mouse.move(...await coords(p,orbit))
    await p.mouse.down()
    await p.setViewportSize({width:1440,height:900})
    await p.mouse.up()
    await expect(pop(p)).toHaveCount(0)
    await p.keyboard.press('Escape')
    await expect(btn(p,'Stops (3)')).toBeVisible()
    await btn(p,'Pick target').click()
    await duna.press('Enter')
    await expect(pop(p)).toHaveAttribute('data-popup','stock:duna:orbit')
    await close(p)
    await done(p)
  }
}

async function visits(design) {
  const p = await open('mission',design,1440,900,'visits')
  const indexes = value => expect(p.locator(mun)).toHaveAttribute('data-waypoint-indexes',value)
  await indexes('1,3')
  for (const command of ['Remove stop','Move earlier']) {
    await right(p,await coords(p,mun))
    await action(p,'Manage visits').click()
    await action(p,'Stop 3 · Mun low orbit').click()
    await action(p,command).click()
    if (command === 'Remove stop') {
      await expect(btn(p,'Cancel')).toBeFocused()
      await btn(p,'Cancel').click()
      await indexes('1,3')
    } else {
      if (design === 'b') await shot(p,'mission-order')
      await action(p,'Apply order').click()
      await indexes('1,2')
      await btn(p,'Undo').click()
      await indexes('1,3')
    }
  }
  await p.locator('[data-body-label="stock:duna"]').press('Shift+F10')
  await action(p,'Set destination').click()
  await action(p,'Duna low orbit').click()
  await action(p,'Apply destination').click()
  await expect(p.locator(orbit)).toHaveAttribute('aria-pressed','true')
  await indexes('1,3')
  await done(p)
}
async function system(design) {
  const p = await open('signals',design)
  const camera = () => p.locator(map).getAttribute('data-camera')
  const direction = p.getByTestId('signal-direction')
  const initial = await direction.innerText()
  console.log('before reversal', initial)
  await right(p,await coords(p,'[data-chain-node=b]'))
  await action(p,'Reverse route').click()
  await action(p,'Confirm reversal').click()
  await expect(direction).not.toHaveText(initial)
  console.log('after reversal',await direction.innerText())
  await btn(p,'Undo').click()
  await expect(direction).toHaveText(initial)
  const hop = '[data-signal-map-hop="0"]'
  await right(p,await coords(p,hop+' [data-link-hit-area]'))
  await action(p,'Link budget').click()
  await expect(pop(p)).toContainText('Strength')
  await action(p,'Inspect hop').click()
  await expect(p.locator(hop)).toHaveAttribute('aria-pressed','true')
  await btn(p,'System').click()
  await expect(p.locator(map)).toHaveAttribute('data-scope','system')
  const jool = '[data-signal-map-body="stock:jool"]'
  await right(p,await coords(p,jool))
  await expect(action(p,'Set receiver')).toBeVisible()
  await shot(p,'signals-system-'+design)
  await action(p,'Add body relay').click()
  await action(p,'Confirm relay').click()
  await expect(p.locator('[data-chain-node="relay:2"]')).toHaveCount(1)
  await btn(p,'Undo').click()
  await expect(p.locator('[data-chain-node="relay:2"]')).toHaveCount(0)
  await btn(p,'Path').click()
  const original = await camera()
  const [x,y] = await coords(p,map,.18,.38)
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+55,y+20,{steps:10})
  await p.mouse.up()
  await expect(p.locator(map)).not.toHaveAttribute('data-camera',original)
  await expect(pop(p)).toHaveCount(0)
  await right(p,[x,y])
  await action(p,'Zoom in here').click()
  await expect.poll(async()=>JSON.parse(await camera()).zoom).toBeGreaterThan(1)
  const moved = await camera()
  await right(p,[x,y])
  await action(p,'Place orbital relay here').click()
  const radius = p.getByRole('textbox',{name:'Orbital radius (Gm)'})
  await expect(radius).toBeVisible()
  console.log('panned point Gm',await radius.inputValue())
  await radius.fill('0')
  await expect(btn(p,'Confirm relay')).toBeDisabled()
  await p.keyboard.press('Escape')
  await expect(radius).toHaveCount(0)
  assert.equal(await camera(),moved)
  await expect(p.locator(relay)).toHaveCount(1)
  await done(p)
}
async function flows() {
  const group = process.env.FLOW
  const include = key => !group || group === key
  for (const design of ['a','b']) {
    if (include('visits')) await visits(design)
    if (include('system')) await system(design)
  }
  if (include('limits')) await limits()
  if (include('graph')) await graphFlow()
  if (include('library')) await library()
}

async function limits() {
  const full = await open('signals','a',1280,720,'full')
  await expect(full.locator('[data-chain-node^="relay:"]')).toHaveCount(3)
  await right(full,await coords(full,map,.14,.48))
  await expect(action(full,'Place orbital relay here')).toHaveAttribute('aria-disabled','true')
  await expect(pop(full)).toContainText('All three')
  await close(full)
  await done(full)
  const p = await open('signals','b',1440,900,'overlap')
  await right(p,await coords(p,relay))
  await expect(pop(p)).toHaveAttribute('aria-label','Choose a marker')
  await shot(p,'signals-choose')
  await action(p,'Orbital relay 2').click()
  await action(p,'Remove relay').click()
  await expect(btn(p,'Cancel')).toBeFocused()
  await btn(p,'Cancel').click()
  await expect(p.locator('[data-chain-node^="relay:"]')).toHaveCount(2)
  await done(p)
}
async function graphFlow() {
  const p = await open('signals','a',1440,900,'earth')
  await p.locator(graph).scrollIntoViewIfNeeded()
  const xy = await coords(p,graph,.36,.48)
  await right(p,xy)
  await expect(pop(p)).toContainText('Earth')
  await shot(p,'signals-earth')
  const ut = Number((await pop(p).getAttribute('data-popup')).slice(3))
  await action(p,'Copy date/time').click()
  await expect(pop(p)).toContainText('UT '+ut+' s')
  await btn(p,'Back').click()
  await action(p,'Inspect this time').click()
  await expect(p.getByTestId('signal-inspection')).toHaveAttribute('data-parameter',String(ut))
  console.log('RSS inspected UT',ut)
  await done(p)
}
async function library() {
  const p = await open('bodies','b',1440,900,'outer')
  await expect(field(p)).toHaveValue('noi')
  await right(p,await coords(p,'input[type=search]'),false)
  const noira = '.body-choice[aria-current=true]'
  await right(p,await coords(p,noira))
  await expect(pop(p)).toHaveAttribute('aria-label','Noira')
  await shot(p,'bodies')
  await action(p,'Copy reference radius').click()
  await expect(pop(p)).toContainText('Reference radius')
  console.log('copy preview',await pop(p).innerText())
  await close(p)
  await expect(field(p)).toHaveValue('noi')
  await done(p)
  const n = await open('network','a')
  await right(n,await coords(n,diagram,.38,.35))
  await expect(action(n,'Inspect coverage')).toBeVisible()
  await shot(n,'network')
  await action(n,'Inspect coverage').click()
  await expect(pop(n)).toContainText('Equatorial coverage')
  await close(n)
  await done(n)
}

async function perf() {
  const quantile = (list,q) => Number(list.toSorted((a,b)=>a-b)[Math.ceil(list.length*q)-1].toFixed(1))
  const report = list => {
    const [first,...rest] = list.map(s=>s.elapsed)
    return [Number(first.toFixed(1)),quantile(rest,.5),quantile(rest,.95),quantile(list.slice(1).flatMap(s=>s.gaps),1)]
  }
  for (const host of ['mission','signals']) for (const design of ['a','b']) {
    const p = await open(host,design,1280,720)
    const targets = host === 'mission' ? [[mun,'Mun low orbit'],[orbit,'Duna low orbit']]
      : [[relay,'Orbital relay 1'],['[data-chain-node=a]','Kerbin']]
    const points = await Promise.all(targets.map(([selector])=>coords(p,selector)))
    const samples = [[],[]]
    for (let i=0;i<=20;i++) {
      for (const [index,[,name]] of targets.entries()) {
        await p.evaluate(label => {
          window.sample = new Promise(resolve => {
            document.addEventListener('contextmenu', e => {
              const start = performance.now()
              const gaps = []
              let previous, matched = false
              function frame(now) {
                if (previous !== undefined) gaps.push(now-previous)
                previous = now
                const el = document.querySelector('[data-popup]')
                if (matched) {
                  resolve({trusted:e.isTrusted && e.defaultPrevented,elapsed:performance.now()-start,gaps})
                  return
                }
                matched = el?.getAttribute('aria-label') === label && el.getBoundingClientRect().width > 0
                requestAnimationFrame(frame)
              }
              requestAnimationFrame(frame)
            }, {once:true,capture:true})
          })
        },name)
        await p.mouse.click(...points[index],{button:'right'})
        await expect(pop(p)).toHaveAccessibleName(name)
        const s = await p.evaluate(()=>window.sample)
        assert(s.trusted)
        samples[index].push(s)
      }
      await close(p)
    }
    console.log(host,design,'first/median/p95/max frame gap',samples.map(report))
    await done(p)
  }
}

async function controls() {
  // Unmodified planner in a disposable browser context. Verify the starting route.
  const baseURL = process.env.BASELINE_URL ?? 'http://127.0.0.1:4218'
  assert.equal(new URL(baseURL).hostname,'127.0.0.1')
  const b = await browser.newPage({baseURL,viewport:{width:1440,height:900}})
  await b.goto('/')
  const node = id => b.locator('[data-node-id="stock:'+id+':surface"]')
  await node('kerbin').press('Enter')
  await node('duna').press('Enter')
  await expect(node('duna')).toHaveAttribute('aria-pressed','true')
  await btn(b,'Stops (0)').click()
  await btn(b,'Select stop on map').click()
  await expect(btn(b,'Cancel stop selection')).toBeVisible()
  await b.locator(orbit).click()
  await btn(b,'Done').click()
  await expect(btn(b,'Stops (1)')).toBeVisible()
  console.log('current Mission · Stops / Select stop on map / Duna low orbit / Done')
  await b.goto('/commnet')
  const legacy = b.getByRole('dialog',{name:'CommNet relay planner'})
  await expect(legacy).toBeVisible()
  await b.evaluate(()=>document.addEventListener('contextmenu',e=>{window.last=e},true))
  await right(b,await coords(b,'#relay-planner-heading'),false)
  await expect(legacy).toBeVisible()
  await b.close()

  const p = await open('mission','b')
  await p.getByRole('button',{name:/Actions for Duna surface/}).click()
  await expect(pop(p)).toHaveAttribute('data-popup','stock:duna:surface')
  await close(p)
  await p.getByRole('button',{name:/Actions for Duna surface/}).press('Space')
  await expect(pop(p)).toHaveAttribute('data-popup','stock:duna:surface')
  // The dialog is above the neighbouring orbit. Never tunnel through the dialog.
  const xy = await coords(p,orbit)
  assert(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y).closest('[data-popup]'),xy))
  await right(p,xy)
  await expect(pop(p)).toHaveAttribute('data-popup','stock:duna:surface')
  await right(p,await coords(p,mun))
  await expect(pop(p)).toHaveAttribute('data-popup','stock:mun:orbit')
  await right(p,xy)
  await expect(pop(p)).toHaveAttribute('data-popup','stock:duna:orbit')
  await close(p)
  await expect(p.locator(orbit)).toBeFocused()
  for (const id of ['ike','eeloo','mun','duna']) {
    const target = 'stock:'+id+':surface'
    await right(p,await coords(p,'[data-node-id="'+target+'"]'))
    await expect(pop(p)).toHaveAttribute('data-popup',target)
    await check(p,id)
    await close(p)
  }
  await done(p)
  const s = await open('signals','b')
  await s.locator(relay).click()
  await expect(s.locator(relay)).toHaveAttribute('aria-pressed','true')
  await btn(s,'Edit relay 1').click()
  await btn(s,'Edit orbit on map').click()
  await expect(s.getByRole('group',{name:'Orbital relay placement'})).toBeVisible()
  await s.keyboard.press('Escape')
  await btn(s,'Edit relay 1').click()
  await expect(btn(s,'Edit relay 1')).toHaveAttribute('aria-expanded','false')
  await right(s,await coords(s,relay))
  await action(s,'Change antenna').click()
  await expect(btn(s,'Edit orbit on map')).toBeVisible()
  await done(s)
}

async function pan() {
  const p = await open('signals','b')
  const camera = () => p.locator(map).getAttribute('data-camera')
  const before = await camera()
  const [x,y] = await coords(p,map,.18,.38)
  await p.mouse.move(x,y)
  await p.evaluate(()=>{
    // Mirror the study's selected-object observer, and count menu mounts.
    window.updates = 0
    window.layers = 0
    const observer = new MutationObserver(list=>{
      window.updates++
      for (const change of list) {
        for (const el of change.addedNodes) if (el.matches?.('.act-layer')) window.layers++
      }
    })
    observer.observe(document.querySelector('.act-shell'), {subtree:true,childList:true,attributes:true,attributeFilter:['aria-current','aria-pressed']})
  })
  await p.mouse.down()
  await p.mouse.move(x+92,y+24,{steps:32})
  await p.mouse.up()
  await expect(p.locator(map)).not.toHaveAttribute('data-camera',before)
  const counts = await p.evaluate(()=>[window.updates,window.layers])
  console.log('32 pan steps · selected-object notifications and layer mounts', counts)
  assert.equal(counts[1],0)
  const moved = await camera()
  await btn(p,'Pick target').click()
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+45,y+12,{steps:8})
  await p.mouse.up()
  await expect(pop(p)).toHaveCount(0)
  assert.equal(await camera(),moved)
  await p.keyboard.press('Escape')
  await right(p,[x,y])
  await expect(action(p,'Place orbital relay here')).toBeVisible()
  await close(p)
  assert.equal(await camera(),moved)
  await done(p)
}
