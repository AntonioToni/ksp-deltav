// Fresh, unseeded profiles. Ordinary planner journeys use the already-seen fixture.
import { expect, test, type Page, type Response, type Route } from '@playwright/test'
import { resolveDeploymentContext } from '../src/build/deployment'
import { accessWorkingRecord } from './fixtures/workingRecords'
import { legacyCommnetLink, openAbout } from './helpers/about'

const { storagePrefix } = resolveDeploymentContext({ previewPRNumber: process.env.VITE_PREVIEW_PR_NUMBER })
const marker = storagePrefix + 'ksp-deltav:welcome:v2'
const working = (page: Page, seed?: unknown) => accessWorkingRecord(page, seed, storagePrefix + 'ksp-deltav:planning')
const moduleUrl = /\/WelcomeTour(?:-[\w-]+\.js|\.tsx)(?:\?.*)?$/
const welcome = 'Welcome to KSP Mission Planner'
const changes = 'What’s new in v2.0.0'
const titles = [
  welcome, 'Plan your route', 'Plan a relay network', 'Check the link home',
  'Organize your missions', 'Connect your plans', 'Start planning',
]
const tour = (page: Page) => page.locator('dialog.tour')
const action = (page: Page, name: string) => tour(page).getByRole('button', { name, exact: true })
const current = (page: Page) => page.locator('nav [aria-current=page]')
const position = (page: Page) => page.evaluate(() => window.navigation.currentEntry!.index)
const read = (page: Page) => page.evaluate(key => [localStorage.getItem(key), sessionStorage.getItem(key)], marker)
const mission = (page: Page) => page.getByRole('group', { name: 'Mission actions' })

async function manual(page: Page, name = 'Welcome tour', method: 'tap' | 'keyboard' = 'keyboard') {
  const launcher = await openAbout(page, method)
  await expect(legacyCommnetLink(page)).toBeVisible()
  const item = page.getByRole('button', { name, exact: true })
  if (method === 'tap') await item.tap()
  else await item.press('Enter')
  await expect(tour(page)).toHaveAccessibleName(name === 'Welcome tour' ? welcome : changes)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(tour(page).locator('.primary')).toBeFocused()
  return launcher
}

async function detour(page: Page, step: number, browserBack: boolean) {
  const box = tour(page)
  const reading = box.locator('.reading')
  const more = action(page, 'What’s new')
  const scroll = await reading.evaluate(el => el.scrollTop)
  await more.click()
  await expect(box).toHaveAccessibleName(changes)
  await expect(box.locator('.steps')).toBeHidden()
  await expect(box.locator('dt')).toHaveText(['Redesigned workspaces', 'Mission Timeline', 'Body Library', 'Contextual actions'])
  await expect(box.getByText(/CommNet bookmark still works/)).toBeVisible()
  await expect(box.locator('dl img')).toHaveCount(4)
  await box.locator('dl img').evaluateAll(nodes => Promise.all(nodes.map(el => (el as HTMLImageElement).decode())))
  if (browserBack) await page.goBack()
  else await action(page, 'Back to tour').click()
  await expect(more).toBeFocused()
  await expect(box.locator('.steps')).toHaveAccessibleName(`Step ${step} of 7`)
  await expect(reading).toHaveJSProperty('scrollTop', scroll)
}

