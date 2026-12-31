// Compare paired Duna fixture views. The local production build supplies a third, shell-only control.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'

const views = [
  [1440, 900], [390, 844], [1280, 720], [1920, 1080], [320, 568], [667, 375],
  [390, 844, 'badge&long', 125], [390, 520, 'badge&long'], [1280, 720, 'badge&long'],
]
const routes = {
  mission: ['', '[aria-label="Interactive Delta-V map"]', 'Show breakdown'],
  network: ['network-deployment', 'svg[aria-label$="relay diagram"]', 'Deployment'],
  signals: ['signals', 'svg[aria-label="Top-down orbital map"]', 'Setup'],
  timeline: ['timeline', '.cue'],
}
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
}

// Evaluate inside the actual rendered page. Compare unrounded coordinates and dimensions.
function measure() {
  const $ = s => document.querySelector(s)
  const rect = e => e.getBoundingClientRect()
  const box = e => {
    const { x, y, width, height } = rect(e)
    return [x, y, width, height]
  }
  const area = q => {
    const target = [...document.querySelectorAll(q)].find(e => e.clientHeight && e.clientWidth)
    return target ? box(target).slice(2).map(Math.round) : null
  }
  const shell = [...document.querySelectorAll('header,nav,header button,nav a')].filter(e => e.clientHeight)
    .map(e => [e.getAttribute('aria-label') || e.tagName, ...box(e)])
  const queue = $('.queue'), ruler = $('.ruler .track'), heading = $('.section-title')
  const top = Math.max(queue ? rect(queue).top : 0, heading ? rect(heading).bottom : 0)
  const rows = queue && [...queue.querySelectorAll('.event')].filter(row =>
    rect(row).y >= top - .1 && rect(row).bottom <= Math.min(rect(queue).bottom, rect($('.body')).bottom) + .1).length
  const chart = ruler && [rect(ruler).width, rect($('.lane-scroll')).bottom - rect(ruler).bottom].map(Math.round)
  function space(element) {
    if (!element) return null
    const start = rect(element).top
    for (let e = element; e; e = e.parentElement) {
      if (['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) return Math.round(rect(e).bottom - start)
    }
    return null
  }
  const content = $('[data-itinerary-direction]')?.closest('section') ?? $('[data-deployment-overview]') ??
    $('section[aria-label="Transmitter"]') ?? $('.event')
  const button = $('button.local-add')
  let action
  if (button) {
    const { x, y, width, height, bottom, right } = rect(button)
    const collision = [...document.querySelectorAll('button,a,input,select')].some(other => {
      if (button === other || !other.clientWidth || !other.clientHeight) return false
      const r = rect(other)
      return Math.min(right, r.right) > Math.max(x, r.x) + 1 && Math.min(bottom, r.bottom) > Math.max(y, r.y) + 1
    })
    const hit = [8, width / 2, width - 8].every(dx => [8, height / 2, height - 8].every(dy =>
      button.contains(document.elementFromPoint(x + dx, y + dy))))
    action = { box: box(button).map(Math.round), hit, collision,
      clipped: button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1 }
  }
  return {
    shell, map: area('[aria-label="Interactive Delta-V map"],svg[aria-label="Top-down orbital map"],svg[aria-label$="relay diagram"]'),
    plot: chart ?? area('svg[aria-label="Modeled signal over time"],svg[aria-label$="orbit diagram"]'),
    results: area('section[aria-label="Signal results"],section[aria-label="Network results"]'),
    rows, remaining: space(content), action, overflow: document.documentElement.scrollWidth - innerWidth,
  }
}

async function sample(page, key, [width, height, stress, percent], mode) {
  const [route, ready, trigger] = routes[key]
  const prod = mode === 'production'
  const params = [stress, mode === 'before' && 'control'].filter(Boolean).join('&')
  const response = await page.goto('http://127.0.0.1:' + (prod ? 4218 : 4320) + '/' + route + (params ? '?' + params : ''))
  assert.ok(response.ok())
  await page.locator('nav[aria-label="Workspaces"]').waitFor()
  if (percent) await page.evaluate(n => { document.documentElement.style.fontSize = n + '%' }, percent)
  if (!prod) await page.locator(ready).first().waitFor()
  await settle(page)
  const rest = await page.evaluate(measure)
  if (prod) return rest
  const control = label => page.getByRole('button', { name: label, exact: true })
  if (key === 'mission' && stress) await control('Round trip').click()
  if (trigger && await control(trigger).isVisible()) await control(trigger).click()
  if (key === 'mission') await page.locator('[data-itinerary-direction]').first().waitFor()
  if (key === 'signals') await page.locator('section[aria-label="Signal setup"]').waitFor()
  if (key === 'network') await page.locator('[data-deployment-overview]').waitFor()
  if (mode === 'after') await page.getByRole('button', {
    name: key === 'timeline' ? 'Attached plans' : 'Add to Timeline', exact: true,
  }).first().waitFor()
  await settle(page)
  const entry = await page.evaluate(measure)
  assert.deepEqual(entry.shell, rest.shell)
  if (process.env.REVIEW_OUTPUT && !stress && (width === 1440 || width === 390)) {
    await page.screenshot({ path: process.env.REVIEW_OUTPUT + '/' + key + '-' + width + '-' + mode + '.png', animations: 'disabled' })
  }
  if (mode === 'after') {
    const action = page.locator('button.local-add:visible').first()
    if (width < 1000) await action.tap()
    else await action.click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await settle(page)
    entry.action.refocus = await action.evaluate(button => button === document.activeElement)
  }
  return { rest, entry }
}

try {
  console.log(browser.version())
  for (const view of views) {
    const [width, height, stress] = view
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1000, reducedMotion: 'reduce' })
    page.setDefaultTimeout(7500)
    await page.route('**/*', route => ['http://127.0.0.1:4218', 'http://127.0.0.1:4320'].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort())
    try {
      for (const key of Object.keys(routes)) {
        const original = stress ? null : await sample(page, key, view, 'production')
        const before = await sample(page, key, view, 'before')
        const after = await sample(page, key, view, 'after')
        const pair = selector => [selector(before), selector(after)]
        const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
        const report = {
          width, height, stress, key,
          header: equal(before.entry.shell, after.entry.shell),
          production: original && equal(original.shell, after.entry.shell),
          rest: pair(v => v.rest.map), entry: pair(v => v.entry.map), plot: pair(v => v.rest.plot ?? v.entry.plot),
          results: pair(v => v.rest.results), rows: pair(v => v.rest.rows), remaining: pair(v => v.entry.remaining),
          overflow: pair(v => v.entry.overflow), action: after.entry.action,
        }
        console.log(JSON.stringify(report))
        assert.ok(!before.entry.action && after.entry.action)
        assert.ok(report.header && report.production !== false && report.action.hit)
        assert.ok(!report.action.collision && !report.action.clipped)
        assert.deepEqual(report.overflow, [0, 0])
        for (const [a, b] of [report.rest, report.entry, report.plot, report.results, report.rows]) assert.deepEqual(a, b)
        if (!stress && key === 'timeline' && width === 390) assert.equal(report.rows[1], 6)
        if (!stress && key === 'timeline' && width === 1280) assert.deepEqual(report.plot[1], [1024, 270])
      }
    } finally { await page.close() }
  }
} finally { await browser.close() }
