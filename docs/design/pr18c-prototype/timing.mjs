// Node 24, from the checkout, against the disposable study archive only.
// REVIEW_OUTPUT="$(mktemp -d)" CHROMIUM=/usr/bin/chromium node docs/design/pr18c-prototype/timing.mjs
// Append --placement for the matched B+ original / cursor series only.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const origin = process.env.STUDY_URL ?? 'http://127.0.0.1:4219'
assert.equal(new URL(origin).hostname, '127.0.0.1')
const out = process.env.REVIEW_OUTPUT
assert(out, 'Set REVIEW_OUTPUT to a fresh directory.')
await mkdir(out, { recursive: true })
const comparePlacement = process.argv.includes('--placement')
const output = join(out, comparePlacement ? 'placement-timing.json' : 'timing.json')
const viewport = { width: 1280, height: 720 }
const variants = comparePlacement
  ? ['original', 'cursor'].map(placement => ({ design: 'bplus', placement }))
  : ['a', 'b', 'bplus'].map(design => ({ design }))
const rounds = comparePlacement ? 4 : 3
const warmPairs = comparePlacement ? 5 : 7
const targets = {
  mission: [
    { selector: '[data-node-id="stock:mun:orbit"]', name: 'Mun low orbit', id: 'stock:mun:orbit' },
    { selector: '[data-node-id="stock:duna:orbit"]', name: 'Duna low orbit', id: 'stock:duna:orbit' },
  ],
  signals: [
    { selector: '[data-chain-node="relay:1"]', name: 'Orbital relay 1', id: 'relay:1' },
    { selector: '[data-chain-node="a"]', name: 'Kerbin', id: 'stock:kerbin' },
  ],
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const errors = []

async function ready(page, host, { design, placement = 'original' }) {
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => {
    if (!r.url().startsWith(origin + '/') && !/^(data:|blob:)/.test(r.url())) errors.push(r.url())
  })
  const position = design === 'bplus' ? '&placement=' + placement : ''
  await page.goto(origin + '/?host=' + host + '&design=' + design + position)
  const shell = page.locator('.act-shell')
  await expect(shell).toBeVisible()
  await expect(shell).toHaveAttribute('data-host', host)
  await expect(shell).toHaveAttribute('data-design', design)
  await expect(page.locator('[data-popup]')).toHaveCount(0)
  if (host === 'signals') {
    await expect(page.getByTestId('signal-orbit-map')).toHaveAttribute('data-scope', 'path')
    await expect(page.getByTestId('signal-inspection')).toHaveAttribute('data-playing', 'false')
    await expect(page.getByTestId('dated-signal-chart')).toContainText('Samples may miss brief interruptions.')
    await expect(page.getByText('Sampling the selected window…', { exact: true })).toHaveCount(0)
  }
  await page.evaluate(() => document.fonts.ready)
  return Promise.all(targets[host].map(async target => {
    const marker = page.locator(target.selector)
    await expect(marker).toBeVisible()
    await expect(marker).toHaveAccessibleName(new RegExp(target.name))
    const point = await marker.locator('circle').first().evaluate(circle => {
      const box = circle.getBoundingClientRect()
      return [box.left + box.width / 2, box.top + box.height / 2]
    })
    assert(await marker.evaluate((node, [x, y]) => node.contains(document.elementFromPoint(x, y)), point),
      'Marker center obstructed before opening ' + target.name)
    return { ...target, point }
  }))
}