test('manual welcome from About preserves its caller and unwinds one history entry per layer', async ({ page, hasTouch }) => {
  await page.goto('/signals')
  const start = await position(page)
  const launcher = await manual(page, 'Welcome tour', hasTouch ? 'tap' : 'keyboard')
  await expect(tour(page)).toHaveAttribute('aria-modal', 'true')
  await page.keyboard.press('Tab')
  await expect(action(page, 'Skip tour')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Space')
  await expect(tour(page)).toHaveAccessibleName(titles[1])
  await page.keyboard.press('ArrowLeft')
  await detour(page, 1, true)
  await page.goForward()
  await expect.poll(() => position(page)).toBe(start + 1)
  await expect(tour(page)).toHaveAccessibleName(welcome)
  await page.goBack()
  await expect(launcher).toBeFocused()
  await page.goForward()
  await expect.poll(() => position(page)).toBe(start)
  await expect(tour(page)).toHaveCount(0)
  await manual(page, 'What’s new')
  await expect(tour(page).locator('.steps')).toBeHidden()
  await action(page, 'Done').press('Enter')
  await expect(launcher).toBeFocused()
  expect(await position(page)).toBe(start)
  await expect(page).toHaveURL(/\/signals$/)
  expect(await read(page)).toEqual([null, null])
})

test('manual welcome keeps short-screen tips above art, even after rotation and zooming text', async ({ page }) => {
  await page.goto('/signals')
  await manual(page)
  const box = tour(page)
  await page.keyboard.press('ArrowRight')
  for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(viewport)
    await expect(box.locator('figure img')).toHaveAttribute('src', viewport.width === 320 ? /phone-route/ : /desktop-wide-route/)
    await expect(box.locator('.tip')).toBeInViewport({ ratio: 1 })
    // An in-viewport hint can still disappear behind a flex sibling.
    expect(await box.evaluate(el => el.querySelector('.tip')!.getBoundingClientRect().bottom
      <= el.querySelector('figure')!.getBoundingClientRect().top)).toBe(true)
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  for (let n = 2; n < 7; n++) await page.keyboard.press('ArrowRight')
  await expect(box).toHaveAccessibleName('Start planning')
  await expect(action(page, 'Start planning')).toBeInViewport({ ratio: 1 })
  await expect(action(page, 'Close')).toBeInViewport({ ratio: 1 })
  const reading = box.locator('.reading')
  expect(await reading.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(await reading.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop })).toBeGreaterThan(0)
  await detour(page, 7, false)
  await page.keyboard.press('Escape')
  await expect(tour(page)).toHaveCount(0)
  expect(await read(page)).toEqual([null, null])
})

for (const [width, height, zoom] of [[320, 568, 200], [390, 844, 100], [412, 839, 100], [667, 375, 100]] as const) {
  test(`Back holds its hit target through finish and changes at ${width}×${height} with ${zoom}% text`, async ({ page, hasTouch }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const box = tour(page)
    const primary = box.locator('.primary')
    const back = action(page, 'Back')
    const activate = hasTouch ? 'tap' : 'click'
    await expect(primary).toBeFocused()
    await page.evaluate(percent => { document.documentElement.style.fontSize = percent + '%' }, zoom)
    await page.evaluate(() => document.fonts.ready)
    const anchor = async () => primary.evaluate(el => {
      const { right, top } = el.getBoundingClientRect()
      return [right, top]
    })
    const initial = await anchor()
    const rects = []
    for (let step = 2; step <= 7; step++) {
      await primary[activate]()
      await expect(box.locator('.steps')).toHaveAccessibleName(`Step ${step} of 7`)
      expect(await anchor()).toEqual(initial)
      rects.push((await back.boundingBox())!)
    }
    if (width === 390) {
      await page.setViewportSize({ width: height, height: width })
      await expect(box.locator('figure img')).toHaveAttribute('src', /desktop-wide-finish/)
      await page.setViewportSize({ width, height })
      await expect(box.locator('figure img')).toHaveAttribute('src', /phone-finish/)
      rects.push((await back.boundingBox())!)
    }
    await detour(page, 7, false)
    rects.push((await back.boundingBox())!)
    const target = rects[4]!
    const point = [target.x + target.width / 2, target.y + target.height / 2] as const
    for (let step = 6; step >= 1; step--) {
      if (hasTouch) await page.touchscreen.tap(...point)
      else await page.mouse.click(...point)
      await expect(box).toHaveAccessibleName(titles[step - 1]!)
    }
    for (const rect of rects) expect(rect).toEqual(target)
    expect(target.x).toBeLessThan(width / 4)
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44)
  })
}

