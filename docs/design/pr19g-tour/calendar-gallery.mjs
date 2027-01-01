// Run with serve.mjs on 4219. Only copy selected frames from scratch into Git.
// The optional final argument filters by exact viewport, e.g. 1440x900.
import { execFileSync } from 'node:child_process'
import { mkdir, copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { calendarTopics, sequences } from './story.mjs'

const [directory, filter] = process.argv.slice(2)
await mkdir(directory, { recursive: true })
// The old six is already pinned in the previous gallery. Keep it as a
// measured control here without publishing duplicate files.
if (filter === '--select') {
  const selected = join(directory, 'selected')
  await mkdir(selected, { recursive:true })
  const keep = (file, title) => copyFile(join(directory,file+'.webp'),join(selected,title+'.webp'))
  for (const [view, name] of [['1440x900','desktop'],['390x844','phone']]) {
    for (const topic of [...sequences.tb, 'news']) await keep(view+'-tb-wide-'+topic, name+'-'+topic)
    await keep(view+'-ta-wide-selected', name+'-selected')
    await keep(view+'-tc-wide-inset', name+'-inset')
  }
  for (const view of ['1280x720','1440x900']) {
    await keep(view+'-tb-original-overview', view.split('x')[0]+'-original')
  }
  for (const view of ['320x568','667x375','1280x720','1920x1080']) {
    await keep(view+'-tb-wide-overview', view.split('x')[0]+'-overview')
  }
  process.exit(0)
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })

async function measure(modal) {
  await document.fonts.ready
  const images = [...modal.querySelectorAll('img')]
  await Promise.all(images.map(image => image.decode()))
  const reading = modal.querySelector('.reading')
  const box = element => element.getBoundingClientRect()
  const dimensions = element => [box(element).width, box(element).height].map(Math.round)
  const controls = [...modal.querySelectorAll('button:not([hidden])')]
  const cta = box(modal.querySelector('.primary'))
  // Exclude the gutters around object-fit: contain images and measure every
  // thumbnail separately. Width × height uses CSS pixels at the actual scale.
  const art = images.map(image => {
    const rect = box(image)
    const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight)
    return [Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale)]
  })
  return {
    shell: dimensions(modal), reading: dimensions(reading), art,
    ctaTop: Math.round(cta.top), ctaRight: Math.round(cta.right),
    minTarget: Math.min(...controls.flatMap(dimensions)),
    overflow: Math.max(...[modal, reading].map(element => element.scrollWidth - element.clientWidth)),
    scroll: reading.scrollHeight - reading.clientHeight,
  }
}

async function run(width, height, option = 'tb', size = 'wide', experiment = '') {
  const viewport = width + 'x' + height
  if (filter && filter !== viewport) return
  const prefix = [viewport, option, size, experiment].filter(Boolean).join('-')
  const compact = width < 600 || width === 667
  const input = ['keyboard','hybrid'].includes(experiment) ? experiment : 'auto'
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: compact || input === 'hybrid', isMobile: compact,
    deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block',
  })
  const page = await context.newPage()
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
  try {
    await page.addInitScript(settings => {
      sessionStorage.setItem('pr19g-tour:controls', JSON.stringify(settings))
    }, {
      option, size, input, visit: 'repeat', blind: experiment === 'blind',
      hints: experiment === 'mission' ? 'mission' : 'all',
    })
    await page.goto('http://127.0.0.1:4219/')
    const modal = page.locator('.tour')
    const next = modal.locator('.primary')
    await expect(next).toBeVisible()
    if (experiment === 'text') await page.addStyleTag({ content: 'html {font-size:200% !important}' })
    const activate = element => input === 'keyboard' ? element.press('Enter') : compact ? element.tap() : element.click()
    let anchor
    const topics = sequences[option]
    for (const [index, topic] of [...topics,'news'].entries()) {
      if (topic === 'news') {
        await activate(modal.locator('.more'))
        await expect(modal.locator('dt')).toHaveCount(option === '6' ? 3 : 4)
      } else {
        if (index) await activate(next)
        await expect(modal.locator('.steps')).toHaveAttribute('aria-label', 'Step ' + (index + 1) + ' of ' + topics.length)
        await expect(modal.locator('figure img')).toHaveCount(1)
      }
      const file = prefix + '-' + topic
      const metrics = await modal.evaluate(measure)
      console.log(JSON.stringify({ file, ...metrics }))
      if (option !== '6') {
        anchor ??= [metrics.shell, metrics.ctaTop, metrics.ctaRight]
        expect([metrics.shell, metrics.ctaTop, metrics.ctaRight]).toEqual(anchor)
      }
      expect(metrics.art).toHaveLength(topic === 'news' ? option === '6' ? 3 : 4 : 1)
      expect(metrics.art.every(([w,h]) => w > 0 && h > 0)).toBe(true)
      expect(metrics.overflow).toBeLessThanOrEqual(1)
      expect(metrics.minTarget).toBeGreaterThanOrEqual(44)
      await expect(next).toBeInViewport({ ratio: 1 })
      await expect(modal.locator('.close')).toBeInViewport({ ratio: 1 })
      await expect(modal.getByRole('button', { name: 'Skip tour' })).toBeInViewport({ ratio: 1 })
      // Skip redundant illustrations. Keep B's full sequence and each alternative chart.
      if ((option === 'ta' || option === 'tc') && !calendarTopics.includes(topic)) continue
      if (experiment && !['text','blind'].includes(experiment) && !['route','signals','overview','news'].includes(topic)) continue
      const inputPNG = await page.screenshot({ scale: 'css' })
      execFileSync('magick', ['png:-', '-quality', '88', join(directory, file + '.webp')], { input: inputPNG })
    }
    await context.tracing.stop()
  } catch (error) {
    await context.tracing.stop({ path: join(directory, prefix + '.zip') })
    throw error
  } finally { await context.close() }
}

try {
  for (const [width, height] of [[1440,900],[390,844],[1280,720]]) {
    for (const size of width === 390 ? ['wide'] : ['wide','original']) {
      for (const option of ['tb','ta','tc']) await run(width, height, option, size)
    }
    await run(width, height, '6', 'original')
  }
  // 720 × 450 at 2× is the CSS space of a 1440 × 900 viewport zoomed to 200%.
  for (const [width, height] of [[320,568],[412,839],[430,932],[667,375],[768,1024],[1024,768],
    [1920,1080],[2560,1440],[720,450]]) await run(width, height)
  for (const [width, height] of [[1440,900],[390,844]]) {
    for (const option of ['ta','tb','tc']) await run(width, height, option, 'wide', 'blind')
    for (const experiment of ['text','mission']) await run(width, height, 'tb', 'wide', experiment)
  }
  for (const experiment of ['keyboard','hybrid']) await run(1280, 720, 'tb', 'wide', experiment)
} finally { await browser.close() }
