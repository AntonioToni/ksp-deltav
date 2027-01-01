// Run with serve.mjs already listening. One context at a time. JSON Lines on stdout.
// --lengths compares the original hybrid with the 5, 6 and 7 screen refinements.
// --calendar compares the static reviewed 6 with the wide Timeline alternatives.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { openAbout } from '../../../e2e/helpers/about.ts'
import { sequences } from './story.mjs'

function observe({ option, lengths, calendar }) {
  const settings = calendar ? { motion:'off', input:'auto', hints:'all', size:'wide' } : { motion:lengths ? 'on' : undefined }
  sessionStorage.setItem('pr19g-tour:controls', JSON.stringify({ option, visit: 'repeat', ...settings }))
  performance.setResourceTimingBufferSize(1000)
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())))
  const seen = new WeakSet()
  const opened = new WeakSet()
  window.samples = []
  window.shifts = []
  if (lengths || calendar) new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.sources.some(source => source.node?.closest?.('.tour'))) {
        window.shifts.push({ time: entry.startTime, score: entry.value, input: entry.hadRecentInput })
      }
    }
  }).observe({ type: 'layout-shift' })

  // Sample identical windows with and without motion. rAF gaps describe main
  // thread cadence. Keep decode and control clocks separate.
  async function cadence(figure, duration) {
    const gaps = []
    let last = await new Promise(requestAnimationFrame)
    const end = last + duration
    const animated = figure.getAnimations({ subtree: true }).length > 0
    do {
      const now = await new Promise(requestAnimationFrame)
      gaps.push(now - last)
      last = now
    } while (last < end)
    return { animated, gaps }
  }

  let start
  document.addEventListener('click', event => { start = event.timeStamp }, true)
  new MutationObserver(async () => {
    if (!start && document.querySelector('[aria-label="Mission actions"]')) start = performance.now()
    const images = [...document.querySelectorAll('.tour[open] img')].filter(image => !image.closest('[hidden]'))
    const [img] = images
    if (!img || seen.has(img)) return
    seen.add(img)
    const from = start
    const dialog = img.closest('.tour')
    const button = dialog.querySelector('.primary')
    const decoding = Promise.all(images.map(image => image.decode()))
    const decoded = decoding.then(frame)
    const firstFrame = frame()
    let motion
    if (lengths && !dialog.classList.contains('changes')) {
      const figure = dialog.querySelector('figure')
      motion = opened.has(dialog) ? cadence(figure, 180) : decoding.then(() => cadence(figure, 560))
      opened.add(dialog)
    }
    const controls = await firstFrame
    const initial = button.getBoundingClientRect().bottom
    const ready = await decoded
    // Include a paint opportunity after decode in static drift and shift windows.
    // The latency sample above still ends at the first frame after decode.
    if (calendar) await frame()
    const drift = Math.abs(button.getBoundingClientRect().bottom - initial)
    const assets = images.map(image => ({
      asset: new URL(image.src).pathname, width: image.naturalWidth, height: image.naturalHeight,
    }))
    const sample = { assets, from, controls: controls - from, ready: ready - from, drift }
    if (motion) Object.assign(sample, await motion)
    sample.until = performance.now()
    const rect = img.getBoundingClientRect()
    const content = dialog.querySelector('.reading')
    const panel = content.clientWidth * content.scrollHeight
    sample.area = rect.width * rect.height / panel
    if (motion || (calendar && !dialog.classList.contains('changes'))) {
      // Exclude any letterboxing around the centred, object-fit: contain image.
      const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
      const height = img.naturalHeight * scale
      const top = rect.top + (rect.height - height) / 2
      // Include unused caption min-height below the last visible text block.
      const text = dialog.querySelectorAll('.caption > :not([hidden])')
      const reading = content.getBoundingClientRect()
      if (calendar) sample.fit = {
        width: img.naturalWidth * scale, height,
        ctaTop: button.getBoundingClientRect().top,
      }
      sample.area = img.naturalWidth * scale * height / panel
      sample.topGap = top - reading.top
      sample.captionGap = text[0].getBoundingClientRect().top - top - height
      sample.bottomGap = reading.bottom - text[text.length - 1].getBoundingClientRect().bottom
    }
    window.samples.push(sample)
  }).observe(document, { subtree: true, childList: true })
}

