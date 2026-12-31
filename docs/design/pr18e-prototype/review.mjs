// Run from the repository root against the disposable loopback build.
import { chromium, firefox, webkit } from 'playwright'
import { expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const capture = process.argv[2] === 'gallery'
const timing = process.argv[2] === 'timing'
const output = process.argv[3]
if (capture) await mkdir(output, { recursive: true })
const engine = process.env.ENGINE || 'chromium'
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  executablePath: engine === 'chromium' ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined,
})
console.log(engine, browser.version())
const origin = 'http://127.0.0.1:4222'
const errors = []
const desktop = [1440, 900], phone = [390, 844], laptop = [1280, 720]
const map = p => p.locator('svg[data-camera]')
const panel = p => p.locator('[data-context-panel]')
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const editor = p => p.getByRole('group', { name: 'Orbital relay placement' })
const ghost = p => p.getByTestId('orbital-relay-preview')
const guide = p => p.locator('[data-spatial-guide]')
const right = (p, [x, y]) => p.mouse.click(x, y, { button: 'right' })
const center = async el => {
  const b = await el.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}
const state = p => p.evaluate(() => {
  const s = window.review.inspect()
  return { relays: s.relays, loads: [...s.relayLoadouts], publications: s.publications, mode: s.pathMode,
    from: s.aId, to: s.bId, sweeps: performance.getEntriesByName('review:sweep').length }
})
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const shot = async (p, name, xy) => {
  if (!capture) return
  // Gold cross = input. Cyan ring = evaluated preview (or a small point for A).
  if (xy) await p.evaluate(([x, y]) => {
    const marker = document.createElement('div')
    marker.id = 'review-hit'
    marker.setAttribute('aria-hidden', 'true')
    Object.assign(marker.style, { position:'fixed', zIndex:'1800', top:y - 13 + 'px', left:x - 13 + 'px',
      width:'26px', height:'26px', pointerEvents:'none', filter:'drop-shadow(0 1px 1px #000)' })
    for (let i = 0; i < 4; i++) {
      const dash = document.createElement('i')
      Object.assign(dash.style, { position:'absolute', left:'12px', width:'2px', height:'6px', background:'#ffd273',
        transformOrigin:'1px 13px', transform:'rotate(' + i * 90 + 'deg)' })
      marker.append(dash)
    }
    document.body.append(marker)
  }, xy)
  await p.screenshot({ path: path.join(output, name + '.png') })
  await p.evaluate(() => document.getElementById('review-hit')?.remove())
}
async function open(design, size = desktop, setup = '', touch = false, scope = 'path') {
  const [width, height] = size
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch && width < 900 && engine !== 'firefox',
    reducedMotion: 'reduce', deviceScaleFactor: 1 })
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('request', r => { if (new URL(r.url()).origin !== origin) errors.push(r.url()) })
  await p.addInitScript(() => {
    window.inputs = []
    const record = e => {
      const row = { type:e.type, at:[e.clientX, e.clientY], time:performance.now() }
      window.inputs.push(row)
      queueMicrotask(() => { row.prevented = e.defaultPrevented })
    }
    for (const type of ['contextmenu','click']) document.addEventListener(type, record, true)
  })
  await p.goto(origin + '/?design=' + design + '&case=' + setup)
  await expect(map(p)).toBeVisible()
  await p.evaluate(() => document.fonts.ready)
  if (scope === 'system') await btn(p, 'System').click()
  await expect(map(p)).toHaveAttribute('data-scope', scope)
  await p.waitForFunction(() => {
    const svg = document.querySelector('svg[data-camera]')
    const b = svg.getBoundingClientRect()
    return Math.abs(svg.viewBox.baseVal.width - b.width) < .1 && Math.abs(svg.viewBox.baseVal.height - b.height) < .1
      && !document.body.innerText.includes('Sampling the selected window')
  })
  return p
}
async function blank(p, at) {
  assert(await map(p).evaluate((el, [x, y]) => document.elementFromPoint(x, y) === el, at),
    'Expected visible empty SVG background at ' + at)
}
async function prepare(p, design, touch) {
  const place = btn(p, 'Place orbital relay')
  if (touch) {
    await place.tap()
    if (design !== 'control') {
      await btn(p, 'Pick on map').tap()
      await expect(btn(p, 'Tap empty space · Cancel')).toBeVisible()
    }
  } else if (design === 'control') await place.click()
}
const command = p => p.locator('[data-command=place]')
async function measure(p, xy) {
  const box = await map(p).boundingBox(), dialog = await panel(p).count() ? await panel(p).boundingBox() : null
  const occluded = await map(p).evaluate(el => {
    const rect = document.querySelector('[data-context-panel]')?.getBoundingClientRect()
    return Array.from(el.querySelectorAll('[data-chain-node]')).filter(node => {
      const b = node.firstElementChild.getBoundingClientRect()
      return rect && b.left < rect.right && b.right > rect.left && b.top < rect.bottom && b.bottom > rect.top
    }).length
  })
  const coverage = dialog ? Math.max(0, Math.min(box.x + box.width, dialog.x + dialog.width) - Math.max(box.x, dialog.x)) *
    Math.max(0, Math.min(box.y + box.height, dialog.y + dialog.height) - Math.max(box.y, dialog.y)) / (box.width * box.height) : 0
  if (dialog) {
    const { width, height } = p.viewportSize()
    assert(dialog.x >= 9 && dialog.y >= 9 && dialog.x + dialog.width <= width - 9 && dialog.y + dialog.height <= height - 9)
  }
  console.log('Geometry', { xy, box, dialog, occluded, coverage })
}
async function matched() {
  for (const row of ['system', 'path', 'phone']) {
    const touch = row === 'phone'
    const at = touch ? [239, 227] : row === 'system' ? [813, 276] : [792, 216]
    let reference, initial
    for (const design of ['control', 'a', 'b']) {
      console.log(row, design)
      const p = await open(design, touch ? phone : desktop, '', touch, row === 'system' ? row : 'path')
      const before = await state(p)
      const start = await map(p).getAttribute('data-camera')
      initial ??= start
      assert.equal(start, initial)
      await p.evaluate(() => { window.inputs.length = 0 })
      await prepare(p, design, touch)
      if (touch && design === 'a') await shot(p, 'armed')
      await blank(p, at)
      if (touch) await p.touchscreen.tap(...at)
      else if (design === 'control') await p.mouse.click(...at)
      else await right(p, at)
      const review = design === 'b' || design === 'a' && !touch
      if (review) {
        await expect(command(p)).toBeEnabled()
        assert(distance(await center(guide(p).locator('circle').last()), at) < 1)
      } else await expect(ghost(p)).toBeVisible()
      await measure(p, at)
      await shot(p, row + '-' + design, at)
      if (review) {
        if (touch) await command(p).tap()
        else await command(p).click()
      }
      await expect(ghost(p)).toBeVisible()
      const pin = await center(ghost(p))
      assert(distance(pin, at) < 1, JSON.stringify({ at, pin }))
      assert.equal(await map(p).getAttribute('data-camera'), start)
      assert.deepEqual(await state(p), before)
      if (row === 'system' && design === 'a') await shot(p, 'editor', at)
      const inputs = await p.evaluate(() => window.inputs)
      const moves = [at, ...inputs.map(i => i.at), await center(btn(p, 'Confirm relay'))]
      console.log('Travel to Confirm', moves.slice(1).reduce((sum, b, i) => sum + distance(moves[i], b), 0), moves)
      if (touch) await btn(p,'Cancel').tap()
      else await btn(p,'Cancel').click()
      await expect(editor(p)).toHaveCount(0)
      assert.deepEqual(await state(p), before)
      if (row === 'system' && design === 'b') await shot(p, 'cancelled')
      await prepare(p, design, touch)
      if (touch) await p.touchscreen.tap(...at)
      else if (design === 'control') await p.mouse.click(...at)
      else await right(p, at)
      if (review) {
        if (touch) await command(p).tap()
        else await command(p).click()
      }
      await expect(ghost(p)).toBeVisible()
      if (touch) await btn(p,'Confirm relay').tap()
      else await btn(p,'Confirm relay').click()
      await expect(editor(p)).toHaveCount(0)
      const after = await state(p)
      assert.deepEqual(after.publications, ['commit'])
      assert.equal(after.mode, 'network')
      assert.equal(after.relays.length, 1)
      reference ??= after
      assert.deepEqual(after.relays, reference.relays)
      assert.deepEqual(after.loads, reference.loads)
      console.log('Matched orbit', after.relays[0].orbit)
      await p.close()
    }
  }
}