// Keep review.mjs's contextmenu capture → matching layout → next rAF boundary.
// Callback gaps exclude time to the first rAF. Elapsed time includes that wait.
function arm(name) {
  const rect = Element.prototype.getBoundingClientRect
  window.sample = new Promise(resolve => {
    const timeout = setTimeout(() => resolve(null), 5000)
    document.addEventListener('contextmenu', event => {
      const start = performance.now()
      const gaps = []
      let previous, firstFrame, layout
      function frame(now) {
        if (previous !== undefined) gaps.push(now - previous)
        else firstFrame = performance.now() - start
        previous = now
        const el = document.querySelector('[data-popup]')
        if (layout !== undefined) {
          const elapsed = performance.now() - start
          clearTimeout(timeout)
          resolve({ trusted: event.isTrusted, handled: event.defaultPrevented, elapsed, firstFrame, layout, gaps })
          return
        }
        if (el?.getAttribute('aria-label') === name && rect.call(el).width > 0) layout = performance.now() - start
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }, { once: true, capture: true })
  })
}

// Only on extra pages after the timed series. Mutation delivery can follow
// synchronous layout and focus. Method times are inclusive, can overlap and
// omit other layout triggers. Neither these calls nor rAF measure screen paint.
function installProbe(name) {
  const probe = window.probe = { calls: [] }
  let start
  document.addEventListener('contextmenu', () => { start = performance.now() }, { once: true, capture: true })
  const observer = new MutationObserver(() => {
    if (start === undefined || document.querySelector('[data-popup]')?.getAttribute('aria-label') !== name) return
    probe.observed = performance.now() - start
    observer.disconnect()
  })
  observer.observe(document.body, { childList: true, subtree: true })
  window.sample.then(() => {
    start = undefined
    observer.disconnect()
  })
  for (const [prototype, method] of [[HTMLElement.prototype, 'focus'], [Element.prototype, 'getBoundingClientRect']]) {
    const original = prototype[method]
    prototype[method] = function (...args) {
      if (start === undefined || !this.closest('[data-popup]')) return original.apply(this, args)
      const before = performance.now()
      const result = original.apply(this, args)
      probe.calls.push({ method, at: before - start, duration: performance.now() - before })
      return result
    }
  }
}

async function hit(page, { name, id, point }, { diagnostic, placement }) {
  // Capture the native rect method before wrapping so our own layout check
  // never appears as an application call in the diagnostic record.
  await page.evaluate(arm, name)
  if (diagnostic) await page.evaluate(installProbe, name)
  await page.mouse.click(...point, { button: 'right' })
  const sample = await page.evaluate(() => window.sample)
  assert(sample, 'No matching layout for ' + name + ' at ' + point)
  assert(sample.trusted && sample.handled, 'Expected a trusted, handled contextmenu for ' + name)
  const popup = page.locator('[data-popup]')
  await expect(popup).toHaveAccessibleName(name)
  await expect(popup).toHaveAttribute('data-popup', id)
  if (placement) await expect(popup).toHaveAttribute('data-placement', placement)
  if (diagnostic) {
    sample.probe = await page.evaluate(() => window.probe)
    assert(Number.isFinite(sample.probe.observed))
    for (const method of ['focus', 'getBoundingClientRect']) {
      const calls = sample.probe.calls.filter(c => c.method === method)
      assert(calls.length, 'Expected a popup ' + method + ' call')
      sample.probe[method] = calls.reduce((total, c) => total + c.duration, 0)
    }
  }
  return sample
}

async function series(diagnostic) {
  const pages = []
  for (let round = 0; round < rounds; round++) {
    const offset = round % variants.length
    const order = variants.slice(offset).concat(variants.slice(0, offset))
    for (const host of Object.keys(targets)) for (const variant of order) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
      try {
        const [first, second] = await ready(page, host, variant)
        const run = { round: round + 1, host, ...variant }
        if (diagnostic) {
          run.cold = await hit(page, first, { diagnostic })
        } else {
          run.pairs = []
          for (let i = 0; i <= warmPairs; i++) {
            const open = await hit(page, first, variant)
            if (comparePlacement) {
              const blocked = await page.locator('[data-popup]').evaluate((panel, [x, y]) =>
                panel.contains(document.elementFromPoint(x, y)), second.point)
              assert(!blocked, `${host}/${variant.placement}: ${first.name} blocks retarget to ${second.name} at ${second.point}`)
            }
            const retarget = await hit(page, second, variant)
            run.pairs.push({ open, retarget })
            await page.keyboard.press('Escape')
            await expect(page.locator('[data-popup]')).toHaveCount(0)
          }
        }
        assert.deepEqual(errors, [])
        pages.push(run)
      } finally {
        await page.close()
      }
    }
  }
  return pages
}

const roundMs = n => Number(n.toFixed(1))
const rank = (values, q) => roundMs(values.toSorted((a, b) => a - b)[Math.ceil(values.length * q) - 1])
function stats(samples) {
  const elapsed = samples.map(s => s.elapsed)
  const gaps = samples.flatMap(s => s.gaps)
  return { n: samples.length, median: rank(elapsed, .5), p95: rank(elapsed, .95),
    maxFrameGap: roundMs(Math.max(...gaps)), intervals: gaps.length }
}

function summarize(pages, diagnostic = false) {
  const rows = []
  for (const host of Object.keys(targets)) for (const variant of variants) {
    const runs = pages.filter(p => p.host === host && p.design === variant.design && p.placement === variant.placement)
    assert.equal(runs.length, rounds)
    if (diagnostic) {
      const probes = runs.map(r => r.cold.probe)
      const median = key => rank(probes.map(p => p[key]), .5)
      rows.push({ host, ...variant, n: probes.length, observed: median('observed'),
        focus: median('focus'), rect: median('getBoundingClientRect') })
      continue
    }
    for (const action of ['open', 'retarget']) {
      const cold = runs.map(r => r.pairs[0][action])
      const warm = runs.flatMap(r => r.pairs.slice(1).map(pair => pair[action]))
      assert.equal(warm.length, rounds * warmPairs)
      rows.push({ host, ...variant, action, first: cold.map(s => roundMs(s.elapsed)), cold: stats(cold), warm: stats(warm) })
    }
  }
  return rows
}

try {
  const result = { chromium: browser.version(), node: process.version, viewport, reducedMotion: 'reduce',
    units: 'ms', quantiles: 'nearest rank', targets, warmPairsPerPage: warmPairs }
  console.log('Chromium', result.chromium, '→', output)
  result.pages = await series(false)
  result.summary = summarize(result.pages)
  await writeFile(output, JSON.stringify(result, null, 2))
  console.log('First pairs and warm timings (ms)')
  console.table(result.summary.map(({ host, design, placement, action, first, warm }) =>
    ({ host, design, ...(placement ? { placement } : {}), action, first: first.join(' / '), ...warm })))
  if (!comparePlacement) {
    result.diagnostics = await series(true)
    result.diagnosticMedians = summarize(result.diagnostics, true)
    await writeFile(output, JSON.stringify(result, null, 2))
    console.log('Separate first-open medians (ms). Observer delay and inclusive method costs can overlap.')
    console.table(result.diagnosticMedians)
  }
} finally {
  await browser.close()
}