test('intentional keyboard navigation teaches shortcuts until a pointer is used', async ({ page, hasTouch }) => {
  await page.goto('/')
  const box = tour(page)
  const primary = box.locator('.primary')
  const tip = box.locator('.tip')
  const press = hasTouch ? 'tap' : 'click'
  await expect(primary).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tip).toHaveText('Focus a map point and press Shift+F10.')
  await page.mouse.move(60, 120)
  await expect(tip).toContainText('Shift+F10')
  await box.locator('figure')[press]()
  const pointer = hasTouch ? 'Tap ⋯' : 'Right-click'
  await expect(tip).toContainText(pointer)
  await primary.focus()
  await page.keyboard.press('Shift')
  await expect(tip).toContainText(pointer)
  await page.keyboard.press('Tab')
  await expect(action(page, 'Skip tour')).toBeFocused()
  await expect(tip).toContainText('Shift+F10')
  await page.keyboard.press('Shift+Tab')
  await expect(primary).toBeFocused()
  await primary[press]()
  await primary.press('Space')
  await expect(tip).toHaveText('Focus a planet and press Shift+F10.')
  await box.locator('figure')[press]()
  await expect(tip).toContainText(pointer)
  await page.keyboard.press('ArrowRight')
  await expect(tip).toHaveText(hasTouch ? 'In Timeline, focus a lane and press Shift+F10.' : 'Focus a mission lane and press Shift+F10.')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  const more = action(page, 'What’s new')
  await more.press('Enter')
  const actions = box.locator('dd').last()
  await expect(actions).toContainText('Shift+F10')
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(tip).toContainText('Shift+F10')
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await manual(page, 'What’s new')
  await expect(actions).toContainText(pointer)
  await page.keyboard.press('Shift+Tab')
  await expect(actions).toContainText('Shift+F10')
  await box.locator('dt').first()[press]()
  await expect(actions).toContainText(pointer)
})

test('manual welcome follows input capability changes independently of screen width', async ({ page }) => {
  await page.addInitScript(() => {
    const native = window.matchMedia.bind(window)
    const lists = new Set<MediaQueryList>()
    let device: string[] = []
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => device.includes('touch') ? 5 : 0 })
    window.matchMedia = query => {
      const list = native(query)
      const pointer = /^\(any-pointer:\s*(fine|coarse)\)$/.exec(query)?.[1]
      if (pointer) {
        Object.defineProperty(list, 'matches', { get: () => device.includes(pointer) })
        lists.add(list)
      }
      return list
    }
    window.addEventListener('hardware', event => {
      device = (event as CustomEvent).detail
      for (const list of lists) list.dispatchEvent(new MediaQueryListEvent('change', list))
    })
  })
  const hardware = (...detail: string[]) => page.evaluate(detail => dispatchEvent(new CustomEvent('hardware', { detail })), detail)
  await page.goto('/signals')
  await manual(page)
  const tip = tour(page).locator('.tip')
  await page.keyboard.press('Enter')
  await expect(tip).toContainText('Shift+F10')
  await page.setViewportSize({ width: 390, height: 844 })
  await hardware('fine')
  await expect(tip).toContainText('Shift+F10')
  const art = tour(page).locator('figure')
  await art.click()
  await expect(tip).toContainText('Right-click a map point for more actions.')
  await hardware('fine', 'coarse')
  await expect(tip).toContainText('Right-click a map point or use ⋯.')
  await page.keyboard.press('ArrowRight')
  await expect(tip).toBeHidden()
  await page.keyboard.press('ArrowRight')
  await expect(tip).toContainText('Shift+F10')
  await art.click()
  await expect(tip).toContainText('Right-click a planet or use ⋯.')
  await hardware('fine', 'touch')
  await page.keyboard.press('ArrowRight')
  await expect(tip).toContainText('Shift+F10')
  await art.click()
  await expect(tip).toContainText('Switch to Timeline for lane and ruler shortcuts.')
  await hardware('coarse')
  await expect(tip).toContainText('Switch to Timeline, then tap a ruler tick.')
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(tip).toContainText('Tap a ruler tick, then Add at this time.')
  await hardware()
  await expect(tip).toContainText('Focus a mission lane and press Shift+F10.')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await action(page, 'What’s new').click()
  const actions = tour(page).locator('dl > div').last()
  await expect(actions).toContainText('Press Shift+F10')
  await hardware('coarse')
  await expect(actions).toContainText('Tap ⋯')
  await expect(actions.locator('img')).toHaveAttribute('src', /phone-update-4/)
})