async function scenarios() {
  for (const design of ['a','b']) {
    const p = await open(design)
    const kerbin = map(p).locator('[data-signal-map-body="stock:kerbin"] circle').first()
    const before = await state(p)
    const target = await center(kerbin)
    await right(p, [792,216])
    await expect(command(p)).toBeEnabled()
    await right(p, target)
    await expect(panel(p)).toContainText('Kerbin')
    await expect(guide(p)).toHaveCount(0)
    await right(p, [690,195])
    await expect(panel(p)).toHaveCount(1)
    await expect(command(p)).toBeEnabled()
    await right(p, [615,215])
    await expect(guide(p)).toHaveCount(1)
    await command(p).click()
    await expect(ghost(p)).toBeVisible()
    assert(distance([615,215], await center(ghost(p))) < 1)
    const fields = p.getByRole('textbox', { name: /Orbital/ })
    const values = () => fields.evaluateAll(rows => rows.map(el => el.value))
    const initial = await values()
    await right(p, [792,216])
    await expect(panel(p)).toHaveCount(0)
    assert.deepEqual(await values(), initial)
    await fields.first().press('Escape')
    await expect(editor(p)).toHaveCount(0)
    await kerbin.locator('..').focus()
    await p.keyboard.press('Shift+F10')
    await expect(panel(p)).toContainText('Kerbin')
    await p.keyboard.press('Escape')
    await expect(kerbin.locator('..')).toBeFocused()
    await right(p, [792,216])
    await expect(panel(p)).toHaveCount(1)
    await p.mouse.click(955,480)
    await expect(panel(p)).toHaveCount(0)
    await expect(map(p)).toBeFocused()
    await p.keyboard.down('Shift')
    await right(p, [792,216])
    await p.keyboard.up('Shift')
    await expect(panel(p)).toHaveCount(0)
    assert.equal(await p.evaluate(() => window.inputs.at(-1).prevented), false)
    await right(p, [792,216])
    await expect(panel(p)).toHaveCount(1)
    await p.setViewportSize({ width:1280, height:720 })
    await expect(panel(p)).toHaveCount(0)
    assert.deepEqual(await state(p), before)
    await right(p, [706,192])
    await expect(command(p)).toBeEnabled()
    await p.evaluate(() => window.review.replace())
    await expect(panel(p)).toHaveCount(0)
    assert.deepEqual((await state(p)).relays, [])
    await p.close()
    console.log(design, 'retarget, priority, editor lock, keyboard, native, resize, replacement')

    for (const fixture of ['local','full','phase','outer','one','two','rss','overlap']) {
      const t = await open(design, desktop, fixture)
      const xy = fixture === 'rss' ? [811,215] : [792,216]
      const initial = await state(t)
      if (fixture === 'rss') {
        // This Stock test location is on an actual orbit stroke here.
        assert.equal(await t.evaluate(() => document.elementFromPoint(792,216).tagName), 'path')
        await right(t,[792,216])
        assert.equal(await t.evaluate(() => window.inputs.at(-1).prevented),false)
        await expect(panel(t)).toHaveCount(0)
      }
      if (fixture === 'overlap') {
        await right(t, await center(t.locator('[data-chain-node="relay:1"] circle').first()))
        await expect(panel(t)).toContainText('Choose a target')
        await t.keyboard.press('Escape')
      } else {
        await blank(t, xy)
        await right(t, xy)
        if (['full','phase','outer'].includes(fixture)) {
          await expect(panel(t)).toHaveCount(0)
          assert.equal(await t.evaluate(() => window.inputs.at(-1).prevented), false)
          await expect(t.getByTestId('signal-orbit-card')).toContainText(
            fixture === 'full' ? /three relay slots/ : fixture === 'phase' ? /in-game date/ : /companions/)
          if (fixture === 'full' && design === 'a') await shot(t, 'full')
        } else if (fixture === 'local') {
          await expect(panel(t)).toContainText('sphere of influence of Kerbin')
          if (design === 'b') await shot(t, 'soi', xy)
          await btn(t, 'Choose another point').click()
          await expect(panel(t)).toHaveCount(0)
        } else {
          await command(t).click()
          await expect(ghost(t)).toBeVisible()
          const old = await ghost(t).getAttribute('data-x-m')
          await t.getByRole('combobox', { name:'Relay antenna' }).click()
          await t.getByRole('option', { name:'RA-2', exact:true }).click()
          await expect(ghost(t)).toHaveAttribute('data-x-m', old)
          assert.deepEqual(await state(t), initial)
          await btn(t,'Confirm relay').click()
          const after = await state(t)
          assert.equal(after.relays.length, initial.relays.length + 1)
          assert.deepEqual(after.publications, ['commit'])
          assert.deepEqual(after.relays.slice(0,-1), initial.relays)
          assert.deepEqual(after.loads.slice(0,-1), initial.loads)
          assert.equal(after.loads.at(-1)[1].selection, 'ra-2')
          assert.equal(after.relays.at(-1).orbit.epochS, fixture === 'rss' ? -.5 : 0)
          await t.close()
          continue
        }
      }
      assert.deepEqual(await state(t), initial)
      await t.close()
    }
    console.log(design, 'invalid SOI, capacity, phase, unsupported, mixed paths, precision, RSS, overlap')
  }

  const p = await open('b', desktop, '&tools=1')
  await right(p, [792,216])
  const original = await guide(p).getAttribute('data-x')
  await btn(p, 'Zoom in here').click()
  await expect(map(p)).toHaveAttribute('data-camera', /"zoom":2/)
  await right(p, [792,216])
  assert(Math.abs(Number(await guide(p).getAttribute('data-x')) - Number(original)) < .001)
  await shot(p, 'zoom', [792,216])
  await btn(p, 'Center view here').click()
  await expect(panel(p)).toHaveCount(0)
  await btn(p, 'Reset map view').click()
  const star = map(p).locator('[data-signal-map-body="stock:kerbol"] circle').first()
  await p.mouse.move(...await center(star))
  for (let i=0; i<5; i++) {
    await p.mouse.wheel(0,-160)
    await expect.poll(async () => JSON.parse(await map(p).getAttribute('data-camera')).zoom).toBeGreaterThan([1,2,4,8,17][i])
  }
  const [x,y] = await center(star)
  const inside = [Math.round(x)-22, Math.round(y)]
  await blank(p, inside)
  await right(p, inside)
  await expect(panel(p)).toContainText('outside the central star')
  await shot(p, 'star', inside)
  await p.keyboard.press('Escape')
  await btn(p,'Reset map view').click()
  await btn(p,'Play').click()
  await expect(p.getByTestId('signal-inspection')).toHaveAttribute('data-playing','true')
  await right(p, [792,216])
  await expect(panel(p)).toHaveCount(0)
  await btn(p,'Pause').click()
  await expect(p.getByTestId('signal-inspection')).toHaveAttribute('data-playing','false')
  await right(p,[792,216])
  await expect(command(p)).toBeEnabled()
  await p.keyboard.press('Escape')
  await p.close()
  console.log('Camera utilities, star boundary and explicit pause')
}

