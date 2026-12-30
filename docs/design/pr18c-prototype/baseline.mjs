// Node 24, repository root, against a local build of the unmodified planner.
// Independent from the archive study. Each real restore uses a new disposable profile.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { button, career, field, manual, restore } from '../../../e2e/fixtures/timeline.ts'

const baseURL = process.env.BASELINE_URL ?? 'http://127.0.0.1:4218'
assert.equal(new URL(baseURL).hostname, '127.0.0.1')
const out = process.env.REVIEW_OUTPUT
assert(out, 'Set REVIEW_OUTPUT to a fresh directory.')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const errors = []

async function open(data, width, height) {
  const page = await browser.newPage({ baseURL, viewport: { width, height }, hasTouch: width < 1000 })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('/timeline')
  await expect(button(page, 'New campaign')).toBeVisible()
  await restore(page, data)
  await manual(page)
  await expect(page.locator('.cue')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function smallScreen() {
  const page = await open(career(), 390, 844)
  await expect(button(page, 'Agenda')).toHaveAttribute('aria-pressed', 'true')
  const rows = await page.evaluate(() => {
    const rect = s => document.querySelector(s).getBoundingClientRect()
    const first = Math.max(rect('.queue').top, rect('.section-title').bottom)
    const last = Math.min(rect('.queue').bottom, rect('.body').bottom)
    return [...document.querySelectorAll('.queue .event')].filter(row => {
      const r = row.getBoundingClientRect()
      return r.top >= first - 0.1 && r.bottom <= last + 0.1
    }).length
  })
  console.log('390×844 complete rows', rows)
  assert(rows >= 6)
  await page.screenshot({ path: out + '/timeline-agenda.png' })
  await page.locator('.cue').tap()
  await expect(button(page, 'Expand event details')).toBeVisible()
  await page.context().close()
}

function stats(series) {
  const values = series.map(s => s.elapsed).sort((a, b) => a - b)
  const n = values.length
  const gaps = series.flatMap(s => s.gaps)
  return { n, median: (values[n / 2 - 1] + values[n / 2]) / 2, p95: values[Math.ceil(n * .95) - 1],
    maxFrame: Math.max(...gaps), gapsOver33: gaps.filter(v => v > 33).length, frames: gaps.length }
}

async function benchmark(size) {
  const data = career(size)
  const page = await open(data, 1280, 720)
  const lane = index => page.locator('[data-lane="' + data.missions[index].id + '"]')
  const first = lane(0)
  await expect(page.locator('.range')).toHaveText('Y1 D42 · 02:45 – 03:30')
  await expect(first).toBeVisible()
  const dimensions = () => page.evaluate(() => {
    const r = document.querySelector('.ruler .track').getBoundingClientRect()
    return [r.width, document.querySelector('.lane-scroll').getBoundingClientRect().bottom - r.bottom].map(Math.round)
  })
  const before = await dimensions()
  const menu = page.getByRole('menu')
  const guide = page.locator('.guide')
  const samples = []
  async function hit(index, fraction, time, firstItem) {
    const b = await lane(index).boundingBox()
    const x = b.x + b.width * fraction, y = b.y + b.height / 2 - 8
    const name = data.missions[index].title + ' · Y1 D42 · ' + time
    // Include default prevention and the first paint opportunity after a visible
    // named menu, excluding the Playwright transport and pointer positioning.
    await page.evaluate(label => {
      window.measurement = new Promise(resolve => {
        document.addEventListener('contextmenu', event => {
          const start = performance.now()
          const gaps = []
          let previous
          let matched = false
          function frame(now) {
            if (previous !== undefined) gaps.push(now - previous)
            previous = now
            const el = document.querySelector('[role=menu]')
            if (matched) {
              resolve({ trusted: event.isTrusted, handled: event.defaultPrevented, elapsed: performance.now() - start, gaps })
              return
            }
            matched = el?.getAttribute('aria-label') === label && el.getBoundingClientRect().width > 0
            requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
        }, { once: true, capture: true })
      })
    }, name)
    await page.mouse.click(x, y, { button: 'right' })
    await expect(menu).toHaveAccessibleName(name)
    await expect(menu.getByRole('menuitem').first()).toHaveText(firstItem)
    await expect(menu.getByRole('menuitem').first()).toBeFocused()
    const sample = await page.evaluate(() => window.measurement)
    assert(sample.trusted && sample.handled)
    samples.push(sample)
    await expect(guide).toHaveCount(1)
    const snapped = b.x + Math.round(fraction * 45) * b.width / 45
    assert(Math.abs((await guide.boundingBox()).x - snapped) < 2)
    const box = await menu.boundingBox()
    assert(Math.abs(box.x - x) <= 1 && Math.abs(box.y - y) <= 1)
  }

  for (let n = 0; n <= 20; n++) {
    await hit(1, .11, '02:50', 'Add event here')
    await hit(1, .42, '03:04', 'View event')
    if (size === 18 && !n) {
      await expect(menu).toContainText('Relay release')
      await page.screenshot({ path: out + '/timeline-menu.png' })
    }
    await hit(0, .38, '03:02', 'Choose event (2)')
    await page.keyboard.press('Escape')
    await expect(guide).toHaveCount(0)
    await expect(button(page, 'Fit Duna Expedition')).toBeFocused()
  }
  assert.deepEqual(await dimensions(), before)
  console.log(JSON.stringify({ size, plot: before, firstOpen: samples[0].elapsed,
    firstRetargets: samples.slice(1, 3).map(s => s.elapsed),
    open: stats(samples.slice(3).filter((_, i) => i % 3 === 0)),
    retarget: stats(samples.slice(3).filter((_, i) => i % 3 !== 0)) }))
  await first.locator('.marker').first().press('Shift+F10')
  await expect(menu).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(first.locator('.marker').first()).toBeFocused()
  if (size === 18) {
    await hit(1, .11, '02:50', 'Add event here')
    await hit(1, .42, '03:04', 'View event')
    await hit(0, .38, '03:02', 'Choose event (2)')
    await menu.getByRole('menuitem', { name: 'Add event here' }).click()
    await expect(page.getByRole('combobox', { name: 'Mission', exact: true })).toHaveValue(data.missions[0].id)
    await expect(field(page, 'Time')).toHaveValue('03:02')
    await button(page, 'Cancel').click()
    await expect(page.locator('.editor')).toHaveCount(0)
  }
  if (size === 18) {
    // Separate from the timed run. Style a fresh invocation for one visual comparison.
    await hit(1, .42, '03:04', 'View event')
    await page.screenshot({path:out+'/timeline-original.png'})
    await menu.evaluate(list=>{
      const paper=list.parentElement
      Object.assign(paper.style,{width:'288px',background:'#111a28',border:'1px solid #405470',borderRadius:'12px'})
      const title=list.querySelector('[role=presentation]')
      Object.assign(title.style,{padding:'6px 54px 10px 14px',color:'#e6edf5',fontSize:'16px',lineHeight:'1.4'})
      Object.assign(title.querySelector('div').style,{color:'#8ed6ff',fontSize:'14px'})
      const close=document.createElement('button')
      close.setAttribute('aria-label','Close actions')
      close.textContent='×'
      Object.assign(close.style,{position:'absolute',right:'8px',top:'8px',background:'none',border:0,
        width:'44px',height:'44px',color:'#a6def9',fontSize:'20px'})
      close.onclick=()=>paper.parentElement.querySelector('.MuiBackdrop-root').click()
      paper.append(close)
    })
    await page.screenshot({path:out+'/timeline-skin.png'})
    await button(page,'Close actions').click()
    await expect(guide).toHaveCount(0)
  }
  await page.context().close()
}

try {
  console.log('Chromium', browser.version())
  await smallScreen()
  for (const n of [18, 500, 2000]) await benchmark(n)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