test('manual welcome art stays passive and only an intentional horizontal swipe moves a step', async ({ page, hasTouch, browserName }) => {
  await page.goto('/signals')
  await manual(page)
  await action(page, 'Show me around').click()
  const box = tour(page)
  const art = box.locator('figure')
  await expect(box).toHaveAccessibleName(titles[1])
  if (hasTouch) await art.tap()
  else await art.click()
  expect(await art.evaluate(el => el.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true, bubbles: true })))).toBe(true)
  await expect(box).toHaveAccessibleName(titles[1])
  if (!hasTouch || browserName !== 'chromium') return
  const session = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...points: number[][]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) })
  for (const kind of ['edge', 'scroll', 'pinch', 'cancel']) {
    const x = kind === 'edge' ? 21 : 165
    await touch('touchStart', [x, 218])
    if (kind === 'pinch') await touch('touchStart', [x, 218], [300, 218])
    await touch('touchMove', [x + 107, kind === 'scroll' ? 312 : 218])
    await touch(kind === 'cancel' ? 'touchCancel' : 'touchEnd')
    await expect(box).toHaveAccessibleName(titles[1])
  }
  await touch('touchStart', [293, 212])
  await touch('touchMove', [130, 214])
  await touch('touchEnd')
  await expect(box).toHaveAccessibleName(titles[2])
  await touch('touchStart', [95, 222])
  await touch('touchMove', [279, 220])
  await touch('touchEnd')
  await expect(box).toHaveAccessibleName(titles[1])
})

// Observe the actual lazy boundary across both Vite and the static build.
function requests(page: Page) {
  const seen: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (/\/(?:WelcomeTour|tour\.css|(?:desktop|phone)-[^/]+\.webp)/.test(path)) seen.push(path)
  })
  return seen
}

test('fresh root completes seven steps, writes one scoped marker and creates a real route', async ({ page, hasTouch }) => {
  const writes: string[][] = []
  await page.exposeFunction('recordWelcome', (...args: string[]) => writes.push(args))
  await page.addInitScript(key => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      original.call(this, name, value)
      if (name === key) void Reflect.get(window, 'recordWelcome')(this === localStorage ? 'local' : 'session', name, value)
    }
  }, marker)
  await page.goto('/')
  const box = tour(page)
  const primary = box.locator('.primary')
  await expect(primary).toBeFocused()
  await expect.poll(() => read(page)).toEqual(['1', null])
  const index = await position(page)
  const first = await primary.boundingBox()
  for (const [i, title] of titles.entries()) {
    await expect(box).toHaveAccessibleName(title)
    await expect(box.locator('.steps')).toHaveAccessibleName(`Step ${i + 1} of 7`)
    await expect(primary).toHaveAccessibleName(i === 0 ? 'Show me around' : i === 6 ? 'Start planning' : 'Next')
    const picture = box.locator('figure img')
    await expect(picture).toHaveAttribute('alt', /\S/)
    await picture.evaluate(node => (node as HTMLImageElement).decode())
    await expect(box.locator('.tip')).toBeVisible({ visible: [1, 3, 4].includes(i) })
    if (i === 4) await expect(box.locator('.tip')).toContainText(hasTouch ? 'Switch to Timeline, then tap a ruler tick.' : 'Right-click a lane')
    if (i === 0 || i === 6) await detour(page, i + 1, i === 0)
    if (i === 2) {
      await action(page, 'Back').click()
      await expect(box).toHaveAccessibleName(titles[1])
      await page.keyboard.press('ArrowRight')
    }
    expect(await position(page)).toBe(index)
    expect((await primary.boundingBox())!.y).toBeCloseTo(first!.y, 0)
    if (hasTouch) await primary.tap()
    else await primary.click()
  }
  await expect(current(page)).toBeFocused()
  expect(await position(page)).toBe(index - 1)
  expect(await working(page)).toBeUndefined()
  for (const id of ['stock:kerbin:surface', 'stock:mun:surface']) await page.locator(`[data-node-id="${id}"]`).press('Enter')
  await expect.poll(async () => (await working(page))?.draft.inputs.mission.endId).toBe('stock:mun:surface')
  const seen = requests(page)
  await page.reload()
  await expect(page.getByTestId('route-total')).toHaveText('5,120 m/s')
  expect(seen).toEqual([])
  await manual(page)
  await page.keyboard.press('Escape')
  expect(writes).toEqual([['local', marker, '1']])
})

