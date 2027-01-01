// Run with serve.mjs already listening. One context at a time. JSON Lines on stdout.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { openAbout } from '../../../e2e/helpers/about.ts'

function observe(option) {
  sessionStorage.setItem('pr19g-tour:controls', JSON.stringify({ option, visit: 'repeat' }))
  performance.setResourceTimingBufferSize(1000)
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())))
  const seen = new WeakSet()
  window.samples = []
  let start
  document.addEventListener('click', event => { start = event.timeStamp }, true)
  new MutationObserver(async () => {
    if (!start && document.querySelector('[aria-label="Mission actions"]')) start = performance.now()
    const img = document.querySelector('.tour[open] img')
    if (!img || seen.has(img)) return
    seen.add(img)
    const from = start
    const button = document.querySelector('.tour .primary')
    const decoded = img.decode().then(frame)
    const controls = await frame()
    const initial = button.getBoundingClientRect().bottom
    const ready = await decoded
    const rect = img.getBoundingClientRect()
    const content = document.querySelector('.tour .reading')
    window.samples.push({
      asset: new URL(img.src).pathname, from, controls: controls - from, ready: ready - from,
      width: img.naturalWidth, height: img.naturalHeight,
      area: rect.width * rect.height / (content.clientWidth * content.scrollHeight),
      drift: Math.abs(button.getBoundingClientRect().bottom - initial),
    })
  }).observe(document, { subtree: true, childList: true })
}

async function visit(browser, mobile, option, repeats) {
  const press = mobile ? 'tap' : 'click'
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2,
  })
  const trace = page.context().tracing
  await trace.start({ screenshots: true, snapshots: true, sources: true })
  try {
    await page.addInitScript(observe, option)
    await page.goto('http://127.0.0.1:4219/')
    const primary = page.locator('.tour .primary')
    let count = 0
    const ready = () => page.waitForFunction(n => window.samples.length === n, ++count)
    for (let pass = 0; pass <= repeats; pass++) {
      if (pass) {
        await openAbout(page, press)
        await page.getByRole('button', { name: 'Welcome tour' })[press]()
      }
      await ready()
      for (let step = 2; step <= 5; step++) {
        await primary[press]()
        await ready()
      }
      if (!pass) {
        await page.locator('.tour .more')[press]()
        await ready()
        await page.locator('.tour .close')[press]()
      } else await primary[press]()
      await expect(primary).toHaveCount(0)
    }
    const result = await page.evaluate(() => ({
      samples: window.samples,
      requests: performance.getEntriesByType('resource').map(r => ({
        path: new URL(r.name).pathname, bytes: r.encodedBodySize, transfer: r.transferSize,
      })).filter(r => /^\/(art\/|lab\/|tour\.css)/.test(r.path)),
    }))
    const images = result.requests.filter(r => r.path.startsWith('/art/') && r.transfer > 0)
    assert.deepEqual(images.map(r => r.path), result.samples.slice(0, 6).map(s => s.asset))
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-study', 'suppressed')
    assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(r => /^\/(art\/|lab\/assets\/)/.test(new URL(r.name).pathname)).map(r => r.name)), [])
    await trace.stop()
    return result
  } catch (error) {
    await trace.stop({ path: join(tmpdir(), 'tour-measure-' + Date.now() + '.zip') })
    throw error
  } finally {
    await page.context().close()
  }
}

function stats(values) {
  values.sort((a,b) => a - b)
  const n = values.length
  const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
  return { n, median: +median.toFixed(1), p95: +values[Math.ceil(.95 * n) - 1].toFixed(1) }
}

function summary(visits) {
  const { requests, samples } = visits[0]
  const assets = samples.slice(0, 6).map(({ asset, width, height }) => ({
    asset, width, height, rgba: width * height * 4, ...requests.find(r => r.path === asset),
  }))
  const all = visits.flatMap(v => v.samples)
  const times = rows => ({ controls: stats(rows.map(s => s.controls)), decoded: stats(rows.map(s => s.ready)) })
  return {
    assets, modules: requests.filter(r => !r.path.startsWith('/art/')),
    fiveImages: assets.slice(0, 5).reduce((sum, a) => sum + a.bytes, 0),
    maxDriftPx: Math.max(...all.map(s => s.drift)),
    imageArea: stats(samples.slice(0, 5).map(s => s.area * 100)),
    navigationToControls: stats(visits.map(v => v.samples[0].from + v.samples[0].controls)),
    cold: times(visits.map(v => v.samples[0])),
    firstSteps: times(visits.flatMap(v => v.samples.slice(1, 5))),
    replay: times(visits.flatMap(v => v.samples.slice(6).filter((_, i) => i % 5 === 0))),
    repeatSteps: times(visits.flatMap(v => v.samples.slice(6).filter((_, i) => i % 5 !== 0))),
  }
}

const smoke = process.argv.includes('--smoke')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  for (const mobile of smoke ? [true] : [false, true]) {
    for (const option of smoke ? 'h' : 'abch') {
      const visits = []
      for (let i = 0; i < (smoke ? 1 : 3); i++) visits.push(await visit(browser, mobile, option, smoke ? 1 : 2))
      console.log(JSON.stringify({ mobile, option, ...summary(visits) }))
    }
  }
} finally {
  await browser.close()
}