async function visit(browser, mobile, option, steps, repeats, lengths) {
  const press = mobile ? 'tap' : 'click'
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2,
  })
  const trace = page.context().tracing
  await trace.start({ screenshots: true, snapshots: true, sources: true })
  try {
    await page.addInitScript(observe, { option, lengths, calendar })
    await page.goto('http://127.0.0.1:4219/')
    const primary = page.locator('.tour .primary')
    let count = 0
    const ready = () => page.waitForFunction(n => window.samples.length === n, ++count)
    for (let pass = 0; pass <= repeats; pass++) {
      if (pass) {
        if (lengths && pass === 2) await page.emulateMedia({ reducedMotion: 'reduce' })
        await openAbout(page, press)
        await page.getByRole('button', { name: 'Welcome tour' })[press]()
      }
      await ready()
      for (let step = 2; step <= steps; step++) {
        await primary[press]()
        await ready()
      }
      if (!pass) {
        if (calendar) {
          const beforeChanges = await page.evaluate(() => performance.getEntriesByType('resource')
            .map(r => new URL(r.name).pathname).filter(path => path.startsWith('/art/')))
          const prefix = mobile ? 'phone' : option === '6' ? 'desktop' : 'desktop-wide'
          assert.deepEqual(beforeChanges, sequences[option].map(topic => '/art/'+prefix+'-'+topic+'.webp'))
        }
        await page.locator('.tour .more')[press]()
        await ready()
        await page.locator('.tour .close')[press]()
      } else await primary[press]()
      await expect(primary).toHaveCount(0)
    }
    const result = await page.evaluate(() => ({
      samples: window.samples,
      shifts: window.shifts,
      requests: performance.getEntriesByType('resource').map(r => ({
        path: new URL(r.name).pathname, bytes: r.encodedBodySize, transfer: r.transferSize,
      })).filter(r => /^\/(art\/|lab\/|tour\.css)/.test(r.path)),
    }))
    const images = result.requests.filter(r => r.path.startsWith('/art/') && r.transfer > 0)
    const first = result.samples.slice(0, steps + 1).flatMap(s => s.assets.map(a => a.asset))
    assert.equal(result.samples[steps].assets.length, Number(option) ? 3 : calendar ? 4 : 1)
    assert.deepEqual(images.map(r => r.path).sort(), first.sort())
    const suppressedRequests = []
    page.on('request', request => {
      if (/^\/(art\/|lab\/assets\/)/.test(new URL(request.url()).pathname)) suppressedRequests.push(request.url())
    })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-study', 'suppressed')
    assert.deepEqual(suppressedRequests, [])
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

const times = rows => ({ controls: stats(rows.map(s => s.controls)), decoded: stats(rows.map(s => s.ready)) })

function cadenceStats(rows) {
  const gaps = rows.flatMap(s => s.gaps)
  return {
    ...times(rows), animated: rows.filter(s => s.animated).length,
    gapMs: stats(gaps), over25ms: gaps.filter(ms => ms > 25).length, maxGapMs: +Math.max(...gaps).toFixed(1),
  }
}

function totals(assets) {
  const sum = key => assets.reduce((n, a) => n + a[key], 0)
  return { requests: assets.length, bytes: sum('bytes'), transfer: sum('transfer'), rgba: sum('rgba') }
}

function summary(visits, steps, lengths) {
  const { requests, samples } = visits[0]
  const assets = samples.slice(0, steps + 1).flatMap(s => s.assets).map(({ asset, width, height }) => ({
    asset, width, height, rgba: width * height * 4, ...requests.find(r => r.path === asset),
  }))
  const all = visits.flatMap(v => v.samples)
  const tour = samples.slice(0, steps)
  const warm = visits.flatMap(v => v.samples.slice(steps + 1))
  const firstView = lengths ? cadenceStats : times
  const result = {
    assets, modules: requests.filter(r => !r.path.startsWith('/art/')),
    maxDriftPx: Math.max(...all.map(s => s.drift)),
    imageArea: stats(tour.map(s => s.area * 100)),
    navigationToControls: stats(visits.map(v => v.samples[0].from + v.samples[0].controls)),
    cold: firstView(visits.map(v => v.samples[0])),
    firstSteps: firstView(visits.flatMap(v => v.samples.slice(1, steps))),
    replay: times(warm.filter((_, i) => i % steps === 0)),
    repeatSteps: times(warm.filter((_, i) => i % steps !== 0)),
  }
  const pictures = totals(assets.slice(0, steps))
  if (!lengths && !calendar) return { ...result, fiveImages: pictures.bytes }
  const pass = index => {
    const offset = steps + 1 + index * steps
    return {
      opening: cadenceStats(visits.map(v => v.samples[offset])),
      next: cadenceStats(visits.flatMap(v => v.samples.slice(offset + 1, offset + steps))),
    }
  }
  // Count tour-attributed shifts after the first controls frame only. Include
  // recent-input events for diagnosis, without calling this a page CLS score.
  const shifts = visits.flatMap(v => v.shifts.filter(e =>
    v.samples.some(s => s.from + s.controls <= e.time && e.time <= s.until)))
  return {
    ...result, pictures, changes: { ...totals(assets.slice(steps)), ...times(visits.map(v => v.samples[steps])) },
    topGapPx: stats(tour.map(s => s.topGap)),
    captionGapPx: stats(tour.map(s => s.captionGap)),
    bottomGapPx: stats(tour.map(s => s.bottomGap)),
    shifts: { count: shifts.length, withoutInput: shifts.filter(e => !e.input).length,
      maxScore: Math.max(0, ...shifts.map(e => e.score)) },
    ...(calendar ? {
      fit: tour.map(s => s.fit),
      peakRGBA: Math.max(...assets.slice(0,steps).map(a => a.rgba)),
      peakBytes: Math.max(...assets.slice(0,steps).map(a => a.bytes)),
    } : { normal: pass(0), reduced: pass(1) }),
    suppressedReloads: visits.length,
  }
}

const smoke = process.argv.includes('--smoke')
const calendar = process.argv.includes('--calendar')
const lengths = !calendar && process.argv.includes('--lengths')
const options = calendar ? ['6','ta','tb','tc'] : lengths ? 'h567' : smoke ? 'h' : 'abch'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  for (const mobile of smoke ? [true] : [false, true]) {
    for (const option of options) {
      const steps = calendar ? sequences[option].length : Number(option) || 5
      const visits = []
      for (let i = 0; i < (smoke ? 1 : 3); i++) {
        visits.push(await visit(browser, mobile, option, steps, smoke && !lengths ? 1 : 2, lengths))
      }
      console.log(JSON.stringify({ mobile, option, ...summary(visits, steps, lengths) }))
    }
  }
} finally {
  await browser.close()
}