for (const exit of ['Skip tour', 'Close', 'Escape', 'Back', 'Reload']) {
  test(`index presentation survives ${exit} without a second prompt`, async ({ page }) => {
    await page.goto('/index.html')
    await expect(tour(page)).toHaveAccessibleName(welcome)
    if (exit === 'Reload') {
      await page.keyboard.press('Enter')
      await expect(tour(page)).toHaveAccessibleName(titles[1])
    } else {
      if (exit === 'Escape') await page.keyboard.press('Escape')
      else if (exit === 'Back') await page.goBack()
      else await action(page, exit).click()
      await expect(current(page)).toBeFocused()
    }
    const seen = requests(page)
    await page.reload()
    await expect(mission(page)).toBeVisible()
    expect(await read(page)).toEqual(['1', null])
    expect(seen).toEqual([])
  })
}

test('a same-turn Skip after visible focus counts even before paint', async ({ page }) => {
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const shown = document.querySelector('dialog.tour[open]')
      if (!shown?.contains(document.activeElement) || !shown.clientWidth) return
      observer.disconnect()
      Array.from(shown.querySelectorAll('button')).find(b => b.textContent === 'Skip tour')!.click()
    })
    observer.observe(document, { childList: true, subtree: true, attributes: true })
  })
  await page.goto('/')
  await expect(current(page)).toBeFocused()
  expect(await read(page)).toEqual(['1', null])
})

test('explicit launches, rejected shares and recovery never queue a welcome behind them', async ({ page }) => {
  const seen = requests(page)
  // Exercise an unknown-route SPA fallback even when the static server would return a 404.
  await page.route('/unknown', async route => route.fulfill({ response: await route.fetch({ url: new URL('/', route.request().url()).href }) }))
  const checks = [
    ['/?intent=manual', mission(page)],
    ['/#notes', mission(page)],
    ['/commnet', page.getByRole('dialog', { name: 'CommNet relay planner' })],
    ['/bodies#body=stock/stock%3Aduna', page.getByRole('article').getByRole('heading', { name: 'Duna', exact: true })],
    ['/signals', current(page)],
    ['/unknown', page.getByText('Workspace not found.')],
  ] as const
  for (const [path, ready] of checks) {
    await page.goto(path)
    await expect(ready).toBeVisible()
    expect(await read(page)).toEqual([null, null])
  }
  await page.goto('/#plan=9.raw.fake')
  await expect(page.getByRole('alert')).toContainText('unsupported')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(mission(page)).toBeVisible()
  await working(page, { version: 1, revision: 'corrupt', draft: 'broken' })
  await page.reload()
  await expect(page.getByText(/saved plan could not be validated/)).toBeVisible()
  await page.getByRole('button', { name: 'Replace saved plan with this one' }).click()
  await expect.poll(async () => (await working(page))?.version).toBe(1)
  expect(await read(page)).toEqual([null, null])
  expect(seen).toEqual([])
})