async function responsive() {
  for (const [width, height] of [[320,568],[667,375],[1280,720],[1920,1080]]) {
    const t = await open('a', [width,height], '', width < 1400)
    if (width === 1920) await t.locator('html').evaluate(el => { el.style.fontSize = '150%' })
    if (width < 900) {
      await prepare(t, 'a', true)
      const [x,y] = await center(map(t))
      const at = [Math.round(x+35), Math.round(y+22)]
      await blank(t,at)
      await t.touchscreen.tap(...at)
      await expect(ghost(t)).toBeVisible()
      const pin = await ghost(t).getAttribute('data-x-m')
      await t.setViewportSize({ width:height, height:width })
      await expect(ghost(t)).toHaveAttribute('data-x-m', pin)
      await btn(t,'Cancel').tap()
      await expect(editor(t)).toHaveCount(0)
      await prepare(t, 'a', true)
      await t.keyboard.press('Escape')
      await expect(btn(t,'Tap empty space · Cancel')).toHaveCount(0)
    } else {
      const box = await map(t).boundingBox()
      const at = [Math.floor(box.x + box.width - 22), Math.floor(box.y + box.height - 65)]
      await blank(t,at)
      await right(t, at)
      await measure(t,at)
      await expect(panel(t)).toHaveCount(1)
      if (width === 1280) await shot(t, 'edge',at)
      await t.keyboard.press('Escape')
      const place = btn(t,'Place orbital relay')
      await place.focus()
      await t.keyboard.press('Enter')
      const radius = t.getByRole('textbox',{name:'Orbital radius (Gm)'})
      for (let i=0; i<6 && !await radius.evaluate(el => el === document.activeElement); i++) await t.keyboard.press('Tab')
      await expect(radius).toBeFocused()
      await t.keyboard.type('17')
      await t.keyboard.press('Tab')
      await t.keyboard.type('-90')
      await expect(ghost(t)).toBeVisible()
      await t.keyboard.press('Enter')
      assert.deepEqual((await state(t)).publications,['commit'])
    }
    assert(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await t.close()
    console.log('Responsive',width,height)
  }
}

async function projection() {
  const edge = await open('b', [1000,520], '&tools=1')
  const box = await map(edge).boundingBox()
  const at = [Math.floor(box.x + box.width - 3), Math.floor(box.y + box.height - 65)]
  await blank(edge, at)
  await right(edge, at)
  await expect(command(edge)).toBeEnabled()
  await measure(edge, at)
  const rect = await panel(edge).boundingBox()
  assert(Math.abs(rect.x + rect.width + 8 - at[0]) < 1)
  assert(Math.abs(rect.y + rect.height + 8 - at[1]) < 1)
  await shot(edge,'flip',at)
  await edge.close()

  const p = await open('b', desktop)
  const start = await state(p)
  await map(p).evaluate(svg => {
    svg.style.transform = 'translate(6.375px, -5.125px) scale(.93)'
  })
  const atWorld = [793,218]
  await blank(p, atWorld)
  await right(p, atWorld)
  await expect(command(p)).toBeEnabled()
  const guideXY = await center(guide(p).locator('circle').last())
  assert(distance(guideXY,atWorld) < 1)
  await command(p).click()
  assert(distance(await center(ghost(p)),atWorld) < 1)
  const original = await ghost(p).evaluate(el => [el.dataset.xM,el.dataset.yM])
  await p.setViewportSize({width:1280,height:720})
  await p.waitForFunction(() => {
    const svg = document.querySelector('svg[data-camera]')
    return svg.viewBox.baseVal.width === svg.clientWidth || Math.abs(svg.viewBox.baseVal.width - svg.clientWidth) < .51
  })
  assert.deepEqual(await ghost(p).evaluate(el => [el.dataset.xM,el.dataset.yM]),original)
  await btn(p,'Cancel').click()
  await right(p,[706,192])
  await expect(command(p)).toBeEnabled()
  await p.locator('[aria-label="Signal analysis"]').evaluate(el => el.scrollTo(0,40))
  await expect(panel(p)).toHaveCount(0)
  assert.deepEqual(await state(p),start)
  await p.close()
  console.log('Both flips, CSS transform, resize, external scroll')
}

async function interruptions() {
  const p = await open('b', phone, '', true)
  const session = await p.context().newCDPSession(p)
  const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x,y],id) => ({x,y,id})),
  })
  const at = [239,227]
  const before = await state(p)
  async function listenerCounts() {
    const counts = []
    for (const expression of ['window','document','document.querySelector("svg[data-camera]")']) {
      const { result } = await session.send('Runtime.evaluate',{expression})
      const { listeners } = await session.send('DOMDebugger.getEventListeners',{ objectId:result.objectId })
      counts.push(listeners.map(e => e.type).sort())
      await session.send('Runtime.releaseObject',{objectId:result.objectId})
    }
    return counts
  }
  await right(p,at)
  await expect(command(p)).toBeEnabled()
  await p.keyboard.press('Escape')
  await expect(panel(p)).toHaveCount(0)
  const counts = await listenerCounts()
  for (let i=0;i<8;i++) {
    await right(p,at)
    await expect(command(p)).toBeEnabled()
    await p.keyboard.press('Escape')
    await expect(panel(p)).toHaveCount(0)
  }
  assert.deepEqual(await listenerCounts(), counts)
  console.log('Listeners',counts.map(row => row.length))
  for (const kind of ['drag','cancel','pinch','Escape']) {
    await prepare(p, 'b', true)
    await touch('touchStart', at)
    if (kind === 'drag') await touch('touchMove', [264,240])
    if (kind === 'pinch') {
      await touch('touchStart',at,[160,235])
      await touch('touchMove',[263,209],[133,252])
    }
    if (kind === 'Escape') await p.keyboard.press('Escape')
    await touch(kind === 'cancel' ? 'touchCancel' : 'touchEnd')
    await expect(btn(p, 'Tap empty space · Cancel')).toHaveCount(0)
    await expect(panel(p)).toHaveCount(0)
    await expect(editor(p)).toHaveCount(0)
    if (kind==='pinch') assert(JSON.parse(await map(p).getAttribute('data-camera')).zoom > 1)
    if (kind==='drag') assert(JSON.parse(await map(p).getAttribute('data-camera')).x > 0)
    await btn(p,'Reset map view').tap()
    assert.deepEqual(await state(p),before)
  }
  await prepare(p,'b',true)
  await p.touchscreen.tap(...at)
  await expect(command(p)).toBeEnabled()
  await btn(p,'Close actions').tap()
  await expect(panel(p)).toHaveCount(0)
  assert.deepEqual(await state(p),before)
  await p.close()
  console.log('Touch drag, cancel, pinch, Escape, next independent pick')
}

async function measureAction(p, selector, event, act) {
  await p.evaluate(({ selector, event }) => {
    window.latency = undefined
    document.addEventListener(event, e => {
        if (!e.isTrusted) throw Error('Expected real browser input')
        const start = performance.now()
        const observer = new MutationObserver(() => {
          const element = document.querySelector(selector)
          if (!element || !element.getBoundingClientRect().width) return
          observer.disconnect()
          requestAnimationFrame(() => { window.latency = performance.now() - start })
        })
        observer.observe(document.body, { childList:true, attributes:true, subtree:true })
    }, { once:true, capture:true })
  }, { selector, event })
  await act()
  await p.waitForFunction(() => window.latency !== undefined)
  const value = await p.evaluate(() => window.latency)
  assert(Number.isFinite(value))
  return value
}
function report(id, samples) {
  const values = samples.toSorted((a,b) => a-b)
  console.log(id, 'n, median, p95, max', values.length, (values[9]+values[10])/2,values[18],values[19])
}

async function benchmark() {
  for (const fixture of ['','dense']) {
    const rows = new Map()
    for (let i=0; i<4; i++) {
      for (const design of (i%2 ? ['b','a','control'] : ['control','a','b'])) {
        const p = await open(design,laptop,fixture,false,'system')
        const xy = await center(map(p))
        const points = [[-51,-54],[54,-56]].map(pair => pair.map((d,k) => Math.round(xy[k]+d)))
        for (const point of points) await blank(p, point)
        const times = rows.get(design) ?? { cold:[], open:[], retarget:[], preview:[] }
        rows.set(design,times)
        const initial = await state(p)
        const first = []
        if (design !== 'control') {
          for (let n=0; n<=5; n++) {
            // Start on the right, retarget into the uncovered left half.
            for (const j of [1,0]) {
              const ms = await measureAction(p,'[data-command=place]','contextmenu',() => right(p,points[j]))
              assert(distance(await center(guide(p).locator('circle').last()),points[j]) < 1)
              if (n) times[j ? 'open':'retarget'].push(ms)
              else first.push(ms)
            }
            if (n===5) break
            await p.keyboard.press('Escape')
            await expect(panel(p)).toHaveCount(0)
          }
          first.push(await measureAction(p,'[data-testid="orbital-relay-preview"]','click',() => command(p).click()))
        } else {
          first.push(await measureAction(p,'[aria-label="Orbital relay placement"]','click',() => btn(p,'Place orbital relay').click()))
        }
        await expect(editor(p)).toBeVisible()
        for (let n=0; n<=5; n++) {
          const at = points[1-n%2]
          const ms = await measureAction(p,'[data-testid="orbital-relay-preview"]','pointerup',() => p.mouse.click(...at))
          assert(distance(await center(ghost(p)),at) < 1)
          if (n) times.preview.push(ms)
          else first.push(ms)
        }
        times.cold.push(first)
        await btn(p,'Cancel').click()
        await expect(panel(p)).toHaveCount(0)
        await expect(guide(p)).toHaveCount(0)
        assert.deepEqual(await state(p),initial)
        await p.close()
      }
    }
    for (const [design, times] of rows) {
      console.log(fixture || 'stock',design,JSON.stringify(times))
      for (const key of ['open','retarget','preview']) if (times[key].length) report(key,times[key])
    }
  }
}

try {
  if (timing) await benchmark()
  else if (process.argv[2] === 'input') {
    await projection()
    await interruptions()
  } else {
    await matched()
    await projection()
    await scenarios()
    await responsive()
    if (engine === 'chromium') await interruptions()
  }
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
}