test('unavailable local writes fall back to this tab, denied reads in both stores stay manual', async ({ page }) => {
  await page.addInitScript(key => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key && this === localStorage) throw new DOMException('Full', 'QuotaExceededError')
      write.call(this, name, value)
    }
  }, marker)
  await page.goto('/')
  await expect(tour(page)).toHaveAccessibleName(welcome)
  await expect.poll(() => read(page)).toEqual([null, '1'])
  const seen = requests(page)
  await page.reload()
  await expect(mission(page)).toBeVisible()
  expect(seen).toEqual([])
  await page.evaluate(key => sessionStorage.removeItem(key), marker)
  await page.addInitScript(key => {
    const read = Storage.prototype.getItem
    Storage.prototype.getItem = function (name) {
      if (name === key) throw new DOMException('Denied', 'SecurityError')
      return read.call(this, name)
    }
  }, marker)
  await page.reload()
  await expect(mission(page)).toBeVisible()
  expect(seen).toEqual([])
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied', 'SecurityError') } })
  })
  await page.reload()
  await expect(mission(page)).toBeVisible()
  expect(seen).toEqual([])
  await manual(page)
  await page.keyboard.press('Escape')
  await expect(mission(page)).toBeVisible()
})

test('two visible launches share one presentation, with no queue behind the loading tab', async ({ context, page }) => {
  const owner = await context.newPage()
  const gate = Promise.withResolvers<void>()
  await owner.route(moduleUrl, async route => { await gate.promise; await route.continue() })
  const loading = owner.waitForRequest(moduleUrl)
  await owner.goto('/', { waitUntil: 'domcontentloaded' })
  await loading
  const seen = requests(page)
  await page.addInitScript(key => {
    navigator.locks.request = new Proxy(navigator.locks.request, {
      apply(target, receiver, args) {
        const result = Reflect.apply(target, receiver, args)
        if (args[0] === key && args[1].ifAvailable) result.then(() => Reflect.set(window, 'welcomeDeferred', true))
        return result
      },
    })
  }, marker)
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'welcomeDeferred'))).toBe(true)
  for (const tab of [owner, page]) expect(await tab.evaluate(() => document.visibilityState)).toBe('visible')
  expect(await read(page)).toEqual([null, null])
  gate.resolve()
  await expect(tour(owner)).toHaveAccessibleName(welcome)
  await expect.poll(() => read(page)).toEqual(['1', null])
  await expect(mission(page)).toBeVisible()
  expect(seen).toEqual([])
})

test('failed module leaves the planner usable and a future launch eligible, broken art has an alternative', async ({ page }) => {
  const loaded: string[] = []
  function recordLoad(response: Response) {
    if (response.ok() && moduleUrl.test(response.url())) loaded.push(response.url())
  }
  let attempt: Promise<{ held: boolean, length: number }> | undefined
  async function blockModule(route: Route) {
    attempt ??= page.evaluate(async key => ({
      held: (await navigator.locks.query()).held!.some(lock => lock.name === key),
      length: history.length,
    }), marker)
    await attempt
    await route.abort()
  }
  await page.route(moduleUrl, blockModule)
  page.on('response', recordLoad)
  try {
    const failed = page.waitForEvent('requestfailed', r => moduleUrl.test(r.url()))
    await page.goto('/')
    await failed
    // A failed request need not be the last one. Wait behind the actual
    // presentation lock, which covers both the import and marker decision.
    const start = await attempt
    expect(start?.held).toBe(true)
    await page.evaluate(key => navigator.locks.request(key, () => undefined), marker)
    expect(loaded).toEqual([])
    await expect(tour(page)).toHaveCount(0)
    expect(await page.evaluate(() => [history.length, history.state?.kspWelcome])).toEqual([start?.length, undefined])
    await expect(mission(page)).toBeVisible()
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
    expect(await read(page)).toEqual([null, null])
  } finally {
    page.off('response', recordLoad)
    await page.unroute(moduleUrl, blockModule)
  }
  await page.route(/\/(?:phone|desktop-wide)-route[-.]/, route =>
    route.request().resourceType() === 'image' ? route.abort() : route.continue())
  await page.reload()
  await expect(tour(page)).toHaveAccessibleName(welcome)
  await expect.poll(() => read(page)).toEqual(['1', null])
  await action(page, 'Show me around').click()
  await expect(tour(page).locator('figure')).toContainText('4,345 m/s')
  await action(page, 'Next').click()
  await expect(tour(page)).toHaveAccessibleName(titles[2])
})

test('a failed modal mount neither consumes eligibility nor creates a history entry', async ({ page }) => {
  await page.addInitScript(() => {
    const show = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = function () {
      if (!this.matches('.tour')) return show.call(this)
      Reflect.set(window, 'attemptedIndex', window.navigation.currentEntry!.index)
      throw new DOMException('Test refusal', 'InvalidStateError')
    }
  })
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'attemptedIndex'))).toBeGreaterThanOrEqual(0)
  expect(await position(page)).toEqual(await page.evaluate(() => Reflect.get(window, 'attemptedIndex')))
  await expect(tour(page)).toHaveCount(0)
  await expect(mission(page)).toBeVisible()
  expect(await read(page)).toEqual([null, null])
})

for (const veto of ['navigate', 'keyboard', 'other tab', 'silent tab', 'interrupted About replay']) {
  test('late module cannot present after ' + veto, async ({ page, context }) => {
    const remote = veto.endsWith(' tab') ? await context.newPage() : null
    const replay = veto === 'interrupted About replay'
    if (remote) {
      await remote.goto('/favicon.svg')
      await page.bringToFront()
      await page.addInitScript(({ key, silent }) => {
        Object.defineProperty(navigator, 'locks', { value: undefined })
        if (silent) {
          window.addEventListener('storage', event => {
            if (event.key === key) event.stopImmediatePropagation()
          }, true)
          const read = Storage.prototype.getItem
          Storage.prototype.getItem = function (name) {
            const value = read.call(this, name)
            if (name === key && value === '1') Reflect.set(window, 'rereadMarker', true)
            return value
          }
        }
      }, { key: marker, silent: veto === 'silent tab' })
    }
    const gate = Promise.withResolvers<void>()
    await page.route(moduleUrl, async route => { await gate.promise; await route.continue() })
    const start = page.waitForRequest(moduleUrl)
    await page.goto(replay ? '/signals' : '/', { waitUntil: 'domcontentloaded' })
    if (replay) {
      await openAbout(page, 'keyboard')
      await page.getByRole('button', { name: 'Welcome tour' }).press('Enter')
    }
    const request = await start
    if (remote) {
      await remote.evaluate(key => localStorage.setItem(key, '1'), marker)
    } else if (veto === 'navigate') {
      await page.getByRole('link', { name: 'Signals', exact: true }).click()
      await expect(current(page)).toHaveAccessibleName('Signals')
    } else await page.keyboard.press(replay ? 'Shift+Tab' : 'Tab')
    const focus = await page.evaluateHandle(() => document.activeElement)
    gate.resolve()
    // Await the same module's evaluation without mounting another instance.
    await page.evaluate(url => import(url).then(() => undefined), request.url())
    if (!remote) await page.evaluate(key => navigator.locks.request(key, () => undefined), marker)
    if (veto === 'silent tab') await expect.poll(() => page.evaluate(() => Reflect.get(window, 'rereadMarker'))).toBe(true)
    expect(await page.evaluate(el => document.activeElement === el, focus)).toBe(true)
    expect(await read(page)).toEqual([remote ? '1' : null, null])
    await expect(tour(page)).toHaveCount(0)
  })
}

test('Forward past an expired tour leaves the newly opened Plans manager alone', async ({ page }) => {
  await page.goto('/')
  await action(page, 'Skip tour').click()
  await expect(tour(page)).toHaveCount(0)
  const start = await position(page)
  await page.getByRole('button', { name: 'Plans', exact: true }).click()
  const plans = page.getByRole('dialog', { name: 'Manage & Share plans' })
  await expect(plans).toBeVisible()
  await page.goForward()
  await expect.poll(() => position(page)).toBe(start)
  await expect(plans).toBeVisible()
  await expect(tour(page)).toHaveCount(0)
})

test('an assistive click opening Budget assumptions owns focus during a slow launch', async ({ page }) => {
  const gate = Promise.withResolvers<void>()
  await page.route(moduleUrl, async route => { await gate.promise; await route.continue() })
  const start = page.waitForRequest(moduleUrl)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const request = await start
  await page.getByRole('button', { name: 'Budget assumptions' }).evaluate(el => (el as HTMLElement).click())
  const info = page.getByRole('dialog', { name: 'About these estimates' })
  await expect(info).toBeVisible()
  gate.resolve()
  await page.evaluate(url => import(url).then(() => undefined), request.url())
  await page.evaluate(key => navigator.locks.request(key, () => undefined), marker)
  await expect(info).toBeVisible()
  await expect(tour(page)).toHaveCount(0)
  expect(await read(page)).toEqual([null, null])
})

test('slow art can finish after rotation without displacing controls or replacing the current step', async ({ page }) => {
  const gate = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  await page.route(/\/desktop-wide-welcome[-.]/, async route => {
    if (route.request().resourceType() === 'image') {
      started.resolve()
      await gate.promise
    }
    await route.continue()
  })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await started.promise
  await expect(action(page, 'Skip tour')).toBeInViewport()
  await expect(action(page, 'Show me around')).toBeFocused()
  expect(await read(page)).toEqual(['1', null])
  await page.setViewportSize({ width: 390, height: 844 })
  await action(page, 'Show me around').click()
  const art = tour(page).locator('figure img')
  await expect(art).toHaveAttribute('src', /phone-route/)
  const primary = action(page, 'Next')
  const before = await primary.boundingBox()
  gate.resolve()
  await art.evaluate(node => (node as HTMLImageElement).decode())
  await expect(art).toHaveAttribute('src', /phone-route/)
  expect(await primary.boundingBox()).toEqual(before)
})

test('Escape in replay belongs to the dialog while a map target picker is armed', async ({ page }) => {
  await page.goto('/?guide')
  const picker = page.locator('[data-map-actions]')
  await picker.press('Enter')
  await expect(picker).toHaveAttribute('aria-pressed', 'true')
  const launcher = await manual(page)
  await expect(picker).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(tour(page)).toHaveCount(0)
  await expect(launcher).toBeFocused()
  await expect(picker).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(picker).toHaveAttribute('aria-pressed', 'false')
})

test('reading a short welcome panel leaves a suspended map picker armed', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/?guide')
  const picker = page.locator('[data-map-actions]')
  await picker.press('Enter')
  await expect(picker).toHaveAttribute('aria-pressed', 'true')
  await manual(page)
  const reading = tour(page).locator('.reading')
  await reading.evaluate(panel => new Promise<void>(resolve => {
    panel.addEventListener('scroll', () => resolve(), { once: true })
    panel.scrollTop = panel.scrollHeight
  }))
  await action(page, 'Skip tour').click()
  await expect(tour(page)).toHaveCount(0)
  await expect(picker).toHaveAttribute('aria-pressed', 'true')
})
